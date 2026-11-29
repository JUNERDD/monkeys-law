import {
  COMPANION_CATALOG,
  CAMPAIGN_RELICS,
  DEFAULT_ROOM_CONFIG,
  EASTER_EGG_CATALOG,
  MAIN_CAMPAIGN_CHAPTERS,
  MAIN_CHAPTER_IDS,
  MAP_BY_ID,
  MAP_CATALOG,
  PVE_ARMORY_WEAPONS,
  PVE_BOUNTY_CATALOG,
  PVE_KINGDOMS,
  PVE_TOWN_BUFF_CATALOG,
  PVE_TOWN_CATALOG,
  PVE_WORLD_MAP_NODES,
  SIDE_QUEST_MISSIONS,
} from '@monkeys-law/shared';
import type {
  ForgedPveGear,
  HeroPveProgress,
  MatchAward,
  PackedPveState,
  PveWorldMapNodeId,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Locale } from '../i18n/index.js';
import {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  canControlPveIntermission,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  saveLocalCampaignProgress,
  shouldBufferRevealCards,
  shouldClearRevealCards,
} from '../ui/App.js';
import { buildV4SyncCampaignProgressMessage } from '../ui/app/epochProgressMerge.js';
import { CampaignCodexModal } from '../ui/CampaignCodexModal.js';
import type { CodexTab } from '../ui/CampaignCodexModal.js';
import { CampaignOutcomeModal, formatCampaignElapsed } from '../ui/CampaignOutcomeModal.js';
import {
  LobbyOverlay,
  canStartLobbyMatch,
  resolveEffectiveLobbyDrawer,
  resolveLobbyModeGroup,
} from '../ui/LobbyOverlay.js';
import {
  MatchAwardsModal,
  formatCampaignElapsed as reexportedFormatCampaignElapsed,
} from '../ui/MatchAwardsModal.js';
import { RelicDraftModal } from '../ui/RelicDraftModal.js';
import {
  StoryBriefingModal,
  resolveStoryCgBackdrop,
  resolveStoryPortrait,
} from '../ui/StoryBriefingModal.js';
import { LobbyFighterPickerTray } from '../ui/lobby/LobbyFighterPickerTray.js';
import { BossHealthBar } from '../ui/banners/BossHealthBar.js';
import { CombatAlertOverlays } from '../ui/banners/CombatAlertOverlays.js';
import { GoArrowBanner } from '../ui/banners/GoArrowBanner.js';
import { PveHeroStatusStrip } from '../ui/banners/PveHeroStatusStrip.js';
import { PveObjectiveHud } from '../ui/banners/PveObjectiveHud.js';
import { PvePartyHudCards } from '../ui/banners/PvePartyHudCards.js';
import { TownHubOverlay } from '../ui/town/TownHubOverlay.js';
import { BlacksmithArmoryModal } from '../ui/worldMap/BlacksmithArmoryModal.js';
import { CrossroadsBargainModal } from '../ui/worldMap/CrossroadsBargainModal.js';
import { HeroStatsPanel } from '../ui/worldMap/HeroStatsPanel.js';
import { WorldMapOverlay, useSyncedWorldMapSelection } from '../ui/worldMap/WorldMapOverlay.js';
import { extractIncomingFromPveState } from '../ui/app/campaignProgressStorage.js';
import { shouldSyncCampaignProgressInPhase } from '../ui/app/pveSessionHelpers.js';
import {
  MemoryStorage,
  captureElementTree,
  extractNodeText,
  findElements,
  renderWithLocale,
} from './uiTestUtils.js';

function makeRoomState(overrides: Partial<RoomStatePayload> = {}): RoomStatePayload {
  return {
    roomCode: 'COOP1',
    roomId: 'room_1',
    matchId: 'match_1',
    phase: 'LOBBY_WARMUP',
    phaseTimeLeftSec: 0,
    round: 1,
    totalRounds: 5,
    hostPlayerId: 'p1',
    config: { ...DEFAULT_ROOM_CONFIG },
    players: [
      {
        id: 'p1',
        name: 'HostHero',
        color: '#FF595E',
        fighterId: 'bramble',
        isBot: false,
        isHost: true,
        connected: true,
        score: 0,
        lifecycle: 'ALIVE',
      },
    ],
    activeRules: [],
    wishSlots: [],
    llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
    ...overrides,
  };
}

function makePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch2_emerald_canopy',
    isSideQuest: false,
    chapterNumber: 2,
    chapterTitle: 'The Tangled Crown',
    chapterTitleZh: '纠缠树冠',
    difficulty: 'hard',
    waveIndex: 0,
    totalWaves: 4,
    enemiesRemaining: 0,
    enemiesDefeatedTotal: 14,
    dialogueLines: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Step onto the great boughs if you dare!',
        textZh: '敢踏上巨树树冠，就接受荆棘的审判吧！',
        audioClipId: 'ch2-intro',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Hold together squad—protect the Heart-Tree!',
        textZh: '小队齐心协力——守护树心信标！',
      },
    ],
    dialogueIndex: 0,
    storySource: 'gemini',
    activeRelicIds: ['relic_titan_heart', 'relic_vamp_fang'],
    relicChoices: ['relic_volt_tempo', 'relic_iron_guard', 'relic_crit_edge'],
    relicPickedId: 'relic_iron_guard',
    completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
    completedSideQuests: ['sq_sprite_sanctuary'],
    unlockedSideQuestId: 'sq_sprite_sanctuary',
    discoveredSecrets: ['easter_golden_paw', 'easter_mercy_courier'],
    trueEndingUnlocked: true,
    campaignElapsedSec: 4415,
    nextMissionId: 'ch3_sky_citadel',
    sideObjective: {
      id: 'so_heart_tree',
      title: 'Preserve the Heart-Tree',
      titleZh: '守护树心信标',
      progress: 85,
      target: 60,
      status: 'completed',
    },
    ...overrides,
  };
}

