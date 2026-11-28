import { FIGHTER_IDS, createInitialEpochState } from '@monkeys-law/shared';
import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import type { InputController, InputMode } from '../input/inputController.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { PhaseBanners } from '../ui/PhaseBanners.js';
import { StoryBriefingModal } from '../ui/StoryBriefingModal.js';
import { MatchMenuOverlay } from '../ui/app/MatchMenuOverlay.js';
import { isModalBlockingPhase } from '../ui/app/phaseFlags.js';
import { CutsceneSkipOverlay } from '../ui/banners/CutsceneSkipOverlay.js';
import { LobbyFighterPickerTray } from '../ui/lobby/LobbyFighterPickerTray.js';
import { InputModeProvider } from '../ui/mobile/useMobileShellEffects.js';
import { ArenaTouchOverlayBridge } from '../ui/touch/ArenaTouchOverlayBridge.js';
import {
  TouchControlsOverlay,
  isPlayableTouchPhase,
  shouldShowTouchControlsOverlay,
} from '../ui/touch/TouchControlsOverlay.js';
import { WalkableTownHud } from '../ui/town/WalkableTownHud.js';
import { CrossroadsBargainModal } from '../ui/worldMap/CrossroadsBargainModal.js';

function renderWithProviders(
  el: ReactElement,
  locale: Locale = 'en',
  inputMode?: InputMode,
): string {
  const inner = inputMode ? createElement(InputModeProvider, { value: inputMode }, el) : el;
  return renderToStaticMarkup(createElement(I18nProvider, { initialLocale: locale }, inner));
}

function makeFakeInputController(mode: InputMode = 'touch'): InputController {
  return {
    getInputMode: () => mode,
    subscribeInputMode: () => () => {},
    setTouchStick: vi.fn(),
    releaseTouchStick: vi.fn(),
    setTouchAction: vi.fn(),
    pulseTouchAction: vi.fn(),
    clearTouchState: vi.fn(),
  } as unknown as InputController;
}

function makeAliveHero(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Hero',
    color: '#F59E0B',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 240,
    y: 420,
    z: 0,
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
    fighterId: 'peachy',
    damagePct: 0,
    stocks: 3,
    hp: 100,
    maxHp: 100,
    mana: 80,
    maxMana: 100,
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
    ultimateCharge: 40,
    ...overrides,
  };
}

function makeBasePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠堡垒',
    difficulty: 'normal',
    isSideQuest: false,
    waveIndex: 1,
    totalWaves: 3,
    enemiesRemaining: 2,
    enemiesDefeatedTotal: 0,
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 0,
    stageStyle: 'belt_scroll',
    partyGold: 120,
    epochState: createInitialEpochState(),
    ...overrides,
  };
}

