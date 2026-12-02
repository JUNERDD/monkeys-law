import type {
  BossBanterTone,
  BossBanterTrigger,
  BossMutatorTelemetry,
} from '@monkeys-law/compiler';
import type {
  CampaignProgressSyncInput,
  CompiledRuleInput,
  ExecutePveDmActionResult,
  MatchMachine,
  MatchSideEffect,
} from '@monkeys-law/engine';
import type {
  AllTownNpcId,
  CampaignMissionId,
  ConservedEpochState,
  CrossroadsEncounterId,
  DifficultyLevel,
  EnemyArchetypeId,
  FighterId,
  ForgedPveGear,
  HeroPveProgress,
  PackedAgentPveContext,
  PackedCrossroadsResolution,
  PackedPveBountyProgress,
  ParticipantRole,
  PveBountyId,
  PveCurioOfferId,
  PveDmAction,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Typed Structural Bridge for Belt-Scroll PvE MatchMachine Extensions
// (Zero `any`; compiles cleanly against pre-merge `@monkeys-law/engine` AND
// invokes real `MatchMachine` methods seamlessly once merged.)
// ---------------------------------------------------------------------------

export interface ExtendedPveActionResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface ExtendedCampaignProgressSyncInput extends CampaignProgressSyncInput {
  readonly schemaVersion?: number;
  readonly partyGold?: number;
  readonly unlockedNodeIds?: readonly string[];
  readonly completedNodeIds?: readonly string[];
  readonly heroProgress?: HeroPveProgress;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly talkedNpcIds?: readonly AllTownNpcId[];
  readonly activeTownBuff?: PveTownBuffId;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
}

export interface PveCrossroadsBargainRequestedEffect {
  readonly type: 'PVE_CROSSROADS_BARGAIN_REQUESTED';
  readonly nodeId: string;
  readonly encounterId: CrossroadsEncounterId;
  readonly choiceId?: string;
  readonly customWishText?: string;
  readonly difficulty: DifficultyLevel;
  readonly partyGold: number;
  readonly squadNames: readonly string[];
  readonly squadFighters: readonly FighterId[];
  readonly chronicleSummary?: string;
  readonly epoch: string;
}

export interface PveBossBanterRequestedEffect {
  readonly type: 'PVE_BOSS_BANTER_REQUESTED';
  readonly missionId: CampaignMissionId;
  readonly bossId: EnemyArchetypeId;
  readonly bossActorId: string;
  readonly bossName: string;
  readonly trigger: BossBanterTrigger;
  readonly bossHpPct: number;
  readonly chronicleSummary?: string;
  readonly epoch: string;
}

export interface ExtendedPveMachineMethods {
  selectMapNode(playerId: string, nodeId: string): ExtendedPveActionResult;
  enterMapNode(playerId: string, nodeId: string): ExtendedPveActionResult;
  allocateStatPoint(playerId: string, stat: PveStatKey): ExtendedPveActionResult;
  equipPveLoadout(
    playerId: string,
    loadout: { readonly weaponId?: string; readonly companionId?: string | null },
  ): ExtendedPveActionResult;
  buyShopItem(
    playerId: string,
    itemKind: PveShopItemKind,
    itemId?: string,
  ): ExtendedPveActionResult;
  submitCrossroadsBargain(
    playerId: string,
    bargain: { readonly choiceId?: string; readonly customWishText?: string },
  ): ExtendedPveActionResult;
  townTalkNpc(playerId: string, npcId: AllTownNpcId): ExtendedPveActionResult;
  townOrderMeal(playerId: string, buffId: PveTownBuffId): ExtendedPveActionResult;
  townAcceptBounty(playerId: string, bountyId: PveBountyId): ExtendedPveActionResult;
  townClaimBounty(playerId: string, bountyId: PveBountyId): ExtendedPveActionResult;
  townBuyCurio(playerId: string, offerId: PveCurioOfferId): ExtendedPveActionResult;
  leaveTown(playerId: string): ExtendedPveActionResult;
  applyCrossroadsResolution(
    epoch: string,
    input: {
      readonly resolution: PackedCrossroadsResolution;
      readonly compiledMutator?: CompiledRuleInput;
      readonly potionsDelta?: number;
      readonly tonicsDelta?: number;
    },
  ): boolean;
  applyBossBanter(
    epoch: string,
    banter: {
      readonly bossActorId: string;
      readonly text: string;
      readonly textZh: string;
      readonly tone?: BossBanterTone;
      readonly source: 'gemini' | 'fallback';
    },
  ): boolean;
  syncCampaignProgress(
    playerId: string,
    input: ExtendedCampaignProgressSyncInput,
  ): ExtendedPveActionResult;
}

const UNSUPPORTED_RESULT: ExtendedPveActionResult = {
  ok: false,
  reason: 'INVALID_PHASE',
};

function hasMethod<K extends keyof ExtendedPveMachineMethods>(
  machine: MatchMachine,
  key: K,
): machine is MatchMachine & Pick<ExtendedPveMachineMethods, K> {
  return (
    key in machine && typeof (machine as unknown as Record<string, unknown>)[key] === 'function'
  );
}

export function bridgeSelectMapNode(
  machine: MatchMachine,
  playerId: string,
  nodeId: string,
): ExtendedPveActionResult {
  if (hasMethod(machine, 'selectMapNode')) {
    return machine.selectMapNode(playerId, nodeId);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeEnterMapNode(
  machine: MatchMachine,
  playerId: string,
  nodeId: string,
): ExtendedPveActionResult {
  if (hasMethod(machine, 'enterMapNode')) {
    return machine.enterMapNode(playerId, nodeId);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeAllocateStatPoint(
  machine: MatchMachine,
  playerId: string,
  stat: PveStatKey,
): ExtendedPveActionResult {
  if (hasMethod(machine, 'allocateStatPoint')) {
    return machine.allocateStatPoint(playerId, stat);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeEquipPveLoadout(
  machine: MatchMachine,
  playerId: string,
  loadout: { readonly weaponId?: string; readonly companionId?: string | null },
): ExtendedPveActionResult {
  if (hasMethod(machine, 'equipPveLoadout')) {
    return machine.equipPveLoadout(playerId, loadout);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeBuyShopItem(
  machine: MatchMachine,
  playerId: string,
  itemKind: PveShopItemKind,
  itemId?: string,
): ExtendedPveActionResult {
  if (hasMethod(machine, 'buyShopItem')) {
    return machine.buyShopItem(playerId, itemKind, itemId);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeSubmitCrossroadsBargain(
  machine: MatchMachine,
  playerId: string,
  bargain: { readonly choiceId?: string; readonly customWishText?: string },
): ExtendedPveActionResult {
  if (hasMethod(machine, 'submitCrossroadsBargain')) {
    return machine.submitCrossroadsBargain(playerId, bargain);
  }
  return UNSUPPORTED_RESULT;
}

export function bridgeApplyCrossroadsResolution(
  machine: MatchMachine,
  epoch: string,
  input: {
    readonly resolution: PackedCrossroadsResolution;
    readonly compiledMutator?: CompiledRuleInput;
    readonly potionsDelta?: number;
    readonly tonicsDelta?: number;
  },
): boolean {
  if (hasMethod(machine, 'applyCrossroadsResolution')) {
    return machine.applyCrossroadsResolution(epoch, input);
  }
  return false;
}

export function bridgeApplyBossBanter(
  machine: MatchMachine,
  epoch: string,
  banter: {
    readonly bossActorId: string;
    readonly text: string;
    readonly textZh: string;
    readonly tone?: BossBanterTone;
    readonly source: 'gemini' | 'fallback';
  },
): boolean {
  if (hasMethod(machine, 'applyBossBanter')) {
    return machine.applyBossBanter(epoch, banter);
  }
  return false;
}

export function bridgeSyncCampaignProgress(
  machine: MatchMachine,
  playerId: string,
  input: ExtendedCampaignProgressSyncInput,
): ExtendedPveActionResult {
  const fn = (
    machine as unknown as {
      syncCampaignProgress(
        pid: string,
        payload: ExtendedCampaignProgressSyncInput,
      ): ExtendedPveActionResult;
    }
  ).syncCampaignProgress;
  return fn.call(machine, playerId, input);
}

export function isCrossroadsBargainEffect(
  effect: MatchSideEffect | PveCrossroadsBargainRequestedEffect | PveBossBanterRequestedEffect,
): effect is PveCrossroadsBargainRequestedEffect {
  return effect.type === 'PVE_CROSSROADS_BARGAIN_REQUESTED';
}

export function isBossBanterEffect(
  effect: MatchSideEffect | PveCrossroadsBargainRequestedEffect | PveBossBanterRequestedEffect,
): effect is PveBossBanterRequestedEffect {
  return effect.type === 'PVE_BOSS_BANTER_REQUESTED';
}

export function readOptionalChronicleSummary(effect: object): string | undefined {
  if ('chronicleSummary' in effect) {
    const val = (effect as { chronicleSummary?: unknown }).chronicleSummary;
    if (typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
  }
  return undefined;
}

export function readOptionalCombatTelemetry(effect: object): BossMutatorTelemetry | undefined {
  if ('combatTelemetry' in effect) {
    const val = (effect as { combatTelemetry?: unknown }).combatTelemetry;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return val as BossMutatorTelemetry;
    }
  }
  return undefined;
}

export function readOptionalDmCurseWishText(effect: object): string | undefined {
  if ('dmCurseWishText' in effect) {
    const val = (effect as { dmCurseWishText?: unknown }).dmCurseWishText;
    if (typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
  }
  return undefined;
}

export function bridgeExecutePveDmAction(
  machine: MatchMachine,
  participantId: string,
  action: PveDmAction,
): ExecutePveDmActionResult {
  return machine.agent.executePveDmAction(participantId, action);
}

export function bridgeGetPackedAgentPveContext(
  machine: MatchMachine,
  viewerRole: ParticipantRole,
  viewerId: string,
): PackedAgentPveContext | undefined {
  return machine.agent.getPackedAgentPveContext(viewerRole, viewerId);
}
