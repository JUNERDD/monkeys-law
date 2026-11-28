import {
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MOD_HOOK_NAMES,
  createModRng,
  type ModCommand,
  type ModHookEventMap,
  type ModHookName,
  type ModLoadResult,
  type ModRuntimePort,
  type SandboxExecResult,
  type WorldView,
} from '@monkeys-law/shared';
import { resolveCuratedRuleDefinition } from './curatedRuleSelect.js';
import type { CuratedSoloRuleContext, CuratedSoloRuleDefinition, SoloRuleStore } from './types.js';

export {
  CURATED_SOLO_ALL_RULES,
  getCuratedSoloRule,
  selectCuratedBossMutator,
  selectCuratedPvpRule,
} from './curatedRuleSelect.js';

interface LoadedCuratedModState {
  readonly modId: string;
  readonly def: CuratedSoloRuleDefinition;
  readonly hooks: readonly ModHookName[];
  roundIndex: number;
  matchSeed: number;
  rng: () => number;
  entitySeq: number;
  zoneSeq: number;
  state: SoloRuleStore;
}

function parseWorldViewSafe(worldJson: string): WorldView | null {
  try {
    const parsed: unknown = JSON.parse(worldJson);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      typeof (parsed as { tick?: unknown }).tick !== 'number'
    ) {
      return null;
    }
    return parsed as WorldView;
  } catch {
    return null;
  }
}

function parseEventSafe<H extends ModHookName>(
  eventOrJson: ModHookEventMap[H] | string | undefined,
): { readonly ok: true; readonly value: ModHookEventMap[H] | undefined } | { readonly ok: false } {
  if (eventOrJson === undefined) return { ok: true, value: undefined };
  if (typeof eventOrJson === 'string') {
    try {
      const parsed: unknown = JSON.parse(eventOrJson);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return { ok: false };
      }
      return { ok: true, value: parsed as ModHookEventMap[H] };
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, value: eventOrJson };
}

function makeErrorResult(
  code: 'INVALID_ENVELOPE' | 'RUNTIME_ERROR' | 'BATCH_TOO_LARGE',
  message: string,
): SandboxExecResult {
  return {
    ok: false,
    commands: [],
    cpuMs: 0.05,
    error: { code, message },
    timedOut: false,
    oom: false,
    batchTooLarge: code === 'BATCH_TOO_LARGE',
    storeTooLarge: false,
  };
}

/**
 * Pure-TypeScript `ModRuntimePort` executing only curated native Monkey's Law rules.
 * Strictly zero `eval`, zero `new Function`, zero QuickJS/WASM imports.
 */
export class CuratedSoloModRuntime implements ModRuntimePort {
  private readonly loaded = new Map<string, LoadedCuratedModState>();

  loadMod(modId: string, code: string): ModLoadResult {
    const def = resolveCuratedRuleDefinition(modId, code);
    if (!def) {
      return {
        ok: false,
        cpuMs: 0.05,
        error: {
          code: 'RUNTIME_ERROR',
          message: `Unknown curated solo rule for mod "${modId}".`,
        },
      };
    }

    const hooks: ModHookName[] = [];
    for (const hookName of MOD_HOOK_NAMES) {
      if (typeof def.hooks[hookName] === 'function') {
        hooks.push(hookName);
      }
    }

    this.loaded.set(modId, {
      modId,
      def,
      hooks,
      roundIndex: 1,
      matchSeed: 1337,
      rng: createModRng(1337, 1, modId),
      entitySeq: 0,
      zoneSeq: 0,
      state: {},
    });

    return { ok: true, info: { modId, hooks, initCpuMs: 0.05 } };
  }

  resetRound(roundIndex: number, matchSeed: number, modId?: string): void {
    const resetEntry = (entry: LoadedCuratedModState): void => {
      entry.roundIndex = roundIndex;
      entry.matchSeed = matchSeed;
      entry.rng = createModRng(matchSeed, roundIndex, entry.modId);
      entry.entitySeq = 0;
      entry.zoneSeq = 0;
      entry.state = {};
    };

    if (modId !== undefined) {
      const target = this.loaded.get(modId);
      if (target) resetEntry(target);
      return;
    }
    for (const entry of this.loaded.values()) {
      resetEntry(entry);
    }
  }

