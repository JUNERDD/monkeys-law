import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  PVE_CROSSROADS_ENCOUNTERS,
  PVE_PHASE_DURATIONS,
  clamp,
  getCrossroadsEncounter,
  hash32,
  isPveMatchMode,
  normalizeCampaignMissionId,
  sanitizeText,
  type CrossroadsOutcomeDef,
  type PackedCrossroadsResolution,
  type PveWorldMapNodeId,
} from '@monkeys-law/shared';
import { createPveRuntimeState } from '../sim/pve/campaignState.js';
import {
  HERO_MAX_POCKET_CONSUMABLES,
  ensureHeroProgress,
  syncHeroCombatStats,
} from '../sim/pve/rpgStats.js';
import { isPveSquadHero } from '../sim/world.js';
import { getSquadMeta } from './rosterQueries.js';
import type { PveAsyncEpochState } from './pveRuntimeHooks.js';
import type { PveTransitionContext } from './pveTransitions.js';
import {
  buildChronicleSummary,
  clipTextWithEllipsis,
  isValidWorldMapNodeId,
  recomputeUnlockedMapNodes,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';
import type { CompiledRuleInput, CrossroadsResolutionInput, PveActionResult } from './types.js';

export const CROSSROADS_FORGING_FALLBACK_TICKS = 420; // 14s @ 30Hz (> 12s two-stage compile budget)

export function enterPveCrossroadsAction(
  ctx: PveTransitionContext,
  epochs: PveAsyncEpochState,
  store: PersistentWorldMapStore,
  nodeId: PveWorldMapNodeId,
): void {
  const world = ctx.world;
  const from = world.phase;
  ctx.clearPveAsyncEpochs();

  if (!world.pve) {
    const missionId = normalizeCampaignMissionId(
      ctx.getConfig().campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
    );
    world.pve = createPveRuntimeState(missionId, ctx.getPersistentProgress());
  }
  const pve = world.pve;
  const idx = hash32(world.matchSeed, nodeId, world.matchTick) % PVE_CROSSROADS_ENCOUNTERS.length;
  const encounter = PVE_CROSSROADS_ENCOUNTERS[idx] ?? PVE_CROSSROADS_ENCOUNTERS[0]!;

  pve.currentNodeId = nodeId;
  store.currentNodeId = nodeId;
  pve.crossroadsForgingTicks = 0;
  pve.crossroads = {
    nodeId,
    encounterId: encounter.id,
    npcName: encounter.npcName,
    npcNameZh: encounter.npcNameZh,
    npcEmoji: encounter.npcEmoji,
    prompt: encounter.prompt,
    promptZh: encounter.promptZh,
    wishHint: encounter.wishHint,
    wishHintZh: encounter.wishHintZh,
    choices: encounter.choices.map((c) => ({
      id: c.id,
      label: c.label,
      labelZh: c.labelZh,
      description: c.description,
      descriptionZh: c.descriptionZh,
    })),
    status: 'choosing',
  };
  epochs.crossroadsEpoch = null;

  world.phase = 'PVE_CROSSROADS';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.PVE_CROSSROADS;
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'PVE_CROSSROADS',
    round: world.round,
  });
  ctx.markRoomStateDirty();
}

