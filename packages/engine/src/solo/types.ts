import type {
  EnemyArchetypeId,
  EntityHitEvent,
  ModCategory,
  ModCommand,
  PlayerAbilityEvent,
  PlayerCollideEvent,
  PlayerDashEvent,
  PlayerHitEvent,
  PlayerOutEvent,
  RuleCardMeta,
  WorldView,
} from '@monkeys-law/shared';
import type { CompiledRuleInput } from '../state/types.js';

export type SoloRuleStoreValue = number | string | boolean | undefined;
export type SoloRuleStore = Record<string, SoloRuleStoreValue>;

export interface CuratedSoloRuleContext {
  readonly modId: string;
  readonly roundIndex: number;
  readonly matchSeed: number;
  readonly rng: () => number;
  readonly nextEntityId: (tag?: string) => string;
  readonly nextZoneId: (tag?: string) => string;
  readonly state: SoloRuleStore;
}

export interface CuratedSoloRuleHooks {
  readonly onRoundStart?: (world: WorldView, ctx: CuratedSoloRuleContext) => ModCommand[];
  readonly onTick?: (world: WorldView, ctx: CuratedSoloRuleContext) => ModCommand[];
  readonly onPlayerCollide?: (
    ev: PlayerCollideEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
  readonly onPlayerDash?: (
    ev: PlayerDashEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
  readonly onPlayerAbility?: (
    ev: PlayerAbilityEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
  readonly onPlayerOut?: (
    ev: PlayerOutEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
  readonly onEntityHit?: (
    ev: EntityHitEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
  readonly onPlayerHit?: (
    ev: PlayerHitEvent,
    world: WorldView,
    ctx: CuratedSoloRuleContext,
  ) => ModCommand[];
}

export interface CuratedSoloRuleDefinition {
  readonly id: string;
  readonly kind: 'pvp' | 'pve_boss';
  readonly title: string;
  readonly titleZh: string;
  readonly monkeyPawNote: string;
  readonly monkeyPawNoteZh: string;
  readonly category: ModCategory;
  readonly iconEmoji: string;
  readonly fairnessMode: 'symmetric';
  readonly keywords: readonly string[];
  readonly bossAffinities?: readonly EnemyArchetypeId[];
  readonly hooks: CuratedSoloRuleHooks;
}

const NATIVE_SOLO_RULE_RE = /\/\*\s*native_solo_rule:([a-z0-9_]+)\s*\*\//i;

export function formatNativeSoloRuleCode(ruleId: string): string {
  return `/* native_solo_rule:${ruleId} */`;
}

export function parseNativeSoloRuleId(code: string): string | null {
  const match = NATIVE_SOLO_RULE_RE.exec(code);
  return match && match[1] ? match[1] : null;
}

export interface ToCompiledSoloRuleOptions {
  readonly ruleId?: string;
  readonly authorId?: string;
  readonly authorName?: string;
  readonly wishText?: string;
}

export function toCompiledSoloRule(
  def: CuratedSoloRuleDefinition,
  options: ToCompiledSoloRuleOptions = {},
): CompiledRuleInput {
  const meta: RuleCardMeta = {
    id: options.ruleId ?? def.id,
    title: def.title,
    titleZh: def.titleZh,
    monkeyPawNote: def.monkeyPawNote,
    monkeyPawNoteZh: def.monkeyPawNoteZh,
    category: def.category,
    iconEmoji: def.iconEmoji,
    fairnessMode: def.fairnessMode,
    origin: 'fallback',
    ...(options.authorId !== undefined ? { authorId: options.authorId } : {}),
    ...(options.authorName !== undefined ? { authorName: options.authorName } : {}),
    ...(options.wishText !== undefined ? { wishText: options.wishText } : {}),
  };
  return {
    meta,
    code: formatNativeSoloRuleCode(def.id),
  };
}
