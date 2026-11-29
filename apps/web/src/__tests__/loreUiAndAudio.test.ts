import {
  CHALLENGER_FIGHTER_IDS,
  ENEMY_ARCHETYPE_CATALOG,
  FIGHTER_IDS,
  LOCAL_TOWN_RESIDENT_DEFS,
  MAIN_CAMPAIGN_CHAPTERS,
  PVE_NPC_CATALOG,
  PVE_TOWN_CATALOG,
  SIDE_QUEST_MISSIONS,
  SOVEREIGN_SEAL_DEFS,
  createInitialEpochState,
} from '@monkeys-law/shared';
import type { PackedPlayer, PackedPveState, TownInteractivePropDef } from '@monkeys-law/shared';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ALL_ANNOUNCER_VOICE_IDS,
  ALL_BGM_TRACK_IDS,
  ALL_STORY_CLIP_IDS,
  getBgmAudioPath,
  resolveAnnouncerAudioPath,
  resolveLoreBgmTrack,
  resolveStoryClipAudioPath,
} from '../audio/audioLoreCatalog.js';
import { SfxEngine } from '../audio/sfxEngine.js';
import { I18nProvider } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import {
  EPOCH_PROFILE_ID_RE,
  VESPER_SKETCH_BRAWL_MATCHES_REQUIRED,
  incrementSketchBrawlMatchCount,
  loadOrCreateEpochProfileId,
  loadSketchBrawlMatchCount,
} from '../storage.js';
import { CampaignCodexModal } from '../ui/CampaignCodexModal.js';
import { StoryBriefingModal } from '../ui/StoryBriefingModal.js';
import {
  isUninitializedIncomingProgress,
  mergeCampaignProgress,
} from '../ui/app/campaignProgressMerge.js';
import {
  buildV4SyncCampaignProgressMessage,
  isFreshDefaultEpochState,
  mergeConservedEpochState,
  parseConservedEpochState,
  sameEpochOrCutsceneState,
  withSketchBrawlVesperUnlock,
} from '../ui/app/epochProgressMerge.js';
import {
  isInteractiveCutsceneActive,
  isModalBlockingPhase,
  isWalkableTownPhase,
} from '../ui/app/phaseFlags.js';
import { shouldSyncCampaignProgressInPhase } from '../ui/app/pveSessionHelpers.js';
import { CutsceneSkipOverlay } from '../ui/banners/CutsceneSkipOverlay.js';
import { PveHeroPortrait } from '../ui/banners/PveHeroPortrait.js';
import { PveHeroStatusStrip } from '../ui/banners/PveHeroStatusStrip.js';
import { FighterAvatar } from '../ui/icons/FighterAvatar.js';
import { LobbyFighterPickerTray } from '../ui/lobby/LobbyFighterPickerTray.js';
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../ui/shared/fighterUnlockHelpers.js';
import { ChallengerFighterCard } from '../ui/start/ChallengerFighterCard.js';
import {
  resolveStoryCgBackdrop,
  resolveStoryPortrait,
  resolveTownBackdrop,
} from '../ui/story/storyCgCatalog.js';
import { RiftCrucibleGateModal } from '../ui/town/RiftCrucibleGateModal.js';
import { TownHubOverlay } from '../ui/town/TownHubOverlay.js';
import { WalkableTownHud } from '../ui/town/WalkableTownHud.js';
import { WalkableTownPropDrawer } from '../ui/town/WalkableTownPropDrawer.js';
import {
  findNearbyWalkableProp,
  isPlayerInPropRange,
  resolveTownCycleLayer,
} from '../ui/town/walkableTownHelpers.js';
import { CrossroadsBargainModal } from '../ui/worldMap/CrossroadsBargainModal.js';

class MemoryStorage {
  private readonly store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

function makeTestPlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Hero',
    color: '#ff6b6b',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 100,
    y: 100,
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
    badgeEmoji: '',
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
    stocks: 3,
    hp: 100,
    maxHp: 100,
    facing: 1,
    grounded: true,
    jumpsLeft: 2,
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
    ...overrides,
  };
}

function renderLocale(locale: Locale, element: ReactElement): string {
  return renderToStaticMarkup(createElement(I18nProvider, { initialLocale: locale }, element));
}

function makeBasePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠堡垒',
    difficulty: 'normal',
    isSideQuest: false,
    waveIndex: 0,
    totalWaves: 1,
    enemiesRemaining: 0,
    enemiesDefeatedTotal: 0,
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 0,
    ...overrides,
  };
}

