import {
  SOVEREIGN_SEAL_IDS,
  getCampaignMission,
  resolveWorldMapNavigationTarget,
  type CampaignMissionId,
  type MainChapterId,
  type PveWorldMapNodeId,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { MatchMachine } from '../index.js';

const HERO = 'h1';

function createMission(missionId: CampaignMissionId): MatchMachine {
  const machine = new MatchMachine({
    roomId: 'campaign-navigation',
    config: {
      matchMode: getCampaignMission(missionId).isSideQuest ? 'pve_side_quest' : 'pve_campaign',
      campaignMissionId: missionId,
      autoFillBots: false,
    },
  });
  machine.addPlayer({ id: HERO, name: 'Hero', fighterId: 'bramble' });
  return machine;
}

function finishMission(machine: MatchMachine): void {
  const pve = machine.world.pve!;
  pve.waveIndex = pve.totalWaves;
  machine.world.phase = 'WAVE_CLEAR';
  machine.tick();
}

function expirePhase(machine: MatchMachine): void {
  machine.world.phaseTimeLeftSec = 0;
  machine.tick();
}

const MAP_PREREQUISITES = [
  ['ch2_emerald_canopy', 'node_crossroads_1'],
  ['ch4_frostpeak_glacier', 'node_crossroads_2'],
  ['ch_2d_mirage_citadel', 'node_town_undercity'],
  ['ch6_neon_arcade', 'node_town_brass'],
  ['ch_3b_necromancer_crypt', 'node_town_cloister'],
  ['ch7_sunken_abyss', 'node_crossroads_3'],
] as const satisfies readonly (readonly [MainChapterId, PveWorldMapNodeId])[];

describe('campaign navigation', () => {
  it.each(MAP_PREREQUISITES)(
    'routes %s through %s before the next combat chapter',
    (missionId, gate) => {
      const machine = createMission(missionId);
      expect(machine.startMatch().ok).toBe(true);
      finishMission(machine);
      const pve = machine.world.pve!;
      const firstRelic = pve.relicChoices[0];
      expect(resolveWorldMapNavigationTarget(pve)).toBe(gate);

      expect(machine.nextChapter(HERO, pve.nextMissionId!).ok).toBe(true);
      expect(machine.getPhase()).toBe('WORLD_MAP');
      expect(pve.currentNodeId).toBe(gate);
      expect(pve.activeRelicIds).toContain(firstRelic);
    },
  );

  it.each(['continue', 'timeout'] as const)(
    'focuses Crossroads and then Sunspire Oasis before the Caravan via %s',
    (action) => {
      const machine = createMission('ch4_frostpeak_glacier');
      expect(machine.startMatch().ok).toBe(true);
      finishMission(machine);
      expirePhase(machine);
      expect(machine.getPhase()).toBe('WORLD_MAP');
      expect(machine.world.pve?.currentNodeId).toBe('node_crossroads_2');

      expect(machine.enterMapNode(HERO, 'node_crossroads_2').ok).toBe(true);
      expirePhase(machine);
      expect(machine.world.pve?.crossroads?.status).toBe('resolved');
      const sunspire = resolveWorldMapNavigationTarget(machine.world.pve!);
      expect(sunspire).toBe('node_town_sunspire');
      if (action === 'continue') {
        expect(machine.selectMapNode(HERO, sunspire!).ok).toBe(true);
      } else {
        expirePhase(machine);
      }
      expect(machine.getPhase()).toBe('WORLD_MAP');
      expect(machine.world.pve?.currentNodeId).toBe(sunspire);
      expect(machine.enterMapNode(HERO, sunspire!).ok).toBe(true);
      expect(machine.getPhase()).toBe('PVE_TOWN');
      expect(machine.leaveTown(HERO).ok).toBe(true);
      expect(machine.world.pve?.unlockedNodeIds).toContain('node_ch2c_caravan');
      expect(machine.enterMapNode(HERO, 'node_ch2c_caravan').ok).toBe(true);
      expect(machine.world.pve?.missionId).toBe('ch_2c_sunspire_caravan');
    },
  );

  it.each(['next', 'timeout'] as const)(
    'returns a map shrine to the map via %s after retry',
    (action) => {
      const machine = createMission('ch2_emerald_canopy');
      expect(machine.startMatch().ok).toBe(true);
      finishMission(machine);
      expect(machine.selectMapNode(HERO, 'node_shrine_sprites').ok).toBe(true);
      expect(machine.enterMapNode(HERO, 'node_shrine_sprites').ok).toBe(true);
      machine.world.phase = 'CAMPAIGN_DEFEAT';
      expect(machine.retryChapter(HERO).ok).toBe(true);
      finishMission(machine);
      expect(machine.world.pve?.completedSideQuests).toContain('sq_sprite_sanctuary');
      expect(machine.world.pve?.nextMissionId).toBeNull();

      if (action === 'next') {
        expect(machine.nextChapter(HERO).ok).toBe(true);
      } else {
        expirePhase(machine);
      }
      expect(machine.getPhase()).toBe('WORLD_MAP');
      expect(machine.world.pve?.currentNodeId).toBe('node_shrine_sprites');
      expect(machine.world.pve?.unlockedNodeIds).toContain('node_crossroads_1');
    },
  );

  it('continues a crossroads opened from saved progress even if the lobby mission differs', () => {
    const machine = createMission('ch1_crownhold_keep');
    expect(
      machine.syncCampaignProgress(HERO, {
        completedChapters: ['ch4_frostpeak_glacier'],
        completedSideQuests: [],
        discoveredSecrets: [],
      }).ok,
    ).toBe(true);
    expect(machine.enterMapNode(HERO, 'node_crossroads_2').ok).toBe(true);
    expirePhase(machine);
    expect(machine.world.pve?.nextMissionId).toBe('ch_1b_river_rapids');
    expect(resolveWorldMapNavigationTarget(machine.world.pve!)).toBe('node_town_sunspire');
    expirePhase(machine);
    expect(machine.world.pve?.currentNodeId).toBe('node_town_sunspire');
  });

  it('advances from an explicit relic detour to its saved chapter and clears the return target', () => {
    const machine = createMission('ch5_magma_foundry');
    expect(machine.startMatch().ok).toBe(true);
    finishMission(machine);
    expect(machine.nextChapter(HERO, 'sq_forge_trials').ok).toBe(true);
    finishMission(machine);
    expect(machine.world.pve?.nextMissionId).toBe('ch6_neon_arcade');
    expect(machine.nextChapter(HERO).ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    expect(machine.world.pve?.missionId).toBe('ch6_neon_arcade');
    expect(machine.world.pve?.returnChapterAfterSideQuest).toBeNull();
  });

  it('settles a standalone side quest', () => {
    const machine = createMission('sq_sprite_sanctuary');
    expect(machine.startMatch().ok).toBe(true);
    finishMission(machine);
    expect(machine.nextChapter(HERO).ok).toBe(true);
    expect(machine.getPhase()).toBe('CAMPAIGN_VICTORY');
  });

  it('continues through the Act V fork and settles after its finale', () => {
    const machine = createMission('ch8_astral_colosseum');
    const epoch = machine.getEpochState();
    epoch.cycle = 'chronicle_2';
    epoch.plantedSeals = [...SOVEREIGN_SEAL_IDS];
    machine.setEpochState(epoch);
    expect(machine.startMatch().ok).toBe(true);
    finishMission(machine);
    expect(machine.getPhase()).toBe('CHAPTER_COMPLETE');
    const actVChapters = [
      'ch17_shattered_chancellery',
      'ch18_six_realm_bridge',
      'ch19_twenty_tick_sanctuary',
      'ch20_unwritten_dawn',
    ] as const;
    for (const missionId of actVChapters) {
      expect(machine.nextChapter(HERO).ok).toBe(true);
      expect(machine.getPhase()).toBe('STORY_BRIEFING');
      expect(machine.world.pve?.missionId).toBe(missionId);
      finishMission(machine);
    }
    expect(machine.getPhase()).toBe('CAMPAIGN_VICTORY');
    expect(machine.world.pve?.trueEndingUnlocked).toBe(true);
  });
});
