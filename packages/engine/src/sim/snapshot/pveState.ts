import {
  DEFAULT_PVE_WEAPON_ID,
  SNAPSHOT_QUANT_SCALE,
  clamp,
  getCampaignMission,
  getPveScrollStage,
  normalizeCampaignMissionId,
  quantize,
} from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  CampaignMissionId,
  CampaignRelicId,
  ConservedEpochState,
  EasterEggId,
  ForgedPveGear,
  HeroPveProgress,
  MainChapterId,
  PackedPveBountyProgress,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveScrollBounds,
  PveTownBuffId,
  PveTownId,
  SideQuestId,
} from '@monkeys-law/shared';
import { isTrueEndingEligible } from '../pve.js';
import { packPveDmSummary } from '../pve/dmState.js';
import type { WorldState } from '../world.js';

export interface LobbyPveStateFallback {
  readonly missionId: CampaignMissionId;
  readonly activeRelicIds: readonly CampaignRelicId[];
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly campaignElapsedSec?: number;
  readonly currentNodeId?: string;
  readonly unlockedNodeIds?: readonly string[];
  readonly completedNodeIds?: readonly string[];
  readonly partyGold?: number;
  readonly heroProgress?: Readonly<Record<string, HeroPveProgress>>;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly currentTownId?: PveTownId | null;
  readonly talkedNpcIds?: readonly AllTownNpcId[];
  readonly activeTownBuff?: PveTownBuffId | null;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
}

export interface BuildPackedPveStateOptions {
  readonly includeMapGraph?: boolean;
}

function packScrollBounds(sb: PveScrollBounds): PveScrollBounds {
  const minX = quantize(sb.minX, SNAPSHOT_QUANT_SCALE);
  const maxX = Math.max(minX + 1, quantize(sb.maxX, SNAPSHOT_QUANT_SCALE));
  return {
    minX,
    maxX,
    locked: sb.locked,
    goArrow: sb.goArrow,
    zoneIndex: Math.max(0, Math.trunc(sb.zoneIndex)),
    totalZones: Math.max(1, Math.trunc(sb.totalZones)),
  };
}

function packHeroProgressMap(
  source: Readonly<Record<string, HeroPveProgress>>,
): Record<string, HeroPveProgress> {
  const out: Record<string, HeroPveProgress> = {};
  for (const [id, prog] of Object.entries(source)) {
    if (!id || id.length > 64) continue;
    out[id] = {
      level: clamp(Math.trunc(prog.level), 1, 99),
      xp: Math.max(0, Math.trunc(prog.xp)),
      xpToNext: Math.max(1, Math.trunc(prog.xpToNext)),
      statPoints: clamp(Math.trunc(prog.statPoints), 0, 200),
      stats: {
        str: clamp(Math.trunc(prog.stats.str), 0, 50),
        def: clamp(Math.trunc(prog.stats.def), 0, 50),
        mag: clamp(Math.trunc(prog.stats.mag), 0, 50),
        agi: clamp(Math.trunc(prog.stats.agi), 0, 50),
      },
      equippedWeaponId: prog.equippedWeaponId.slice(0, 64) || DEFAULT_PVE_WEAPON_ID,
      equippedCompanionId: prog.equippedCompanionId ? prog.equippedCompanionId.slice(0, 64) : null,
      unlockedWeaponIds: prog.unlockedWeaponIds.slice(0, 32),
      unlockedCompanionIds: prog.unlockedCompanionIds.slice(0, 16),
      potions: clamp(Math.trunc(prog.potions), 0, 9),
      tonics: clamp(Math.trunc(prog.tonics), 0, 9),
    };
  }
  return out;
}

function packActiveBounties(
  bounties: readonly PackedPveBountyProgress[],
): PackedPveBountyProgress[] {
  return bounties.slice(0, 4).map((b) => ({
    bountyId: b.bountyId,
    progress: Math.max(0, Math.trunc(b.progress)),
    completed: Boolean(b.completed),
  }));
}