describe('Lore expansion multimodal asset & audio wiring', () => {
  it('fixes M0 F2 CG mapping and resolves all 5 new CG/town webps, oracle monolith, and all 6 local town resident portraits', () => {
    expect(resolveStoryCgBackdrop('ch2_emerald_canopy')).toBe('/art/story/cg-crownlands.webp');
    expect(resolveStoryCgBackdrop('sq_sprite_sanctuary')).toBe('/art/story/cg-crownlands.webp');
    expect(resolveStoryCgBackdrop('ch3_sky_citadel')).toBe('/art/story/cg-high-peaks.webp');
    expect(resolveStoryCgBackdrop('ch_2c_sunspire_caravan')).toBe('/art/story/cg-sunspire.webp');
    expect(resolveStoryCgBackdrop('ch_3c_clockwork_docks')).toBe('/art/story/cg-brass-harbor.webp');
    expect(resolveStoryCgBackdrop('ch17_shattered_chancellery')).toBe(
      '/art/story/cg-act5-convergence.webp',
    );
    expect(resolveStoryCgBackdrop('ch20_unwritten_dawn')).toBe(
      '/art/story/cg-act5-convergence.webp',
    );

    expect(resolveTownBackdrop('town_cinder_undercity')).toBe(
      '/art/story/town-cinder-undercity.webp',
    );
    expect(resolveTownBackdrop('town_starlight_cloister')).toBe(
      '/art/story/town-starlight-cloister.webp',
    );

    const oracle = resolveStoryPortrait('oracle');
    expect(oracle.kind).toBe('oracle');
    expect(oracle.src).toBe('/art/story/npc-oracle-monolith.webp');

    for (const resident of LOCAL_TOWN_RESIDENT_DEFS) {
      const resolved = resolveStoryPortrait(resident.id);
      expect(resolved.src).toBe(resident.portraitPath);
      expect(resolved.src).toMatch(/^\/art\/story\/npc-.*\.webp$/);
    }
  });

  it('wires bgm-rewind, bgm-vellum, lore story VO, and lore announcer callouts in en and zh-CN', () => {
    expect(ALL_BGM_TRACK_IDS).toContain('rewind');
    expect(ALL_BGM_TRACK_IDS).toContain('vellum');
    expect(getBgmAudioPath('rewind')).toBe('/audio/bgm/bgm-rewind.mp3');
    expect(getBgmAudioPath('vellum')).toBe('/audio/bgm/bgm-vellum.mp3');

    expect(
      resolveLoreBgmTrack('PVE_TOWN', false, null, {
        cycle: 'chronicle_2',
        currentTownId: 'town_starlight_cloister',
      }),
    ).toBe('rewind');
    expect(
      resolveLoreBgmTrack('ROUND_ACTIVE', true, 'ch20_unwritten_dawn', {
        activeBossKind: 'censor_vellum',
      }),
    ).toBe('vellum');

    expect(ALL_STORY_CLIP_IDS).toContain('rewind-intro');
    expect(ALL_STORY_CLIP_IDS).toContain('act5-intro');
    expect(resolveStoryClipAudioPath('rewind-intro', 'en')).toBe('/audio/story/rewind-intro.mp3');
    expect(resolveStoryClipAudioPath('rewind-intro', 'zh-CN')).toBe(
      '/audio/story/zh/rewind-intro.mp3',
    );
    expect(resolveStoryClipAudioPath('act5-intro', 'en')).toBe('/audio/story/act5-intro.mp3');
    expect(resolveStoryClipAudioPath('act5-intro', 'zh-CN')).toBe('/audio/story/zh/act5-intro.mp3');

    expect(ALL_ANNOUNCER_VOICE_IDS).toContain('sovereign_awakening');
    expect(ALL_ANNOUNCER_VOICE_IDS).toContain('epochal_rewind');
    expect(ALL_ANNOUNCER_VOICE_IDS).toContain('seal_resonance');
    expect(resolveAnnouncerAudioPath('sovereign_awakening', 'en')).toBe(
      '/audio/announcer/sovereign-awakening.mp3',
    );
    expect(resolveAnnouncerAudioPath('sovereign_awakening', 'zh-CN')).toBe(
      '/audio/announcer/zh/sovereign-awakening.mp3',
    );
    expect(resolveAnnouncerAudioPath('epochal_rewind', 'zh-CN')).toBe(
      '/audio/announcer/zh/epochal-rewind.mp3',
    );
    expect(resolveAnnouncerAudioPath('seal_resonance', 'en')).toBe(
      '/audio/announcer/seal-resonance.mp3',
    );

    // SfxEngine routes setBgmForPhase with lore context without throwing in headless mode
    const sfx = new SfxEngine();
    expect(() =>
      sfx.setBgmForPhase('PVE_TOWN', false, null, {
        cycle: 'chronicle_2',
        currentTownId: 'town_starlight_cloister',
      }),
    ).not.toThrow();
    expect(() =>
      sfx.setBgmForPhase('ROUND_ACTIVE', true, 'ch19_twenty_tick_sanctuary', {
        activeBossKind: 'censor_vellum',
      }),
    ).not.toThrow();
    expect(() => sfx.playAnnouncer('epochal_rewind')).not.toThrow();
    expect(() => sfx.playAnnouncer('seal_resonance')).not.toThrow();
    expect(() => sfx.playAnnouncer('sovereign_awakening')).not.toThrow();
    sfx.dispose();
  });
});

