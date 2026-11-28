import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StartScreen } from '../ui/StartScreen.js';
import type { StartScreenProps } from '../ui/StartScreen.js';
import {
  PLAY_NETWORK_MODE_STORAGE_KEY,
  readStoredPlayNetworkMode,
  writeStoredPlayNetworkMode,
} from '../ui/playNetworkMode.js';
import { ModalEscapeStack } from '../ui/shared/modalStack.js';
import { CONTROLS_MODAL_TITLE_ID, ControlsManualModal } from '../ui/start/ControlsManualModal.js';
import { captureElementTree, findElements, renderWithLocale } from './uiTestUtils.js';

function makeProps(overrides: Partial<StartScreenProps> = {}): StartScreenProps {
  return {
    playerName: 'TurboKnight',
    onChangePlayerName: () => {},
    onRandomizePlayerName: () => {},
    selectedFighterId: 'bramble',
    onSelectFighter: () => {},
    joinCodeInput: '',
    onChangeJoinCode: () => {},
    onLaunchArena: () => {},
    onLaunchCoopStory: () => {},
    onJoinByCode: () => {},
    onOpenCodex: () => {},
    connectingAction: false,
    errorBanner: null,
    onDismissError: () => {},
    completedChaptersCount: 0,
    totalChaptersCount: 8,
    canOpenServerProviders: false,
    onOpenServerProviders: () => {},
    cameraMode: 'auto',
    onCycleCameraMode: () => {},
    muted: false,
    musicMuted: false,
    onToggleMute: () => {},
    onToggleMusic: () => {},
    ...overrides,
  };
}

