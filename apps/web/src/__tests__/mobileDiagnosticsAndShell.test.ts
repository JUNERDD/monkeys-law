import type { GamePhase } from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { ArenaModalsAndHud } from '../ui/app/ArenaModalsAndHud.js';
import { MatchMenuOverlay } from '../ui/app/MatchMenuOverlay.js';
import { HeroChalkMeter } from '../ui/banners/HeroChalkMeter.js';
import { HeroDockCard } from '../ui/banners/HeroDockCard.js';
import { LobbyFighterPickerTray } from '../ui/lobby/LobbyFighterPickerTray.js';
import { MatchMenuModal } from '../ui/MatchMenuModal.js';
import {
  MOBILE_DIAGNOSTICS_MAX_ENTRIES,
  MobileDiagnosticsBuffer,
  buildMobileDiagnosticsSnapshot,
  copyMobileDiagnosticsReport,
  formatMobileDiagnosticsReport,
} from '../ui/mobile/mobileDiagnostics.js';
import {
  IOS_A2HS_DISMISSED_STORAGE_KEY,
  IosInstallHintPill,
  OrientationGuardOverlay,
  canRequestFullscreen,
  isCombatOrientationPhase,
  persistIosInstallHintDismissed,
  requestFullscreenSafe,
  shouldShowIosInstallHint,
  shouldShowOrientationGuard,
} from '../ui/mobile/OrientationGuardOverlay.js';
import { InputModeProvider } from '../ui/mobile/useMobileShellEffects.js';
import { createWakeLockController } from '../ui/mobile/useWakeLock.js';
import type { WakeLockSentinelLike } from '../ui/mobile/useWakeLock.js';
import { ControlsLegend } from '../ui/shared/ControlsLegend.js';
import { makePlayer } from './helpers/snapshotFixtures.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

describe('T4.4 Mobile Diagnostics Ring Buffer & Snapshot Redaction', () => {
  it('enforces a strict 25-entry FIFO ring buffer and sanitizes all secrets', () => {
    const buffer = new MobileDiagnosticsBuffer();
    expect(MOBILE_DIAGNOSTICS_MAX_ENTRIES).toBe(25);

    for (let i = 1; i <= 30; i++) {
      buffer.record(
        'transport',
        `evt_${i}`,
        `wss://arena.example.com/ws?reconnectToken=rt_${i}_secret roomCode=ABCD${i} sk-live-secretkey123456`,
      );
    }

    const entries = buffer.getEntries();
    expect(entries).toHaveLength(25);
    expect(entries[0]?.event).toBe('evt_6');
    expect(entries[24]?.event).toBe('evt_30');
    for (const entry of entries) {
      expect(entry.detail).not.toContain('wss://');
      expect(entry.detail).not.toContain('rt_');
      expect(entry.detail).not.toContain('ABCD');
      expect(entry.detail).not.toContain('sk-live-secretkey123456');
    }
  });

  it('builds, redacts, and copies complete diagnostics snapshots with all required telemetry fields', async () => {
    const buffer = new MobileDiagnosticsBuffer();
    buffer.record('render', 'tier:medium', 'providerAdminToken=adm_999999 /room/ZXCV12');

    const snapshot = buildMobileDiagnosticsSnapshot(
      {
        hardwareTier: 'medium',
        activeTier: 'medium',
        inputMode: 'touch',
        audioState: 'active(bgm=battle,voices=2)',
        wsState: 'connected',
        extraSecrets: ['ZXCV12'],
        buffer,
      },
      {
        window: {
          innerWidth: 844,
          innerHeight: 390,
          devicePixelRatio: 3,
          visualViewport: { width: 844, height: 390, offsetTop: 0, scale: 1 },
        },
        navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' },
        now: () => new Date('2026-11-28T12:00:00.000Z'),
      },
    );

    expect(snapshot.viewport).toEqual({ width: 844, height: 390 });
    expect(snapshot.visualViewport).toEqual({ width: 844, height: 390, offsetTop: 0, scale: 1 });
    expect(snapshot.dpr).toBe(3);
    expect(snapshot.hardwareTier).toBe('medium');
    expect(snapshot.activeTier).toBe('medium');
    expect(snapshot.inputMode).toBe('touch');
    expect(snapshot.audioState).toBe('active(bgm=battle,voices=2)');
    expect(snapshot.wsState).toBe('connected');
    expect(snapshot.events).toHaveLength(1);

    const written: string[] = [];
    const { copied, report } = await copyMobileDiagnosticsReport(snapshot, ['ZXCV12'], {
      navigator: {
        clipboard: {
          writeText: async (text) => {
            written.push(text);
          },
        },
      },
    });
    expect(copied).toBe(true);
    expect(written).toHaveLength(1);
    expect(report).toBe(formatMobileDiagnosticsReport(snapshot, ['ZXCV12']));
    expect(report).not.toContain('adm_999999');
    expect(report).not.toContain('ZXCV12');
  });
});