describe('10-fighter roster, dual Vespera unlock, and Sovereign Awakening UI', () => {
  it('tracks sketch_brawl matches in storage and syncs vesper_playable unlock via v4 SYNC_CAMPAIGN_PROGRESS', () => {
    const storage = new MemoryStorage();
    expect(loadSketchBrawlMatchCount(storage)).toBe(0);
    for (let i = 1; i <= VESPER_SKETCH_BRAWL_MATCHES_REQUIRED; i += 1) {
      expect(incrementSketchBrawlMatchCount(storage)).toBe(i);
    }
    const unlockedEpoch = withSketchBrawlVesperUnlock(
      createInitialEpochState(),
      loadSketchBrawlMatchCount(storage),
    );
    expect(unlockedEpoch?.unlockedChallengerIds).toContain('vesper_playable');

    const syncMsg = buildV4SyncCampaignProgressMessage(
      {
        schemaVersion: 4,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
      },
      VESPER_SKETCH_BRAWL_MATCHES_REQUIRED,
    );
    expect(syncMsg.schemaVersion).toBe(4);
    expect(syncMsg.epochState?.unlockedChallengerIds).toContain('vesper_playable');
  });

  it('renders all 10 fighters in LobbyFighterPickerTray & ChallengerFighterCard with unlock hints and Awakening titles', () => {
    expect(FIGHTER_IDS).toHaveLength(10);
    expect(CHALLENGER_FIGHTER_IDS).toHaveLength(4);

    const lobbyHtml = renderLocale(
      'en',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'vesper_playable',
        onSelectFighter: vi.fn(),
        onClose: vi.fn(),
        sketchBrawlMatches: 3,
      }),
    );
    expect(lobbyHtml).toContain('Ink Forge PvP: 3/5 matches');
    expect(lobbyHtml).toContain('Vespera');
    expect(lobbyHtml).toContain('Zephyr Aeris');
    expect(lobbyHtml).toContain('Patch-09');
    expect(lobbyHtml).toContain('Solenne');

    const startCardHtml = renderLocale(
      'zh-CN',
      createElement(ChallengerFighterCard, {
        playerName: 'Tester',
        onChangePlayerName: vi.fn(),
        onRandomizePlayerName: vi.fn(),
        selectedFighterId: 'aeris_playable',
        onSelectFighter: vi.fn(),
        sketchBrawlMatches: 5,
      }),
    );
    expect(startCardHtml).toContain('未解锁');

    const awakenedAvatarHtml = renderLocale(
      'en',
      createElement(FighterAvatar, {
        fighterId: 'bramble',
        color: '#FF595E',
        name: 'Bramble',
        size: 'md',
        awakenedTier: 2,
      }),
    );
    expect(awakenedAvatarHtml).toContain('data-awakened="true"');
    expect(awakenedAvatarHtml).toContain('#FACC15');

    const hudStripHtml = renderLocale(
      'en',
      createElement(PveHeroStatusStrip, {
        localPlayer: makeTestPlayer(),
        pveState: makeBasePveState({
          epochState: {
            ...createInitialEpochState(),
            cycle: 'chronicle_2',
            awakenedFighterIds: ['bramble'],
          },
        }),
      }),
    );
    expect(hudStripHtml).toContain('data-testid="pve-awakening-title-badge"');
    expect(hudStripHtml).toContain('Thorn-Crown Sovereign');
  });
});

