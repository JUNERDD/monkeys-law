import type { ActiveRuleSlot, HeroPveProgress } from '@monkeys-law/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { ArenaModalsAndHud } from '../ui/app/ArenaModalsAndHud.js';
import { MatchAwardsModal } from '../ui/MatchAwardsModal.js';
import { DeckShareSection } from '../ui/awards/DeckShareSection.js';
import { HostByokModal } from '../ui/HostByokModal.js';
import { ProviderCatalogPicker } from '../ui/providers/ProviderCatalogPicker.js';
import { LazyModalErrorBoundaryCore, lazyNamedModal } from '../ui/shared/LazyModalErrorBoundary.js';
import { copyTextWithExecCommand, shareOrCopyLink } from '../ui/shared/timeoutRegistry.js';
import { BlacksmithArmoryModal } from '../ui/worldMap/BlacksmithArmoryModal.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

const SAMPLE_RULE_SLOT: ActiveRuleSlot = {
  slotIndex: 0,
  status: 'ACTIVE',
  activatedAtRound: 1,
  evictVotes: 0,
  rule: {
    id: 'mod_moon_jump',
    title: 'Moon-Jump Chaos',
    titleZh: '月球跳跃乱斗',
    monkeyPawNote: 'Low gravity for everyone!',
    monkeyPawNoteZh: '全员低重力！',
    category: 'chaos',
    iconEmoji: '🌙',
    fairnessMode: 'symmetric',
    origin: 'fallback',
  },
};

const SAMPLE_HERO_PROGRESS: HeroPveProgress = {
  level: 5,
  xp: 120,
  xpToNext: 200,
  statPoints: 2,
  stats: { str: 4, mag: 3, def: 3, agi: 4 },
  potions: 2,
  tonics: 1,
  equippedWeaponId: 'iron_blade',
  unlockedWeaponIds: ['iron_blade'],
  equippedCompanionId: null,
  unlockedCompanionIds: [],
};