/**
 * Serializes active PvE campaign/side-quest state into a strictly valid `PackedPveState`
 * attached to both `ServerSnapshot` and `RoomStatePayload`.
 *
 * Prunes large static/modal payloads (`dialogueLines`, `crossroads`, `relicChoices`,
 * World Map node arrays, `heroProgress`, `forgedGear`, and town NPC/bounty/curio lists)
 * during `ROUND_ACTIVE`/`ROUND_INTRO` unless `options.includeMapGraph` is requested.
 */
export function buildPackedPveState(
  world: WorldState,
  lobbyFallback?: LobbyPveStateFallback,
  options?: BuildPackedPveStateOptions,
): PackedPveState | undefined {
  const pve = world.pve;
  if (!pve) {
    if (!lobbyFallback) {
      return undefined;
    }
    const mission = getCampaignMission(normalizeCampaignMissionId(lobbyFallback.missionId));
    const completedChapters = lobbyFallback.completedChapters.slice(0, 24);
    const completedSideQuests = lobbyFallback.completedSideQuests.slice(0, 12);
    const discoveredSecrets = lobbyFallback.discoveredSecrets.slice(0, 18);
    const hasHeroProg =
      lobbyFallback.heroProgress && Object.keys(lobbyFallback.heroProgress).length > 0;
    const scrollSpec = getPveScrollStage(mission.id);
    const isBelt = scrollSpec !== undefined;
    const totalWavesRaw = scrollSpec ? scrollSpec.zones.length : mission.waves.length;
    return {
      missionId: mission.id,
      isSideQuest: mission.isSideQuest,
      chapterNumber: clamp(Math.trunc(mission.chapterNumber), 0, 24),
      chapterTitle: mission.title.slice(0, 64) || 'Chapter',
      chapterTitleZh: mission.titleZh.slice(0, 64) || '章节',
      difficulty: world.difficulty,
      waveIndex: 0,
      totalWaves: clamp(Math.trunc(totalWavesRaw), 1, 12),
      enemiesRemaining: 0,
      enemiesDefeatedTotal: 0,
      activeRelicIds: lobbyFallback.activeRelicIds.slice(0, 16),
      completedChapters,
      completedSideQuests,
      discoveredSecrets,
      trueEndingUnlocked: isTrueEndingEligible(completedSideQuests, discoveredSecrets),
      campaignElapsedSec: Math.max(
        0,
        quantize(lobbyFallback.campaignElapsedSec ?? 0, SNAPSHOT_QUANT_SCALE),
      ),
      stageStyle: isBelt ? 'belt_scroll' : 'arena',
      ...(lobbyFallback.currentNodeId ? { currentNodeId: lobbyFallback.currentNodeId } : {}),
      ...(lobbyFallback.unlockedNodeIds
        ? { unlockedNodeIds: lobbyFallback.unlockedNodeIds.slice(0, 64) }
        : {}),
      ...(lobbyFallback.completedNodeIds
        ? { completedNodeIds: lobbyFallback.completedNodeIds.slice(0, 64) }
        : {}),
      ...(lobbyFallback.partyGold !== undefined
        ? { partyGold: Math.max(0, Math.trunc(lobbyFallback.partyGold)) }
        : {}),
      ...(hasHeroProg ? { heroProgress: packHeroProgressMap(lobbyFallback.heroProgress!) } : {}),
      ...(lobbyFallback.forgedGear && lobbyFallback.forgedGear.length > 0
        ? { forgedGear: lobbyFallback.forgedGear.slice(0, 24) }
        : {}),
      ...(lobbyFallback.currentTownId ? { currentTownId: lobbyFallback.currentTownId } : {}),
      ...(lobbyFallback.talkedNpcIds && lobbyFallback.talkedNpcIds.length > 0
        ? { talkedNpcIds: lobbyFallback.talkedNpcIds.slice(0, 24) }
        : {}),
      ...(lobbyFallback.activeTownBuff ? { activeTownBuff: lobbyFallback.activeTownBuff } : {}),
      ...(lobbyFallback.activeBounties && lobbyFallback.activeBounties.length > 0
        ? { activeBounties: packActiveBounties(lobbyFallback.activeBounties) }
        : {}),
      ...(lobbyFallback.completedBountyIds && lobbyFallback.completedBountyIds.length > 0
        ? { completedBountyIds: lobbyFallback.completedBountyIds.slice(0, 24) }
        : {}),
      ...(lobbyFallback.purchasedCurioIds && lobbyFallback.purchasedCurioIds.length > 0
        ? { purchasedCurioIds: lobbyFallback.purchasedCurioIds.slice(0, 16) }
        : {}),
      ...(lobbyFallback.epochState ? { epochState: lobbyFallback.epochState } : {}),
    };
  }

  let activeEnemies = pve.pendingSpawns.length;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && p.team === 'enemies' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING')) {
      activeEnemies += 1;
    }
  }

  const objective =
    pve.waveIndex > 0
      ? {
          kind: pve.waveKind,
          label: pve.waveObjectiveLabel.slice(0, 96) || 'Objective',
          labelZh: pve.waveObjectiveLabelZh.slice(0, 96) || '目标',
          progress: Math.max(0, quantize(pve.waveObjectiveProgress, SNAPSHOT_QUANT_SCALE)),
          target: Math.max(1, quantize(pve.waveObjectiveTarget, SNAPSHOT_QUANT_SCALE)),
          ...(pve.waveTimeLeftSec !== null
            ? { timeLeftSec: Math.max(0, quantize(pve.waveTimeLeftSec, SNAPSHOT_QUANT_SCALE)) }
            : {}),
          ...(pve.waveFocusX !== undefined
            ? { focusX: quantize(pve.waveFocusX, SNAPSHOT_QUANT_SCALE) }
            : {}),
          ...(pve.waveFocusY !== undefined
            ? { focusY: quantize(pve.waveFocusY, SNAPSHOT_QUANT_SCALE) }
            : {}),
          ...(pve.waveFocusZ !== null
            ? { focusZ: quantize(pve.waveFocusZ, SNAPSHOT_QUANT_SCALE) }
            : {}),
          ...(pve.waveRoadAction !== null ? { roadAction: pve.waveRoadAction } : {}),
        }
      : undefined;

  const sideObjective = pve.sideObjective
    ? {
        id: pve.sideObjective.id.slice(0, 48),
        title: pve.sideObjective.title.slice(0, 64),
        titleZh: pve.sideObjective.titleZh.slice(0, 64),
        progress: Math.max(0, quantize(pve.sideObjective.progress, SNAPSHOT_QUANT_SCALE)),
        target: Math.max(1, quantize(pve.sideObjective.target, SNAPSHOT_QUANT_SCALE)),
        status: pve.sideObjective.status,
      }
    : undefined;

  const includeDialogue = world.phase === 'STORY_BRIEFING' && pve.dialogueLines.length > 0;
  const includeRelicModal =
    world.phase === 'CHAPTER_COMPLETE' &&
    (pve.relicChoices.length > 0 || pve.relicPickedId !== null);
  const includeCrossroads = world.phase === 'PVE_CROSSROADS' && pve.crossroads !== null;
  const isHotCombatTick =
    !options?.includeMapGraph && (world.phase === 'ROUND_ACTIVE' || world.phase === 'ROUND_INTRO');
  const dmSummary = packPveDmSummary(pve.dmState);

  return {
    missionId: pve.missionId,
    isSideQuest: pve.isSideQuest,
    chapterNumber: clamp(Math.trunc(pve.chapterNumber), 0, 24),
    chapterTitle: pve.chapterTitle.slice(0, 64) || 'Chapter',
    chapterTitleZh: pve.chapterTitleZh.slice(0, 64) || '章节',
    difficulty: world.difficulty,
    waveIndex: clamp(Math.trunc(pve.waveIndex), 0, 12),
    totalWaves: clamp(Math.trunc(pve.totalWaves), 1, 12),
    enemiesRemaining: Math.max(0, Math.trunc(activeEnemies)),
    enemiesDefeatedTotal: Math.max(0, Math.trunc(pve.enemiesDefeatedTotal)),
    ...(objective !== undefined ? { objective } : {}),
    ...(sideObjective !== undefined ? { sideObjective } : {}),
    ...(includeDialogue
      ? {
          dialogueLines: pve.dialogueLines.slice(0, 10),
          dialogueIndex: clamp(
            Math.trunc(pve.dialogueIndex),
            0,
            Math.max(0, pve.dialogueLines.length - 1),
          ),
          storySource: pve.storySource,
        }
      : {}),
    activeRelicIds: pve.activeRelicIds.slice(0, 16),
    ...(includeRelicModal && pve.relicChoices.length > 0
      ? { relicChoices: pve.relicChoices.slice(0, 3) }
      : {}),
    ...(includeRelicModal ? { relicPickedId: pve.relicPickedId } : {}),
    completedChapters: pve.completedChapters.slice(0, 24),
    completedSideQuests: pve.completedSideQuests.slice(0, 12),
    ...(pve.unlockedSideQuestId !== null ? { unlockedSideQuestId: pve.unlockedSideQuestId } : {}),
    discoveredSecrets: pve.discoveredSecrets.slice(0, 18),
    trueEndingUnlocked: pve.trueEndingUnlocked,
    campaignElapsedSec: Math.max(0, quantize(pve.campaignElapsedSec, SNAPSHOT_QUANT_SCALE)),
    ...(pve.nextMissionId !== null ? { nextMissionId: pve.nextMissionId } : {}),
    ...(pve.oracleProphecy !== null ? { oracleProphecy: pve.oracleProphecy } : {}),
    stageStyle: pve.stageStyle,
    ...(pve.scrollBounds !== null ? { scrollBounds: packScrollBounds(pve.scrollBounds) } : {}),
    partyGold: Math.max(0, Math.trunc(pve.partyGold)),
    ...(pve.activeTownBuff !== null ? { activeTownBuff: pve.activeTownBuff } : {}),
    ...(pve.activeBounties.length > 0
      ? { activeBounties: packActiveBounties(pve.activeBounties) }
      : {}),
    ...(!isHotCombatTick
      ? {
          currentNodeId: pve.currentNodeId,
          unlockedNodeIds: pve.unlockedNodeIds.slice(0, 64),
          completedNodeIds: pve.completedNodeIds.slice(0, 64),
          ...(Object.keys(pve.heroProgress).length > 0
            ? { heroProgress: packHeroProgressMap(pve.heroProgress) }
            : {}),
          ...(pve.forgedGear.length > 0 ? { forgedGear: pve.forgedGear.slice(0, 24) } : {}),
          ...(pve.currentTownId !== null ? { currentTownId: pve.currentTownId } : {}),
          ...(pve.talkedNpcIds.length > 0 ? { talkedNpcIds: pve.talkedNpcIds.slice(0, 24) } : {}),
          ...(pve.completedBountyIds.length > 0
            ? { completedBountyIds: pve.completedBountyIds.slice(0, 24) }
            : {}),
          ...(pve.purchasedCurioIds.length > 0
            ? { purchasedCurioIds: pve.purchasedCurioIds.slice(0, 16) }
            : {}),
        }
      : {}),
    ...(includeCrossroads && pve.crossroads ? { crossroads: pve.crossroads } : {}),
    epochState: pve.epochState,
    ...(pve.activeCutscene
      ? {
          activeCutscene: {
            scriptId: pve.activeCutscene.scriptId,
            elapsedTicks: clamp(Math.trunc(pve.activeCutscene.elapsedTicks), 0, 1800),
            skippable: pve.activeCutscene.skippable,
            mode: pve.activeCutscene.mode,
          },
        }
      : {}),
    ...(dmSummary !== undefined ? { dmState: dmSummary } : {}),
  };
}