describe('3-Choice Paradox Crossroads, Cutscene Skip, Walkable Town HUD, and Expanded Codex', () => {
  it('renders 3-choice Paradox Crossroads with Chronicle II insight badge, Seal tag, and Blind-Spot flag', () => {
    const html = renderLocale(
      'en',
      createElement(CrossroadsBargainModal, {
        pveState: makeBasePveState({
          crossroads: {
            nodeId: 'node_crossroads_1',
            encounterId: 'chronicler_campfire',
            npcName: 'Chronicler',
            npcNameZh: '编年史官',
            npcEmoji: '🐾',
            prompt: 'Pick a path',
            promptZh: '选择道路',
            wishHint: 'Speak a wish',
            wishHintZh: '许下愿望',
            status: 'choosing',
            choices: [
              {
                id: 'c1',
                label: 'Safe Path',
                labelZh: '安全之路',
                description: '+15% HP',
                descriptionZh: '+15% 生命',
                tone: 'slapstick',
              },
              {
                id: 'c2',
                label: 'Bold Gamble',
                labelZh: '豪赌一把',
                description: '+25% ATK',
                descriptionZh: '+25% 攻击',
                tone: 'slapstick',
              },
              {
                id: 'c3',
                label: 'Break the Margin',
                labelZh: '撕破页边',
                description: 'Plant Seal in the Blind Spot',
                descriptionZh: '在盲点埋下印记',
                tone: 'paradox_insight',
                grantsSealId: 'seal_crownlands_quarantine',
                grantsBlindSpotFlag: 'evacuated_flooded_valley',
              },
            ],
          },
        }),
        timeLeftSec: 25,
        isHost: true,
        onSubmitBargain: vi.fn(),
        onContinueFromCrossroads: vi.fn(),
      }),
    );
    expect(html).toContain('sm:grid-cols-3');
    expect(html).toContain('Chronicle II Paradox Insight');
    expect(html).toContain('Dormant Seal:');
    expect(html).toContain('Blind Spot:');
  });

  it('renders CutsceneSkipOverlay and non-blocking StoryBriefingModal archive mode', () => {
    const skipHtml = renderLocale(
      'en',
      createElement(CutsceneSkipOverlay, {
        cutscene: {
          scriptId: 'cs_act1_intro',
          mode: 'micro_cutscene',
          elapsedTicks: 30,
          skippable: true,
        },
        hasTranscript: true,
        onSkipCutscene: vi.fn(),
        onToggleArchive: vi.fn(),
      }),
    );
    expect(skipHtml).toContain('data-testid="cutscene-skip-overlay"');
    expect(skipHtml).toContain('Skip Scene');
    expect(skipHtml).toContain('Transcript');

    const archiveHtml = renderLocale(
      'en',
      createElement(StoryBriefingModal, {
        mode: 'archive',
        pveState: makeBasePveState({
          dialogueLines: [
            {
              speaker: 'Referee',
              speakerZh: '裁判',
              portraitId: 'referee',
              text: 'Archive entry text',
              textZh: '档案日志内容',
            },
          ],
        }),
        timeLeftSec: 0,
        isHost: true,
        onAdvanceStory: vi.fn(),
        onSkipStory: vi.fn(),
      }),
    );
    expect(archiveHtml).toContain('data-testid="story-archive-drawer"');
    expect(archiveHtml).toContain('Archive entry text');
  });

  it('renders WalkableTownHud, epoch_shrine/ink_practice drawers, and RiftCrucibleGateModal', () => {
    const epochState = {
      ...createInitialEpochState(),
      cycle: 'chronicle_2' as const,
      plantedSeals: ['seal_crownlands_quarantine' as const],
    };
    const pveState = makeBasePveState({
      stageStyle: 'walkable_town',
      currentTownId: 'town_starlight_cloister',
      epochState,
    });
    const hudHtml = renderLocale(
      'en',
      createElement(WalkableTownHud, {
        pveState,
        localPlayer: makeTestPlayer({ x: 240, y: 0 }),
        isHost: true,
        sketchBrawlMatches: 2,
        onInteractProp: vi.fn(),
        onTalkNpc: vi.fn(),
        onOrderMeal: vi.fn(),
        onAcceptBounty: vi.fn(),
        onClaimBounty: vi.fn(),
        onBuyCurio: vi.fn(),
        onLeaveTown: vi.fn(),
        onEnterPvpMode: vi.fn(),
        onOpenDeckReplay: vi.fn(),
      }),
    );
    expect(hudHtml).toContain('data-testid="walkable-town-hud"');
    expect(hudHtml).toContain('Seven-Day Rewind');
    expect(hudHtml).toContain('1/6');

    const inkDrawerHtml = renderLocale(
      'en',
      createElement(WalkableTownPropDrawer, {
        serviceKind: 'ink_practice',
        townDef: PVE_TOWN_CATALOG[5]!,
        partyGold: 100,
        heroProgress: {
          level: 1,
          xp: 0,
          xpToNext: 100,
          statPoints: 0,
          stats: { str: 0, mag: 0, def: 0, agi: 0 },
          equippedWeaponId: 'armory_iron_sword',
          unlockedWeaponIds: ['armory_iron_sword'],
          equippedCompanionId: null,
          unlockedCompanionIds: [],
          potions: 1,
          tonics: 1,
        },
        forgedGear: [],
        activeBounties: [],
        completedBountyIds: [],
        purchasedCurioIds: [],
        epochState,
        localPlayer: null,
        isHost: true,
        onClose: vi.fn(),
        onOrderMeal: vi.fn(),
        onAcceptBounty: vi.fn(),
        onClaimBounty: vi.fn(),
        onBuyCurio: vi.fn(),
        onEnterPvpMode: vi.fn(),
        onOpenDeckReplay: vi.fn(),
        onLeaveTown: vi.fn(),
      }),
    );
    expect(inkDrawerHtml).toContain('-25%');

    const gateHtml = renderLocale(
      'en',
      createElement(RiftCrucibleGateModal, {
        isHost: true,
        sketchBrawlMatches: 2,
        onEnterPvpMode: vi.fn(),
        onOpenDeckReplay: vi.fn(),
        onReturnWorldMap: vi.fn(),
        onClose: vi.fn(),
      }),
    );
    expect(gateHtml).toContain('Standard Arena');
    expect(gateHtml).toContain('Ink Forge');
    expect(gateHtml).toContain('Rule Deck Replay');
    expect(gateHtml).toContain('World Map');
  });

  it('renders expanded CampaignCodexModal across all 5 tabs (20 chapters, 10 side quests, 6 towns, 12 NPCs, 31 enemies, 10 fighters, 6 Sovereign Seals)', () => {
    const chaptersHtml = renderLocale(
      'en',
      createElement(CampaignCodexModal, {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        activeRelicIds: [],
        initialTab: 'chapters',
        onClose: vi.fn(),
      }),
    );
    expect(chaptersHtml).toContain(`1/${MAIN_CAMPAIGN_CHAPTERS.length} Chapters`);
    expect(chaptersHtml).toContain(`0/${SIDE_QUEST_MISSIONS.length} Side Quests`);
    expect(chaptersHtml).toContain('Act V');

    const bestiaryHtml = renderLocale(
      'en',
      createElement(CampaignCodexModal, {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        activeRelicIds: [],
        initialTab: 'bestiary',
        onClose: vi.fn(),
      }),
    );
    expect(bestiaryHtml).toContain('data-testid="codex-bestiary-tab"');
    for (const enemy of ENEMY_ARCHETYPE_CATALOG) {
      expect(bestiaryHtml).toContain(enemy.portraitPath);
    }

    const sealsHtml = renderLocale(
      'en',
      createElement(CampaignCodexModal, {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        activeRelicIds: [],
        epochState: {
          ...createInitialEpochState(),
          cycle: 'chronicle_2',
          plantedSeals: ['seal_crownlands_quarantine', 'seal_highpeaks_bridge_oath'],
        },
        initialTab: 'seals',
        onClose: vi.fn(),
      }),
    );
    expect(sealsHtml).toContain('data-testid="codex-seals-tab"');
    for (const seal of SOVEREIGN_SEAL_DEFS) {
      expect(sealsHtml).toContain(seal.name);
    }

    const townsHtml = renderLocale(
      'en',
      createElement(CampaignCodexModal, {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        activeRelicIds: [],
        initialTab: 'quests_relics',
        onClose: vi.fn(),
      }),
    );
    expect(PVE_TOWN_CATALOG).toHaveLength(6);
    expect(PVE_NPC_CATALOG.length + LOCAL_TOWN_RESIDENT_DEFS.length).toBe(12);
    for (const town of PVE_TOWN_CATALOG) {
      expect(townsHtml).toContain(town.artPath);
    }
    for (const resident of LOCAL_TOWN_RESIDENT_DEFS) {
      expect(townsHtml).toContain(resident.portraitPath);
    }
  });
});