  hasHook(modId: string, hook: ModHookName): boolean {
    const entry = this.loaded.get(modId);
    return entry ? entry.hooks.includes(hook) : false;
  }

  dispatchHook<H extends ModHookName>(
    modId: string,
    hook: H,
    worldJson: string,
    event?: ModHookEventMap[H],
  ): SandboxExecResult {
    return this.invokeHook(modId, hook, worldJson, event);
  }

  invokeHook<H extends ModHookName>(
    modId: string,
    hook: H,
    worldJson: string,
    eventOrJson?: ModHookEventMap[H] | string,
  ): SandboxExecResult {
    const entry = this.loaded.get(modId);
    if (!entry) {
      return makeErrorResult('RUNTIME_ERROR', `Solo mod "${modId}" is not loaded.`);
    }

    const world = parseWorldViewSafe(worldJson);
    if (!world) {
      return makeErrorResult('INVALID_ENVELOPE', 'Invalid worldJson payload.');
    }

    const parsedEvent = parseEventSafe(eventOrJson);
    if (!parsedEvent.ok) {
      return makeErrorResult('INVALID_ENVELOPE', 'Invalid eventJson payload.');
    }

    const ctx: CuratedSoloRuleContext = {
      modId: entry.modId,
      roundIndex: entry.roundIndex,
      matchSeed: entry.matchSeed,
      rng: entry.rng,
      nextEntityId: (tag = 'ent') => `${entry.modId}:e:${tag}_${++entry.entitySeq}`,
      nextZoneId: (tag = 'zone') => `${entry.modId}:z:${tag}_${++entry.zoneSeq}`,
      state: entry.state,
    };

    try {
      const commands = this.runTypedHook(entry.def, hook, world, parsedEvent.value, ctx);
      if (commands.length > MAX_COMMANDS_PER_TICK_PER_MOD) {
        return makeErrorResult('BATCH_TOO_LARGE', 'Curated rule command batch exceeded limit.');
      }
      return {
        ok: true,
        commands,
        cpuMs: 0.05,
        timedOut: false,
        oom: false,
        batchTooLarge: false,
        storeTooLarge: false,
      };
    } catch (err: unknown) {
      return makeErrorResult(
        'RUNTIME_ERROR',
        err instanceof Error ? err.message : 'Curated solo rule error',
      );
    }
  }

  unloadMod(modId: string): void {
    this.loaded.delete(modId);
  }

  disposeAll(): void {
    this.loaded.clear();
  }

  private runTypedHook<H extends ModHookName>(
    def: CuratedSoloRuleDefinition,
    hook: H,
    world: WorldView,
    event: ModHookEventMap[H] | undefined,
    ctx: CuratedSoloRuleContext,
  ): ModCommand[] {
    switch (hook) {
      case 'onRoundStart':
        return def.hooks.onRoundStart ? def.hooks.onRoundStart(world, ctx) : [];
      case 'onTick':
        return def.hooks.onTick ? def.hooks.onTick(world, ctx) : [];
      case 'onPlayerCollide':
        return def.hooks.onPlayerCollide && event
          ? def.hooks.onPlayerCollide(event as ModHookEventMap['onPlayerCollide'], world, ctx)
          : [];
      case 'onPlayerDash':
        return def.hooks.onPlayerDash && event
          ? def.hooks.onPlayerDash(event as ModHookEventMap['onPlayerDash'], world, ctx)
          : [];
      case 'onPlayerAbility':
        return def.hooks.onPlayerAbility && event
          ? def.hooks.onPlayerAbility(event as ModHookEventMap['onPlayerAbility'], world, ctx)
          : [];
      case 'onPlayerOut':
        return def.hooks.onPlayerOut && event
          ? def.hooks.onPlayerOut(event as ModHookEventMap['onPlayerOut'], world, ctx)
          : [];
      case 'onEntityHit':
        return def.hooks.onEntityHit && event
          ? def.hooks.onEntityHit(event as ModHookEventMap['onEntityHit'], world, ctx)
          : [];
      case 'onPlayerHit':
        return def.hooks.onPlayerHit && event
          ? def.hooks.onPlayerHit(event as ModHookEventMap['onPlayerHit'], world, ctx)
          : [];
    }
  }
}