export function submitCrossroadsBargainAction(
  ctx: PveTransitionContext,
  epochs: PveAsyncEpochState,
  playerId: string,
  bargain: { readonly choiceId?: string; readonly customWishText?: string },
): PveActionResult {
  const world = ctx.world;
  const pve = world.pve;
  if (!pve || !isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (world.phase !== 'PVE_CROSSROADS' || !pve.crossroads) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!ctx.roster.isAuthorizedPveActor(playerId)) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (pve.crossroads.status === 'forging') {
    return { ok: false, reason: 'ALREADY_FORGING' };
  }
  if (pve.crossroads.status !== 'choosing') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }

  const trimmedWish = bargain.customWishText ? sanitizeText(bargain.customWishText, 160) : '';
  const hasChoice =
    bargain.choiceId !== undefined && pve.crossroads.choices.some((c) => c.id === bargain.choiceId);
  if (!hasChoice && trimmedWish.length === 0) {
    return { ok: false, reason: 'INVALID_BARGAIN' };
  }

  const epoch = `${world.matchId}:crossroads:${pve.crossroads.nodeId}:${world.matchTick}`;
  epochs.crossroadsEpoch = epoch;
  pve.crossroadsForgingTicks = 0;
  pve.crossroads = {
    ...pve.crossroads,
    status: 'forging',
    selectedChoiceId: hasChoice ? bargain.choiceId! : null,
    customWishText: trimmedWish.length > 0 ? trimmedWish : null,
  };

  const { squadNames, squadFighters } = getSquadMeta(world);
  const chronicleSummary = buildChronicleSummary(pve.chronicleEvents);
  ctx.pendingSideEffects.push({
    type: 'PVE_CROSSROADS_BARGAIN_REQUESTED',
    nodeId: pve.crossroads.nodeId,
    encounterId: pve.crossroads.encounterId,
    ...(hasChoice ? { choiceId: bargain.choiceId! } : {}),
    ...(trimmedWish.length > 0 ? { customWishText: trimmedWish } : {}),
    difficulty: world.difficulty,
    partyGold: pve.partyGold,
    squadNames,
    squadFighters,
    ...(chronicleSummary !== undefined ? { chronicleSummary } : {}),
    epoch,
  });
  ctx.markRoomStateDirty();
  return { ok: true };
}

function applyResolutionPayload(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  resolution: PackedCrossroadsResolution,
  consumableDeltas?: { readonly potionsDelta?: number; readonly tonicsDelta?: number },
): void {
  const world = ctx.world;
  const pve = world.pve;
  if (!pve || !pve.crossroads) return;

  pve.partyGold = clamp(pve.partyGold + Math.trunc(resolution.goldDelta), 0, 999999);
  if (resolution.waveTwist && resolution.waveTwist !== 'none') {
    pve.pendingWaveTwist = resolution.waveTwist;
  }

  if (resolution.forgedGear) {
    const gear = { ...resolution.forgedGear };
    if (!pve.forgedGear.some((g) => g.id === gear.id) && pve.forgedGear.length < 24) {
      pve.forgedGear.push(gear);
    }
    for (const hero of world.players) {
      if (!isPveSquadHero(hero)) continue;
      const prog = ensureHeroProgress(pve, hero.id);
      if (gear.slot === 'weapon') {
        if (!prog.unlockedWeaponIds.includes(gear.id) && prog.unlockedWeaponIds.length < 32) {
          prog.unlockedWeaponIds.push(gear.id);
        }
        prog.equippedWeaponId = gear.id;
      } else {
        if (!prog.unlockedCompanionIds.includes(gear.id) && prog.unlockedCompanionIds.length < 16) {
          prog.unlockedCompanionIds.push(gear.id);
        }
        prog.equippedCompanionId = gear.id;
      }
      syncHeroCombatStats(world, hero);
    }
  }

  if (consumableDeltas) {
    for (const hero of world.players) {
      if (!isPveSquadHero(hero)) continue;
      const prog = ensureHeroProgress(pve, hero.id);
      if (consumableDeltas.potionsDelta) {
        prog.potions = clamp(
          prog.potions + consumableDeltas.potionsDelta,
          0,
          HERO_MAX_POCKET_CONSUMABLES,
        );
      }
      if (consumableDeltas.tonicsDelta) {
        prog.tonics = clamp(
          prog.tonics + consumableDeltas.tonicsDelta,
          0,
          HERO_MAX_POCKET_CONSUMABLES,
        );
      }
      syncHeroCombatStats(world, hero);
    }
  }

  if (
    isValidWorldMapNodeId(pve.crossroads.nodeId) &&
    !pve.completedNodeIds.includes(pve.crossroads.nodeId)
  ) {
    pve.completedNodeIds.push(pve.crossroads.nodeId);
  }
  const graph = recomputeUnlockedMapNodes(
    pve.completedNodeIds,
    pve.completedChapters,
    pve.completedSideQuests,
    pve.unlockedNodeIds,
  );
  pve.completedNodeIds = graph.completedNodeIds;
  pve.unlockedNodeIds = graph.unlockedNodeIds;
  pve.chronicleEvents.push(`Crossroads: ${clipTextWithEllipsis(resolution.summary, 72)}`);
  if (pve.chronicleEvents.length > 8) {
    pve.chronicleEvents.splice(0, pve.chronicleEvents.length - 8);
  }
  pve.crossroads = {
    ...pve.crossroads,
    status: 'resolved',
    resolution,
  };
  pve.crossroadsForgingTicks = 0;
  world.phaseTimeLeftSec = Math.max(world.phaseTimeLeftSec, 20);
  store.partyGold = pve.partyGold;
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'card_legendary' });
  ctx.markRoomStateDirty();
}

