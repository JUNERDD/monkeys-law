import {
  EASTER_EGG_IDS,
  MAIN_CHAPTER_IDS,
  PVE_WORLD_MAP_NODE_IDS,
  SIDE_QUEST_IDS,
} from '@monkeys-law/shared';
import type {
  EasterEggId,
  ForgedPveGear,
  HeroPveProgress,
  MainChapterId,
  PackedPveState,
  PveWorldMapNodeId,
  SideQuestId,
} from '@monkeys-law/shared';
import type { IncomingCampaignProgress, LocalCampaignProgress } from './campaignProgressStorage.js';

const WORLD_MAP_NODE_ID_SET: ReadonlySet<string> = new Set<string>(PVE_WORLD_MAP_NODE_IDS);

export function isWorldMapNodeId(value: unknown): value is PveWorldMapNodeId {
  return typeof value === 'string' && WORLD_MAP_NODE_ID_SET.has(value);
}

function isFreshDefaultHeroProgress(hero: HeroPveProgress | undefined): boolean {
  if (!hero) return true;
  return (
    hero.level <= 1 &&
    hero.xp === 0 &&
    hero.statPoints === 0 &&
    hero.unlockedWeaponIds.length <= 1 &&
    hero.unlockedCompanionIds.length === 0 &&
    hero.potions <= 1 &&
    hero.tonics === 0
  );
}

/**
 * Detects an uninitialized fresh room payload (e.g., initial `ROOM_STATE` before
 * `SYNC_CAMPAIGN_PROGRESS` is acknowledged) so saved local `partyGold` and hero stats
 * are never clobbered back to 0G / Lv.1 on room join, while legitimate shop purchases
 * or Crossroads deductions still apply cleanly.
 */
export function isUninitializedIncomingProgress(incoming: IncomingCampaignProgress): boolean {
  return (
    (incoming.partyGold ?? 0) === 0 &&
    incoming.completedChapters.length === 0 &&
    incoming.completedSideQuests.length === 0 &&
    incoming.discoveredSecrets.length === 0 &&
    (incoming.completedNodeIds?.length ?? 0) === 0 &&
    (incoming.forgedGear?.length ?? 0) === 0 &&
    isFreshDefaultHeroProgress(incoming.heroProgress)
  );
}

function mergeNodeList(
  base: readonly PveWorldMapNodeId[] | undefined,
  incoming: readonly string[] | undefined,
): { readonly value: readonly PveWorldMapNodeId[] | undefined; readonly changed: boolean } {
  if (incoming === undefined) return { value: base, changed: false };
  const set = new Set<PveWorldMapNodeId>(base ?? []);
  const before = set.size;
  for (const id of incoming) if (isWorldMapNodeId(id)) set.add(id);
  if (base !== undefined && set.size === before) return { value: base, changed: false };
  return { value: Array.from(set).slice(0, 32), changed: true };
}

function mergeHeroProgress(
  base: HeroPveProgress | undefined,
  incoming: HeroPveProgress | undefined,
  preserveBaseWhenFresh: boolean,
): { readonly value: HeroPveProgress | undefined; readonly changed: boolean } {
  if (!incoming) return { value: base, changed: false };
  if (!base) return { value: incoming, changed: true };
  if (preserveBaseWhenFresh && !isFreshDefaultHeroProgress(base)) {
    return { value: base, changed: false };
  }
  const unlockedWeaponIds = Array.from(
    new Set([...base.unlockedWeaponIds, ...incoming.unlockedWeaponIds]),
  ).slice(0, 32);
  const unlockedCompanionIds = Array.from(
    new Set([...base.unlockedCompanionIds, ...incoming.unlockedCompanionIds]),
  ).slice(0, 16);
  const next: HeroPveProgress = { ...incoming, unlockedWeaponIds, unlockedCompanionIds };
  const changed = JSON.stringify(base) !== JSON.stringify(next);
  return { value: changed ? next : base, changed };
}

