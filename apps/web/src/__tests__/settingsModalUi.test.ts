import { DEFAULT_ROOM_CONFIG } from '@monkeys-law/shared';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { DeckPreviewModal } from '../ui/DeckPreviewModal.js';
import { LobbyOverlay } from '../ui/LobbyOverlay.js';
import { CombatAlertOverlays } from '../ui/banners/CombatAlertOverlays.js';
import { LobbySetupDrawer } from '../ui/lobby/LobbySetupDrawer.js';
import {
  createInviteCopyController,
  resolveLobbyKeyAction,
} from '../ui/lobby/useLobbyController.js';
import { ModalFrame } from '../ui/primitives.js';
import { ModalEscapeStack } from '../ui/shared/modalStack.js';
import { TimeoutRegistry } from '../ui/shared/timeoutRegistry.js';
import {
  DISPLAY_SETTINGS_MODAL_TITLE_ID,
  DisplaySettingsModal,
} from '../ui/start/DisplaySettingsModal.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

describe('Spacious Settings Dialog, Modal Layering & Lifecycle Guards', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders Settings as a centered role="dialog" with left-sidebar tab navigation (EN & zh-CN)', () => {
    const enHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: makeRoomState({ roomCode: 'WIDE1' }),
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );

    expect(enHtml).toContain('role="dialog"');
    expect(enHtml).toContain('aria-modal="true"');
    expect(enHtml).toContain('data-lobby-drawer="setup"');
    expect(enHtml).toContain('data-modal-layer="modal"');
    expect(enHtml).toContain('data-testid="lobby-settings-dialog"');
    expect(enHtml).toContain('data-testid="lobby-settings-sidebar"');
    expect(enHtml).toContain('role="tablist"');
    expect(enHtml).toContain('role="tabpanel"');
    expect(enHtml).not.toContain('<aside');

    const enMsg = getMessages('en');
    expect(enHtml).toContain(enMsg.settings.sections.stage.label);
    expect(enHtml).toContain(enMsg.settings.sections.rules.label);
    expect(enHtml).toContain(enMsg.settings.sections.ai.label);
    expect(enHtml).toContain(enMsg.settings.sections.preferences.label);
    expect(enHtml).toContain(enMsg.settings.sections.controls.label);
    expect(enHtml).toContain(enMsg.settings.roomCodeBadge('WIDE1'));
    expect(enHtml).toContain(enMsg.settings.shortcutNavigateLabel);
    expect(enHtml).toContain(enMsg.settings.shortcutCloseLabel);
    expect(enHtml).not.toContain('Tab toggle');

    const zhHtml = renderWithLocale(
      'zh-CN',
      createElement(LobbyOverlay, {
        roomState: makeRoomState({
          roomCode: 'WIDE1',
          config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_campaign' },
        }),
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onStartMatch: () => {},
        onOpenByok: () => {},
        onOpenCodex: () => {},
        onLeaveRoom: () => {},
      }),
    );

    const zhMsg = getMessages('zh-CN');
    expect(zhHtml).toContain(zhMsg.settings.sections.stage.label);
    expect(zhHtml).toContain(zhMsg.settings.sections.rules.label);
    expect(zhHtml).toContain(zhMsg.settings.sections.ai.label);
    expect(zhHtml).toContain(zhMsg.settings.sections.preferences.label);
    expect(zhHtml).toContain(zhMsg.settings.sections.controls.label);
    expect(zhHtml).toContain('data-testid="pve-mission-stage-preview"');
  });

  it('ModalFrame tags modal and top layers properly and DeckPreviewModal wires onClose={onDismiss}', () => {
    const topModalHtml = renderWithLocale(
      'en',
      createElement(
        ModalFrame,
        { title: 'API Keys', zIndex: 'top', maxWidth: 'xl' },
        createElement('div', null, 'Body'),
      ),
    );
    expect(topModalHtml).toContain('role="dialog"');
    expect(topModalHtml).toContain('data-modal-layer="top"');
    expect(topModalHtml).toContain('z-50');

    const baseModalHtml = renderWithLocale(
      'en',
      createElement(
        ModalFrame,
        { title: 'Match Awards', zIndex: 'modal', maxWidth: '2xl' },
        createElement('div', null, 'Body'),
      ),
    );
    expect(baseModalHtml).toContain('data-modal-layer="modal"');
    expect(baseModalHtml).toContain('z-40');

    const onDismiss = vi.fn();
    const deckTree = captureElementTree('en', () =>
      createElement(DeckPreviewModal, {
        deckId: 'deck_1',
        fetchDeckPreview: async () => ({
          schemaVersion: 1 as const,
          deckId: 'deck_1',
          createdAt: '2026-11-26T00:00:00.000Z',
          rules: [],
        }),
        onSoloPlayDeck: async () => {},
        onHostRoomWithDeck: async () => {},
        onDismiss,
      }),
    );
    const dialog = findElements(deckTree, (el) => el.props['role'] === 'dialog')[0];
    expect(dialog?.props['data-modal-layer']).toBe('top');
    const dismissBtn = findElements(
      deckTree,
      (el) => el.type === 'button' && el.props['onClick'] === onDismiss,
    )[0];
    expect(dismissBtn).toBeDefined();
  });

  it('ModalEscapeStack enforces top-over-modal priority and strict LIFO single-modal dismissal per Escape', () => {
    const listeners = new Map<string, Set<(ev: KeyboardEvent) => void>>();
    vi.stubGlobal('window', {
      addEventListener: (type: string, fn: (ev: KeyboardEvent) => void) => {
        const set = listeners.get(type) ?? new Set();
        set.add(fn);
        listeners.set(type, set);
      },
      removeEventListener: (type: string, fn: (ev: KeyboardEvent) => void) => {
        listeners.get(type)?.delete(fn);
      },
    });

    const stack = new ModalEscapeStack();
    const closeSettings = vi.fn();
    const closeByok = vi.fn();
    const closeDeckPreview = vi.fn();

    const unregisterSettings = stack.register('modal', closeSettings);
    const unregisterByok = stack.register('top', closeByok);
    const unregisterDeck = stack.register('top', closeDeckPreview);

    expect(listeners.get('keydown')?.size).toBe(1);

    const dispatchKey = (key: string, defaultPrevented = false) => {
      const preventDefault = vi.fn();
      for (const listener of listeners.get('keydown') ?? []) {
        listener({ key, defaultPrevented, preventDefault } as unknown as KeyboardEvent);
      }
      return preventDefault;
    };

    // Non-Escape keys are ignored
    expect(dispatchKey('Enter')).not.toHaveBeenCalled();

    // First Escape closes ONLY the most recently mounted top modal (LIFO)
    expect(dispatchKey('Escape')).toHaveBeenCalledTimes(1);
    expect(closeDeckPreview).toHaveBeenCalledTimes(1);
    expect(closeByok).not.toHaveBeenCalled();
    expect(closeSettings).not.toHaveBeenCalled();
    unregisterDeck();

    // Second Escape closes the remaining top modal without closing underlying modal-layer Settings
    expect(dispatchKey('Escape')).toHaveBeenCalledTimes(1);
    expect(closeByok).toHaveBeenCalledTimes(1);
    expect(closeSettings).not.toHaveBeenCalled();
    unregisterByok();

    // Third Escape now closes the underlying modal-layer Settings dialog
    expect(dispatchKey('Escape')).toHaveBeenCalledTimes(1);
    expect(closeSettings).toHaveBeenCalledTimes(1);
    unregisterSettings();

    // Once empty, the single window keydown listener is detached
    expect(stack.hasAny()).toBe(false);
    expect(listeners.get('keydown')?.size).toBe(0);
  });

  it('renders the toast container above the Settings scrim (z-40) and top modals (z-50)', () => {
    const html = renderWithLocale(
      'en',
      createElement(CombatAlertOverlays, {
        phase: 'LOBBY_WARMUP',
        isPveActive: false,
        isMatchActivePhase: false,
        hasActiveBoss: false,
        suddenDeath: false,
        pveState: null,
        arenaEvents: [],
        toasts: [{ id: 1, text: 'BYOK key revoked', tone: 'ko' }],
        connectionState: 'connected',
        errorBanner: null,
        onDismissError: () => {},
      }),
    );
    expect(html).toContain('BYOK key revoked');
    expect(html).toContain('z-[60]');
    expect(html).not.toContain('z-35 flex flex-col items-center gap-2');
  });

  it('Tab opens Settings ONLY when closed (without Shift), and yields to native Tab/Shift+Tab traversal while Settings is open', () => {
    const tabEvent = {
      key: 'Tab',
      shiftKey: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    };

    // Opens Settings when no drawer or modal is open
    expect(resolveLobbyKeyAction(tabEvent, 'none', false)).toBe('open_setup');

    // Does NOT close Settings or hijack Tab/Shift+Tab while Settings is open
    expect(resolveLobbyKeyAction(tabEvent, 'setup', false)).toBe('none');
    expect(resolveLobbyKeyAction({ ...tabEvent, shiftKey: true }, 'setup', false)).toBe('none');
    expect(resolveLobbyKeyAction(tabEvent, 'fighter', false)).toBe('none');
    expect(resolveLobbyKeyAction(tabEvent, 'mission', false)).toBe('none');

    // Ignores Shift+Tab, modifiers, open modals, and editable inputs even when closed
    expect(resolveLobbyKeyAction({ ...tabEvent, shiftKey: true }, 'none', false)).toBe('none');
    expect(resolveLobbyKeyAction({ ...tabEvent, ctrlKey: true }, 'none', false)).toBe('none');
    expect(resolveLobbyKeyAction({ ...tabEvent, metaKey: true }, 'none', false)).toBe('none');
    expect(resolveLobbyKeyAction({ ...tabEvent, altKey: true }, 'none', false)).toBe('none');
    expect(resolveLobbyKeyAction(tabEvent, 'none', true)).toBe('none');
    expect(
      resolveLobbyKeyAction(
        { ...tabEvent, target: { tagName: 'INPUT' } as unknown as EventTarget },
        'none',
        false,
      ),
    ).toBe('none');
  });

  it('wires Sound FX and Background Music toggles when provided and defaults gracefully when omitted', () => {
    const onToggleMute = vi.fn();
    const onToggleMusic = vi.fn();
    const enMsg = getMessages('en');
    const basePrefsDrawerProps = {
      roomState: makeRoomState({ roomCode: 'WIDE1' }),
      localPlayerId: 'p1',
      isHost: true,
      clearedChaptersSet: new Set<never>(),
      clearedQuestsSet: new Set<never>(),
      discoveredSecretsCount: 0,
      cameraMode: 'auto' as const,
      canManageServerProviders: false,
      initialSection: 'preferences' as const,
      onSelectModeGroup: () => {},
      onSelectDifficulty: () => {},
      onSelectMission: () => {},
      onSelectMap: () => {},
      onUpdateConfig: () => {},
      onOpenByok: () => {},
      onClose: () => {},
    };

    const tree = captureElementTree('en', () =>
      createElement(LobbySetupDrawer, {
        ...basePrefsDrawerProps,
        muted: false,
        musicMuted: true,
        onToggleMute,
        onToggleMusic,
      }),
    );

    const switches = findElements(tree, (el) => el.props['role'] === 'switch');
    const labels = findElements(tree, (el) => el.type === 'label');
    const sfxLabel = labels.find((el) => el.props['children'] === enMsg.settings.soundEffectsLabel);
    const bgmLabel = labels.find(
      (el) => el.props['children'] === enMsg.settings.backgroundMusicLabel,
    );
    expect(sfxLabel).toBeDefined();
    expect(bgmLabel).toBeDefined();

    const sfxSwitch = switches.find((el) => el.props['id'] === sfxLabel?.props['htmlFor']);
    const bgmSwitch = switches.find((el) => el.props['id'] === bgmLabel?.props['htmlFor']);
    expect(sfxSwitch?.props['aria-checked']).toBe(true);
    expect(bgmSwitch?.props['aria-checked']).toBe(false);
    expect(bgmSwitch?.props['disabled']).toBe(false);

    const mockClickEvent = { currentTarget: { blur: vi.fn() } };
    (sfxSwitch?.props['onClick'] as ((ev: typeof mockClickEvent) => void) | undefined)?.(
      mockClickEvent,
    );
    (bgmSwitch?.props['onClick'] as ((ev: typeof mockClickEvent) => void) | undefined)?.(
      mockClickEvent,
    );

    expect(onToggleMute).toHaveBeenCalledTimes(1);
    expect(onToggleMusic).toHaveBeenCalledTimes(1);

    const mutedHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, {
        ...basePrefsDrawerProps,
        muted: true,
        musicMuted: false,
        onToggleMute,
        onToggleMusic,
      }),
    );
    expect(mutedHtml).toContain(enMsg.settings.audioMutedNote);

    const omittedAudioHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, basePrefsDrawerProps),
    );
    expect(omittedAudioHtml).not.toContain(enMsg.settings.soundEffectsLabel);
    expect(omittedAudioHtml).not.toContain(enMsg.settings.backgroundMusicLabel);
  });

  it('handleCopyInvite controller resets after 1800ms, deduplicates rapid clicks, guards overlapping writes, and clears timers on unmount', async () => {
    vi.useFakeTimers();
    const setCopied = vi.fn();
    const writeText = vi.fn(async () => {});
    const controller = createInviteCopyController(setCopied, writeText, 1800);

    await controller.copy('https://example.test/room/WIDE1');
    expect(writeText).toHaveBeenCalledWith('https://example.test/room/WIDE1');
    expect(setCopied).toHaveBeenLastCalledWith(true);
    expect(controller.hasPendingTimer()).toBe(true);

    // Re-trigger at 1000ms resets timer so it does NOT reset at 1800ms
    vi.advanceTimersByTime(1000);
    await controller.copy('https://example.test/room/WIDE1');
    vi.advanceTimersByTime(900);
    expect(setCopied).not.toHaveBeenCalledWith(false);

    // Unmount before second timer fires must cancel the pending timer cleanly
    controller.dispose();
    expect(controller.hasPendingTimer()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(setCopied).not.toHaveBeenCalledWith(false);

    // Unmount during in-flight clipboard write must not schedule timer or update state
    let resolvePendingWrite: () => void = () => {};
    const setCopiedLate = vi.fn();
    const lateController = createInviteCopyController(
      setCopiedLate,
      () =>
        new Promise<void>((resolve) => {
          resolvePendingWrite = resolve;
        }),
      1800,
    );
    const pendingCopy = lateController.copy('https://example.test/room/WIDE1');
    lateController.dispose();
    resolvePendingWrite();
    await pendingCopy;
    expect(setCopiedLate).not.toHaveBeenCalled();
    expect(lateController.hasPendingTimer()).toBe(false);

    // Overlapping concurrent writeText promises: stale resolution or rejection must not leak timers or wipe newer copied=true
    let resolveFirst: () => void = () => {};
    let rejectThird: (err: Error) => void = () => {};
    let callIndex = 0;
    const setCopiedOverlap = vi.fn();
    const sharedRegistry = new TimeoutRegistry();
    const overlapController = createInviteCopyController(
      setCopiedOverlap,
      () => {
        callIndex += 1;
        if (callIndex === 1) {
          return new Promise<void>((resolve) => {
            resolveFirst = resolve;
          });
        }
        if (callIndex === 2) {
          return Promise.resolve();
        }
        if (callIndex === 3) {
          return new Promise<void>((_, reject) => {
            rejectThird = reject;
          });
        }
        return Promise.resolve();
      },
      1800,
      sharedRegistry,
    );

    const firstCopy = overlapController.copy('https://example.test/room/FIRST');
    const secondCopy = overlapController.copy('https://example.test/room/SECOND');
    await secondCopy;
    expect(setCopiedOverlap).toHaveBeenCalledTimes(1);
    expect(setCopiedOverlap).toHaveBeenLastCalledWith(true);
    expect(sharedRegistry.pendingCount).toBe(1);

    // Stale first promise resolving later must be ignored and keep exactly 1 timer
    resolveFirst();
    await firstCopy;
    expect(setCopiedOverlap).toHaveBeenCalledTimes(1);
    expect(sharedRegistry.pendingCount).toBe(1);

    // Stale rejection from call 3 after call 4 succeeds must NOT reset copied to false
    const thirdCopy = overlapController.copy('https://example.test/room/THIRD');
    const fourthCopy = overlapController.copy('https://example.test/room/FOURTH');
    await fourthCopy;
    expect(setCopiedOverlap).toHaveBeenLastCalledWith(true);
    expect(sharedRegistry.pendingCount).toBe(1);

    rejectThird(new Error('stale clipboard denial'));
    await thirdCopy;
    expect(setCopiedOverlap).not.toHaveBeenCalledWith(false);
    expect(sharedRegistry.pendingCount).toBe(1);

    // Call 4's timer expires cleanly after 1800ms
    vi.advanceTimersByTime(1800);
    expect(setCopiedOverlap).toHaveBeenLastCalledWith(false);
    expect(sharedRegistry.pendingCount).toBe(0);
  });

  it('cancels all pending and replaced timers cleanly on TimeoutRegistry dispose (unmount cleanup)', () => {
    vi.useFakeTimers();
    const registry = new TimeoutRegistry();
    const fired: string[] = [];

    registry.schedule(() => fired.push('toast1'), 2000);
    registry.scheduleReplacing('copied', () => fired.push('copied-old'), 1500);
    registry.scheduleReplacing('copied', () => fired.push('copied-new'), 2400);
    expect(registry.pendingCount).toBe(2);

    vi.advanceTimersByTime(1600);
    expect(fired).toEqual([]);

    registry.dispose();
    expect(registry.isDisposed).toBe(true);
    expect(registry.pendingCount).toBe(0);

    expect(registry.schedule(() => fired.push('post-dispose'), 100)).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(fired).toEqual([]);
  });

  it('wires GraphicsSettingsPanel in Lobby Preferences and DisplaySettingsModal (EN & zh-CN)', () => {
    const onChangeGraphicsSettings = vi.fn();
    const enMsg = getMessages('en');
    const zhMsg = getMessages('zh-CN');

    const tree = captureElementTree('en', () =>
      createElement(LobbySetupDrawer, {
        roomState: makeRoomState({ roomCode: 'GFX01' }),
        localPlayerId: 'p1',
        isHost: false,
        clearedChaptersSet: new Set<never>(),
        clearedQuestsSet: new Set<never>(),
        discoveredSecretsCount: 0,
        cameraMode: 'auto',
        graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'auto', showFps: false },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeGraphicsSettings,
        canManageServerProviders: false,
        initialSection: 'preferences',
        onSelectModeGroup: () => {},
        onSelectDifficulty: () => {},
        onSelectMission: () => {},
        onSelectMap: () => {},
        onUpdateConfig: () => {},
        onOpenByok: () => {},
        onClose: () => {},
      }),
    );

    const lowPresetBtn = findElements(
      tree,
      (el) => el.type === 'button' && el.props['data-graphics-preset'] === 'low',
    )[0];
    expect(lowPresetBtn).toBeDefined();
    const mockClick = { currentTarget: { blur: vi.fn() } };
    (lowPresetBtn?.props['onClick'] as ((ev: typeof mockClick) => void) | undefined)?.(mockClick);
    expect(onChangeGraphicsSettings).toHaveBeenCalledWith({
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'low',
      showFps: false,
    });

    const zhModalHtml = renderWithLocale(
      'zh-CN',
      createElement(DisplaySettingsModal, {
        settings: { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'auto' },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeSettings: () => {},
        onClose: () => {},
      }),
    );
    expect(zhModalHtml).toContain(`id="${DISPLAY_SETTINGS_MODAL_TITLE_ID}"`);
    expect(zhModalHtml).toContain('data-modal-layer="top"');
    expect(zhModalHtml).toContain(zhMsg.graphics.modalTitle);
    expect(zhModalHtml).toContain(zhMsg.graphics.autoBadge(zhMsg.graphics.tiers.medium));
    expect(zhModalHtml).toContain(zhMsg.graphics.showFpsLabel);
    expect(zhModalHtml).toContain(zhMsg.graphics.showPacketLossLabel);

    const enModalHtml = renderWithLocale(
      'en',
      createElement(DisplaySettingsModal, {
        settings: { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'auto' },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeSettings: () => {},
        onClose: () => {},
      }),
    );
    expect(enModalHtml).toContain(enMsg.graphics.autoBadge(enMsg.graphics.tiers.medium));
    expect(enModalHtml).toContain(enMsg.graphics.showPacketLossLabel);
  });
});