describe('StartScreen arcade title UI', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the game title emblem, arcade mode menu, all 6 fighters, and system bar in EN and zh-CN', () => {
    const enHtml = renderWithLocale(
      'en',
      createElement(
        StartScreen,
        makeProps({
          selectedFighterId: 'voltbean',
          playNetworkMode: 'online',
          completedChaptersCount: 3,
          canOpenServerProviders: true,
        }),
      ),
    );

    expect(enHtml).toContain("Monkey's Law");
    expect(enHtml).toContain('/art/story/start-hero-keyart.webp');
    expect(enHtml).toContain('data-testid="start-hero-backdrop"');
    expect(enHtml).toContain('/art/referee-forge-medallion.webp');
    expect(enHtml).toContain('Arena Brawl');
    expect(enHtml).toContain('Online Room');
    expect(enHtml).toContain('CO-OP / AI');
    expect(enHtml).toContain('Local Solo');
    expect(enHtml).toContain('Offline');
    expect(enHtml).toContain('PVP CHAOS');
    expect(enHtml).toContain('Co-op Story');
    expect(enHtml).toContain('EXPEDITION');
    expect(enHtml).toContain('3/8 chapters cleared');
    expect(enHtml).toContain('Join Room');
    expect(enHtml).toContain('CO-OP / DECK');
    expect(enHtml).toContain('Codex');
    expect(enHtml).toContain('Controls');
    expect(enHtml).toContain('AI Providers');
    expect(enHtml).toContain('Volt Bean');
    expect(enHtml).toContain('Hyper-Volt Thunderstorm');
    for (const fighter of FIGHTER_CATALOG) {
      expect(enHtml).toContain(fighter.portraitPath);
    }

    const zhHtml = renderWithLocale(
      'zh-CN',
      createElement(
        StartScreen,
        makeProps({
          playerName: '弹弹骑士',
          playNetworkMode: 'online',
          selectedFighterId: 'peachy',
          completedChaptersCount: 5,
        }),
      ),
    );

    expect(zhHtml).toContain('竞技场大乱斗');
    expect(zhHtml).toContain('在线房间');
    expect(zhHtml).toContain('本地单机');
    expect(zhHtml).toContain('离线可玩');
    expect(zhHtml).toContain('乱斗竞技');
    expect(zhHtml).toContain('合作剧情战役');
    expect(zhHtml).toContain('远征战役');
    expect(zhHtml).toContain('已通关 5/8 章');
    expect(zhHtml).toContain('加入好友房间');
    expect(zhHtml).toContain('联机 / 卡组');
    expect(zhHtml).toContain('战役图鉴');
    expect(zhHtml).toContain('操作指南');
    expect(zhHtml).toContain('蜜桃舞姬');
    expect(zhHtml).toContain('繁花风暴华尔兹');
    expect(zhHtml).not.toContain('AI 模型服务');

    // Fresh local campaigns use the actual chapter count and solo rules.
    const freshEnHtml = renderWithLocale(
      'en',
      createElement(StartScreen, makeProps({ completedChaptersCount: 0, totalChaptersCount: 16 })),
    );
    expect(freshEnHtml).toContain('Shattered Crown · Explore 16 chapters solo');
    const freshZhHtml = renderWithLocale(
      'zh-CN',
      createElement(StartScreen, makeProps({ completedChaptersCount: 0, totalChaptersCount: 16 })),
    );
    expect(freshZhHtml).toContain('碎冠纪元 · 独自探索 16 章战役');
  });

  it('auto-expands the Join Room form when joinCodeInput is prefilled and shows dismissible error banners', () => {
    const html = renderWithLocale(
      'en',
      createElement(
        StartScreen,
        makeProps({
          joinCodeInput: 'CROWN1',
          errorBanner: 'Room not found.',
        }),
      ),
    );

    expect(html).toContain('id="room-code-input"');
    expect(html).toContain('value="CROWN1"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Room not found.');
  });

  it('wires fighter radio buttons, launch actions, nickname shuffle, and Codex trigger cleanly', () => {
    const onSelectFighter = vi.fn();
    const onLaunchArena = vi.fn();
    const onLaunchCoopStory = vi.fn();
    const onRandomizePlayerName = vi.fn();
    const onOpenCodex = vi.fn();

    const tree = captureElementTree('en', () =>
      createElement(
        StartScreen,
        makeProps({
          selectedFighterId: 'bramble',
          onSelectFighter,
          onLaunchArena,
          onLaunchCoopStory,
          onRandomizePlayerName,
          onOpenCodex,
        }),
      ),
    );

    const fakeEvent = { currentTarget: { blur: () => {} } };
    const fighterRadios = findElements(
      tree,
      (el) => el.type === 'button' && el.props['role'] === 'radio',
    );
    expect(fighterRadios).toHaveLength(10);
    expect(fighterRadios[0]?.props['aria-checked']).toBe(true);
    expect(fighterRadios[2]?.props['aria-checked']).toBe(false);
    (fighterRadios[2]?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(
      fakeEvent,
    );
    expect(onSelectFighter).toHaveBeenCalledWith('aubergoliath');

    const buttons = findElements(tree, (el) => el.type === 'button');
    const shuffleBtn = buttons.find((btn) => btn.props['aria-label'] === 'Roll a random nickname');
    expect(shuffleBtn).toBeDefined();
    (shuffleBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    expect(onRandomizePlayerName).toHaveBeenCalledTimes(1);

    const arenaBtn = buttons.find((btn) =>
      String(btn.props['className'] ?? '').includes('va-arcade-btn-primary'),
    );
    const storyBtn = buttons.find((btn) =>
      String(btn.props['className'] ?? '').includes('va-arcade-btn-story'),
    );
    expect(arenaBtn).toBeDefined();
    expect(storyBtn).toBeDefined();
    (arenaBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    (storyBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    expect(onLaunchArena).toHaveBeenCalledTimes(1);
    expect(onLaunchCoopStory).toHaveBeenCalledTimes(1);

    const codexBtn = buttons.find((btn) =>
      String(btn.props['className'] ?? '').includes('va-arcade-tile'),
    );
    expect(codexBtn).toBeDefined();
    (codexBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    expect(onOpenCodex).toHaveBeenCalledTimes(1);
  });

  it('coordinates ControlsManualModal and StartScreen join panel through the unified top-over-modal Escape stack', () => {
    const onCloseControls = vi.fn();
    const controlsTree = captureElementTree('en', () =>
      createElement(ControlsManualModal, { onClose: onCloseControls }),
    );
    const controlsDialog = findElements(controlsTree, (el) => el.props['role'] === 'dialog')[0];
    expect(controlsDialog?.props['data-modal-layer']).toBe('top');
    expect(controlsDialog?.props['aria-labelledby']).toBe(CONTROLS_MODAL_TITLE_ID);

    // Top-layer modals (ControlsManualModal, Codex, ServerProviders) consume Escape before StartScreen's joinExpanded
    const stack = new ModalEscapeStack();
    const collapseJoin = vi.fn();
    const closeExternalTop = vi.fn();
    const closeControls = vi.fn();

    const unregJoin = stack.register('modal', collapseJoin);
    const unregControls = stack.register('top', closeControls);
    const unregExternal = stack.register('top', closeExternalTop);

    // 1st Escape closes only the topmost external top modal (LIFO)
    expect(stack.handleEscape()).toBe(true);
    expect(closeExternalTop).toHaveBeenCalledTimes(1);
    expect(closeControls).not.toHaveBeenCalled();
    expect(collapseJoin).not.toHaveBeenCalled();
    unregExternal();

    // 2nd Escape closes ControlsManualModal without collapsing joinExpanded
    expect(stack.handleEscape()).toBe(true);
    expect(closeControls).toHaveBeenCalledTimes(1);
    expect(collapseJoin).not.toHaveBeenCalled();
    unregControls();

    // 3rd Escape collapses joinExpanded once no top modal remains
    expect(stack.handleEscape()).toBe(true);
    expect(collapseJoin).toHaveBeenCalledTimes(1);
    unregJoin();

    expect(stack.handleEscape()).toBe(false);
  });

  it('wires Online Room vs Local Solo mode switch and persists preference under monkeys-law:play-network-mode:v1', () => {
    const onChangePlayNetworkMode = vi.fn();
    const tree = captureElementTree('en', () =>
      createElement(
        StartScreen,
        makeProps({
          playNetworkMode: 'online',
          onChangePlayNetworkMode,
        }),
      ),
    );

    const fakeEvent = { currentTarget: { blur: () => {} } };
    const onlineBtn = findElements(
      tree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'network-mode-online',
    )[0];
    const localSoloBtn = findElements(
      tree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'network-mode-local-solo',
    )[0];
    expect(onlineBtn?.props['aria-pressed']).toBe(true);
    expect(localSoloBtn?.props['aria-pressed']).toBe(false);

    (localSoloBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    expect(onChangePlayNetworkMode).toHaveBeenCalledWith('local_solo');

    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    expect(readStoredPlayNetworkMode(storage)).toBe('local_solo');
    writeStoredPlayNetworkMode('online', storage);
    expect(readStoredPlayNetworkMode(storage)).toBe('online');
    writeStoredPlayNetworkMode('local_solo', storage);
    expect(map.get(PLAY_NETWORK_MODE_STORAGE_KEY)).toBe('local_solo');
    expect(readStoredPlayNetworkMode(storage)).toBe('local_solo');
  });
});