describe('T4.4 Combat-Only OrientationGuardOverlay, Fullscreen & iOS A2HS Hint', () => {
  it('triggers ONLY during active combat phases on portrait touch devices and NEVER in Lobby, Wish, WorldMap, Town, Awards, or StartScreen', () => {
    const combatPhases: readonly GamePhase[] = [
      'ROUND_INTRO',
      'ROUND_ACTIVE',
      'WAVE_CLEAR',
      'ROUND_END',
    ];
    const nonCombatPhases: readonly GamePhase[] = [
      'LOBBY_WARMUP',
      'WISH_PHASE',
      'COMPILING',
      'CARD_REVEAL',
      'MATCH_AWARDS',
      'WORLD_MAP',
      'PVE_TOWN',
      'PVE_CROSSROADS',
      'STORY_BRIEFING',
      'CHAPTER_COMPLETE',
      'CAMPAIGN_VICTORY',
      'CAMPAIGN_DEFEAT',
    ];

    for (const phase of combatPhases) {
      expect(isCombatOrientationPhase(phase)).toBe(true);
      expect(
        shouldShowOrientationGuard({
          isInRoom: true,
          activePhase: phase,
          isTouchPrimary: true,
          isPortrait: true,
          dismissed: false,
        }),
      ).toBe(true);
    }

    for (const phase of nonCombatPhases) {
      expect(isCombatOrientationPhase(phase)).toBe(false);
      expect(
        shouldShowOrientationGuard({
          isInRoom: true,
          activePhase: phase,
          isTouchPrimary: true,
          isPortrait: true,
          dismissed: false,
        }),
      ).toBe(false);
    }

    // StartScreen (not in room), desktop, landscape, and dismissed states stay silent
    expect(
      shouldShowOrientationGuard({
        isInRoom: false,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: true,
        isPortrait: true,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      shouldShowOrientationGuard({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: false,
        isPortrait: true,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      shouldShowOrientationGuard({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: true,
        isPortrait: false,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      shouldShowOrientationGuard({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: true,
        isPortrait: true,
        dismissed: true,
      }),
    ).toBe(false);
  });

  it('renders Continue in Portrait escape button + optional Android Fullscreen and stays empty in WISH_PHASE', async () => {
    const onContinuePortrait = vi.fn();
    const onRequestFullscreen = vi.fn();
    const activeTree = captureElementTree('en', () =>
      createElement(OrientationGuardOverlay, {
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: true,
        isPortrait: true,
        dismissed: false,
        onContinuePortrait,
        onRequestFullscreen,
        fullscreenAvailable: true,
      }),
    );

    const continueBtn = findElements(
      activeTree,
      (el) => el.props['data-testid'] === 'orientation-continue-portrait',
    )[0];
    const fsBtn = findElements(
      activeTree,
      (el) => el.props['data-testid'] === 'orientation-enter-fullscreen',
    )[0];
    expect(continueBtn).toBeDefined();
    expect(fsBtn).toBeDefined();
    (continueBtn?.props['onClick'] as (() => void) | undefined)?.();
    (fsBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onContinuePortrait).toHaveBeenCalledTimes(1);
    expect(onRequestFullscreen).toHaveBeenCalledTimes(1);

    // Silent in WISH_PHASE
    const wishHtml = renderWithLocale(
      'en',
      createElement(OrientationGuardOverlay, {
        isInRoom: true,
        activePhase: 'WISH_PHASE',
        isTouchPrimary: true,
        isPortrait: true,
        dismissed: false,
        onContinuePortrait,
      }),
    );
    expect(wishHtml).toBe('');

    // Fullscreen helper guards rejections cleanly
    const androidEnv = {
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0.0.0 Mobile Safari/537.36',
      },
      document: {
        fullscreenElement: null,
        documentElement: {
          requestFullscreen: vi.fn(async () => {
            throw new Error('NotAllowedError');
          }),
        },
      },
    };
    expect(canRequestFullscreen(androidEnv)).toBe(true);
    await expect(requestFullscreenSafe(androidEnv)).resolves.toBe(false);
  });

  it('shows dismissible iOS Safari A2HS hint only outside standalone mode and persists dismissal', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const iosSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

    expect(
      shouldShowIosInstallHint({
        navigator: { userAgent: iosSafariUa, standalone: false },
        window: { matchMedia: () => ({ matches: false }) },
        storage,
      }),
    ).toBe(true);

    // Standalone hides hint
    expect(
      shouldShowIosInstallHint({
        navigator: { userAgent: iosSafariUa, standalone: true },
        window: { matchMedia: () => ({ matches: false }) },
        storage,
      }),
    ).toBe(false);

    // Non-Safari iOS wrapper (WeChat / Chrome iOS) hides hint
    expect(
      shouldShowIosInstallHint({
        navigator: { userAgent: `${iosSafariUa} MicroMessenger/8.0`, standalone: false },
        window: { matchMedia: () => ({ matches: false }) },
        storage,
      }),
    ).toBe(false);

    // Dismiss persists to localStorage
    persistIosInstallHintDismissed(storage);
    expect(store.get(IOS_A2HS_DISMISSED_STORAGE_KEY)).toBe('1');
    expect(
      shouldShowIosInstallHint({
        navigator: { userAgent: iosSafariUa, standalone: false },
        window: { matchMedia: () => ({ matches: false }) },
        storage,
      }),
    ).toBe(false);

    const onDismiss = vi.fn();
    const pillTree = captureElementTree('zh-CN', () =>
      createElement(IosInstallHintPill, { visible: true, onDismiss }),
    );
    const dismissBtn = findElements(
      pillTree,
      (el) => el.props['data-testid'] === 'ios-install-hint-dismiss',
    )[0];
    expect(dismissBtn).toBeDefined();
    (dismissBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('T4.4 useWakeLock Controller (NotAllowedError + Async Cancelled Release Guard)', () => {
  it('silently ignores NotAllowedError rejections without throwing', async () => {
    const states: string[] = [];
    const controller = createWakeLockController({
      navigator: {
        wakeLock: {
          request: vi.fn(async () => {
            const err = new Error('Permission denied');
            err.name = 'NotAllowedError';
            throw err;
          }),
        },
      },
      document: {
        visibilityState: 'visible',
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      onStateChange: (s) => states.push(s),
    });

    expect(() => controller.start()).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isHeld()).toBe(false);
    expect(states).toContain('ignored');
    controller.dispose();
  });

  it('immediately releases a late-resolving WakeLockSentinel if disposed while awaiting request("screen")', async () => {
    let resolvePending: ((s: WakeLockSentinelLike) => void) | null = null;
    const releaseSpy = vi.fn(async () => {});
    const fakeSentinel: WakeLockSentinelLike = {
      released: false,
      release: releaseSpy,
    };

    const controller = createWakeLockController({
      navigator: {
        wakeLock: {
          request: vi.fn(
            () =>
              new Promise<WakeLockSentinelLike>((resolve) => {
                resolvePending = resolve;
              }),
          ),
        },
      },
      document: {
        visibilityState: 'visible',
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    });

    controller.start();
    // Unmount/dispose BEFORE wakeLock.request('screen') resolves
    controller.dispose();
    resolvePending!(fakeSentinel);
    await Promise.resolve();
    await Promise.resolve();

    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isHeld()).toBe(false);
  });

  it('releases on visibilitychange hidden and re-acquires on visible', async () => {
    const listeners = new Set<() => void>();
    const doc = {
      visibilityState: 'visible',
      addEventListener: (_type: 'visibilitychange', fn: () => void) => listeners.add(fn),
      removeEventListener: (_type: 'visibilitychange', fn: () => void) => listeners.delete(fn),
    };
    const releases: Array<ReturnType<typeof vi.fn>> = [];
    const requestSpy = vi.fn(async () => {
      const release = vi.fn(async () => {});
      releases.push(release);
      return { released: false, release };
    });

    const controller = createWakeLockController({
      navigator: { wakeLock: { request: requestSpy } },
      document: doc,
    });

    controller.start();
    await Promise.resolve();
    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(controller.isHeld()).toBe(true);

    // Tab hidden -> releases lock
    doc.visibilityState = 'hidden';
    for (const fn of listeners) fn();
    expect(releases[0]).toHaveBeenCalledTimes(1);
    expect(controller.isHeld()).toBe(false);

    // Tab visible -> re-acquires lock
    doc.visibilityState = 'visible';
    for (const fn of listeners) fn();
    await Promise.resolve();
    expect(requestSpy).toHaveBeenCalledTimes(2);
    expect(controller.isHeld()).toBe(true);

    controller.dispose();
    expect(releases[1]).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });
});

describe('T4.4 Dynamic keyboard | gamepad | touch Control Prompts & touchSettingsSlot', () => {
  it('switches ControlsLegend labels dynamically across keyboard, gamepad, and touch (hiding strip on touch)', () => {
    const enMsg = getMessages('en');
    const kbHtml = renderWithLocale(
      'en',
      createElement(ControlsLegend, { variant: 'manual', inputMode: 'keyboard' }),
    );
    expect(kbHtml).toContain('A/D');
    expect(kbHtml).toContain('J / LMB');

    const gpHtml = renderWithLocale(
      'en',
      createElement(ControlsLegend, { variant: 'manual', inputMode: 'gamepad' }),
    );
    expect(gpHtml).toContain(enMsg.mobile.controlsGamepadLegendTitle);
    expect(gpHtml).toContain('A / Y');
    expect(gpHtml).toContain('LB / LT');
    expect(gpHtml).toContain('RT');
    expect(gpHtml).toContain('LB+RB');
    expect(gpHtml).not.toContain('J / LMB');

    const touchHtml = renderWithLocale(
      'en',
      createElement(ControlsLegend, { variant: 'grid', inputMode: 'touch' }),
    );
    expect(touchHtml).toContain(enMsg.mobile.controlsTouchLegendTitle);
    expect(touchHtml).toContain(enMsg.mobile.touchAttack);
    expect(touchHtml).toContain(enMsg.mobile.touchShield);
    expect(touchHtml).not.toContain('J / LMB');
    expect(touchHtml).not.toContain('A/D');

    // Strip variant hides completely on touch
    const touchStripHtml = renderWithLocale(
      'en',
      createElement(ControlsLegend, { variant: 'strip', inputMode: 'touch' }),
    );
    expect(touchStripHtml).toBe('');
  });

  it('switches HeroDockCard, HeroChalkMeter, and LobbyFighterPickerTray prompts by inputMode (including via InputModeProvider)', () => {
    const enMsg = getMessages('en');
    const localPlayer = makePlayer({ id: 'p1', ultimateCharge: 100, chalk: 75 });

    const gpDockHtml = renderWithLocale(
      'en',
      createElement(
        InputModeProvider,
        { value: 'gamepad' },
        createElement(HeroDockCard, {
          player: localPlayer,
          resolvedLocalId: 'p1',
          isPveActive: false,
          topScore: 0,
          maxStocks: 3,
        }),
      ),
    );
    expect(gpDockHtml).toContain(enMsg.mobile.ultimateReadyGamepad);
    expect(gpDockHtml).toContain(enMsg.mobile.chalkDrawHintGamepad);
    expect(gpDockHtml).toContain('↑B');

    const touchDockHtml = renderWithLocale(
      'en',
      createElement(HeroDockCard, {
        player: localPlayer,
        resolvedLocalId: 'p1',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
        inputMode: 'touch',
      }),
    );
    expect(touchDockHtml).toContain(enMsg.mobile.ultimateReadyTouch);
    expect(touchDockHtml).not.toContain('[U/R]');
    expect(touchDockHtml).toContain(enMsg.mobile.sketchHoldWheelHint);

    const gpChalkHtml = renderWithLocale(
      'en',
      createElement(HeroChalkMeter, {
        playerId: 'p1',
        chalkPct: 60,
        isLocal: true,
        inputMode: 'gamepad',
      }),
    );
    expect(gpChalkHtml).toContain(enMsg.mobile.chalkDrawHintGamepad);

    const touchPickerHtml = renderWithLocale(
      'en',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'bramble',
        onSelectFighter: () => {},
        onClose: () => {},
        inputMode: 'touch',
      }),
    );
    expect(touchPickerHtml).toContain(enMsg.mobile.fighterSpecialTouch);
    expect(touchPickerHtml).toContain(enMsg.mobile.fighterUltimateTouch);
    expect(touchPickerHtml).not.toContain('(K)');
    expect(touchPickerHtml).not.toContain('(U/R)');

    const gpPickerHtml = renderWithLocale(
      'en',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'bramble',
        onSelectFighter: () => {},
        onClose: () => {},
        inputMode: 'gamepad',
      }),
    );
    expect(gpPickerHtml).toContain(enMsg.mobile.fighterSpecialGamepad);
    expect(gpPickerHtml).toContain(enMsg.mobile.fighterUltimateGamepad);
  });

  it('hides Esc on touch in MatchMenuModal/MatchMenuOverlay, exposes Copy Diagnostics, and forwards touchSettingsSlot through ArenaModalsAndHud', () => {
    const enMsg = getMessages('en');
    const baseModalProps = {
      roomCode: 'MOB1',
      activePhase: 'ROUND_ACTIVE' as GamePhase,
      isHost: true,
      onClose: () => {},
      onAbortMatch: () => {},
      onLeaveRoom: () => {},
      cameraMode: 'auto' as const,
      onChangeCameraMode: () => {},
      muted: false,
      musicMuted: false,
      onToggleMute: () => {},
      onToggleMusic: () => {},
      graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
      autoEffectiveTier: 'medium' as const,
      detectedHardwareTier: 'medium' as const,
      onChangeGraphicsSettings: () => {},
    };

    const touchMenuHtml = renderWithLocale(
      'en',
      createElement(MatchMenuModal, {
        ...baseModalProps,
        inputMode: 'touch',
        touchSettingsSlot: createElement(
          'div',
          { 'data-testid': 'injected-touch-slot' },
          'TouchSlot',
        ),
      }),
    );
    expect(touchMenuHtml).not.toContain('>Esc<');
    expect(touchMenuHtml).toContain('data-testid="match-menu-touch-settings"');
    expect(touchMenuHtml).toContain('data-testid="injected-touch-slot"');
    expect(touchMenuHtml).toContain('data-testid="match-menu-copy-diagnostics"');
    expect(touchMenuHtml).toContain(enMsg.mobile.copyDiagnostics);

    const gpMenuHtml = renderWithLocale(
      'en',
      createElement(MatchMenuModal, { ...baseModalProps, inputMode: 'gamepad' }),
    );
    expect(gpMenuHtml).toContain('>B<');
    expect(gpMenuHtml).not.toContain('>Esc<');

    const touchTriggerHtml = renderWithLocale(
      'en',
      createElement(MatchMenuOverlay, {
        ...baseModalProps,
        activePhase: 'WISH_PHASE',
        matchMenuOpen: false,
        onOpenMatchMenu: () => {},
        onCloseMatchMenu: () => {},
        inputMode: 'touch',
      }),
    );
    expect(touchTriggerHtml).toContain('data-testid="floating-match-menu-trigger"');
    expect(touchTriggerHtml).not.toContain('>Esc<');

    // ArenaModalsAndHud forwards touchSettingsSlot into MatchMenuOverlay -> MatchMenuModal
    const roomState = makeRoomState({ phase: 'ROUND_ACTIVE' });
    const hudHtml = renderWithLocale(
      'en',
      createElement(ArenaModalsAndHud, {
        transport: { isLocalSolo: () => false } as never,
        sfx: { unlock: () => {} } as never,
        roomState,
        hudSnapshot: null,
        activePhase: 'ROUND_ACTIVE',
        activePveState: null,
        localPlayerId: 'p1',
        localPackedPlayer: null,
        isHost: true,
        canControlPve: true,
        selectedFighterId: 'bramble',
        campaignProgress: {
          completedChapters: [],
          completedSideQuests: [],
          discoveredSecrets: [],
        },
        displayedRevealCards: [],
        evictedRules: [],
        effectiveWishSlots: [],
        effectiveTimeLeft: 30,
        toasts: [],
        connectionState: 'connected',
        errorBanner: null,
        muted: false,
        musicMuted: false,
        cameraMode: 'auto',
        matchMenuOpen: true,
        graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        canOpenServerProviders: false,
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onChangeCameraMode: () => {},
        onChangeGraphicsSettings: () => {},
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onDismissError: () => {},
        onLeaveRoom: () => {},
        onSetLobbyDrawerOpen: () => {},
        onSetMatchMenuOpen: () => {},
        onSetByokOpen: () => {},
        onSetCodexOpen: () => {},
        onSetServerProvidersOpen: () => {},
        onCardFlipSfx: () => {},
        onEvictShredSfx: () => {},
        onPlayStoryNarration: () => {},
        onStopStoryNarration: () => {},
        inputMode: 'touch',
        touchSettingsSlot: createElement('div', { 'data-testid': 'hud-forwarded-touch-slot' }),
      }),
    );
    expect(hudHtml).toContain('data-testid="hud-forwarded-touch-slot"');
  });
});