describe('H5 × Shattered Crown harmony integration', () => {
  it('keeps TouchHudHeader and BottomUtilityRail out of walkable_town on touch while mounting fixed belt-scroll VirtualJoystick and WalkableTownHud menu trigger', () => {
    const hero = makeAliveHero();
    const townPve = makeBasePveState({
      stageStyle: 'walkable_town',
      currentTownId: 'town_oakhaven',
    });

    expect(isModalBlockingPhase('PVE_TOWN', townPve)).toBe(false);
    expect(isPlayableTouchPhase('PVE_TOWN', false, townPve)).toBe(true);
    expect(isPlayableTouchPhase('PVE_TOWN', false)).toBe(false);

    const bannersHtml = renderWithProviders(
      createElement(PhaseBanners, {
        phase: 'PVE_TOWN',
        phaseTimeLeftSec: 60,
        round: 1,
        totalRounds: 1,
        shrinkWarning: false,
        localPlayer: hero,
        localPlayerId: hero.id,
        players: [],
        packedPlayers: [hero],
        pveState: townPve,
        wishSlots: [],
        toasts: [],
        connectionState: 'connected',
        errorBanner: null,
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onDismissError: () => {},
        onOpenMatchMenu: () => {},
        inputMode: 'touch',
      }),
      'en',
      'touch',
    );
    expect(bannersHtml).not.toContain('data-testid="touch-hud-header"');
    expect(bannersHtml).not.toContain('data-testid="bottom-utility-rail"');

    const townHtml = renderWithProviders(
      createElement(WalkableTownHud, {
        pveState: townPve,
        localPlayerId: hero.id,
        localPlayer: hero,
        isHost: true,
        inputMode: 'touch',
        onInteractProp: () => {},
        onTalkNpc: () => {},
        onOrderMeal: () => {},
        onAcceptBounty: () => {},
        onClaimBounty: () => {},
        onBuyCurio: () => {},
        onLeaveTown: () => {},
        onEnterPvpMode: () => {},
        onOpenDeckReplay: () => {},
        onOpenMatchMenu: () => {},
      }),
      'en',
      'touch',
    );
    expect(townHtml).toContain('data-testid="walkable-town-hud"');
    expect(townHtml).toContain('data-testid="walkable-town-menu-btn"');
    expect(townHtml).toContain('z-[41]');

    const bridgeHtml = renderWithProviders(
      createElement(ArenaTouchOverlayBridge, {
        inputController: makeFakeInputController('touch'),
        localPlayer: hero,
        pveState: townPve,
        activePhase: 'PVE_TOWN',
        matchMode: 'pve_campaign',
        isBeltScroll: false,
        modalBlocking: false,
        lobbyDrawerOpen: false,
        isTouchPrimaryOverride: true,
      }),
      'en',
      'touch',
    );
    expect(bridgeHtml).toContain('data-testid="touch-controls-overlay"');
    expect(bridgeHtml).toContain('data-combat-pad-hidden="true"');
    expect(bridgeHtml).toContain('data-testid="touch-virtual-joystick-zone"');
    expect(bridgeHtml).toContain('data-mode="belt"');
    expect(bridgeHtml).toContain('data-floating="false"');
    expect(bridgeHtml).not.toContain('data-testid="touch-combat-action-pad"');

    // Opening a walkable town prop drawer blocks touch controls cleanly
    expect(
      shouldShowTouchControlsOverlay({
        phase: 'PVE_TOWN',
        modalBlocking: true,
        pveState: townPve,
        localPlayer: hero,
        inputMode: 'touch',
        isTouchPrimary: true,
      }),
    ).toBe(false);
  });

  it('enables full TouchControlsOverlay and docks floating MatchMenu trigger at top-left during playable_setpiece (beat_ch16_c1_epochal_rewind)', () => {
    const hero = makeAliveHero();
    const setpiecePve = makeBasePveState({
      missionId: 'ch8_astral_colosseum',
      activeCutscene: {
        scriptId: 'beat_ch16_c1_epochal_rewind',
        mode: 'playable_setpiece',
        elapsedTicks: 30,
        skippable: true,
      },
    });

    expect(isModalBlockingPhase('CAMPAIGN_VICTORY', setpiecePve)).toBe(false);
    expect(isPlayableTouchPhase('CAMPAIGN_VICTORY', false, setpiecePve)).toBe(true);
    expect(isPlayableTouchPhase('CAMPAIGN_VICTORY', false)).toBe(false);

    const overlayHtml = renderWithProviders(
      createElement(TouchControlsOverlay, {
        inputController: makeFakeInputController('touch'),
        phase: 'CAMPAIGN_VICTORY',
        modalBlocking: false,
        localPlayer: hero,
        pveState: setpiecePve,
        isBeltScroll: false,
        isTouchPrimaryOverride: true,
      }),
      'en',
      'touch',
    );
    expect(overlayHtml).toContain('data-testid="touch-controls-overlay"');
    expect(overlayHtml).toContain('data-testid="touch-virtual-joystick-zone"');
    expect(overlayHtml).toContain('data-testid="touch-combat-action-pad"');

    const menuHtml = renderWithProviders(
      createElement(MatchMenuOverlay, {
        roomCode: 'ABC123',
        activePhase: 'CAMPAIGN_VICTORY',
        isHost: true,
        matchMenuOpen: false,
        isPlayableSetpiece: true,
        onOpenMatchMenu: () => {},
        onCloseMatchMenu: () => {},
        onAbortMatch: () => {},
        onLeaveRoom: () => {},
        cameraMode: 'auto',
        onChangeCameraMode: () => {},
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        graphicsSettings: DEFAULT_GRAPHICS_SETTINGS,
        autoEffectiveTier: 'high',
        detectedHardwareTier: 'high',
        onChangeGraphicsSettings: () => {},
        inputMode: 'touch',
      }),
      'en',
      'touch',
    );
    expect(menuHtml).toContain('data-testid="floating-match-menu-trigger"');
    expect(menuHtml).toContain('top-[calc(0.5rem+var(--sat))]');
    expect(menuHtml).not.toContain('bottom-[calc(0.75rem+var(--sab))]');
  });

  it('offsets CutsceneSkipOverlay below TouchHudHeader + BossHealthBar and preserves merged LobbyFighterPickerTray, CrossroadsBargainModal, and StoryBriefingModal features', () => {
    const cutsceneBossHtml = renderWithProviders(
      createElement(CutsceneSkipOverlay, {
        cutscene: {
          scriptId: 'beat_ch20_censor_vellum_intro',
          mode: 'micro_cutscene',
          elapsedTicks: 10,
          skippable: true,
        },
        hasTranscript: true,
        hasBossBar: true,
        inputMode: 'touch',
        onSkipCutscene: () => {},
        onToggleArchive: () => {},
      }),
      'en',
      'touch',
    );
    expect(cutsceneBossHtml).toContain('calc(env(safe-area-inset-top, 0px) + 88px)');
    expect(cutsceneBossHtml).toContain('data-testid="cutscene-skip-btn"');

    const trayHtml = renderWithProviders(
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'peachy',
        isPve: true,
        inputMode: 'touch',
        onSelectFighter: () => {},
        onClose: () => {},
      }),
      'en',
      'touch',
    );
    for (const id of FIGHTER_IDS) {
      expect(trayHtml).toContain(`data-testid="lobby-fighter-${id}"`);
    }
    expect(trayHtml).toContain('data-input-mode="touch"');
    expect(trayHtml).toContain('data-testid="fighter-awakening-strip"');

    const crossroadsHtml = renderWithProviders(
      createElement(CrossroadsBargainModal, {
        pveState: makeBasePveState({
          crossroads: {
            nodeId: 'node_crossroads_keep',
            encounterId: 'chronicler_campfire',
            npcName: 'The Chronicler',
            npcNameZh: '编年史官',
            npcEmoji: '🐵',
            prompt: 'Pick a paradox.',
            promptZh: '选择悖论。',
            wishHint: 'Or write your own.',
            wishHintZh: '或亲笔写下契约。',
            status: 'choosing',
            choices: [
              {
                id: 'c1',
                label: 'Greed',
                labelZh: '贪欲',
                description: 'Gold now.',
                descriptionZh: '立即得金。',
              },
              {
                id: 'c2',
                label: 'Chaos',
                labelZh: '混沌',
                description: 'Wild card.',
                descriptionZh: '随机奇术。',
              },
              {
                id: 'c3',
                label: 'Paradox Insight',
                labelZh: '悖论洞察',
                description: 'Break the cycle.',
                descriptionZh: '打破轮回。',
                tone: 'paradox_insight',
                grantsSealId: 'seal_crownlands_quarantine',
              },
            ],
          },
        }),
        timeLeftSec: 25,
        isHost: true,
        onSubmitBargain: () => {},
        onContinueFromCrossroads: () => {},
      }),
      'en',
      'touch',
    );
    expect(crossroadsHtml).toContain('data-testid="crossroads-bargain-card"');
    expect(crossroadsHtml).toContain('my-auto');
    expect(crossroadsHtml).toContain('max-w-4xl');
    expect(crossroadsHtml).toContain('sm:grid-cols-3');
    expect(crossroadsHtml).toContain('data-testid="crossroads-paradox-badge-c3"');
    expect(crossroadsHtml).toContain(
      'data-testid="crossroads-seal-tag-seal_crownlands_quarantine"',
    );

    const archiveHtml = renderWithProviders(
      createElement(StoryBriefingModal, {
        pveState: makeBasePveState({
          dialogueLines: [
            {
              speaker: 'Chronicler',
              speakerZh: '编年史官',
              text: 'The ink remembers.',
              textZh: '墨迹铭记一切。',
              portraitId: 'chronicler',
            },
          ],
          dialogueIndex: 0,
        }),
        timeLeftSec: 20,
        isHost: true,
        mode: 'archive',
        onAdvanceStory: () => {},
        onSkipStory: () => {},
        onCloseArchive: () => {},
      }),
      'en',
      'touch',
    );
    expect(archiveHtml).toContain('data-testid="story-archive-drawer"');
    expect(archiveHtml).toContain('env(safe-area-inset-top');
  });
});