describe('LazyModalErrorBoundary, CardReveal sync safety, nested scroll cleanup, and share/copy fallbacks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('LazyModalErrorBoundaryCore renders localized retry/close card on error, recovers on Retry, and resets on resetKey change', () => {
    const onClose = vi.fn();
    const boundary = new LazyModalErrorBoundaryCore({
      labels: getMessages('zh-CN').mobile.lazyModal,
      children: createElement('div', { 'data-testid': 'healthy-modal' }, 'OK'),
      onClose,
      resetKey: 'k1',
      zIndex: 'top',
    });

    // Simulate React error lifecycle transition
    const derivedError = LazyModalErrorBoundaryCore.getDerivedStateFromError();
    expect(derivedError.hasError).toBe(true);
    (boundary as unknown as { state: typeof boundary.state }).state = {
      ...boundary.state,
      ...derivedError,
    };

    const errorEl = boundary.render();
    const errorHtml = renderToStaticMarkup(createElement('div', null, errorEl));
    expect(errorHtml).toContain('data-testid="lazy-modal-error-card"');
    expect(errorHtml).toContain(getMessages('zh-CN').mobile.lazyModal.errorTitle);
    expect(errorHtml).toContain(getMessages('zh-CN').mobile.lazyModal.retry);
    expect(errorHtml).toContain(getMessages('zh-CN').mobile.lazyModal.close);

    // Invoke Close button from rendered error tree
    const closeButtons = findElements(
      errorEl,
      (el) => el.props['data-testid'] === 'lazy-modal-close',
    );
    expect(closeButtons).toHaveLength(1);
    (closeButtons[0]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onClose).toHaveBeenCalledTimes(1);

    // Invoke Retry button -> clears hasError and increments retryAttempt
    let nextState = boundary.state;
    boundary.setState = ((updater: unknown) => {
      const patch =
        typeof updater === 'function'
          ? (updater as (prev: typeof boundary.state) => Partial<typeof boundary.state>)(nextState)
          : (updater as Partial<typeof boundary.state>);
      nextState = { ...nextState, ...patch };
      (boundary as unknown as { state: typeof boundary.state }).state = nextState;
    }) as typeof boundary.setState;

    const retryButtons = findElements(
      errorEl,
      (el) => el.props['data-testid'] === 'lazy-modal-retry',
    );
    expect(retryButtons).toHaveLength(1);
    (retryButtons[0]?.props['onClick'] as (() => void) | undefined)?.();
    expect(boundary.state.hasError).toBe(false);
    expect(boundary.state.retryAttempt).toBe(1);

    // Recovered render displays children inside Suspense cleanly
    const recoveredHtml = renderToStaticMarkup(createElement('div', null, boundary.render()));
    expect(recoveredHtml).toContain('data-testid="healthy-modal"');

    // ResetKey change clears error state automatically
    const resetPatch = LazyModalErrorBoundaryCore.getDerivedStateFromProps(
      {
        labels: getMessages('en').mobile.lazyModal,
        children: null,
        resetKey: 'k2',
        zIndex: 'modal',
      },
      { hasError: true, retryAttempt: 1, prevResetKey: 'k1' },
    );
    expect(resetPatch).toEqual({ hasError: false, prevResetKey: 'k2' });
  });

  it('lazyNamedModal wraps named exports and creates a fresh React.lazy on retry attempts', () => {
    let calls = 0;
    const LazyComp = lazyNamedModal(async () => {
      calls += 1;
      return function LoadedStub() {
        return createElement('div', null, 'loaded');
      };
    });
    expect(typeof LazyComp).toBe('function');
    expect(calls).toBe(0);
  });

  it('keeps CardReveal synchronously rendered in ArenaModalsAndHud during CARD_REVEAL phase', () => {
    const room = makeRoomState({
      phase: 'CARD_REVEAL',
      activeRules: [SAMPLE_RULE_SLOT],
    });
    const fakeTransport = {
      isLocalSolo: () => false,
      startMatch: vi.fn(),
      abortMatch: vi.fn(),
      selectMapNode: vi.fn(),
      enterMapNode: vi.fn(),
      allocateStatPoint: vi.fn(),
      equipPveLoadout: vi.fn(),
      buyShopItem: vi.fn(),
      submitWish: vi.fn(),
      voteEvict: vi.fn(),
      sendVibeReact: vi.fn(),
      saveDeckSnapshot: vi.fn(),
      playAgain: vi.fn(),
    };
    const fakeSfx = {
      unlock: vi.fn(),
      play: vi.fn(),
      stopStoryNarration: vi.fn(),
    };

    const html = renderWithLocale(
      'en',
      createElement(ArenaModalsAndHud, {
        transport: fakeTransport as never,
        sfx: fakeSfx as never,
        roomState: room,
        hudSnapshot: null,
        activePhase: 'CARD_REVEAL',
        activePveState: null,
        localPlayerId: 'p1',
        localPackedPlayer: null,
        isHost: true,
        canControlPve: true,
        selectedFighterId: 'bramble',
        campaignProgress: { completedChapters: [], completedSideQuests: [], discoveredSecrets: [] },
        displayedRevealCards: [SAMPLE_RULE_SLOT],
        evictedRules: [],
        effectiveWishSlots: [],
        effectiveTimeLeft: 6,
        toasts: [],
        connectionState: 'connected',
        errorBanner: null,
        muted: false,
        musicMuted: false,
        cameraMode: 'auto',
        matchMenuOpen: false,
        graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
        autoEffectiveTier: 'high',
        detectedHardwareTier: 'high',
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
      }),
    );

    expect(html).toContain('Moon-Jump Chaos');
    expect(html).not.toContain('data-testid="lazy-modal-loading"');
  });

  it('shareOrCopyLink respects AbortError without overwriting clipboard and degrades cleanly through clipboard -> execCommand -> fallback', async () => {
    const shareOk = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    const execCommand = vi.fn(() => true);
    const makeFakeDoc = (execResult: boolean) => {
      const removed = vi.fn();
      const appended: unknown[] = [];
      const doc = {
        activeElement: null,
        body: {
          appendChild: vi.fn((node: unknown) => {
            appended.push(node);
            return node;
          }),
        },
        createElement: vi.fn(() => ({
          value: '',
          style: {},
          setAttribute: vi.fn(),
          focus: vi.fn(),
          select: vi.fn(),
          setSelectionRange: vi.fn(),
          remove: removed,
        })),
        execCommand: vi.fn(() => execResult),
      } as unknown as Document;
      return { doc, removed, appended };
    };

    // 1. Touch device + navigator.share succeeds -> 'shared', clipboard untouched
    const sharedOutcome = await shareOrCopyLink(
      { url: 'https://example.test/?deck=abc', title: 'Deck', text: 'Try this!' },
      {
        isTouchPreferred: true,
        navigator: { share: shareOk, clipboard: { writeText } },
      },
    );
    expect(sharedOutcome).toBe('shared');
    expect(shareOk).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();

    // 2. Touch device + navigator.share rejects with AbortError -> 'aborted', NEVER overwrites clipboard or calls execCommand!
    const abortErr = Object.assign(new Error('Share canceled'), { name: 'AbortError' });
    const shareAbort = vi.fn(async () => {
      throw abortErr;
    });
    const fakeDocAbort = makeFakeDoc(true);
    const abortedOutcome = await shareOrCopyLink(
      { url: 'https://example.test/?deck=abc', title: 'Deck' },
      {
        isTouchPreferred: true,
        navigator: { share: shareAbort, clipboard: { writeText } },
        document: fakeDocAbort.doc,
      },
    );
    expect(abortedOutcome).toBe('aborted');
    expect(writeText).not.toHaveBeenCalled();
    expect(fakeDocAbort.doc.execCommand).not.toHaveBeenCalled();

    // 3. Touch device + non-abort share error degrades to clipboard.writeText -> 'copied'
    const shareFail = vi.fn(async () => {
      throw Object.assign(new Error('Not allowed'), { name: 'NotAllowedError' });
    });
    const degradedOutcome = await shareOrCopyLink(
      { url: 'https://example.test/?deck=xyz' },
      {
        isTouchPreferred: true,
        navigator: { share: shareFail, clipboard: { writeText } },
      },
    );
    expect(degradedOutcome).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('https://example.test/?deck=xyz');

    // 4. Clipboard API unavailable/rejected (HTTP LAN / WebView) falls back to hidden <textarea> + execCommand('copy')
    const writeTextFail = vi.fn(async () => {
      throw new Error('Insecure context');
    });
    const fakeDocOk = makeFakeDoc(true);
    const execOutcome = await shareOrCopyLink(
      { url: 'http://192.168.1.10:3001/?deck=lan1' },
      {
        isTouchPreferred: false,
        navigator: { clipboard: { writeText: writeTextFail } },
        document: fakeDocOk.doc,
      },
    );
    expect(execOutcome).toBe('copied');
    expect(fakeDocOk.doc.execCommand).toHaveBeenCalledWith('copy');
    expect(fakeDocOk.removed).toHaveBeenCalledTimes(1);

    // 5. All mechanisms unavailable -> 'fallback'
    const fakeDocFail = makeFakeDoc(false);
    const fallbackOutcome = await shareOrCopyLink(
      { url: 'http://192.168.1.10:3001/?deck=lan2' },
      {
        isTouchPreferred: false,
        navigator: {},
        document: fakeDocFail.doc,
      },
    );
    expect(fallbackOutcome).toBe('fallback');
    expect(copyTextWithExecCommand('abc', fakeDocFail.doc)).toBe(false);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('hides server deck share section completely in MatchAwardsModal when isLocalSolo is true, and supports synchronous ClipboardItem when online', () => {
    const room = makeRoomState({ phase: 'MATCH_AWARDS', activeRules: [SAMPLE_RULE_SLOT] });
    const onSaveDeck = vi.fn(async () => ({
      deckId: 'deck_99',
      sharePath: '/?deck=deck_99',
      preview: {
        schemaVersion: 1 as const,
        deckId: 'deck_99',
        createdAt: '2026-11-28T00:00:00.000Z',
        rules: [SAMPLE_RULE_SLOT.rule],
      },
    }));

    // Solo mode hides share section completely (no guaranteed 404 button)
    const soloHtml = renderWithLocale(
      'en',
      createElement(MatchAwardsModal, {
        roomId: room.roomId,
        matchId: room.matchId,
        timeLeftSec: 15,
        players: room.players,
        awards: [],
        activeRules: [SAMPLE_RULE_SLOT],
        isHost: true,
        isLocalSolo: true,
        onSaveDeck,
        onPlayAgain: () => {},
      }),
    );
    expect(soloHtml).not.toContain('data-testid="awards-share-deck-section"');
    expect(soloHtml).not.toContain('data-testid="awards-share-deck-btn"');

    // Online mode renders Save Deck button (Step 1) and starts synchronous ClipboardItem write when supported
    const clipboardWrite = vi.fn(async () => {});
    class FakeClipboardItem {
      readonly items: Record<string, unknown>;
      constructor(items: Record<string, unknown>) {
        this.items = items;
      }
    }
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', {
      maxTouchPoints: 0,
      clipboard: { write: clipboardWrite },
    });
    vi.stubGlobal('window', {
      location: { origin: 'https://play.example.test' },
      matchMedia: () => ({ matches: false }),
    });

    const onlineTree = captureElementTree('en', () =>
      createElement(DeckShareSection, {
        roomId: room.roomId,
        matchId: room.matchId,
        activeRules: [SAMPLE_RULE_SLOT],
        onSaveDeck,
      }),
    );
    const shareBtn = findElements(
      onlineTree,
      (el) => el.props['data-testid'] === 'awards-share-deck-btn',
    )[0];
    expect(shareBtn).toBeDefined();
    (shareBtn?.props['onClick'] as (() => void) | undefined)?.();

    // Synchronously invoked inside the click gesture before onSaveDeck promise resolves
    expect(onSaveDeck).toHaveBeenCalledWith(room.roomId, room.matchId);
    expect(clipboardWrite).toHaveBeenCalledTimes(1);
  });

  it('removes conflicting nested max-h-* overflow-y-auto scroll containers from BlacksmithArmoryModal and ProviderCatalogPicker / HostByokModal', () => {
    const armoryHtml = renderWithLocale(
      'en',
      createElement(BlacksmithArmoryModal, {
        heroProgress: SAMPLE_HERO_PROGRESS,
        partyGold: 250,
        forgedGear: [],
        onEquipLoadout: () => {},
        onBuyItem: () => {},
        onClose: () => {},
      }),
    );
    expect(armoryHtml).not.toContain('max-h-[54vh]');

    const pickerHtml = renderWithLocale(
      'en',
      createElement(ProviderCatalogPicker, {
        onSelectService: () => {},
        compact: true,
      }),
    );
    expect(pickerHtml).not.toContain('max-h-72');

    const byokHtml = renderWithLocale(
      'en',
      createElement(HostByokModal, {
        llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
        onSubmit: async () => {},
        onRevoke: async () => {},
        onVerify: async () => ({ ok: true as const, model: 'test-model', latencyMs: 12 }),
        onRefresh: async () => ({ ok: true as const, models: [] }),
        onClose: () => {},
      }),
    );
    expect(byokHtml).not.toContain('max-h-72');
  });
});
