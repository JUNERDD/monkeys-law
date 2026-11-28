import { FIGHTER_IDS, createInitialEpochState, getWalkableTownStage } from '@monkeys-law/shared';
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
import { PvePartyCompactStrip } from '../ui/banners/PvePartyCompactStrip.js';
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
    expect(townHtml).toContain('data-compact-hud="true"');
    expect(townHtml).toContain('padding-top:calc(env(safe-area-inset-top, 0px) + 6px)');
    expect(townHtml).toContain('data-testid="walkable-town-top-bar"');
    expect(townHtml).toContain('flex-nowrap');
    expect(townHtml).toContain('data-testid="walkable-town-menu-btn"');
    expect(townHtml).toContain('z-[41]');
    // Compact touch prop dock stays strictly clear of VirtualJoystick (`x: 20..142`) and uses single scrollable row
    expect(townHtml).toContain('data-testid="walkable-town-prop-dock-region"');
    expect(townHtml).toContain('data-compact-dock="true"');
    expect(townHtml).toContain('padding-left:158px');
    expect(townHtml).toContain('overflow-x-auto');
    expect(townHtml).toContain('min-h-9');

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
          mode: 'playable_setpiece',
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

    // Non-setpiece cutscenes anchor cleanly at bottom-right clear of top-right party cards & match banners
    // Live gameplay cutscenes (`non_blocking_overlay` / `playable_setpiece`) show [Esc] only so Space stays Jump
    const nonBlockingHtml = renderWithProviders(
      createElement(CutsceneSkipOverlay, {
        cutscene: {
          scriptId: 'beat_ch18_six_bridge_rally',
          mode: 'non_blocking_overlay',
          elapsedTicks: 10,
          skippable: true,
        },
        hasTranscript: true,
        hasBossBar: false,
        inputMode: 'keyboard',
        onSkipCutscene: () => {},
        onToggleArchive: () => {},
      }),
      'en',
      'keyboard',
    );
    expect(nonBlockingHtml).toContain('calc(env(safe-area-inset-bottom, 0px) + 44px)');
    expect(nonBlockingHtml).toContain('data-testid="cutscene-skip-shortcut"');
    expect(nonBlockingHtml).toContain('>Esc<');
    expect(nonBlockingHtml).not.toContain('Space / Esc');

    // Paused `micro_cutscene` displays [Space / Esc]
    const microCutsceneHtml = renderWithProviders(
      createElement(CutsceneSkipOverlay, {
        cutscene: {
          scriptId: 'beat_ch1_courtyard_intro',
          mode: 'micro_cutscene',
          elapsedTicks: 10,
          skippable: true,
        },
        hasTranscript: true,
        hasBossBar: false,
        inputMode: 'keyboard',
        onSkipCutscene: () => {},
        onToggleArchive: () => {},
      }),
      'en',
      'keyboard',
    );
    expect(microCutsceneHtml).toContain('>Space / Esc<');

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
    // Desktop cards fill the portrait container width cleanly (no aspect-square dark-green flank seam)
    expect(trayHtml).toContain('h-[86px] w-full');
    expect(trayHtml).toContain('object-[50%_22%]');
    expect(trayHtml).not.toContain('h-full aspect-square');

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
    expect(crossroadsHtml).toContain('z-[49]');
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

  it('hides keyboard [E] prefix in WalkableTownHud nearby prompt on touch while preserving desktop layout and [E] prompt on keyboard', () => {
    const oakhaven = getWalkableTownStage('town_oakhaven');
    const firstProp = oakhaven.props[0]!;
    const heroAtProp = makeAliveHero({ x: firstProp.x, z: firstProp.z });
    const act5Epoch = {
      ...createInitialEpochState(),
      cycle: 'convergence_act5' as const,
      rewindCount: 1,
      chronometerMainspringSnapped: true,
    };
    const townPve = makeBasePveState({
      stageStyle: 'walkable_town',
      currentTownId: 'town_oakhaven',
      epochState: act5Epoch,
    });
    const baseProps = {
      pveState: townPve,
      localPlayerId: heroAtProp.id,
      localPlayer: heroAtProp,
      isHost: true,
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
    };

    const touchTownHtml = renderWithProviders(
      createElement(WalkableTownHud, { ...baseProps, inputMode: 'touch' }),
      'en',
      'touch',
    );
    expect(touchTownHtml).toContain('data-testid="walkable-town-nearby-prompt"');
    expect(touchTownHtml).toContain(firstProp.label);
    expect(touchTownHtml).not.toContain(`[E] ${firstProp.label}`);
    expect(touchTownHtml).toContain('data-touch-mode="true"');
    // Compact EpochCycleBanner omits verbose Rewind / Chronometer badges on compact mobile top bar
    expect(touchTownHtml).not.toContain('Chronometer Locked');

    const desktopTownHtml = renderWithProviders(
      createElement(WalkableTownHud, { ...baseProps, inputMode: 'keyboard' }),
      'en',
      'keyboard',
    );
    expect(desktopTownHtml).toContain('data-compact-hud="false"');
    expect(desktopTownHtml).toContain(`[E] ${firstProp.label}`);
    expect(desktopTownHtml).not.toContain('pt-12');
    expect(desktopTownHtml).toContain('data-testid="walkable-town-prop-scroll-track"');
    expect(desktopTownHtml).toContain('data-testid="walkable-town-level-btn"');
    expect(desktopTownHtml).toContain('flex-nowrap');
  });

  it('switches LobbyFighterPickerTray to compact 5x2 grid showing all 10 fighters on 844x390 short landscape', () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        innerWidth: 844,
        innerHeight: 390,
        matchMedia: (query: string) => ({
          matches: query.includes('coarse'),
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    });
    try {
      const compactTrayHtml = renderWithProviders(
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
      expect(compactTrayHtml).toContain('data-testid="lobby-fighter-picker-tray"');
      expect(compactTrayHtml).toContain('data-compact-landscape="true"');
      expect(compactTrayHtml).toContain('grid-cols-5 gap-1.5');
      expect(compactTrayHtml).toContain('h-11 w-11');
      expect(compactTrayHtml).toContain('data-testid="compact-stat-weight"');
      expect(compactTrayHtml).toContain('data-testid="compact-stat-speed"');
      expect(compactTrayHtml).toContain('grid-cols-4 gap-1.5');
      expect(compactTrayHtml).toContain('data-testid="fighter-awakening-strip"');
      expect(compactTrayHtml).not.toContain('line-clamp-2');
      for (const id of FIGHTER_IDS) {
        expect(compactTrayHtml).toContain(`data-testid="lobby-fighter-${id}"`);
      }
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          writable: true,
          value: prevWindow,
        });
      }
    }
  });

  it('renders real Challenger & allied archetype portraits in mobile PvePartyCompactStrip and suppresses floating match menu on PVE_CROSSROADS', () => {
    const solennePlayer = makeAliveHero({
      id: 'solenne_hero',
      name: 'Justiciar Solenne',
      fighterId: 'solenne_playable',
      team: 'heroes',
      role: 'hero',
    });
    const alliedJusticiar = makeAliveHero({
      id: 'ally_solenne',
      name: 'Justiciar Solenne',
      fighterId: 'bramble',
      enemyKind: 'justiciar_vow',
      team: 'heroes',
      role: 'ally',
      isBot: true,
    });
    const compactStripHtml = renderWithProviders(
      createElement(PvePartyCompactStrip, {
        heroDockPlayers: [solennePlayer, alliedJusticiar],
        pveState: null,
        resolvedLocalId: 'solenne_hero',
      }),
      'en',
      'touch',
    );
    expect(compactStripHtml).toContain('data-testid="pve-challenger-portrait"');
    expect(compactStripHtml).toContain('data-testid="pve-allied-archetype-portrait"');
    expect(compactStripHtml).not.toContain('data-testid="pve-hero-cel-portrait"');

    const crossroadsMenuHtml = renderWithProviders(
      createElement(MatchMenuOverlay, {
        roomCode: 'CRX01',
        activePhase: 'PVE_CROSSROADS',
        isHost: true,
        matchMenuOpen: false,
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
    expect(crossroadsMenuHtml).not.toContain('data-testid="floating-match-menu-trigger"');
  });
});