describe('PvE Campaign UI Modals, Lobby Controls & Progress Persistence', () => {
  it('StoryBriefingModal resolves Boss/Fighter/Oracle/Referee portraits and renders Gemini badge, VO button, and host vs guest controls in EN and zh-CN', () => {
    expect(resolveStoryPortrait('thornveil')).toEqual({
      src: '/art/bosses/boss-thornveil.webp',
      accentColor: '#F43F5E',
      kind: 'boss',
    });
    expect(resolveStoryPortrait('bramble').kind).toBe('fighter');
    expect(resolveStoryPortrait('oracle').kind).toBe('oracle');
    expect(resolveStoryPortrait('referee').kind).toBe('referee');

    const pveState = makePveState();
    const hostEnHtml = renderWithLocale(
      'en',
      createElement(StoryBriefingModal, {
        pveState,
        timeLeftSec: 28,
        isHost: true,
        onAdvanceStory: () => {},
        onSkipStory: () => {},
        onPlayNarration: () => {},
      }),
    );
    expect(resolveStoryCgBackdrop('ch1_crownhold_keep')).toBe(
      '/art/story/cg-crownhold-gallery.webp',
    );
    const keepBriefing = renderWithLocale(
      'en',
      createElement(StoryBriefingModal, {
        pveState: makePveState({ missionId: 'ch1_crownhold_keep', chapterNumber: 1 }),
        timeLeftSec: 28,
        isHost: true,
        onAdvanceStory: () => {},
        onSkipStory: () => {},
      }),
    );
    expect(keepBriefing).toContain('/art/story/cg-crownhold-gallery.webp');
    expect(resolveStoryCgBackdrop('ch2_emerald_canopy')).toBe('/art/story/cg-crownlands.webp');
    expect(resolveStoryCgBackdrop('ch3_sky_citadel')).toBe('/art/story/cg-high-peaks.webp');
    expect(resolveStoryCgBackdrop('ch5_magma_foundry')).toBe('/art/story/cg-iron-crypt.webp');
    expect(resolveStoryCgBackdrop('ch8_astral_colosseum')).toBe('/art/story/cg-astral-realm.webp');
    expect(hostEnHtml).toContain('data-testid="story-cg-stage"');
    expect(hostEnHtml).toContain('data-testid="story-cg-portrait"');
    expect(hostEnHtml).toContain('/art/story/cg-crownlands.webp');
    expect(hostEnHtml).toContain('CHAPTER 2');
    expect(hostEnHtml).toContain('The Tangled Crown');
    expect(hostEnHtml).toContain('Gemini Story Director');
    expect(hostEnHtml).toContain('/art/bosses/boss-thornveil.webp');
    expect(hostEnHtml).toContain('Matriarch Thornveil');
    expect(hostEnHtml).toContain('Step onto the great boughs if you dare!');
    expect(hostEnHtml).toContain('1 / 2');
    expect(hostEnHtml).toContain('Play VO');
    expect(hostEnHtml).toContain('Next');
    expect(hostEnHtml).toContain('Skip to Battle');

    const guestZhHtml = renderWithLocale(
      'zh-CN',
      createElement(StoryBriefingModal, {
        pveState: { ...pveState, dialogueIndex: 1 },
        timeLeftSec: 19,
        isHost: false,
        onAdvanceStory: () => {},
        onSkipStory: () => {},
      }),
    );
    expect(guestZhHtml).toContain('第 2 章');
    expect(guestZhHtml).toContain('纠缠树冠');
    expect(guestZhHtml).toContain('Gemini 剧情导演');
    expect(guestZhHtml).toContain('莓刃骑士');
    expect(guestZhHtml).toContain('小队齐心协力——守护树心信标！');
    expect(guestZhHtml).toContain('由房主控制剧情推进');
    expect(guestZhHtml).not.toContain('Skip to Battle');
  });

  it('RelicDraftModal renders Chapter Clear, Side-Objective badge, 3 Relic draft cards, Side-Quest detour, and final-chapter CTA via MAIN_CHAPTER_IDS.length', () => {
    const pveState = makePveState();
    const enHtml = renderWithLocale(
      'en',
      createElement(RelicDraftModal, {
        pveState,
        timeLeftSec: 20,
        isHost: true,
        onPickRelic: () => {},
        onNextChapter: () => {},
      }),
    );

    expect(enHtml).toContain('Chapter 2 Cleared!');
    expect(enHtml).toContain('Preserve the Heart-Tree');
    expect(enHtml).toContain('Bonus Complete');
    expect(enHtml).toContain('Volt Tempo');
    expect(enHtml).toContain('Bulwark Crest');
    expect(enHtml).toContain('Crown-Edge Hone');
    expect(enHtml).toContain('Selected');
    expect(enHtml).toContain('Optional Side-Quest Detour Unlocked');
    expect(enHtml).toContain('Sanctuary of the Forgotten Sprites');
    expect(enHtml).toContain('Next: ');

    const finalChapterHtml = renderWithLocale(
      'en',
      createElement(RelicDraftModal, {
        pveState: makePveState({
          missionId: 'ch8_astral_colosseum',
          chapterNumber: MAIN_CHAPTER_IDS.length,
          nextMissionId: undefined,
          relicPickedId: null,
        }),
        timeLeftSec: 20,
        isHost: true,
        onPickRelic: () => {},
        onNextChapter: () => {},
      }),
    );
    expect(finalChapterHtml).toContain('Claim Victory');

    const zhHtml = renderWithLocale(
      'zh-CN',
      createElement(RelicDraftModal, {
        pveState,
        timeLeftSec: 20,
        isHost: false,
        onPickRelic: () => {},
        onNextChapter: () => {},
      }),
    );
    expect(zhHtml).toContain('第 2 章通关！');
    expect(zhHtml).toContain('额外目标达成');
    expect(zhHtml).toContain('雷霆节拍');
    expect(zhHtml).toContain('铁壁徽章');
    expect(zhHtml).toContain('房主正在挑选小队遗物');
  });

  it('CampaignCodexModal renders all 20 Chapters, 10 Side Quests, 14 Relics, 6 Towns, 12 NPCs, 10 Bounties, and 6 Easter Eggs (discovered lore vs undiscovered hints)', () => {
    const renderTab = (locale: Locale, initialTab: CodexTab) =>
      renderWithLocale(
        locale,
        createElement(CampaignCodexModal, {
          completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
          completedSideQuests: ['sq_sprite_sanctuary'],
          discoveredSecrets: ['easter_golden_paw'],
          activeRelicIds: ['relic_titan_heart'],
          initialTab,
          onClose: () => {},
        }),
      );

    const chaptersHtml = renderTab('en', 'chapters');
    expect(chaptersHtml).toContain('2/20 Chapters · 1/10 Side Quests · 1/6 Hidden Secrets');
    for (const ch of MAIN_CAMPAIGN_CHAPTERS) {
      expect(chaptersHtml).toContain(ch.title);
    }

    const questsRelicsHtml = renderTab('en', 'quests_relics');
    for (const sq of SIDE_QUEST_MISSIONS) {
      expect(questsRelicsHtml).toContain(sq.title);
    }
    for (const relic of CAMPAIGN_RELICS) {
      expect(questsRelicsHtml).toContain(relic.name);
    }
    for (const town of PVE_TOWN_CATALOG) {
      expect(questsRelicsHtml).toContain(town.name);
    }
    for (const bounty of PVE_BOUNTY_CATALOG) {
      expect(questsRelicsHtml).toContain(bounty.title);
    }
    expect(questsRelicsHtml).toContain('Active');

    const secretsEnHtml = renderTab('en', 'secrets');
    const goldenPaw = EASTER_EGG_CATALOG.find((e) => e.id === 'easter_golden_paw')!;
    expect(secretsEnHtml).toContain(goldenPaw.name);
    expect(secretsEnHtml).toContain('Archive Lore');
    expect(secretsEnHtml).toContain('In-Match Reward');
    expect(secretsEnHtml).toContain('??? Hidden Secret');
    expect(secretsEnHtml).toContain('Exploration Hint');
    const hiddenEgg = EASTER_EGG_CATALOG.find((e) => e.id === 'easter_arcade_ghost')!;
    expect(secretsEnHtml).toContain(hiddenEgg.hint);
    expect(secretsEnHtml).not.toContain(hiddenEgg.lore);

    const secretsZhHtml = renderTab('zh-CN', 'secrets');
    expect(secretsZhHtml).toContain('黄金猴爪神龛');
    expect(secretsZhHtml).toContain('？？？ 隐藏秘密');
    expect(secretsZhHtml).toContain('探索线索');
  });

  it('LobbyOverlay allows 1P solo start in PvE modes, enforces >=2 in PvP, clamps mission drawer on PvE->PvP switch, and renders Mode Switcher, 8-Map bar, Difficulty pill, and Codex counter', () => {
    expect(resolveEffectiveLobbyDrawer('mission', true)).toBe('mission');
    expect(resolveEffectiveLobbyDrawer('mission', false)).toBe('none');
    expect(resolveEffectiveLobbyDrawer('setup', false)).toBe('setup');
    expect(resolveEffectiveLobbyDrawer('fighter', false)).toBe('fighter');

    const pvpSoloState = makeRoomState({
      config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'standard', autoFillBots: false },
    });
    expect(canStartLobbyMatch(pvpSoloState)).toBe(false);
    expect(resolveLobbyModeGroup('standard')).toBe('pvp');

    const pveSoloState = makeRoomState({
      config: {
        ...DEFAULT_ROOM_CONFIG,
        matchMode: 'pve_campaign',
        autoFillBots: false,
        difficulty: 'nightmare',
        campaignMissionId: 'ch4_frostpeak_glacier',
        mapId: 'frostpeak_glacier',
      },
    });
    expect(canStartLobbyMatch(pveSoloState)).toBe(true);
    expect(resolveLobbyModeGroup('pve_campaign')).toBe('pve_campaign');

    const sqSoloState = makeRoomState({
      config: {
        ...DEFAULT_ROOM_CONFIG,
        matchMode: 'pve_side_quest',
        autoFillBots: false,
        campaignMissionId: 'sq_monkey_archive',
        mapId: 'neon_arcade',
      },
    });
    expect(canStartLobbyMatch(sqSoloState)).toBe(true);
    expect(resolveLobbyModeGroup('pve_side_quest')).toBe('pve_side_quest');

    const pvpHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: makeRoomState({ config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'standard' } }),
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(pvpHtml).toContain('PvP Arena');
    expect(pvpHtml).toContain('Co-op Story');
    expect(pvpHtml).toContain('Side Quests');
    expect(pvpHtml).toContain('Normal');
    for (const map of MAP_CATALOG) {
      expect(pvpHtml).toContain(map.artPath);
    }

    const pveHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: pveSoloState,
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'],
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(pveHtml).toContain('Ch 6');
    expect(pveHtml).toContain('Frostpeak Glacier');
    expect(pveHtml).toContain('Large');
    expect(pveHtml).toContain('Nightmare');
    expect(pveHtml).toContain('Secrets 2/6');
    expect(pveHtml).toContain('Start campaign');
    expect(pveHtml).not.toContain('Need 2+ fighters');
  });

  it('CampaignOutcomeModal handles CAMPAIGN_VICTORY (with True Ending + co-op awards) and CAMPAIGN_DEFEAT (with Retry Chapter), while MatchAwardsModal renders PvP podium cleanly', () => {
    expect(formatCampaignElapsed(4415)).toBe('1h 13m');
    expect(formatCampaignElapsed(125)).toBe('02:05');
    expect(reexportedFormatCampaignElapsed(125)).toBe('02:05');

    const pveState = makePveState();
    const coopAwards: readonly MatchAward[] = [
      {
        id: 'boss_slayer',
        title: 'Boss Slayer',
        subtitle: 'Dealt the decisive blows',
        iconEmoji: '⚔️',
        winnerPlayerId: 'p1',
        winnerName: 'HostHero',
        statLabel: 'Boss KOs & damage',
        statValue: 1850,
      },
      {
        id: 'keeper_of_secrets',
        title: 'Keeper of Secrets',
        subtitle: 'Uncovered hidden myths',
        iconEmoji: '🗝️',
        winnerPlayerId: 'p1',
        winnerName: 'HostHero',
        statLabel: 'Secrets discovered',
        statValue: 3,
      },
    ];

    const victoryHtml = renderWithLocale(
      'en',
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_VICTORY',
        timeLeftSec: 25,
        players: makeRoomState().players,
        awards: coopAwards,
        pveState,
        isHost: true,
        onPlayAgain: () => {},
      }),
    );
    expect(victoryHtml).toContain('Chronicles of the Shattered Crown — Victory!');
    expect(victoryHtml).toContain('True Ending Unlocked — Awakened Dawn');
    expect(victoryHtml).toContain('1h 13m');
    expect(victoryHtml).toContain('Boss Slayer');
    expect(victoryHtml).toContain('Keeper of Secrets');
    expect(victoryHtml).toContain('New Campaign Run');

    const defeatZhHtml = renderWithLocale(
      'zh-CN',
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_DEFEAT',
        timeLeftSec: 18,
        players: makeRoomState().players,
        awards: [],
        pveState,
        isHost: true,
        onPlayAgain: () => {},
        onRetryChapter: () => {},
      }),
    );
    expect(defeatZhHtml).toContain('全队团灭 — 本章挑战失败');
    expect(defeatZhHtml).toContain('重战本章');
    expect(defeatZhHtml).toContain('返回大厅');

    const pvpAwardsHtml = renderWithLocale(
      'en',
      createElement(MatchAwardsModal, {
        roomId: 'r1',
        matchId: 'm1',
        timeLeftSec: 15,
        players: makeRoomState().players,
        awards: coopAwards,
        activeRules: [],
        isHost: true,
        onSaveDeck: async () => ({
          deckId: 'd1',
          sharePath: '/?deck=d1',
          preview: {
            schemaVersion: 1 as const,
            deckId: 'd1',
            createdAt: '2026-11-26T00:00:00.000Z',
            rules: [],
          },
        }),
        onPlayAgain: () => {},
      }),
    );
    expect(pvpAwardsHtml).toContain('HostHero');
    expect(pvpAwardsHtml).toContain('Boss Slayer');
    expect(pvpAwardsHtml).toContain('Play again');
  });

  it('persists, validates, and merges local campaign progress cleanly in localStorage', () => {
    const storage = new MemoryStorage();
    expect(loadLocalCampaignProgress(storage)).toEqual({
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
    });

    const initial = {
      completedChapters: ['ch1_crownhold_keep'] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: ['easter_golden_paw'] as const,
    };
    saveLocalCampaignProgress(initial, storage);
    expect(storage.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY)).toBeTruthy();
    expect(loadLocalCampaignProgress(storage)).toEqual(initial);

    const unchanged = mergeCampaignProgress(initial, initial);
    expect(unchanged.changed).toBe(false);

    const merged = mergeCampaignProgress(initial, {
      completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
      completedSideQuests: ['sq_sprite_sanctuary'],
      discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'],
    });
    expect(merged.changed).toBe(true);
    expect(merged.progress).toEqual({
      completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
      completedSideQuests: ['sq_sprite_sanctuary'],
      discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'],
    });

    storage.setItem(
      CAMPAIGN_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        completedChapters: ['ch1_crownhold_keep', 'bogus_chapter'],
        completedSideQuests: ['bogus_sq'],
        discoveredSecrets: ['easter_true_ending', 'bogus_egg'],
      }),
    );
    expect(loadLocalCampaignProgress(storage)).toEqual({
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: ['easter_true_ending'],
    });
  });

  it('LobbyOverlay renders read-only Mission Stage Preview in PvE setup drawer (no clickable map override) while keeping the interactive 8-Map Grid in PvP', () => {
    const pveMismatchedMapState = makeRoomState({
      config: {
        ...DEFAULT_ROOM_CONFIG,
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch4_frostpeak_glacier',
        mapId: 'astral_colosseum',
      },
    });
    const onUpdateConfig = vi.fn();

    const pveDrawerHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: pveMismatchedMapState,
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );

    expect(pveDrawerHtml).toContain('data-testid="pve-mission-stage-preview"');
    expect(pveDrawerHtml).toContain('Mission stage');
    expect(pveDrawerHtml).toContain('Set by mission');
    expect(pveDrawerHtml).toContain('Frostpeak Glacier');
    expect(pveDrawerHtml).toContain(MAP_BY_ID.frostpeak_glacier.artPath);
    expect(pveDrawerHtml).not.toContain('aria-label="Stage selection"');
    expect(pveDrawerHtml).not.toContain(MAP_BY_ID.astral_colosseum.artPath);
    expect(pveDrawerHtml).not.toContain(MAP_BY_ID.crownhold_keep.artPath);

    const pveTree = captureElementTree('en', () =>
      createElement(LobbyOverlay, {
        roomState: pveMismatchedMapState,
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );
    const previewSections = findElements(
      pveTree,
      (el) => el.props['data-testid'] === 'pve-mission-stage-preview',
    );
    expect(previewSections).toHaveLength(1);
    const mapOverrideButtons = findElements(previewSections[0], (el) => el.type === 'button');
    expect(mapOverrideButtons).toHaveLength(0);

    const pveDrawerZhHtml = renderWithLocale(
      'zh-CN',
      createElement(LobbyOverlay, {
        roomState: pveMismatchedMapState,
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(pveDrawerZhHtml).toContain('任务舞台');
    expect(pveDrawerZhHtml).toContain('随任务锁定');

    const pvpDrawerHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: makeRoomState({ config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'standard' } }),
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(pvpDrawerHtml).toContain('aria-label="Stage selection"');
    expect(pvpDrawerHtml).not.toContain('data-testid="pve-mission-stage-preview"');
    for (const map of MAP_CATALOG) {
      expect(pvpDrawerHtml).toContain(map.artPath);
    }
  });

  it('multi-tab localStorage merge preserves another tab newly saved side quest and secret without overwrite loss', () => {
    const sharedStorage = new MemoryStorage();
    const initial = {
      completedChapters: ['ch1_crownhold_keep'] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
    };
    saveLocalCampaignProgress(initial, sharedStorage);

    const tabBStalePrev = loadLocalCampaignProgress(sharedStorage);

    const tabAMerged = mergeAndPersistCampaignProgress(
      initial,
      {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: ['sq_sprite_sanctuary'],
        discoveredSecrets: [],
      },
      sharedStorage,
    );
    expect(tabAMerged.changed).toBe(true);
    expect(loadLocalCampaignProgress(sharedStorage).completedSideQuests).toEqual([
      'sq_sprite_sanctuary',
    ]);

    const tabBMerged = mergeAndPersistCampaignProgress(
      tabBStalePrev,
      {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: ['easter_golden_paw'],
      },
      sharedStorage,
    );
    expect(tabBMerged.changed).toBe(true);
    expect(tabBMerged.progress).toEqual({
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: ['sq_sprite_sanctuary'],
      discoveredSecrets: ['easter_golden_paw'],
    });
    expect(loadLocalCampaignProgress(sharedStorage)).toEqual({
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: ['sq_sprite_sanctuary'],
      discoveredSecrets: ['easter_golden_paw'],
    });
  });

  it('CampaignOutcomeModal CAMPAIGN_VICTORY invokes onPlayAgain("remix") for "New Campaign Run" and onPlayAgain("replay") for "Back to Lobby"', () => {
    const onPlayAgain = vi.fn();
    const pveState = makePveState({ missionId: 'ch8_astral_colosseum', chapterNumber: 8 });

    const tree = captureElementTree('en', () =>
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_VICTORY',
        timeLeftSec: 25,
        players: makeRoomState().players,
        awards: [],
        pveState,
        isHost: true,
        onPlayAgain,
      }),
    );

    const buttons = findElements(tree, (el) => el.type === 'button');
    const newCampaignBtn = buttons.find((btn) => extractNodeText(btn).includes('New Campaign Run'));
    const backToLobbyBtn = buttons.find((btn) => extractNodeText(btn).includes('Back to Lobby'));

    expect(newCampaignBtn).toBeDefined();
    expect(backToLobbyBtn).toBeDefined();

    const triggerNewRun = newCampaignBtn?.props['onClick'] as (() => void) | undefined;
    const triggerBackToLobby = backToLobbyBtn?.props['onClick'] as (() => void) | undefined;
    expect(typeof triggerNewRun).toBe('function');
    expect(typeof triggerBackToLobby).toBe('function');

    triggerNewRun?.();
    triggerBackToLobby?.();

    expect(onPlayAgain.mock.calls).toEqual([['remix'], ['replay']]);
  });

  it('revealCards phase guards ignore PvE mid-round RULE_REVEAL and clear on LOBBY_WARMUP or PvE modal phases', () => {
    expect(shouldBufferRevealCards('CARD_REVEAL', false)).toBe(true);
    expect(shouldBufferRevealCards('COMPILING', false)).toBe(true);
    expect(shouldBufferRevealCards('WISH_PHASE', false)).toBe(true);
    expect(shouldBufferRevealCards('ROUND_ACTIVE', false)).toBe(false);
    expect(shouldBufferRevealCards('ROUND_ACTIVE', true)).toBe(false);
    expect(shouldBufferRevealCards('CARD_REVEAL', true)).toBe(false);

    expect(shouldClearRevealCards('LOBBY_WARMUP')).toBe(true);
    expect(shouldClearRevealCards('STORY_BRIEFING')).toBe(true);
    expect(shouldClearRevealCards('CHAPTER_COMPLETE')).toBe(true);
    expect(shouldClearRevealCards('CAMPAIGN_VICTORY')).toBe(true);
    expect(shouldClearRevealCards('CAMPAIGN_DEFEAT')).toBe(true);
    expect(shouldClearRevealCards('CARD_REVEAL')).toBe(false);
    expect(shouldClearRevealCards('ROUND_ACTIVE')).toBe(false);
  });

  it('canControlPveIntermission delegates PvE intermission authority to first connected non-bot human (including SPECTATOR_QUEUED) when host disconnects', () => {
    expect(canControlPveIntermission(null, 'p1')).toBe(false);
    expect(canControlPveIntermission(makeRoomState(), null)).toBe(false);

    const hostConnectedState = makeRoomState({
      hostPlayerId: 'p1',
      players: [
        {
          id: 'p1',
          name: 'HostHero',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: true,
          connected: true,
          score: 0,
          lifecycle: 'ALIVE',
        },
        {
          id: 'p2',
          name: 'AllyTwo',
          color: '#38BDF8',
          fighterId: 'peachy',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'ALIVE',
        },
      ],
    });
    expect(canControlPveIntermission(hostConnectedState, 'p1')).toBe(true);
    expect(canControlPveIntermission(hostConnectedState, 'p2')).toBe(false);

    const hostDisconnectedWithSpectatorState = makeRoomState({
      hostPlayerId: 'p1',
      phase: 'CAMPAIGN_DEFEAT',
      players: [
        {
          id: 'p1',
          name: 'HostHero',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: true,
          connected: false,
          score: 0,
          lifecycle: 'ELIMINATED',
        },
        {
          id: 'bot1',
          name: 'BotAlly',
          color: '#A855F7',
          fighterId: 'peachy',
          isBot: true,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'ELIMINATED',
        },
        {
          id: 'dc1',
          name: 'DisconnectedAlly',
          color: '#F59E0B',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: false,
          score: 0,
          lifecycle: 'ELIMINATED',
        },
        {
          id: 'spec1',
          name: 'SpectatorHuman',
          color: '#10B981',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'SPECTATOR_QUEUED',
        },
        {
          id: 'p2',
          name: 'SecondHuman',
          color: '#38BDF8',
          fighterId: 'peachy',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'ELIMINATED',
        },
        {
          id: 'p3',
          name: 'ThirdHuman',
          color: '#EC4899',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'ELIMINATED',
        },
      ],
    });
    expect(canControlPveIntermission(hostDisconnectedWithSpectatorState, 'bot1')).toBe(false);
    expect(canControlPveIntermission(hostDisconnectedWithSpectatorState, 'dc1')).toBe(false);
    expect(canControlPveIntermission(hostDisconnectedWithSpectatorState, 'spec1')).toBe(true);
    expect(canControlPveIntermission(hostDisconnectedWithSpectatorState, 'p2')).toBe(false);
    expect(canControlPveIntermission(hostDisconnectedWithSpectatorState, 'p3')).toBe(false);

    const hostDisconnectedState = makeRoomState({
      hostPlayerId: 'p1',
      phase: 'CAMPAIGN_DEFEAT',
      players: hostDisconnectedWithSpectatorState.players.filter((p) => p.id !== 'spec1'),
    });
    expect(canControlPveIntermission(hostDisconnectedState, 'bot1')).toBe(false);
    expect(canControlPveIntermission(hostDisconnectedState, 'dc1')).toBe(false);
    expect(canControlPveIntermission(hostDisconnectedState, 'p2')).toBe(true);
    expect(canControlPveIntermission(hostDisconnectedState, 'p3')).toBe(false);

    const missingHostState = makeRoomState({
      hostPlayerId: 'ghost_host',
      players: hostDisconnectedWithSpectatorState.players.slice(1),
    });
    expect(canControlPveIntermission(missingHostState, 'spec1')).toBe(true);
    expect(canControlPveIntermission(missingHostState, 'p2')).toBe(false);
  });

  it('acting PvE leader receives enabled StoryBriefing, unpicked RelicDraft (disabled post-pick for B12), and CAMPAIGN_DEFEAT Retry controls while Back to Lobby remains strictly host-only', () => {
    const disconnectedHostRoom = makeRoomState({
      hostPlayerId: 'p1',
      phase: 'CHAPTER_COMPLETE',
      players: [
        {
          id: 'p1',
          name: 'HostHero',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: true,
          connected: false,
          score: 100,
          lifecycle: 'ALIVE',
        },
        {
          id: 'p2',
          name: 'ActingLeader',
          color: '#38BDF8',
          fighterId: 'peachy',
          isBot: false,
          isHost: false,
          connected: true,
          score: 120,
          lifecycle: 'ALIVE',
        },
      ],
    });
    const isHost = disconnectedHostRoom.hostPlayerId === 'p2';
    const canControlPve = canControlPveIntermission(disconnectedHostRoom, 'p2');
    expect(isHost).toBe(false);
    expect(canControlPve).toBe(true);

    const unpickedPveState = makePveState({ relicPickedId: null });
    const pickedPveState = makePveState({ relicPickedId: 'relic_iron_guard' });

    // 1. StoryBriefingModal with isHost={canControlPve} gives acting leader enabled Next & Skip
    const onAdvanceStory = vi.fn();
    const onSkipStory = vi.fn();
    const storyTree = captureElementTree('en', () =>
      createElement(StoryBriefingModal, {
        pveState: unpickedPveState,
        timeLeftSec: 20,
        isHost: canControlPve,
        onAdvanceStory,
        onSkipStory,
      }),
    );
    const storyButtons = findElements(storyTree, (el) => el.type === 'button');
    const nextBtn = storyButtons.find((btn) => extractNodeText(btn).includes('Next'));
    const skipBtn = storyButtons.find((btn) => extractNodeText(btn).includes('Skip to Battle'));
    expect(nextBtn).toBeDefined();
    expect(skipBtn).toBeDefined();
    expect(nextBtn?.props['disabled']).not.toBe(true);
    expect(skipBtn?.props['disabled']).not.toBe(true);
    (nextBtn?.props['onClick'] as (() => void) | undefined)?.();
    (skipBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAdvanceStory).toHaveBeenCalledTimes(1);
    expect(onSkipStory).toHaveBeenCalledTimes(1);

    // 2a. RelicDraftModal UNPICKED (relicPickedId === null): radios enabled for host/acting leader
    const onPickRelic = vi.fn();
    const onNextChapter = vi.fn();
    const unpickedTree = captureElementTree('en', () =>
      createElement(RelicDraftModal, {
        pveState: unpickedPveState,
        timeLeftSec: 20,
        isHost: canControlPve,
        onPickRelic,
        onNextChapter,
      }),
    );
    const unpickedRadios = findElements(
      unpickedTree,
      (el) => el.type === 'button' && el.props['role'] === 'radio',
    );
    expect(unpickedRadios).toHaveLength(3);
    for (const radio of unpickedRadios) {
      expect(radio.props['disabled']).toBe(false);
    }
    (unpickedRadios[0]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onPickRelic).toHaveBeenCalledTimes(1);
    expect(onPickRelic).toHaveBeenCalledWith('relic_volt_tempo');

    // 2b. RelicDraftModal PICKED (B12 fix: relicPickedId !== null): all 3 radios disabled & clicks blocked
    const onPickAfterPicked = vi.fn();
    const pickedTree = captureElementTree('en', () =>
      createElement(RelicDraftModal, {
        pveState: pickedPveState,
        timeLeftSec: 20,
        isHost: canControlPve,
        onPickRelic: onPickAfterPicked,
        onNextChapter,
      }),
    );
    const pickedRadios = findElements(
      pickedTree,
      (el) => el.type === 'button' && el.props['role'] === 'radio',
    );
    expect(pickedRadios).toHaveLength(3);
    expect(pickedRadios[0]?.props['aria-checked']).toBe(false);
    expect(pickedRadios[1]?.props['aria-checked']).toBe(true);
    expect(pickedRadios[2]?.props['aria-checked']).toBe(false);
    for (const radio of pickedRadios) {
      expect(radio.props['disabled']).toBe(true);
      (radio.props['onClick'] as (() => void) | undefined)?.();
    }
    expect(onPickAfterPicked).not.toHaveBeenCalled();

    const relicButtons = findElements(pickedTree, (el) => el.type === 'button');
    const detourBtn = relicButtons.find((btn) =>
      extractNodeText(btn).includes('Sanctuary of the Forgotten Sprites'),
    );
    const nextChapterBtn = relicButtons.find((btn) => extractNodeText(btn).includes('Next: '));
    expect(detourBtn).toBeDefined();
    expect(nextChapterBtn).toBeDefined();
    (detourBtn?.props['onClick'] as (() => void) | undefined)?.();
    (nextChapterBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onNextChapter.mock.calls).toEqual([['sq_sprite_sanctuary'], []]);

    // 3. CampaignOutcomeModal (CAMPAIGN_DEFEAT) with isHost={false} & canRetryChapter={true}:
    //    Retry Chapter is enabled, while Back to Lobby (PLAY_AGAIN) remains strictly host-only
    const onPlayAgain = vi.fn();
    const onRetryChapter = vi.fn();
    const defeatTree = captureElementTree('en', () =>
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_DEFEAT',
        timeLeftSec: 15,
        players: disconnectedHostRoom.players,
        awards: [],
        pveState: pickedPveState,
        isHost: false,
        canRetryChapter: canControlPve,
        onPlayAgain,
        onRetryChapter,
      }),
    );
    const defeatButtons = findElements(defeatTree, (el) => el.type === 'button');
    const retryBtn = defeatButtons.find((btn) => extractNodeText(btn).includes('Retry Chapter'));
    const backToLobbyBtn = defeatButtons.find((btn) =>
      extractNodeText(btn).includes('Back to Lobby'),
    );
    const newRunBtn = defeatButtons.find((btn) =>
      extractNodeText(btn).includes('New Campaign Run'),
    );
    expect(retryBtn).toBeDefined();
    expect(retryBtn?.props['disabled']).not.toBe(true);
    expect(backToLobbyBtn).toBeUndefined();
    expect(newRunBtn).toBeUndefined();
    (retryBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onRetryChapter).toHaveBeenCalledTimes(1);
    expect(onPlayAgain).not.toHaveBeenCalled();

    // 4. CampaignOutcomeModal (CAMPAIGN_VICTORY) keeps PLAY_AGAIN strictly host-only even when canRetryChapter={true}
    const victoryHtml = renderWithLocale(
      'en',
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_VICTORY',
        timeLeftSec: 20,
        players: disconnectedHostRoom.players,
        awards: [],
        pveState: pickedPveState,
        isHost: false,
        canRetryChapter: canControlPve,
        onPlayAgain,
        onRetryChapter,
      }),
    );
    expect(victoryHtml).not.toContain('Back to Lobby');
    expect(victoryHtml).not.toContain('New Campaign Run');
    expect(victoryHtml).not.toContain('Retry Chapter');
  });

  it('LobbyOverlay exposes the 3-mode Camera View selector to both host and non-host guests in EN and zh-CN without mutating RoomConfig', () => {
    const onUpdateConfig = vi.fn();
    const onChangeCameraMode = vi.fn();

    const guestEnHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: makeRoomState(),
        localPlayerId: 'p2',
        isHost: false,
        selectedFighterId: 'peachy',
        defaultSetupOpen: true,
        cameraMode: 'auto',
        onChangeCameraMode,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(guestEnHtml).toContain('Camera view');
    expect(guestEnHtml).toContain('Personal View');
    expect(guestEnHtml).toContain('Global View');
    expect(guestEnHtml).toContain('Auto View');

    const guestZhHtml = renderWithLocale(
      'zh-CN',
      createElement(LobbyOverlay, {
        roomState: makeRoomState(),
        localPlayerId: 'p2',
        isHost: false,
        selectedFighterId: 'peachy',
        defaultSetupOpen: true,
        cameraMode: 'personal',
        onChangeCameraMode,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(guestZhHtml).toContain('视角模式');
    expect(guestZhHtml).toContain('固定个人视角');
    expect(guestZhHtml).toContain('固定全局视角');
    expect(guestZhHtml).toContain('自动视角');

    const guestTree = captureElementTree('en', () =>
      createElement(LobbyOverlay, {
        roomState: makeRoomState(),
        localPlayerId: 'p2',
        isHost: false,
        selectedFighterId: 'peachy',
        defaultSetupOpen: true,
        cameraMode: 'auto',
        onChangeCameraMode,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch: () => {},
        onOpenByok: () => {},
        onLeaveRoom: () => {},
      }),
    );
    const cameraGroup = findElements(
      guestTree,
      (el) => el.props['role'] === 'radiogroup' && el.props['aria-label'] === 'Camera view mode',
    );
    expect(cameraGroup).toHaveLength(1);
    const cameraRadios = findElements(
      cameraGroup[0],
      (el) => el.type === 'button' && el.props['role'] === 'radio',
    );
    expect(cameraRadios).toHaveLength(3);
    for (const radio of cameraRadios) {
      expect(radio.props['disabled']).not.toBe(true);
    }
    const fakeEvent = { currentTarget: { blur: () => {} } };
    (cameraRadios[0]?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(
      fakeEvent,
    );
    (cameraRadios[1]?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(
      fakeEvent,
    );
    expect(onChangeCameraMode.mock.calls).toEqual([['personal'], ['global']]);
    expect(onUpdateConfig).not.toHaveBeenCalled();
  });

  it('WorldMapOverlay renders all 32 Kingdom nodes across 6 Kingdoms, parchment map, HeroStatsPanel allocator, town node details, and March/Enter controls', () => {
    const heroProgress: HeroPveProgress = {
      level: 4,
      xp: 65,
      xpToNext: 180,
      statPoints: 2,
      stats: { str: 5, mag: 3, def: 4, agi: 2 },
      equippedWeaponId: 'iron_broadsword',
      equippedCompanionId: 'pippin_jay',
      unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
      unlockedCompanionIds: ['pippin_jay'],
      potions: 2,
      tonics: 1,
    };
    const pveState = makePveState({
      currentNodeId: 'node_ch1_keep',
      unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep', 'node_ch1b_rapids'],
      completedNodeIds: ['node_ch1_keep'],
      partyGold: 185,
      heroProgress: { p1: heroProgress },
    });
    const onSelectNode = vi.fn();
    const onEnterNode = vi.fn();
    const onAllocateStat = vi.fn();

    const enHtml = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState,
        localPlayerId: 'p1',
        isHost: true,
        onSelectNode,
        onEnterNode,
        onAllocateStat,
      }),
    );
    expect(enHtml).toContain('/art/story/world-map-kingdom.webp');
    expect(enHtml).toContain('Kingdom Overworld Map');
    expect(enHtml).toContain('data-testid="world-map-squad-banner"');
    expect(enHtml).toContain('185G');
    expect(enHtml).toContain('2 pts available');
    for (const node of PVE_WORLD_MAP_NODES) {
      expect(enHtml).toContain(`data-testid="map-node-${node.id}"`);
    }

    const tree = captureElementTree('en', () =>
      createElement(WorldMapOverlay, {
        pveState,
        localPlayerId: 'p1',
        isHost: true,
        onSelectNode,
        onEnterNode,
        onAllocateStat,
      }),
    );
    const strBtn = findElements(tree, (el) => el.props['data-testid'] === 'alloc-stat-str')[0];
    (strBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAllocateStat).toHaveBeenCalledWith('str');

    const enterBtn = findElements(
      tree,
      (el) => el.props['data-testid'] === 'world-map-enter-btn',
    )[0];
    (enterBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onEnterNode).toHaveBeenCalledWith('node_ch1_keep');
  });

  it('BlacksmithArmoryModal displays 18 Weapons, 8 Spirit Companions, AI-Forged gear, and Supplies with equip/buy callbacks', () => {
    const heroProgress: HeroPveProgress = {
      level: 5,
      xp: 20,
      xpToNext: 220,
      statPoints: 0,
      stats: { str: 6, mag: 4, def: 4, agi: 4 },
      equippedWeaponId: 'rusty_cleaver',
      equippedCompanionId: null,
      unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
      unlockedCompanionIds: ['pippin_jay'],
      potions: 1,
      tonics: 1,
    };
    const forgedGear: readonly ForgedPveGear[] = [
      {
        id: 'forged_paw_blade',
        name: 'Cursed Banana Saber',
        nameZh: '诅咒香蕉光剑',
        flavor: 'Smells faintly of brimstone and potassium.',
        flavorZh: '隐约散发着硫磺与香蕉的香气。',
        slot: 'weapon',
        baseId: 'katana',
        element: 'fire',
        statDelta: { str: 4, mag: 2, def: -1, agi: 3 },
        procTag: 'fire',
        curseSummary: 'Slippery landings',
        curseSummaryZh: '落地微滑',
      },
    ];
    const onEquipLoadout = vi.fn();
    const onBuyItem = vi.fn();

    const weaponsHtml = renderWithLocale(
      'en',
      createElement(BlacksmithArmoryModal, {
        heroProgress,
        partyGold: 200,
        forgedGear,
        initialTab: 'weapons',
        onEquipLoadout,
        onBuyItem,
        onClose: () => {},
      }),
    );
    expect(weaponsHtml).toContain(`Weapons (${PVE_ARMORY_WEAPONS.length})`);
    expect(weaponsHtml).toContain('Keep Guard Broadsword');
    expect(weaponsHtml).toContain('Crown-Forged Sovereign');

    const companionsHtml = renderWithLocale(
      'zh-CN',
      createElement(BlacksmithArmoryModal, {
        heroProgress,
        partyGold: 200,
        forgedGear,
        initialTab: 'companions',
        onEquipLoadout,
        onBuyItem,
        onClose: () => {},
      }),
    );
    expect(companionsHtml).toContain(`灵宠伙伴 (${COMPANION_CATALOG.length})`);
    expect(companionsHtml).toContain('衔果蓝松鸦');

    const forgedHtml = renderWithLocale(
      'zh-CN',
      createElement(BlacksmithArmoryModal, {
        heroProgress,
        partyGold: 200,
        forgedGear,
        initialTab: 'forged',
        onEquipLoadout,
        onBuyItem,
        onClose: () => {},
      }),
    );
    expect(forgedHtml).toContain('诅咒香蕉光剑');

    const suppliesTree = captureElementTree('en', () =>
      createElement(BlacksmithArmoryModal, {
        heroProgress,
        partyGold: 200,
        forgedGear,
        initialTab: 'supplies',
        onEquipLoadout,
        onBuyItem,
        onClose: () => {},
      }),
    );
    const buyPotionBtn = findElements(
      suppliesTree,
      (el) => el.props['data-testid'] === 'buy-potion-btn',
    )[0];
    (buyPotionBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onBuyItem).toHaveBeenCalledWith('potion_heal');
  });

  it('CrossroadsBargainModal renders Chronicler portraits, preset bargains, free-text wish input, forging state, and resolved verdict', () => {
    const onSubmitBargain = vi.fn();
    const onContinueFromCrossroads = vi.fn();
    const baseCrossroads = {
      nodeId: 'node_crossroads_1',
      encounterId: 'goblin_blacksmith' as const,
      npcName: 'Grub the Goblin Smith',
      npcNameZh: '哥布林铁匠格鲁布',
      npcEmoji: '👺',
      prompt: 'Trade shiny coins for a scorching blade?',
      promptZh: '拿闪亮金币换一把滚烫神兵如何？',
      wishHint: 'Wish for any elemental weapon or blessing!',
      wishHintZh: '许愿任意元素神兵或祝福！',
      choices: [
        {
          id: 'pay_gold',
          label: 'Pay 40G for Flame Forge',
          labelZh: '付 40 金币熔铸火焰剑',
          description: 'Safe upgrade with mild spice.',
          descriptionZh: '稳妥强化，附带少许辣味代价。',
        },
        {
          id: 'haggle_wild',
          label: 'Haggle with Monkey Paw',
          labelZh: '用猴爪强行砍价',
          description: 'High reward, wild ambush risk!',
          descriptionZh: '高额回报，但可能招来伏击！',
        },
      ],
      status: 'choosing' as const,
    };

    const choosingHtml = renderWithLocale(
      'en',
      createElement(CrossroadsBargainModal, {
        pveState: makePveState({ partyGold: 90, crossroads: baseCrossroads }),
        timeLeftSec: 25,
        isHost: true,
        onSubmitBargain,
        onContinueFromCrossroads,
      }),
    );
    expect(choosingHtml).toContain('/art/story/chronicler-smug.webp');
    expect(choosingHtml).toContain('Grub the Goblin Smith');
    expect(choosingHtml).toContain('data-testid="crossroads-choice-pay_gold"');
    expect(choosingHtml).toContain('data-testid="crossroads-custom-wish-input"');

    const forgingHtml = renderWithLocale(
      'en',
      createElement(CrossroadsBargainModal, {
        pveState: makePveState({
          crossroads: { ...baseCrossroads, status: 'forging' },
        }),
        timeLeftSec: 12,
        isHost: true,
        onSubmitBargain,
        onContinueFromCrossroads,
      }),
    );
    expect(forgingHtml).toContain('/art/story/chronicler-shocked.webp');
    expect(forgingHtml).toContain('data-testid="crossroads-forging-state"');

    const resolvedHtml = renderWithLocale(
      'zh-CN',
      createElement(CrossroadsBargainModal, {
        pveState: makePveState({
          crossroads: {
            ...baseCrossroads,
            status: 'resolved',
            resolution: {
              summary: 'Grub laughs and hands over a sizzling blade.',
              summaryZh: '格鲁布大笑着递出一把滚烫利刃。',
              goldDelta: -30,
              waveTwist: 'goblin_ambush',
              source: 'gemini',
            },
          },
        }),
        timeLeftSec: 8,
        isHost: true,
        onSubmitBargain,
        onContinueFromCrossroads,
      }),
    );
    expect(resolvedHtml).toContain('/art/story/chronicler-cackle.webp');
    expect(resolvedHtml).toContain('格鲁布大笑着递出一把滚烫利刃。');
    expect(resolvedHtml).toContain('哥布林伏击增援');
    expect(resolvedHtml).toContain('返回王国地图');
  });

  it('GoArrowBanner and PveHeroStatusStrip render belt-scroll arcade HUD and v2 progress migrates from v1 cleanly', () => {
    const goEn = renderWithLocale(
      'en',
      createElement(GoArrowBanner, {
        scrollBounds: {
          minX: -600,
          maxX: 600,
          locked: false,
          goArrow: true,
          zoneIndex: 1,
          totalZones: 4,
        },
      }),
    );
    expect(goEn).toContain('GO! ➔');
    expect(goEn).toContain('Zone 2/4');

    const goZh = renderWithLocale(
      'zh-CN',
      createElement(GoArrowBanner, {
        scrollBounds: {
          minX: -600,
          maxX: 600,
          locked: false,
          goArrow: true,
          zoneIndex: 0,
          totalZones: 3,
        },
      }),
    );
    expect(goZh).toContain('全军突击！➔');
    for (const [locale, text] of [
      ['en', 'Head left to the next encounter!'],
      ['zh-CN', '向左前往下一战区！'],
    ] as const) {
      const html = renderWithLocale(
        locale,
        createElement(GoArrowBanner, {
          pointLeft: true,
          scrollBounds: {
            minX: -600,
            maxX: 600,
            locked: false,
            goArrow: true,
            zoneIndex: 1,
            totalZones: 4,
          },
        }),
      );
      expect(html).toContain('data-direction="left"');
      expect(html).toContain(text);
    }

    const stripHtml = renderWithLocale(
      'en',
      createElement(PveHeroStatusStrip, {
        localPlayer: {
          id: 'p1',
          name: 'Hero',
          color: '#FF595E',
          isBot: false,
          isHost: true,
          connected: true,
          lifecycle: 'ALIVE',
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          aimX: 1,
          aimY: 0,
          radius: 22,
          scale: 1,
          dashing: false,
          dashCooldownRatio: 0,
          abilityCooldownRatio: 0,
          fallProgress: 0,
          score: 0,
          badgeEmoji: null,
          invertControls: false,
          slippery: false,
          impulseImmune: false,
          fighterId: 'bramble',
          damagePct: 0,
          stocks: 3,
          facing: 1,
          grounded: true,
          jumpsLeft: 1,
          actionState: 'idle',
          actionTick: 0,
          attackDir: null,
          shieldHp: 100,
          hitstunTicks: 0,
          invulnTicks: 0,
          chargeRatio: 0,
          heldItem: null,
          heldItemUses: 0,
          koType: null,
          hp: 140,
          maxHp: 200,
          mana: 65,
          maxMana: 100,
          level: 5,
          potions: 3,
          tonics: 2,
          companionId: 'pippin_jay',
          pveWeaponId: 'iron_broadsword',
          titanTicks: 90,
        },
        pveState: makePveState({ stageStyle: 'belt_scroll', partyGold: 320 }),
      }),
    );
    expect(stripHtml).toContain('140/200');
    expect(stripHtml).toContain('65/100');
    expect(stripHtml).toContain('Lv.5');
    expect(stripHtml).toContain('320');
    expect(stripHtml).toContain('TITAN!');
    expect(stripHtml).toContain('Pippin Jay');

    // v1 -> v3 automatic migration in localStorage
    const storage = new MemoryStorage();
    storage.setItem(
      'monkeys-law:campaign-progress:v1',
      JSON.stringify({
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: ['easter_golden_paw'],
      }),
    );
    const migrated = loadLocalCampaignProgress(storage);
    expect(migrated.completedChapters).toEqual(['ch1_crownhold_keep']);
    expect(CAMPAIGN_PROGRESS_STORAGE_KEY).toBe('monkeys-law:campaign-progress:v3');
    expect(storage.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY)).toBeTruthy();

    // v2 RPG progress merge
    const mergedV2 = mergeCampaignProgress(migrated, {
      completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids'],
      completedSideQuests: [],
      discoveredSecrets: ['easter_golden_paw'],
      partyGold: 240,
      unlockedNodeIds: ['node_ch1_keep', 'node_ch1b_rapids'],
      completedNodeIds: ['node_ch1_keep'],
    });
    expect(mergedV2.changed).toBe(true);
    expect(mergedV2.progress.schemaVersion).toBe(2);
    expect(mergedV2.progress.partyGold).toBe(240);
    expect(mergedV2.progress.unlockedNodeIds).toEqual(['node_ch1_keep', 'node_ch1b_rapids']);
  });

  it('preserves saved partyGold and heroProgress across initial fresh ROOM_STATE while allowing legitimate gold deductions', () => {
    const savedHero: HeroPveProgress = {
      level: 5,
      xp: 90,
      xpToNext: 220,
      statPoints: 2,
      stats: { str: 6, mag: 4, def: 5, agi: 3 },
      equippedWeaponId: 'iron_broadsword',
      equippedCompanionId: 'pippin_jay',
      unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
      unlockedCompanionIds: ['pippin_jay'],
      potions: 3,
      tonics: 1,
    };
    const saved = {
      schemaVersion: 2 as const,
      completedChapters: ['ch1_crownhold_keep'] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
      partyGold: 240,
      unlockedNodeIds: ['node_ch1_keep', 'node_crossroads_1'] as const,
      completedNodeIds: ['node_ch1_keep'] as const,
      heroProgress: savedHero,
    };

    // Uninitialized fresh room join (partyGold: 0, empty completed nodes, default Lv.1 hero) must NOT clobber saved gold or hero
    const freshRoomIncoming = {
      completedChapters: [] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
      partyGold: 0,
      unlockedNodeIds: ['node_ch1_keep'] as const,
      completedNodeIds: [] as const,
      heroProgress: {
        level: 1,
        xp: 0,
        xpToNext: 100,
        statPoints: 0,
        stats: { str: 1, mag: 1, def: 1, agi: 1 },
        equippedWeaponId: 'rusty_cleaver',
        equippedCompanionId: null,
        unlockedWeaponIds: ['rusty_cleaver'],
        unlockedCompanionIds: [],
        potions: 1,
        tonics: 0,
      },
      forgedGear: [] as const,
    };
    const afterFreshJoin = mergeCampaignProgress(saved, freshRoomIncoming);
    expect(afterFreshJoin.progress.partyGold).toBe(240);
    expect(afterFreshJoin.progress.heroProgress?.level).toBe(5);

    // Legitimate gold deduction during active shop purchase or Crossroads (spending down to 180G or 0G) MUST apply
    const afterShopSpend = mergeCampaignProgress(saved, {
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 180,
      completedNodeIds: ['node_ch1_keep'],
      heroProgress: { ...savedHero, potions: 4 },
    });
    expect(afterShopSpend.changed).toBe(true);
    expect(afterShopSpend.progress.partyGold).toBe(180);
    expect(afterShopSpend.progress.heroProgress?.potions).toBe(4);

    // Even spending the final gold to 0G on a fresh campaign with a potion buy must apply
    const freshBuyer = {
      schemaVersion: 2 as const,
      completedChapters: [] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
      partyGold: 30,
    };
    const afterBuyingLastGold = mergeCampaignProgress(freshBuyer, {
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 0,
      heroProgress: {
        level: 1,
        xp: 0,
        xpToNext: 100,
        statPoints: 0,
        stats: { str: 1, mag: 1, def: 1, agi: 1 },
        equippedWeaponId: 'rusty_cleaver',
        equippedCompanionId: null,
        unlockedWeaponIds: ['rusty_cleaver'],
        unlockedCompanionIds: [],
        potions: 2,
        tonics: 0,
      },
    });
    expect(afterBuyingLastGold.progress.partyGold).toBe(0);
    expect(afterBuyingLastGold.progress.heroProgress?.potions).toBe(2);
  });

  it('wires WorldMapOverlay drawer onSelectNode/onEnterNode/onClose, isolates non-host heroProgress, enforces stat cap 30, and guards weapon buy by levelReq', () => {
    const onSelectNode = vi.fn();
    const onEnterNode = vi.fn();
    const onClose = vi.fn();
    const hostHero: HeroPveProgress = {
      level: 8,
      xp: 40,
      xpToNext: 340,
      statPoints: 3,
      stats: { str: 30, mag: 29, def: 10, agi: 8 },
      equippedWeaponId: 'iron_broadsword',
      equippedCompanionId: 'pippin_jay',
      unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
      unlockedCompanionIds: ['pippin_jay'],
      potions: 4,
      tonics: 2,
    };
    const crossroadsPveState = makePveState({
      currentNodeId: 'node_crossroads_1',
      unlockedNodeIds: ['node_ch1_keep', 'node_crossroads_1'],
      completedNodeIds: ['node_ch1_keep'],
      partyGold: 240,
      heroProgress: { host_p1: hostHero },
    });

    // 1. WorldMapOverlay drawer dispatches onEnterNode and closes cleanly when entering unlocked Crossroads
    const drawerTree = captureElementTree('en', () =>
      createElement(WorldMapOverlay, {
        pveState: crossroadsPveState,
        localPlayerId: 'host_p1',
        isHost: true,
        variant: 'drawer',
        onSelectNode,
        onEnterNode,
        onClose,
      }),
    );
    const enterBtn = findElements(
      drawerTree,
      (el) => el.props['data-testid'] === 'world-map-enter-btn',
    )[0];
    (enterBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onEnterNode).toHaveBeenCalledWith('node_crossroads_1');
    expect(onClose).toHaveBeenCalledTimes(1);

    // 2. Non-host guest NEVER inherits Host's heroProgress when pveState.heroProgress[guestId] is missing
    const guestHtml = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState: crossroadsPveState,
        localPlayerId: 'guest_p2',
        isHost: false,
      }),
    );
    expect(guestHtml).toContain('Lv.1');
    expect(guestHtml).not.toContain('Lv.8');
    expect(guestHtml).not.toContain('3 pts available');

    // 3. Non-host v2 heroProgress sync is allowed in LOBBY_WARMUP (v1 without heroProgress stays blocked)
    expect(
      shouldSyncCampaignProgressInPhase(true, false, 'LOBBY_WARMUP', {
        schemaVersion: 2,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        heroProgress: hostHero,
      }),
    ).toBe(true);
    expect(
      shouldSyncCampaignProgressInPhase(true, false, 'LOBBY_WARMUP', {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
      }),
    ).toBe(false);

    // 4. HeroStatsPanel enforces server cap of 30 (STR=30 disabled, MAG=29 enabled)
    const statsTree = captureElementTree('en', () =>
      createElement(HeroStatsPanel, {
        heroProgress: hostHero,
        partyGold: 240,
        canAllocate: true,
        onAllocateStat: () => {},
      }),
    );
    const strBtn = findElements(statsTree, (el) => el.props['data-testid'] === 'alloc-stat-str')[0];
    const magBtn = findElements(statsTree, (el) => el.props['data-testid'] === 'alloc-stat-mag')[0];
    expect(strBtn?.props['disabled']).toBe(true);
    expect(magBtn?.props['disabled']).toBe(false);

    // 5. BlacksmithArmoryModal disables Buy on high-level weapons for a Lv.1 hero even with 9999G
    const lv1Hero: HeroPveProgress = {
      level: 1,
      xp: 0,
      xpToNext: 100,
      statPoints: 0,
      stats: { str: 1, mag: 1, def: 1, agi: 1 },
      equippedWeaponId: 'rusty_cleaver',
      equippedCompanionId: null,
      unlockedWeaponIds: ['rusty_cleaver'],
      unlockedCompanionIds: [],
      potions: 1,
      tonics: 0,
    };
    const armoryTree = captureElementTree('en', () =>
      createElement(BlacksmithArmoryModal, {
        heroProgress: lv1Hero,
        partyGold: 9999,
        forgedGear: [],
        initialTab: 'weapons',
        onEquipLoadout: () => {},
        onBuyItem: () => {},
        onClose: () => {},
      }),
    );
    const buyButtons = findElements(
      armoryTree,
      (el) => el.type === 'button' && extractNodeText(el).startsWith('Buy ('),
    );
    // At least one Lv.1 shop weapon is buyable, while higher levelReq weapons are disabled
    expect(buyButtons.some((btn) => btn.props['disabled'] === false)).toBe(true);
    expect(buyButtons.some((btn) => btn.props['disabled'] === true)).toBe(true);
  });

  it('renders frameless 4-hero belt-scroll top party HUD with medallions, hand-inked GO! arrow, and bottom-center BossHealthBar', () => {
    const baseHero = {
      color: '#FF595E',
      isBot: false,
      isHost: false,
      connected: true,
      lifecycle: 'ALIVE' as const,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      aimX: 1,
      aimY: 0,
      radius: 22,
      scale: 1,
      dashing: false,
      dashCooldownRatio: 0,
      abilityCooldownRatio: 0,
      fallProgress: 0,
      score: 0,
      badgeEmoji: null,
      invertControls: false,
      slippery: false,
      impulseImmune: false,
      fighterId: 'bramble' as const,
      damagePct: 0,
      stocks: 3,
      facing: 1 as const,
      grounded: true,
      jumpsLeft: 1,
      actionState: 'idle' as const,
      actionTick: 0,
      attackDir: null,
      shieldHp: 100,
      hitstunTicks: 0,
      invulnTicks: 0,
      chargeRatio: 0,
      heldItem: null,
      heldItemUses: 0,
      koType: null,
      hp: 200,
      maxHp: 264,
      mana: 80,
      maxMana: 100,
    };

    const partyHtml = renderWithLocale(
      'en',
      createElement(PvePartyHudCards, {
        heroDockPlayers: [
          { ...baseHero, id: 'p1', name: 'ZestySlammer', isHost: true, level: 21, tonics: 2 },
          { ...baseHero, id: 'p2', name: 'VoltBot', color: '#22C55E', level: 19, potions: 3 },
          {
            ...baseHero,
            id: 'p3',
            name: 'GoliathBot',
            color: '#EF4444',
            level: 30,
            companionId: 'pippin_jay',
          },
          { ...baseHero, id: 'p4', name: 'PeachyBot', color: '#38BDF8', level: 36 },
        ],
        pveState: makePveState({ stageStyle: 'belt_scroll', partyGold: 270 }),
        resolvedLocalId: 'p3',
      }),
    );

    expect(partyHtml.match(/data-testid="pve-hero-card-p[1-4]"/g)).toEqual([
      'data-testid="pve-hero-card-p3"',
      'data-testid="pve-hero-card-p1"',
      'data-testid="pve-hero-card-p2"',
      'data-testid="pve-hero-card-p4"',
    ]);
    expect(partyHtml).toContain('aria-label="GoliathBot &lt;3&gt; · YOU"');
    expect(partyHtml.match(/data-testid="pve-hero-gold-row"/g)).toHaveLength(1);
    expect(partyHtml).toContain('ZestySlammer &lt;1&gt;');
    expect(partyHtml).toContain('VoltBot &lt;2&gt;');
    expect(partyHtml).toContain('GoliathBot &lt;3&gt;');
    expect(partyHtml).toContain('PeachyBot &lt;4&gt;');
    expect(partyHtml).toContain('Lv.21');
    expect(partyHtml).toContain('Lv.36');
    expect(partyHtml).toContain('data-testid="pve-empty-medallion-slot"');
    expect(partyHtml).not.toContain('NADA');
    expect(partyHtml).toContain('270');
    expect(partyHtml).not.toContain('va-pve-hero-card');
    expect(partyHtml).toContain('src="/art/fighters/fighter-bramble.webp"');
    expect(partyHtml).toContain('alt="ZestySlammer"');

    const goHtml = renderWithLocale(
      'en',
      createElement(GoArrowBanner, {
        scrollBounds: {
          minX: -600,
          maxX: 600,
          locked: false,
          goArrow: true,
          zoneIndex: 1,
          totalZones: 3,
        },
      }),
    );
    expect(goHtml).toContain('data-direction="right"');
    expect(goHtml).toContain('role="status"');
    expect(goHtml).toContain('GO! ➔');

    // Duplicate "GO! ➔ ADVANCE!" toast pill is suppressed while the hand-inked GO! arrow is visible
    const suppressedToastHtml = renderWithLocale(
      'en',
      createElement(CombatAlertOverlays, {
        phase: 'ROUND_ACTIVE',
        isPveActive: true,
        isBeltScrollHud: true,
        isMatchActivePhase: true,
        hasActiveBoss: false,
        suddenDeath: false,
        pveState: makePveState({
          stageStyle: 'belt_scroll',
          scrollBounds: {
            minX: -600,
            maxX: 600,
            locked: false,
            goArrow: true,
            zoneIndex: 1,
            totalZones: 3,
          },
        }),
        arenaEvents: [
          {
            id: 'storm',
            kind: 'lightning_storm',
            phase: 'telegraph',
            progress: 0.5,
            timeLeftSec: 2,
          },
        ],
        toasts: [{ id: 1, text: 'GO! ➔ ADVANCE!', tone: 'hype', icon: '➡️' }],
        connectionState: 'connected',
        errorBanner: null,
        onDismissError: () => undefined,
      }),
    );
    expect(suppressedToastHtml).toContain('src="/art/events/lightning_storm.webp"');
    expect(suppressedToastHtml).toContain('Thunderstorm Strike');
    expect(suppressedToastHtml).toContain('INCOMING');
    expect(suppressedToastHtml).toContain('2s');
    expect(suppressedToastHtml).toContain('data-testid="go-arrow-banner"');
    expect(suppressedToastHtml).not.toContain('data-testid="combat-toast-banner"');
    expect(suppressedToastHtml).not.toContain('ADVANCE!');

    const beltBossHtml = renderWithLocale(
      'en',
      createElement(BossHealthBar, {
        activeBoss: {
          ...baseHero,
          id: 'e_boss',
          name: 'Iron Duke',
          team: 'enemies',
          role: 'boss',
          enemyKind: 'archon_null',
          hp: 510,
          maxHp: 780,
          bossPhase: 2,
          bossEnraged: true,
        },
        isBeltScrollHud: true,
      }),
    );
    expect(beltBossHtml).toContain('data-testid="boss-health-bar-belt"');
    expect(beltBossHtml).toContain('data-testid="pve-boss-medallion"');
    expect(beltBossHtml).toContain('/art/bosses/boss-archon-null.webp');
    expect(beltBossHtml).toContain('bottom-3');
    expect(beltBossHtml).toContain('510 / 780');

    // LobbyFighterPickerTray renders distinct Skill 2 recovery description instead of fighter title
    const pickerEnHtml = renderWithLocale(
      'en',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'bramble',
        onSelectFighter: () => {},
        onClose: () => {},
      }),
    );
    expect(pickerEnHtml).toContain('Rising Thorn Uppercut');
    expect(pickerEnHtml).toContain('spiraling thornblade slash');
    const pickerZhHtml = renderWithLocale(
      'zh-CN',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'bramble',
        onSelectFighter: () => {},
        onClose: () => {},
      }),
    );
    expect(pickerZhHtml).toContain('升空荆棘斩');
    expect(pickerZhHtml).toContain('挥舞荆棘长剑螺旋升空斩击敌人');
  });

  it('WorldMapOverlay enforces size-contained 16:9 canvas, opaque backdrop scrim, visible Lv.1 stat bars, co-op node sync, and flush Story CG portraits', () => {
    const mapHtml = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState: makePveState({
          currentNodeId: 'node_ch1_keep',
          unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep'],
        }),
        localPlayerId: 'p1',
        isHost: false,
      }),
    );

    expect(mapHtml).toContain('bg-[#07100a]');
    expect(mapHtml).not.toContain('bg-[#07100a]/86');
    expect(mapHtml).not.toContain('bg-[#07100a]/94');
    expect(mapHtml).not.toContain('backdrop-blur');
    expect(mapHtml).not.toContain('max-w-6xl');
    expect(mapHtml).toContain('data-testid="pve-world-map-overlay"');
    expect(mapHtml).toContain('data-testid="pve-world-map-stage"');
    expect(mapHtml).toContain('data-testid="world-map-title-ribbon"');
    expect(mapHtml).toContain('data-testid="world-map-purse"');
    expect(mapHtml).toContain('data-testid="world-map-detail-plaque"');
    expect(mapHtml).toContain('data-testid="pve-hero-stats-panel"');
    expect(mapHtml).toContain('[container-type:size]');
    expect(mapHtml).toContain('data-testid="world-map-canvas"');
    expect(mapHtml).toContain('100cqw');
    expect(mapHtml).toContain('100cqh');
    expect(mapHtml).toContain('min-w-[10px]');

    const marchedMapHtml = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState: makePveState({
          currentNodeId: 'node_shop_keep',
          unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep'],
        }),
        localPlayerId: 'p1',
        isHost: false,
      }),
    );
    expect(marchedMapHtml).toContain('data-testid="map-node-node_shop_keep" aria-pressed="true"');

    const storyHtml = renderWithLocale(
      'en',
      createElement(StoryBriefingModal, {
        pveState: makePveState(),
        timeLeftSec: 25,
        isHost: true,
        onAdvanceStory: () => {},
        onSkipStory: () => {},
      }),
    );
    expect(storyHtml).toContain('data-testid="story-cg-portrait"');
    expect(storyHtml).toContain('bottom-0');
    expect(storyHtml).not.toContain('bottom-[152px]');
  });

  it('WorldMapOverlay selection sync never resurrects stale guest selection across A -> B -> A transitions', () => {
    const stepNodes: readonly PveWorldMapNodeId[] = [
      'node_ch1_keep',
      'node_ch1_keep',
      'node_ch2_canopy',
      'node_ch1_keep',
    ];
    const settledSelections: Array<{
      readonly step: number;
      readonly currentNodeId: PveWorldMapNodeId;
      readonly selectedNodeId: PveWorldMapNodeId;
    }> = [];
    let syncedStep2 = false;
    let syncedStep3 = false;

    function TransitionHarness() {
      const [step, setStep] = useState(0);
      const currentNodeId = stepNodes[step]!;
      const [selectedNodeId, setSelectedNodeId] = useSyncedWorldMapSelection(currentNodeId);

      if (step === 0) {
        settledSelections.push({ step, currentNodeId, selectedNodeId });
        setSelectedNodeId('node_shop_keep');
        setStep(1);
        return null;
      }
      if (step === 1) {
        settledSelections.push({ step, currentNodeId, selectedNodeId });
        setStep(2);
        return null;
      }
      if (step === 2) {
        if (!syncedStep2) {
          syncedStep2 = true;
          return null;
        }
        settledSelections.push({ step, currentNodeId, selectedNodeId });
        setStep(3);
        return null;
      }
      if (!syncedStep3) {
        syncedStep3 = true;
        return null;
      }
      settledSelections.push({ step, currentNodeId, selectedNodeId });
      return null;
    }

    renderToStaticMarkup(createElement(TransitionHarness));

    expect(settledSelections).toEqual([
      { step: 0, currentNodeId: 'node_ch1_keep', selectedNodeId: 'node_ch1_keep' },
      { step: 1, currentNodeId: 'node_ch1_keep', selectedNodeId: 'node_shop_keep' },
      { step: 2, currentNodeId: 'node_ch2_canopy', selectedNodeId: 'node_ch2_canopy' },
      { step: 3, currentNodeId: 'node_ch1_keep', selectedNodeId: 'node_ch1_keep' },
    ]);
  });

  it('WorldMapOverlay renders all 6 Kingdoms and Sanctuary Town node services preview with Enter Sanctuary Town CTA', () => {
    const onEnterNode = vi.fn();
    const townNodeState = makePveState({
      currentNodeId: 'node_town_oakhaven',
      unlockedNodeIds: ['node_ch1_keep', 'node_town_oakhaven'],
    });
    const html = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState: townNodeState,
        localPlayerId: 'p1',
        isHost: true,
        onEnterNode,
      }),
    );
    expect(html).not.toContain('backdrop-blur');
    expect(html).not.toContain('max-w-6xl');
    for (const kingdom of PVE_KINGDOMS) {
      expect(html).toContain(kingdom.name);
    }
    expect(html).toContain('data-testid="map-node-node_town_oakhaven"');
    expect(html).toContain('data-testid="world-map-town-services-preview"');
    expect(html).toContain('Sanctuary Town');
    expect(html).toContain('Enter Sanctuary Town');

    const tree = captureElementTree('en', () =>
      createElement(WorldMapOverlay, {
        pveState: townNodeState,
        localPlayerId: 'p1',
        isHost: true,
        onEnterNode,
      }),
    );
    const enterBtn = findElements(
      tree,
      (el) => el.props['data-testid'] === 'world-map-enter-btn',
    )[0];
    (enterBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onEnterNode).toHaveBeenCalledWith('node_town_oakhaven');
  });

  it('TownHubOverlay renders Sanctuary Town backdrop, NPC Dialogue Plaza, Hearth Tavern buffs, Guild Bounty Board, Curio Peddler & Forge, and v3 persistence', () => {
    const onTalkNpc = vi.fn();
    const onOrderMeal = vi.fn();
    const onAcceptBounty = vi.fn();
    const onClaimBounty = vi.fn();
    const onBuyCurio = vi.fn();
    const onLeaveTown = vi.fn();
    const townPveState = makePveState({
      currentTownId: 'town_oakhaven',
      partyGold: 220,
      talkedNpcIds: ['innkeeper_mira'],
      activeTownBuff: 'stormbrew_tea',
      activeBounties: [
        { bountyId: 'bounty_ironpaw_sweep', progress: 20, completed: true },
        { bountyId: 'bounty_canopy_culling', progress: 0, completed: false },
      ],
      completedBountyIds: [],
      purchasedCurioIds: ['curio_spirit_bond'],
    });

    // 1. Townfolk & Lore Plaza (NPCs)
    const npcsHtml = renderWithLocale(
      'en',
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'npcs',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    expect(npcsHtml).toContain('data-testid="pve-town-hub-overlay"');
    expect(npcsHtml).toContain('/art/story/town-oakhaven.webp');
    expect(npcsHtml).toContain('/art/story/npc-elder-rowan.webp');
    expect(npcsHtml).toContain('Oakhaven Frontier');
    expect(npcsHtml).toContain('Stormbrew Ginger Tea');
    expect(npcsHtml).toContain('Return to Kingdom Map');
    expect(npcsHtml).not.toContain('backdrop-blur');

    const npcsTree = captureElementTree('en', () =>
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'npcs',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    const talkRowanBtn = findElements(
      npcsTree,
      (el) => el.props['data-testid'] === 'town-talk-npc-elder_rowan',
    )[0];
    (talkRowanBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onTalkNpc).toHaveBeenCalledWith('elder_rowan');

    const leaveBtn = findElements(
      npcsTree,
      (el) => el.props['data-testid'] === 'town-leave-btn',
    )[0];
    (leaveBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onLeaveTown).toHaveBeenCalledTimes(1);

    // 2. Hearth Tavern (Inn)
    const innHtml = renderWithLocale(
      'zh-CN',
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'inn',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    for (const buff of PVE_TOWN_BUFF_CATALOG) {
      expect(innHtml).toContain(buff.nameZh);
    }
    expect(innHtml).toContain('data-testid="town-meal-active-stormbrew_tea"');
    const innTree = captureElementTree('en', () =>
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'inn',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    const stewBtn = findElements(
      innTree,
      (el) => el.props['data-testid'] === 'town-meal-hearth_stew',
    )[0];
    (stewBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onOrderMeal).toHaveBeenCalledWith('hearth_stew');

    // 3. Guild Bounty Board (Bounties)
    const bountiesTree = captureElementTree('en', () =>
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'bounties',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    const claimBtn = findElements(
      bountiesTree,
      (el) => el.props['data-testid'] === 'town-claim-bounty-bounty_ironpaw_sweep',
    )[0];
    (claimBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onClaimBounty).toHaveBeenCalledWith('bounty_ironpaw_sweep');

    const acceptBtn = findElements(
      bountiesTree,
      (el) => el.props['data-testid'] === 'town-accept-bounty-bounty_prop_demolition',
    )[0];
    (acceptBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAcceptBounty).toHaveBeenCalledWith('bounty_prop_demolition');

    // 4. Curio Peddler & Forge (Market)
    const marketHtml = renderWithLocale(
      'en',
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'market',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    expect(marketHtml).toContain('Sold Out');
    expect(marketHtml).toContain('data-testid="town-open-armory-btn"');
    const marketTree = captureElementTree('en', () =>
      createElement(TownHubOverlay, {
        pveState: townPveState,
        localPlayerId: 'p1',
        isHost: true,
        initialTab: 'market',
        onTalkNpc,
        onOrderMeal,
        onAcceptBounty,
        onClaimBounty,
        onBuyCurio,
        onLeaveTown,
      }),
    );
    const buyCurioBtn = findElements(
      marketTree,
      (el) => el.props['data-testid'] === 'town-buy-curio-curio_training_tome',
    )[0];
    (buyCurioBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onBuyCurio).toHaveBeenCalledWith('curio_training_tome');

    // 5. PveObjectiveHud displays active Meal Buff & Guild Bounties
    const hudHtml = renderWithLocale(
      'en',
      createElement(PveObjectiveHud, {
        pveState: makePveState({
          missionId: 'ch1_crownhold_keep',
          activeTownBuff: 'hearth_stew',
          activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 9, completed: false }],
          scrollBounds: {
            minX: 0,
            maxX: 1600,
            locked: true,
            goArrow: false,
            zoneIndex: 2,
            totalZones: 5,
          },
        }),
      }),
    );
    expect(hudHtml).toContain('data-testid="pve-hud-town-buff"');
    expect(hudHtml).toContain('Frontier Hearth Stew');
    expect(hudHtml).toContain('data-testid="pve-hud-bounties"');
    expect(hudHtml).toContain('9/20');

    // 6. Schema v3 localStorage persistence, merge, reveal reset, and wsProtocol sync
    expect(shouldClearRevealCards('PVE_TOWN')).toBe(true);
    const storage = new MemoryStorage();
    const mergedV3 = mergeAndPersistCampaignProgress(
      loadLocalCampaignProgress(storage),
      {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 150,
        talkedNpcIds: ['elder_rowan'],
        activeTownBuff: 'hearth_stew',
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 12, completed: false }],
        completedBountyIds: ['bounty_canopy_culling'],
        purchasedCurioIds: ['curio_training_tome'],
      },
      storage,
    );
    expect(mergedV3.progress.schemaVersion).toBe(3);
    expect(loadLocalCampaignProgress(storage)).toEqual(mergedV3.progress);
    const syncMsg = buildV4SyncCampaignProgressMessage(mergedV3.progress);
    expect(syncMsg.schemaVersion).toBe(3);
    expect(syncMsg.talkedNpcIds).toEqual(['elder_rowan']);
    expect(syncMsg.activeTownBuff).toBe('hearth_stew');
    expect(syncMsg.activeBounties).toHaveLength(1);
    expect(syncMsg.completedBountyIds).toEqual(['bounty_canopy_culling']);
    expect(syncMsg.purchasedCurioIds).toEqual(['curio_training_tome']);
  });

  it('clears persisted activeTownBuff in authoritative non-lobby PvE phases even when talkedNpcIds & completedBountyIds are empty, while preserving unsynced LOBBY_WARMUP buffs', () => {
    const storage = new MemoryStorage();

    // 1. Reproduce counterexample #3: host orders hearth_stew in town with empty talkedNpcIds & completedBountyIds
    const townOrderPve = makePveState({
      completedChapters: ['ch1_crownhold_keep'],
      completedNodeIds: ['node_ch1_keep', 'node_town_oakhaven'],
      partyGold: 155,
      currentTownId: 'town_oakhaven',
      activeTownBuff: 'hearth_stew',
    });
    const afterOrder = mergeAndPersistCampaignProgress(
      loadLocalCampaignProgress(storage),
      extractIncomingFromPveState(townOrderPve, 'h1', 'PVE_TOWN'),
      storage,
    );
    expect(afterOrder.progress.activeTownBuff).toBe('hearth_stew');
    expect(loadLocalCampaignProgress(storage).activeTownBuff).toBe('hearth_stew');

    // 2. Host wipes in chapter (CAMPAIGN_DEFEAT) -> server omits activeTownBuff, talkedNpcIds, completedBountyIds
    const defeatPve = makePveState({
      completedChapters: ['ch1_crownhold_keep'],
      completedNodeIds: ['node_ch1_keep', 'node_town_oakhaven'],
      partyGold: 155,
    });
    const defeatIncoming = extractIncomingFromPveState(defeatPve, 'h1', 'CAMPAIGN_DEFEAT');
    expect(defeatIncoming.activeTownBuff).toBeNull();
    const afterDefeat = mergeAndPersistCampaignProgress(
      afterOrder.progress,
      defeatIncoming,
      storage,
    );
    expect(afterDefeat.changed).toBe(true);
    expect(afterDefeat.progress.activeTownBuff).toBeUndefined();
    // Crucial: localStorage itself MUST persist the cleared buff so LOBBY_WARMUP never re-syncs it!
    expect(loadLocalCampaignProgress(storage).activeTownBuff).toBeUndefined();
    expect(
      buildV4SyncCampaignProgressMessage(loadLocalCampaignProgress(storage)).activeTownBuff,
    ).toBe(undefined);

    // 3. Also clears on CHAPTER_COMPLETE, CAMPAIGN_VICTORY, WORLD_MAP, and PVE_TOWN even for a fresh zero-gold / zero-chapter hero!
    for (const phase of [
      'CHAPTER_COMPLETE',
      'CAMPAIGN_VICTORY',
      'CAMPAIGN_DEFEAT',
      'WORLD_MAP',
      'PVE_TOWN',
    ] as const) {
      const freshStorage = new MemoryStorage();
      saveLocalCampaignProgress(
        {
          schemaVersion: 3,
          completedChapters: [],
          completedSideQuests: [],
          discoveredSecrets: [],
          activeTownBuff: 'ember_roast',
        },
        freshStorage,
      );
      const wireEmptyNonLobby = makePveState({
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 0,
      });
      const cleared = mergeAndPersistCampaignProgress(
        loadLocalCampaignProgress(freshStorage),
        extractIncomingFromPveState(wireEmptyNonLobby, 'h1', phase),
        freshStorage,
      );
      expect(cleared.progress.activeTownBuff).toBeUndefined();
      expect(loadLocalCampaignProgress(freshStorage).activeTownBuff).toBeUndefined();
    }

    // 4. Unsynced local activeTownBuff MUST NOT be wiped in LOBBY_WARMUP before SYNC_CAMPAIGN_PROGRESS runs
    const lobbyStorage = new MemoryStorage();
    saveLocalCampaignProgress(
      {
        schemaVersion: 3,
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 200,
        activeTownBuff: 'hearth_stew',
      },
      lobbyStorage,
    );
    const freshLobbyWire = makePveState({
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 0,
    });
    const afterFreshLobby = mergeAndPersistCampaignProgress(
      loadLocalCampaignProgress(lobbyStorage),
      extractIncomingFromPveState(freshLobbyWire, 'h1', 'LOBBY_WARMUP'),
      lobbyStorage,
    );
    expect(afterFreshLobby.progress.activeTownBuff).toBe('hearth_stew');
    expect(loadLocalCampaignProgress(lobbyStorage).activeTownBuff).toBe('hearth_stew');

    // Even when a LOBBY_WARMUP room has existing non-empty progress before host sync runs, LOBBY_WARMUP preserves local activeTownBuff
    const populatedLobbyWire = makePveState({
      completedChapters: ['ch1_crownhold_keep'],
      partyGold: 120,
    });
    const afterPopulatedLobby = mergeAndPersistCampaignProgress(
      loadLocalCampaignProgress(lobbyStorage),
      extractIncomingFromPveState(populatedLobbyWire, 'h1', 'LOBBY_WARMUP'),
      lobbyStorage,
    );
    expect(afterPopulatedLobby.progress.activeTownBuff).toBe('hearth_stew');
    expect(loadLocalCampaignProgress(lobbyStorage).activeTownBuff).toBe('hearth_stew');

    // 5. Direct 2-arg extractIncomingFromPveState (without phase) preserves fresh-room buff while clearing non-fresh rooms
    const after2ArgFresh = mergeCampaignProgress(
      loadLocalCampaignProgress(lobbyStorage),
      extractIncomingFromPveState(freshLobbyWire, 'h1'),
    );
    expect(after2ArgFresh.progress.activeTownBuff).toBe('hearth_stew');
    const after2ArgDefeat = mergeCampaignProgress(
      loadLocalCampaignProgress(lobbyStorage),
      extractIncomingFromPveState(defeatPve, 'h1'),
    );
    expect(after2ArgDefeat.progress.activeTownBuff).toBeUndefined();
  });
});
