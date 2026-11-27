import { createModRng } from '@monkeys-law/shared';
import type {
  ModCommand,
  ModHookEventMap,
  ModHookName,
  ModLoadResult,
  ModRuntimePort,
  SandboxExecResult,
  WorldView,
} from '@monkeys-law/shared';

export interface MockModHandlerContext {
  readonly modId: string;
  readonly rng: () => number;
  readonly store: Record<string, unknown>;
  readonly commands: ModCommand[];
  readonly emit: (cmd: ModCommand) => void;
  nextEntityId: () => string;
  nextZoneId: () => string;
}

export type MockModHookFn<H extends ModHookName = ModHookName> = (
  world: WorldView,
  ctx: MockModHandlerContext,
  event: ModHookEventMap[H],
) => void | Partial<Omit<SandboxExecResult, 'commands'>>;

export type MockModDefinition = {
  [H in ModHookName]?: MockModHookFn<H>;
};

export interface MockModRuntime extends ModRuntimePort {
  readonly loadedModIds: Set<string>;
  readonly unloadedModIds: string[];
  readonly resetRoundCalls: Array<{ roundIndex: number; matchSeed: number; modId?: string }>;
  readonly commandLog: Array<{
    tick: number;
    modId: string;
    hook: ModHookName;
    commands: ModCommand[];
  }>;
}

/**
 * Deterministic in-process mock `ModRuntimePort` with zero QuickJS dependency.
 */
export function createMockModRuntime(
  definitions: Readonly<Record<string, MockModDefinition>>,
  options?: { readonly defaultCpuMs?: number },
): MockModRuntime {
  const defaultCpuMs = options?.defaultCpuMs ?? 0.25;
  const loadedModIds = new Set<string>();
  const unloadedModIds: string[] = [];
  const resetRoundCalls: Array<{ roundIndex: number; matchSeed: number; modId?: string }> = [];
  const commandLog: Array<{
    tick: number;
    modId: string;
    hook: ModHookName;
    commands: ModCommand[];
  }> = [];

  const modStates = new Map<
    string,
    {
      def: MockModDefinition;
      rng: () => number;
      store: Record<string, unknown>;
      entitySeq: number;
      zoneSeq: number;
    }
  >();

  return {
    loadedModIds,
    unloadedModIds,
    resetRoundCalls,
    commandLog,

    loadMod(modId: string, code: string): ModLoadResult {
      const def = definitions[modId] ?? definitions[code];
      if (!def) {
        return {
          ok: false,
          cpuMs: 0.1,
          error: { code: 'RUNTIME_ERROR', message: `Unknown mock mod: ${modId}` },
        };
      }
      loadedModIds.add(modId);
      modStates.set(modId, {
        def,
        rng: createModRng(0, 0, modId),
        store: {},
        entitySeq: 0,
        zoneSeq: 0,
      });
      const hooks = (Object.keys(def) as ModHookName[]).filter((k) => def[k] !== undefined);
      return {
        ok: true,
        info: {
          modId,
          hooks,
          initCpuMs: 0.1,
        },
      };
    },

    resetRound(roundIndex: number, matchSeed: number, modId?: string): void {
      resetRoundCalls.push({
        roundIndex,
        matchSeed,
        ...(modId !== undefined ? { modId } : {}),
      });
      if (modId !== undefined) {
        const state = modStates.get(modId);
        if (state) {
          state.rng = createModRng(matchSeed, roundIndex, modId);
          state.store = {};
          state.entitySeq = 0;
          state.zoneSeq = 0;
        }
        return;
      }
      for (const [id, state] of modStates) {
        state.rng = createModRng(matchSeed, roundIndex, id);
        state.store = {};
        state.entitySeq = 0;
        state.zoneSeq = 0;
      }
    },

    hasHook(modId: string, hook: ModHookName): boolean {
      const state = modStates.get(modId);
      return state !== undefined && state.def[hook] !== undefined;
    },

    dispatchHook<H extends ModHookName>(
      modId: string,
      hook: H,
      worldJson: string,
      event?: ModHookEventMap[H],
    ): SandboxExecResult {
      const state = modStates.get(modId);
      const hookFn = state?.def[hook] as MockModHookFn<H> | undefined;
      if (!state || !hookFn) {
        return {
          ok: true,
          commands: [],
          cpuMs: 0,
          timedOut: false,
          oom: false,
          batchTooLarge: false,
          storeTooLarge: false,
        };
      }

      const world = JSON.parse(worldJson) as WorldView;
      const commands: ModCommand[] = [];
      const ctx: MockModHandlerContext = {
        modId,
        rng: state.rng,
        store: state.store,
        commands,
        emit: (cmd) => {
          commands.push(cmd);
        },
        nextEntityId: () => `${modId}:e:${++state.entitySeq}`,
        nextZoneId: () => `${modId}:z:${++state.zoneSeq}`,
      };

      try {
        const override = hookFn(world, ctx, event as ModHookEventMap[H]);
        if (commands.length > 0) {
          commandLog.push({
            tick: world.matchTick,
            modId,
            hook,
            commands: [...commands],
          });
        }
        return {
          ok: override?.ok ?? true,
          commands,
          cpuMs: override?.cpuMs ?? defaultCpuMs,
          ...(override?.error ? { error: override.error } : {}),
          timedOut: override?.timedOut ?? false,
          oom: override?.oom ?? false,
          batchTooLarge: override?.batchTooLarge ?? false,
          storeTooLarge: override?.storeTooLarge ?? false,
        };
      } catch (err: unknown) {
        return {
          ok: false,
          commands: [],
          cpuMs: defaultCpuMs,
          error: {
            code: 'RUNTIME_ERROR',
            message: err instanceof Error ? err.message : String(err),
          },
          timedOut: false,
          oom: false,
          batchTooLarge: false,
          storeTooLarge: false,
        };
      }
    },

    unloadMod(modId: string): void {
      loadedModIds.delete(modId);
      modStates.delete(modId);
      unloadedModIds.push(modId);
    },

    disposeAll(): void {
      loadedModIds.clear();
      modStates.clear();
    },
  };
}