describe('Direct helper unit coverage (fighterUnlockHelpers, walkableTownHelpers, phaseFlags, epochProgressMerge)', () => {
  it('evaluates fighterUnlockHelpers across core heroes, locked challengers, dual Vespera unlock paths, and awakened titles', () => {
    const baseUnlock = buildChallengerUnlockProgress(null, null, 2);
    const brambleStatus = getFighterRosterStatus('bramble', 'en', baseUnlock, null);
    expect(brambleStatus.isChallenger).toBe(false);
    expect(brambleStatus.unlocked).toBe(true);
    expect(brambleStatus.awakened).toBe(false);
    expect(brambleStatus.resonanceTitle).toBe('Thorn-Crown Sovereign');

    const vesperLocked = getFighterRosterStatus('vesper_playable', 'en', baseUnlock, null);
    expect(vesperLocked.isChallenger).toBe(true);
    expect(vesperLocked.unlocked).toBe(false);
    expect(vesperLocked.sketchBrawlMatches).toBe(2);
    expect(vesperLocked.sketchBrawlRequired).toBe(VESPER_SKETCH_BRAWL_MATCHES_REQUIRED);

    // Path A: unlocked via 5 sketch_brawl PvP matches
    const pvpUnlock = buildChallengerUnlockProgress(null, null, 5);
    expect(getFighterRosterStatus('vesper_playable', 'zh-CN', pvpUnlock, null).unlocked).toBe(true);

    // Path B: unlocked via Cycle 2 side quest sq2_ink_apprentice + awakened state
    const questEpoch = {
      ...createInitialEpochState(),
      cycle: 'chronicle_2' as const,
      awakenedFighterIds: ['vesper_playable' as const],
    };
    const questUnlock = buildChallengerUnlockProgress(
      {
        schemaVersion: 4,
        completedChapters: [],
        completedSideQuests: ['sq2_ink_apprentice'],
        discoveredSecrets: [],
        epochState: questEpoch,
      },
      questEpoch,
      0,
    );
    const vesperQuestStatus = getFighterRosterStatus(
      'vesper_playable',
      'zh-CN',
      questUnlock,
      questEpoch,
    );
    expect(vesperQuestStatus.unlocked).toBe(true);
    expect(vesperQuestStatus.awakened).toBe(true);
    expect(vesperQuestStatus.resonanceTitle).toMatch(/[\u3400-\u9fff]/);
  });

  it('resolves walkableTownHelpers cycle layers, proximity filtering, and non-blocking phaseFlags', () => {
    expect(resolveTownCycleLayer(undefined)).toBe('cycle1_veiled');
    expect(resolveTownCycleLayer('chronicle_1')).toBe('cycle1_veiled');
    expect(resolveTownCycleLayer('chronicle_2')).toBe('cycle2_crisis');
    expect(resolveTownCycleLayer('convergence_act5')).toBe('act5_convergence');

    const props: TownInteractivePropDef[] = [
      {
        propId: 'p_anvil',
        kind: 'anvil',
        x: 200,
        z: 0,
        elevationTier: 0,
        interactRadius: 80,
        label: 'Anvil',
        labelZh: '铁砧',
        serviceKind: 'armory',
      },
      {
        propId: 'p_alcove',
        kind: 'secret_alcove',
        x: 210,
        z: 0,
        elevationTier: 0,
        interactRadius: 80,
        label: 'Seal Alcove',
        labelZh: '暗印龛',
        serviceKind: 'epoch_shrine',
        cycleMask: ['cycle2_crisis', 'act5_convergence'],
      },
    ];
    expect(findNearbyWalkableProp(props, 208, 0, 'cycle1_veiled')?.propId).toBe('p_anvil');
    expect(findNearbyWalkableProp(props, 208, 0, 'cycle2_crisis')?.propId).toBe('p_alcove');
    // 2D Math.hypot check: X is identical to prop.x but Z is 120px away (> 80px radius)
    expect(findNearbyWalkableProp(props, 200, 120, 'cycle1_veiled')).toBeNull();
    expect(isPlayerInPropRange(props[0]!, 200, 120)).toBe(false);
    expect(isPlayerInPropRange(props[0]!, 240, 40)).toBe(true);
    expect(findNearbyWalkableProp(props, 900, 0, 'cycle2_crisis')).toBeNull();
    // Never defaults to visible[0] when player position is unknown
    expect(findNearbyWalkableProp(props, undefined, undefined, 'cycle1_veiled')).toBeNull();

    const walkableState = makeBasePveState({ stageStyle: 'walkable_town' });
    const menuTownState = makeBasePveState({ stageStyle: 'arena' });
    expect(isWalkableTownPhase('PVE_TOWN', walkableState)).toBe(true);
    expect(isWalkableTownPhase('PVE_TOWN', menuTownState)).toBe(false);
    expect(isModalBlockingPhase('PVE_TOWN', walkableState)).toBe(false);
    expect(isModalBlockingPhase('PVE_TOWN', menuTownState)).toBe(true);

    // Gate 3.4: playable_setpiece / non_blocking_overlay keep InputController live in CAMPAIGN_VICTORY / CHAPTER_COMPLETE
    const rewindCutsceneState = makeBasePveState({
      activeCutscene: {
        scriptId: 'beat_ch16_c1_epochal_rewind',
        mode: 'playable_setpiece',
        elapsedTicks: 15,
        skippable: true,
      },
    });
    expect(isInteractiveCutsceneActive(rewindCutsceneState)).toBe(true);
    expect(isModalBlockingPhase('CAMPAIGN_VICTORY', rewindCutsceneState)).toBe(false);
    expect(isModalBlockingPhase('CHAPTER_COMPLETE', rewindCutsceneState)).toBe(false);
    expect(isModalBlockingPhase('CAMPAIGN_VICTORY', makeBasePveState())).toBe(true);
  });

  it('Gate 3.2: treats fresh default epochState as uninitialized (preserving saved gold, heroProgress, bounties) and persists profileId', () => {
    const storage = new MemoryStorage();
    const profileId = loadOrCreateEpochProfileId(storage);
    expect(profileId).toMatch(EPOCH_PROFILE_ID_RE);
    expect(loadOrCreateEpochProfileId(storage)).toBe(profileId);

    const freshEpoch = createInitialEpochState();
    expect(isFreshDefaultEpochState(freshEpoch)).toBe(true);
    expect(
      isUninitializedIncomingProgress({
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 0,
        epochState: freshEpoch,
      }),
    ).toBe(true);

    const savedBase = {
      schemaVersion: 4 as const,
      completedChapters: ['ch1_crownhold_keep' as const],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 420,
      heroProgress: {
        level: 6,
        xp: 75,
        xpToNext: 200,
        statPoints: 2,
        stats: { str: 4, mag: 2, def: 3, agi: 2 },
        equippedWeaponId: 'armory_iron_sword',
        equippedCompanionId: null,
        unlockedWeaponIds: ['armory_iron_sword'],
        unlockedCompanionIds: [],
        potions: 3,
        tonics: 1,
      },
      activeBounties: [
        { bountyId: 'bounty_ironpaw_sweep' as const, progress: 5, completed: false },
      ],
    };
    const mergedOnFreshJoin = mergeCampaignProgress(savedBase, {
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 0,
      heroProgress: {
        level: 1,
        xp: 0,
        xpToNext: 100,
        statPoints: 0,
        stats: { str: 0, mag: 0, def: 0, agi: 0 },
        equippedWeaponId: 'armory_iron_sword',
        equippedCompanionId: null,
        unlockedWeaponIds: ['armory_iron_sword'],
        unlockedCompanionIds: [],
        potions: 1,
        tonics: 0,
      },
      activeBounties: [],
      epochState: freshEpoch,
    });
    expect(mergedOnFreshJoin.progress.partyGold).toBe(420);
    expect(mergedOnFreshJoin.progress.heroProgress?.level).toBe(6);
    expect(mergedOnFreshJoin.progress.activeBounties).toHaveLength(1);

    const syncMsg = buildV4SyncCampaignProgressMessage(savedBase, 3, profileId) as unknown as {
      readonly profileId?: string;
      readonly epochState?: { readonly sketchBrawlMatches?: number };
    };
    expect(syncMsg.profileId).toBe(profileId);
    expect(syncMsg.epochState?.sketchBrawlMatches).toBe(3);

    // Allied portrait polish: justiciar_vow resolves to boss-justiciar-vow.webp
    const alliedPortraitHtml = renderLocale(
      'en',
      createElement(PveHeroPortrait, {
        fighterId: 'solenne_playable',
        enemyKind: 'justiciar_vow',
        accentColor: '#38BDF8',
        name: 'Justiciar Vow',
      }),
    );
    expect(alliedPortraitHtml).toContain('data-testid="pve-allied-archetype-portrait"');
    expect(alliedPortraitHtml).toContain('/art/bosses/boss-justiciar-vow.webp');
    expect(alliedPortraitHtml).toContain('fill="#38BDF8" fill-opacity="0.28"');
    expect(alliedPortraitHtml).not.toContain('radial-gradient');

    // Offline Solo guard on RiftCrucibleGateModal disables remote deck replay
    const offlineGateHtml = renderLocale(
      'en',
      createElement(RiftCrucibleGateModal, {
        isHost: true,
        isLocalSolo: true,
        onEnterPvpMode: vi.fn(),
        onOpenDeckReplay: vi.fn(),
        onReturnWorldMap: vi.fn(),
        onClose: vi.fn(),
      }),
    );
    expect(offlineGateHtml).toContain('data-testid="rift-gate-deck-input" disabled=""');

    // #53 Finding #2: TownHubOverlay propagates isLocalSolo to RiftCrucibleGateModal
    const offlineTownHubHtml = renderLocale(
      'en',
      createElement(TownHubOverlay, {
        isHost: true,
        isLocalSolo: true,
        initialRiftGateOpen: true,
        onTalkNpc: vi.fn(),
        onOrderMeal: vi.fn(),
        onAcceptBounty: vi.fn(),
        onClaimBounty: vi.fn(),
        onBuyCurio: vi.fn(),
        onLeaveTown: vi.fn(),
        onEnterPvpMode: vi.fn(),
        onOpenDeckReplay: vi.fn(),
      }),
    );
    expect(offlineTownHubHtml).toContain('data-testid="rift-crucible-gate-modal"');
    expect(offlineTownHubHtml).toContain('data-testid="rift-gate-deck-input" disabled=""');

    // #53 Finding #3: Fresh empty-progress host still syncs profileId in LOBBY_WARMUP
    const emptyProgress = {
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
    };
    expect(shouldSyncCampaignProgressInPhase(true, true, 'LOBBY_WARMUP', emptyProgress)).toBe(
      false,
    );
    expect(
      shouldSyncCampaignProgressInPhase(true, true, 'LOBBY_WARMUP', emptyProgress, profileId),
    ).toBe(true);
    expect(
      shouldSyncCampaignProgressInPhase(true, true, 'ROUND_ACTIVE', emptyProgress, profileId),
    ).toBe(false);
    const emptySyncMsg = buildV4SyncCampaignProgressMessage(emptyProgress, 0, profileId) as {
      readonly profileId?: string;
    };
    expect(emptySyncMsg.profileId).toBe(profileId);
  });

  it('parses, merges, and diffs ConservedEpochState and activeCutscene via epochProgressMerge', () => {
    expect(
      parseConservedEpochState({
        ...createInitialEpochState(),
        plantedSeals: ['invalid_seal_ignored'],
      }),
    ).toBeUndefined();

    const parsed = parseConservedEpochState({
      ...createInitialEpochState(),
      cycle: 'chronicle_2',
      rewindCount: 1,
      plantedSeals: ['seal_crownlands_quarantine'],
      blindSpotFlags: ['evacuated_flooded_valley'],
      awakenedFighterIds: ['bramble'],
      unlockedChallengerIds: ['aeris_playable'],
    });
    expect(parsed?.cycle).toBe('chronicle_2');
    expect(parsed?.plantedSeals).toEqual(['seal_crownlands_quarantine']);

    const mergedResult = mergeConservedEpochState(parsed, {
      ...createInitialEpochState(),
      cycle: 'convergence_act5',
      rewindCount: 1,
      plantedSeals: ['seal_highpeaks_bridge_oath'],
      awakenedFighterIds: ['vesper_playable'],
      chronometerMainspringSnapped: true,
    });
    expect(mergedResult.changed).toBe(true);
    const merged = mergedResult.value;
    expect(merged?.cycle).toBe('convergence_act5');
    expect(merged?.chronometerMainspringSnapped).toBe(true);
    expect(merged?.plantedSeals).toEqual([
      'seal_crownlands_quarantine',
      'seal_highpeaks_bridge_oath',
    ]);
    expect(merged?.awakenedFighterIds).toEqual(['bramble', 'vesper_playable']);

    const sameArr = (a: readonly string[] | undefined, b: readonly string[] | undefined) =>
      JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
    expect(parsed).toBeDefined();
    expect(merged).toBeDefined();
    const baseState = makeBasePveState({ epochState: parsed! });
    expect(
      sameEpochOrCutsceneState(baseState, makeBasePveState({ epochState: parsed! }), sameArr),
    ).toBe(true);
    expect(
      sameEpochOrCutsceneState(baseState, makeBasePveState({ epochState: merged! }), sameArr),
    ).toBe(false);
    expect(
      sameEpochOrCutsceneState(
        baseState,
        makeBasePveState({
          epochState: parsed!,
          activeCutscene: {
            scriptId: 'cs_ch1_intro',
            mode: 'micro_cutscene',
            elapsedTicks: 10,
            skippable: true,
          },
        }),
        sameArr,
      ),
    ).toBe(false);
  });
});