export function applyCrossroadsResolutionAction(
  ctx: PveTransitionContext,
  epochs: PveAsyncEpochState,
  store: PersistentWorldMapStore,
  epoch: string,
  input: CrossroadsResolutionInput,
  setPendingMutator: (mutator: CompiledRuleInput | null) => void,
): boolean {
  const world = ctx.world;
  const pve = world.pve;
  if (
    !pve ||
    world.phase !== 'PVE_CROSSROADS' ||
    !pve.crossroads ||
    pve.crossroads.status !== 'forging' ||
    epochs.crossroadsEpoch === null ||
    epoch !== epochs.crossroadsEpoch
  ) {
    return false;
  }
  epochs.crossroadsEpoch = null;
  if (input.compiledMutator) {
    setPendingMutator(input.compiledMutator);
  }
  const hasConsumables = input.potionsDelta !== undefined || input.tonicsDelta !== undefined;
  applyResolutionPayload(ctx, store, input.resolution, hasConsumables ? input : undefined);
  return true;
}

function buildFallbackOutcomeForCrossroads(
  encounterId: Parameters<typeof getCrossroadsEncounter>[0],
  selectedChoiceId?: string | null,
): CrossroadsOutcomeDef {
  const enc = getCrossroadsEncounter(encounterId);
  if (selectedChoiceId) {
    const match = enc.choices.find((c) => c.id === selectedChoiceId);
    if (match) return match.fallbackOutcome;
  }
  return enc.defaultCustomFallbackOutcome;
}

function applyCrossroadsFallbackOutcome(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  fb: CrossroadsOutcomeDef,
): void {
  applyResolutionPayload(
    ctx,
    store,
    {
      summary: fb.summary,
      summaryZh: fb.summaryZh,
      goldDelta: fb.goldDelta,
      ...(fb.waveTwist !== 'none' ? { waveTwist: fb.waveTwist } : {}),
      ...(fb.forgedGear ? { forgedGear: fb.forgedGear } : {}),
      source: 'fallback',
    },
    {
      ...(fb.potionsDelta !== undefined ? { potionsDelta: fb.potionsDelta } : {}),
      ...(fb.tonicsDelta !== undefined ? { tonicsDelta: fb.tonicsDelta } : {}),
    },
  );
}

export function stepPveCrossroadsTickAction(
  ctx: PveTransitionContext,
  epochs: PveAsyncEpochState,
  store: PersistentWorldMapStore,
): void {
  const world = ctx.world;
  const pve = world.pve;
  if (!pve || world.phase !== 'PVE_CROSSROADS' || !pve.crossroads) {
    return;
  }
  if (pve.crossroads.status === 'forging') {
    pve.crossroadsForgingTicks += 1;
    if (pve.crossroadsForgingTicks >= CROSSROADS_FORGING_FALLBACK_TICKS) {
      epochs.crossroadsEpoch = null;
      const fb = buildFallbackOutcomeForCrossroads(
        pve.crossroads.encounterId,
        pve.crossroads.selectedChoiceId,
      );
      applyCrossroadsFallbackOutcome(ctx, store, fb);
    }
    return;
  }

  if (world.phaseTimeLeftSec <= 0) {
    if (pve.crossroads.status === 'choosing') {
      const enc = getCrossroadsEncounter(pve.crossroads.encounterId);
      applyCrossroadsFallbackOutcome(ctx, store, enc.choices[0].fallbackOutcome);
    } else {
      world.phase = 'WORLD_MAP';
      world.phaseTimeLeftSec = 0;
      pve.crossroads = null;
      ctx.pendingSideEffects.push({
        type: 'PHASE_CHANGED',
        from: 'PVE_CROSSROADS',
        to: 'WORLD_MAP',
        round: world.round,
      });
      ctx.markRoomStateDirty();
    }
  }
}
