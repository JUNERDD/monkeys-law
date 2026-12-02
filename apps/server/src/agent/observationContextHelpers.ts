import { isTelemetryTrackedActor, type MatchMachine, type PlayerState } from '@monkeys-law/engine';
import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_PVE_WEAPON_ID,
  DM_SPAWN_PACK_IDS,
  DM_THREAT_CONSTANTS,
  HERO_SLOT_REGEX,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  clamp,
  getCampaignMission,
  getInitialUnlockedMapNodeIds,
  getPveScrollStage,
  isPveMatchMode,
  isSketchBrawlMode,
  normalizeCampaignMissionId,
  type AgentAvailableAction,
  type AgentControlMode,
  type DmSpawnPackId,
  type PackedAgentPveContext,
  type ParticipantRole,
} from '@monkeys-law/shared';

export function getRoomMemberPlayers(players: readonly PlayerState[]): PlayerState[] {
  return players.filter((p) => isTelemetryTrackedActor(p));
}

export function buildLobbyFallbackPveContext(
  machine: MatchMachine,
  viewerRole: ParticipantRole,
  duelSingleChapter: boolean,
  memberSlotByPlayerId: ReadonlyMap<string, string>,
): PackedAgentPveContext {
  const config = machine.getConfig();
  const missionId = normalizeCampaignMissionId(
    config.campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
  );
  const mission = getCampaignMission(missionId);
  const heroBuildsBySlot: PackedAgentPveContext['heroBuildsBySlot'] = {};
  for (const hero of getRoomMemberPlayers(machine.world.players)) {
    const slot = memberSlotByPlayerId.get(hero.id);
    if (!slot || !HERO_SLOT_REGEX.test(slot)) continue;
    heroBuildsBySlot[slot] = {
      fighterId: hero.fighterId,
      level: 1,
      statPoints: 0,
      stats: { str: 0, def: 0, mag: 0, agi: 0 },
      equippedWeaponId: DEFAULT_PVE_WEAPON_ID,
      equippedCompanionId: null,
      potions: 1,
      tonics: 0,
    };
  }
  const dmSeat = machine.agent.getDmSeat();
  const zeroPackCd = Object.fromEntries(DM_SPAWN_PACK_IDS.map((id) => [id, 0])) as Record<
    DmSpawnPackId,
    number
  >;

  return {
    missionId,
    isSideQuest: Boolean(mission.isSideQuest),
    chapterNumber: clamp(Math.trunc(mission.chapterNumber ?? 1), 0, 24),
    stageStyle: getPveScrollStage(missionId) !== undefined ? 'belt_scroll' : 'arena',
    waveIndex: 0,
    totalWaves: clamp(Math.trunc(mission.waves.length || 1), 1, 12),
    waveKind: mission.waves[0]?.kind ?? 'elimination',
    waveObjectiveProgress: 0,
    waveObjectiveTarget: 1,
    enemiesRemaining: 0,
    partyGold: 0,
    activeRelicIds: [],
    currentNodeId: 'node_ch1_keep',
    unlockedNodeIds: [...getInitialUnlockedMapNodeIds()],
    completedNodeIds: [],
    activeTownBuff: null,
    heroBuildsBySlot,
    combatTelemetry: { bossHpPct: 100, maxCombo: 0, rangedHitRatio: 0, heroesDownedCount: 0 },
    ...(dmSeat && (viewerRole === 'pve_dm' || viewerRole === 'spectator')
      ? {
          dm: {
            active: dmSeat.connected,
            duelSingleChapter,
            threat: DM_THREAT_CONSTANTS.waveBaseThreat,
            maxThreat: DM_THREAT_CONSTANTS.maxThreat,
            threatRegenPerSec: DM_THREAT_CONSTANTS.regenPerSec,
            eventCooldownSec: 0,
            bossDirectiveCooldownSec: 0,
            packCooldownsSec: zeroPackCd,
            affordablePackIds: [],
            affordableEventKinds: [],
            activeCombatantsCount: clamp(machine.world.players.length, 0, MAX_ACTIVE_COMBATANTS),
            maxCombatants: MAX_ACTIVE_COMBATANTS,
            activeArenaEventsCount: 0,
            maxArenaEvents: MAX_ACTIVE_ARENA_EVENTS,
            bossActive: false,
            bossFocusHeroSlot: null,
            bossAggression: null,
            curseUsedThisChapter: false,
            curseWindow: null,
            matchOutcome: 'ongoing',
          },
        }
      : {}),
  };
}

