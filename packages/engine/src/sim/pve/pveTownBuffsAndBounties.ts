import {
  ANNOUNCE_MAX_LEN,
  PVE_WORLD_MAP_NODES,
  getPveBountyDef,
  getPveTownBuffDef,
  sanitizeText,
  type CampaignMissionId,
  type PackedPveBountyProgress,
  type PveBountyObjectiveKind,
  type PveKingdomId,
  type PveTownBuffId,
} from '@monkeys-law/shared';
import type { PveWorldRuntimeState, WorldState } from '../world.js';

export function cloneBountyProgress(entry: PackedPveBountyProgress): PackedPveBountyProgress {
  return {
    bountyId: entry.bountyId,
    progress: Math.max(0, Math.trunc(entry.progress)),
    completed: Boolean(entry.completed),
  };
}

export function getTownBuffMaxHpMult(buffId: PveTownBuffId | null | undefined): number {
  if (!buffId) return 1;
  const pct = getPveTownBuffDef(buffId).maxHpPctBonus ?? 0;
  return 1 + pct / 100;
}

export function getTownBuffMoveSpeedMult(buffId: PveTownBuffId | null | undefined): number {
  if (!buffId) return 1;
  const pct = getPveTownBuffDef(buffId).moveSpeedPctBonus ?? 0;
  return 1 + pct / 100;
}

export function getTownBuffManaRegenMult(buffId: PveTownBuffId | null | undefined): number {
  if (!buffId) return 1;
  const pct = getPveTownBuffDef(buffId).manaRegenPctBonus ?? 0;
  return 1 + pct / 100;
}

export function getTownBuffAttackDamageMult(buffId: PveTownBuffId | null | undefined): number {
  if (!buffId) return 1;
  const pct = getPveTownBuffDef(buffId).attackDamagePctBonus ?? 0;
  return 1 + pct / 100;
}

export function getTownBuffGoldMult(buffId: PveTownBuffId | null | undefined): number {
  if (!buffId) return 1;
  const pct = getPveTownBuffDef(buffId).goldDropPctBonus ?? 0;
  return 1 + pct / 100;
}

export function clearActiveTownBuff(pve: PveWorldRuntimeState | null): boolean {
  if (!pve || pve.activeTownBuff === null) {
    return false;
  }
  pve.activeTownBuff = null;
  return true;
}

export function resolveMissionKingdomId(missionId: CampaignMissionId): PveKingdomId {
  const node = PVE_WORLD_MAP_NODES.find((n) => n.missionId === missionId);
  return node ? node.kingdom : 'crownlands';
}

/**
 * Deterministically increments matching active Guild Bounties and marks them
 * `completed = true` once `progress >= targetCount`.
 */
export function recordBountyProgress(
  world: WorldState,
  objectiveKind: PveBountyObjectiveKind,
  amount = 1,
  kingdomId?: PveKingdomId,
): number {
  const pve = world.pve;
  if (!pve || amount <= 0 || pve.activeBounties.length === 0) {
    return 0;
  }

  const resolvedKingdom = kingdomId ?? resolveMissionKingdomId(pve.missionId);
  let newlyCompleted = 0;

  for (let i = 0; i < pve.activeBounties.length; i++) {
    const entry = pve.activeBounties[i];
    if (!entry || entry.completed) {
      continue;
    }
    const def = getPveBountyDef(entry.bountyId);
    if (def.objectiveKind !== objectiveKind) {
      continue;
    }
    if (
      objectiveKind === 'clear_kingdom_stage' &&
      def.kingdomId !== undefined &&
      def.kingdomId !== resolvedKingdom
    ) {
      continue;
    }

    const nextProgress = Math.min(def.targetCount, entry.progress + Math.trunc(amount));
    const isNowComplete = nextProgress >= def.targetCount;
    pve.activeBounties[i] = {
      bountyId: entry.bountyId,
      progress: nextProgress,
      completed: isNowComplete,
    };

    if (isNowComplete) {
      newlyCompleted += 1;
      world.events.push(
        { k: 'sfx', id: 'fanfare' },
        {
          k: 'announce',
          text: sanitizeText(`BOUNTY COMPLETE: ${def.title}!`, ANNOUNCE_MAX_LEN),
          textZh: sanitizeText(`悬赏达成：${def.titleZh}！回镇领取赏金`, ANNOUNCE_MAX_LEN),
          tone: 'hype',
          icon: '📜',
        },
      );
    }
  }

  return newlyCompleted;
}