export function extractIncomingFromPveState(
  pveState: PackedPveState,
  localPlayerId?: string | null,
): IncomingCampaignProgress {
  const localHero =
    localPlayerId && pveState.heroProgress ? pveState.heroProgress[localPlayerId] : undefined;
  return {
    completedChapters: pveState.completedChapters,
    completedSideQuests: pveState.completedSideQuests,
    discoveredSecrets: pveState.discoveredSecrets,
    ...(pveState.partyGold !== undefined ? { partyGold: pveState.partyGold } : {}),
    ...(pveState.unlockedNodeIds !== undefined
      ? { unlockedNodeIds: pveState.unlockedNodeIds }
      : {}),
    ...(pveState.completedNodeIds !== undefined
      ? { completedNodeIds: pveState.completedNodeIds }
      : {}),
    ...(localHero !== undefined ? { heroProgress: localHero } : {}),
    ...(pveState.forgedGear !== undefined ? { forgedGear: pveState.forgedGear } : {}),
  };
}

export function mergeCampaignProgress(
  base: LocalCampaignProgress,
  incoming: IncomingCampaignProgress,
): { readonly progress: LocalCampaignProgress; readonly changed: boolean } {
  const chapters = new Set<MainChapterId>(base.completedChapters);
  const sideQuests = new Set<SideQuestId>(base.completedSideQuests);
  const secrets = new Set<EasterEggId>(base.discoveredSecrets);
  let changed = false;

  for (const ch of incoming.completedChapters) {
    if (MAIN_CHAPTER_IDS.includes(ch) && !chapters.has(ch)) {
      chapters.add(ch);
      changed = true;
    }
  }
  for (const sq of incoming.completedSideQuests) {
    if (SIDE_QUEST_IDS.includes(sq) && !sideQuests.has(sq)) {
      sideQuests.add(sq);
      changed = true;
    }
  }
  for (const egg of incoming.discoveredSecrets) {
    if (EASTER_EGG_IDS.includes(egg) && !secrets.has(egg)) {
      secrets.add(egg);
      changed = true;
    }
  }

  const freshUninitialized = isUninitializedIncomingProgress(incoming);

  let partyGold = base.partyGold;
  if (incoming.partyGold !== undefined) {
    const nextGold = Math.min(999999, Math.max(0, Math.floor(incoming.partyGold)));
    const skipFreshZeroClobber = freshUninitialized && (partyGold ?? 0) > 0 && nextGold === 0;
    if (!skipFreshZeroClobber && (partyGold === undefined || nextGold !== partyGold)) {
      partyGold = nextGold;
      changed = true;
    }
  }

  const unlockedNodes = mergeNodeList(base.unlockedNodeIds, incoming.unlockedNodeIds);
  const completedNodes = mergeNodeList(base.completedNodeIds, incoming.completedNodeIds);
  const mergedHero = mergeHeroProgress(
    base.heroProgress,
    incoming.heroProgress,
    freshUninitialized,
  );
  if (unlockedNodes.changed || completedNodes.changed || mergedHero.changed) changed = true;

  let forgedGear = base.forgedGear;
  if (incoming.forgedGear !== undefined) {
    const map = new Map<string, ForgedPveGear>();
    for (const g of base.forgedGear ?? []) map.set(g.id, g);
    let gearChanged = forgedGear === undefined;
    for (const g of incoming.forgedGear) {
      if (!map.has(g.id)) {
        map.set(g.id, g);
        gearChanged = true;
      }
    }
    if (gearChanged) {
      forgedGear = Array.from(map.values()).slice(0, 16);
      changed = true;
    }
  }

  if (!changed) return { progress: base, changed: false };

  const hasV2Fields =
    base.schemaVersion === 2 ||
    incoming.schemaVersion === 2 ||
    partyGold !== undefined ||
    unlockedNodes.value !== undefined ||
    completedNodes.value !== undefined ||
    mergedHero.value !== undefined ||
    forgedGear !== undefined;

  return {
    progress: {
      completedChapters: Array.from(chapters),
      completedSideQuests: Array.from(sideQuests),
      discoveredSecrets: Array.from(secrets),
      ...(hasV2Fields ? { schemaVersion: 2 as const } : {}),
      ...(partyGold !== undefined ? { partyGold } : {}),
      ...(unlockedNodes.value !== undefined ? { unlockedNodeIds: unlockedNodes.value } : {}),
      ...(completedNodes.value !== undefined ? { completedNodeIds: completedNodes.value } : {}),
      ...(mergedHero.value !== undefined ? { heroProgress: mergedHero.value } : {}),
      ...(forgedGear !== undefined ? { forgedGear } : {}),
    },
    changed: true,
  };
}