export function buildAvailableActions(
  machine: MatchMachine,
  playerId: string,
  role: ParticipantRole,
  controlMode: AgentControlMode,
  matchEnded: boolean,
  pveContext: PackedAgentPveContext | undefined,
): AgentAvailableAction[] {
  if (matchEnded) return [];
  if (role === 'spectator') return ['wait'];

  const actions: AgentAvailableAction[] = ['wait'];
  const phase = machine.getPhase();
  const matchMode = machine.getConfig().matchMode;
  const isPve = isPveMatchMode(matchMode);

  if (role === 'pve_dm') {
    if (phase === 'LOBBY_WARMUP' || phase === 'ROUND_ACTIVE') {
      actions.push('emit_callout');
    }
    const dm = pveContext?.dm;
    if (phase === 'ROUND_ACTIVE' && dm?.active) {
      if (dm.curseWindow?.status === 'open') actions.push('submit_curse_wish');
      if (dm.affordablePackIds.length > 0) actions.push('spawn_pack');
      if (dm.affordableEventKinds.length > 0) actions.push('trigger_event');
      if (
        dm.bossActive &&
        dm.bossDirectiveCooldownSec === 0 &&
        dm.threat >= DM_THREAT_CONSTANTS.bossDirectiveCost
      ) {
        actions.push('boss_directive');
      }
    }
    return actions;
  }

  switch (phase) {
    case 'LOBBY_WARMUP':
      actions.push('set_directive', 'emit_callout');
      if (controlMode !== 'autopilot') actions.push('stream_ws_input');
      if (isPve) {
        actions.push(
          'select_map_node',
          'enter_map_node',
          'allocate_stat_point',
          'equip_loadout',
          'buy_shop_item',
        );
      }
      break;
    case 'ROUND_ACTIVE':
      actions.push('set_directive', 'issue_maneuver', 'emit_callout');
      if (controlMode !== 'autopilot') actions.push('stream_ws_input');
      if (isSketchBrawlMode(matchMode)) actions.push('commit_sketch');
      if (isPve) actions.push('allocate_stat_point', 'equip_loadout');
      break;
    case 'WISH_PHASE': {
      const canWish = machine
        .getWishSlotStatuses()
        .some((s) => s.playerId === playerId && !s.submitted && s.status === 'pending');
      if (canWish) actions.push('submit_wish');
      if (machine.getActiveRules().length > 0) actions.push('vote_evict');
      actions.push('emit_callout');
      break;
    }
    case 'STORY_BRIEFING':
      actions.push('advance_story', 'skip_story');
      break;
    case 'WORLD_MAP':
      actions.push(
        'select_map_node',
        'enter_map_node',
        'buy_shop_item',
        'allocate_stat_point',
        'equip_loadout',
      );
      break;
    case 'PVE_TOWN':
      actions.push(
        'leave_town',
        'town_talk_npc',
        'town_order_meal',
        'town_accept_bounty',
        'town_claim_bounty',
        'town_buy_curio',
        'allocate_stat_point',
        'equip_loadout',
      );
      break;
    case 'PVE_CROSSROADS':
      actions.push('submit_crossroads_bargain');
      if (pveContext?.crossroads?.status === 'resolved') actions.push('select_map_node');
      break;
    case 'CHAPTER_COMPLETE':
      actions.push('pick_relic', 'next_chapter', 'select_map_node', 'enter_map_node');
      break;
    case 'CAMPAIGN_DEFEAT':
      actions.push('retry_chapter');
      break;
    default:
      break;
  }
  return actions;
}
