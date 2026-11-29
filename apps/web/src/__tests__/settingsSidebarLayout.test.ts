import { DEFAULT_ROOM_CONFIG, MAP_CATALOG } from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import {
  LobbySettingsSidebar,
  SETTINGS_SECTIONS,
  resolveNextSettingsSection,
} from '../ui/lobby/LobbySettingsSidebar.js';
import type { SettingsSectionId } from '../ui/lobby/LobbySettingsSidebar.js';
import { LobbySetupDrawer } from '../ui/lobby/LobbySetupDrawer.js';
import type { LobbySetupDrawerProps } from '../ui/lobby/LobbySetupDrawer.js';
import { CONTROL_BINDINGS } from '../ui/shared/ControlsLegend.js';
import {
  captureElementTree,
  extractNodeText,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

function makeDrawerProps(overrides: Partial<LobbySetupDrawerProps> = {}): LobbySetupDrawerProps {
  return {
    roomState: makeRoomState(),
    localPlayerId: 'p1',
    isHost: true,
    clearedChaptersSet: new Set(),
    clearedQuestsSet: new Set(),
    discoveredSecretsCount: 0,
    cameraMode: 'auto',
    canManageServerProviders: true,
    onSelectModeGroup: () => {},
    onSelectDifficulty: () => {},
    onSelectMission: () => {},
    onSelectMap: () => {},
    onUpdateConfig: () => {},
    onOpenByok: () => {},
    onOpenCodex: () => {},
    onOpenServerProviders: () => {},
    onClose: () => {},
    ...overrides,
  };
}

describe('Settings Modal Left-Sidebar Navigation Layout', () => {
  it('shows the confirmed tier and explains the selected mode when a host picks difficulty', () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      const msg = getMessages(locale);
      for (const matchMode of ['standard', 'pve_campaign'] as const) {
        const onSelectDifficulty = vi.fn();
        const roomState = makeRoomState({
          config: { ...DEFAULT_ROOM_CONFIG, matchMode, difficulty: 'hard' },
        });
        const tree = captureElementTree(locale, () =>
          createElement(LobbySetupDrawer, makeDrawerProps({ roomState, onSelectDifficulty })),
        );
        const group = findElements(
          tree,
          (el) => el.props['aria-label'] === msg.pve.difficultyAria,
        )[0];
        const options = findElements(group, (el) => el.props['role'] === 'radio');
        const checked = options.filter((el) => el.props['aria-checked']);
        expect(checked.map(extractNodeText)).toEqual([msg.difficulties.hard.name]);
        const nightmare = options.find(
          (el) => extractNodeText(el) === msg.difficulties.nightmare.name,
        )!;
        (nightmare.props['onClick'] as () => void)();
        expect(onSelectDifficulty).toHaveBeenCalledWith('nightmare');
        const text = extractNodeText(tree);
        expect(text).toContain(
          msg.difficulties.hard[matchMode === 'standard' ? 'botSummary' : 'pveSummary'],
        );
        expect(text.includes(msg.pve.allyDifficulty)).toBe(matchMode === 'pve_campaign');
      }
    }
  });

  it('renders modal dialog shell with sidebar navigation, vertical tablist, section header, and linked tabpanel', () => {
    const html = renderWithLocale('en', createElement(LobbySetupDrawer, makeDrawerProps()));
    const enMsg = getMessages('en');

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-lobby-drawer="setup"');
    expect(html).toContain('data-modal-layer="modal"');
    expect(html).toContain('data-testid="lobby-settings-dialog"');
    expect(html).toContain('data-testid="lobby-settings-sidebar"');
    expect(html).toContain(`aria-label="${enMsg.settings.navAria}"`);
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('data-settings-panel="stage"');

    for (const section of SETTINGS_SECTIONS) {
      expect(html).toContain(`data-settings-tab="${section.id}"`);
      expect(html).toContain(enMsg.settings.sections[section.id].label);
    }

    const tree = captureElementTree('en', () => createElement(LobbySetupDrawer, makeDrawerProps()));
    const dialog = findElements(tree, (el) => el.props['role'] === 'dialog')[0];
    const heading = findElements(tree, (el) => el.type === 'h2')[0];
    expect(dialog?.props['aria-labelledby']).toBe(heading?.props['id']);
    expect(findElements(tree, (el) => el.type === 'nav')).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === 'header')).toHaveLength(1);

    const tabs = findElements(tree, (el) => el.props['role'] === 'tab');
    expect(tabs).toHaveLength(5);

    const activeTab = tabs.find((tab) => tab.props['data-settings-tab'] === 'stage');
    const inactiveTabs = tabs.filter((tab) => tab.props['data-settings-tab'] !== 'stage');
    expect(activeTab?.props['aria-selected']).toBe(true);
    expect(activeTab?.props['tabIndex']).toBe(0);
    for (const tab of inactiveTabs) {
      expect(tab.props['aria-selected']).toBe(false);
      expect(tab.props['tabIndex']).toBe(-1);
      expect(tab.props['aria-controls']).toBeUndefined();
    }

    const panel = findElements(tree, (el) => el.props['role'] === 'tabpanel')[0];
    expect(panel?.props['id']).toBeDefined();
    expect(activeTab?.props['aria-controls']).toBe(panel?.props['id']);
    expect(panel?.props['aria-labelledby']).toBe(activeTab?.props['id']);
    expect(html.match(/aria-controls="/g)).toHaveLength(1);
  });

  it('resolves keyboard navigation cleanly and moves focus to the newly selected tab button', () => {
    expect(resolveNextSettingsSection('stage', 'ArrowDown')).toBe('rules');
    expect(resolveNextSettingsSection('controls', 'ArrowDown')).toBe('stage');
    expect(resolveNextSettingsSection('stage', 'ArrowUp')).toBe('controls');
    expect(resolveNextSettingsSection('rules', 'ArrowRight')).toBe('ai');
    expect(resolveNextSettingsSection('ai', 'ArrowLeft')).toBe('rules');
    expect(resolveNextSettingsSection('ai', 'Home')).toBe('stage');
    expect(resolveNextSettingsSection('stage', 'End')).toBe('controls');
    expect(resolveNextSettingsSection('stage', 'Enter')).toBeNull();

    const onSelectSection = vi.fn();
    const tree = captureElementTree('en', () =>
      createElement(LobbySettingsSidebar, {
        titleId: 'settings-title',
        idPrefix: 'settings-nav',
        roomState: makeRoomState(),
        modeGroup: 'pvp',
        activeModeLabel: 'PvP',
        activeDifficulty: 'normal',
        activeSection: 'stage',
        onSelectSection,
      }),
    );

    const tabs = findElements(tree, (el) => el.props['role'] === 'tab');
    const tabBySection = new Map<SettingsSectionId, (typeof tabs)[number]>();
    const focusSpies = new Map<SettingsSectionId, ReturnType<typeof vi.fn>>();

    for (const tab of tabs) {
      const sectionId = tab.props['data-settings-tab'] as SettingsSectionId;
      tabBySection.set(sectionId, tab);
      const focus = vi.fn();
      focusSpies.set(sectionId, focus);
      const refCallback = (tab.props['ref'] ?? (tab as unknown as { ref?: unknown }).ref) as
        | ((node: { focus: () => void } | null) => void)
        | undefined;
      expect(typeof refCallback).toBe('function');
      refCallback?.({ focus });
    }

    const triggerKey = (from: SettingsSectionId, key: string) => {
      const preventDefault = vi.fn();
      const tab = tabBySection.get(from);
      (
        tab?.props['onKeyDown'] as
          | ((ev: { key: string; preventDefault: () => void }) => void)
          | undefined
      )?.({ key, preventDefault });
      return preventDefault;
    };

    const downPrevent = triggerKey('stage', 'ArrowDown');
    expect(downPrevent).toHaveBeenCalledTimes(1);
    expect(onSelectSection).toHaveBeenLastCalledWith('rules');
    expect(focusSpies.get('rules')).toHaveBeenCalledTimes(1);

    const rightPrevent = triggerKey('rules', 'ArrowRight');
    expect(rightPrevent).toHaveBeenCalledTimes(1);
    expect(onSelectSection).toHaveBeenLastCalledWith('ai');
    expect(focusSpies.get('ai')).toHaveBeenCalledTimes(1);

    const endPrevent = triggerKey('ai', 'End');
    expect(endPrevent).toHaveBeenCalledTimes(1);
    expect(onSelectSection).toHaveBeenLastCalledWith('controls');
    expect(focusSpies.get('controls')).toHaveBeenCalledTimes(1);

    const homePrevent = triggerKey('controls', 'Home');
    expect(homePrevent).toHaveBeenCalledTimes(1);
    expect(onSelectSection).toHaveBeenLastCalledWith('stage');
    expect(focusSpies.get('stage')).toHaveBeenCalledTimes(1);

    onSelectSection.mockClear();
    const enterPrevent = triggerKey('stage', 'Enter');
    expect(enterPrevent).not.toHaveBeenCalled();
    expect(onSelectSection).not.toHaveBeenCalled();
  });

  it('renders Mode & Arena on default stage tab (PvP map radio grid & PvE missions + stage preview) without inactive sections', () => {
    const enMsg = getMessages('en');
    const pvpTree = captureElementTree('en', () =>
      createElement(LobbySetupDrawer, makeDrawerProps()),
    );
    const mapGroup = findElements(
      pvpTree,
      (el) =>
        el.props['role'] === 'radiogroup' &&
        el.props['aria-label'] === enMsg.lobby.arenaMapSelectionAria,
    )[0];
    expect(mapGroup).toBeDefined();
    const mapRadios = findElements(mapGroup, (el) => el.props['role'] === 'radio');
    expect(mapRadios).toHaveLength(MAP_CATALOG.length);
    expect(mapRadios.filter((r) => r.props['aria-checked'] === true)).toHaveLength(1);

    const pvpHtml = renderWithLocale('en', createElement(LobbySetupDrawer, makeDrawerProps()));
    for (const map of MAP_CATALOG) {
      expect(pvpHtml).toContain(map.artPath);
    }
    expect(pvpHtml).not.toContain(enMsg.lobby.stocks);
    expect(pvpHtml).not.toContain(enMsg.controls.moveLabel);

    const pveHtml = renderWithLocale(
      'zh-CN',
      createElement(
        LobbySetupDrawer,
        makeDrawerProps({
          roomState: makeRoomState({
            config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_campaign' },
          }),
        }),
      ),
    );
    const zhMsg = getMessages('zh-CN');
    expect(pveHtml).toContain('data-testid="pve-mission-stage-preview"');
    expect(pveHtml).toContain(zhMsg.pve.chaptersHeading);
    expect(pveHtml).toContain(zhMsg.pve.codexButton);
    expect(pveHtml).toContain(zhMsg.settings.sections.stage.label);
    expect(pveHtml).toContain(zhMsg.settings.sections.rules.label);
    expect(pveHtml).toContain(zhMsg.settings.sections.ai.label);
    expect(pveHtml).toContain(zhMsg.settings.sections.preferences.label);
    expect(pveHtml).toContain(zhMsg.settings.sections.controls.label);
  });

  it('renders Match Rules and Fighters roster exclusively on the rules tab', () => {
    const enMsg = getMessages('en');
    const html = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, makeDrawerProps({ initialSection: 'rules' })),
    );

    expect(html).toContain('data-settings-panel="rules"');
    expect(html).toContain(enMsg.lobby.stocks);
    expect(html).toContain(enMsg.lobby.totalRounds);
    expect(html).toContain(enMsg.lobby.players);
    expect(html).toContain('HostHero');
    expect(html).toContain('BotBrawler');
    expect(html).not.toContain(`aria-label="${enMsg.lobby.arenaMapSelectionAria}"`);
    expect(html).not.toContain(enMsg.controls.moveLabel);
  });

  it('renders AI Referee status, Host BYOK card, and Server Providers (OpenCode Zen & OpenCode Go) on the ai tab and wires buttons', () => {
    const onOpenByok = vi.fn();
    const onOpenServerProviders = vi.fn();
    const zhMsg = getMessages('zh-CN');

    const zhHtml = renderWithLocale(
      'zh-CN',
      createElement(
        LobbySetupDrawer,
        makeDrawerProps({
          initialSection: 'ai',
          onOpenByok,
          onOpenServerProviders,
        }),
      ),
    );
    expect(zhHtml).toContain('data-settings-panel="ai"');
    expect(zhHtml).toContain(zhMsg.settings.aiStatusCardLabel);
    expect(zhHtml).toContain(zhMsg.llmBadge.configureKey);
    expect(zhHtml).toContain(zhMsg.llmBadge.serverProviders);
    expect(zhHtml).toContain('OpenCode Zen');
    expect(zhHtml).toContain('OpenCode Go');

    const tree = captureElementTree('en', () =>
      createElement(
        LobbySetupDrawer,
        makeDrawerProps({
          initialSection: 'ai',
          onOpenByok,
          onOpenServerProviders,
        }),
      ),
    );
    const enMsg = getMessages('en');
    const buttons = findElements(tree, (el) => el.type === 'button');
    const byokBtn = buttons.find((btn) =>
      extractNodeText(btn).includes(enMsg.llmBadge.configureKey),
    );
    const providersBtn = buttons.find((btn) =>
      extractNodeText(btn).includes(enMsg.llmBadge.serverProviders),
    );
    expect(byokBtn).toBeDefined();
    expect(providersBtn).toBeDefined();

    const mockClick = { currentTarget: { blur: vi.fn() } };
    (byokBtn?.props['onClick'] as ((ev: typeof mockClick) => void) | undefined)?.(mockClick);
    (providersBtn?.props['onClick'] as ((ev: typeof mockClick) => void) | undefined)?.(mockClick);
    expect(onOpenByok).toHaveBeenCalledTimes(1);
    expect(onOpenServerProviders).toHaveBeenCalledTimes(1);

    const guestHtml = renderWithLocale(
      'en',
      createElement(
        LobbySetupDrawer,
        makeDrawerProps({
          initialSection: 'ai',
          isHost: false,
          canManageServerProviders: false,
        }),
      ),
    );
    expect(guestHtml).toContain(enMsg.settings.serverProvidersRestrictedNote);
    expect(guestHtml).not.toContain(enMsg.llmBadge.configureKey);
  });

  it('renders Display & Audio preferences on preferences tab and full Controls keycap list on controls tab', () => {
    const enMsg = getMessages('en');
    const prefsHtml = renderWithLocale(
      'en',
      createElement(
        LobbySetupDrawer,
        makeDrawerProps({
          initialSection: 'preferences',
          muted: false,
          musicMuted: false,
          onToggleMute: () => {},
          onToggleMusic: () => {},
        }),
      ),
    );
    expect(prefsHtml).toContain('data-settings-panel="preferences"');
    expect(prefsHtml).toContain(enMsg.camera.label);
    expect(prefsHtml).toContain(enMsg.settings.soundEffectsLabel);
    expect(prefsHtml).toContain(enMsg.settings.backgroundMusicLabel);
    expect(prefsHtml).toContain(enMsg.common.languageLabel);

    const controlsTree = captureElementTree('en', () =>
      createElement(LobbySetupDrawer, makeDrawerProps({ initialSection: 'controls' })),
    );
    const panel = findElements(
      controlsTree,
      (el) => el.props['data-settings-panel'] === 'controls',
    )[0];
    expect(panel).toBeDefined();
    const bindingItems = findElements(panel, (el) => el.type === 'li');
    const keycaps = findElements(panel, (el) => el.type === 'kbd');
    expect(bindingItems).toHaveLength(CONTROL_BINDINGS.length);
    expect(keycaps).toHaveLength(CONTROL_BINDINGS.length);

    const controlsHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, makeDrawerProps({ initialSection: 'controls' })),
    );
    for (const binding of CONTROL_BINDINGS) {
      expect(controlsHtml).toContain(enMsg.controls[binding.labelField]);
      expect(controlsHtml).toContain(enMsg.controls[binding.keyField]);
    }
  });

  it('closes cleanly on scrim click-outside (ignoring inner child clicks) and Close button across every section', () => {
    const sections: readonly SettingsSectionId[] = [
      'stage',
      'rules',
      'ai',
      'preferences',
      'controls',
    ];
    const enMsg = getMessages('en');

    for (const section of sections) {
      const onClose = vi.fn();
      const tree = captureElementTree('en', () =>
        createElement(LobbySetupDrawer, makeDrawerProps({ initialSection: section, onClose })),
      );

      // Scrim click-outside: clicking a child element does NOT close, clicking the scrim itself DOES close
      const scrim = findElements(
        tree,
        (el) => el.props['data-testid'] === 'lobby-settings-scrim',
      )[0];
      expect(scrim).toBeDefined();
      const scrimOnClick = scrim?.props['onClick'] as
        | ((ev: { target: unknown; currentTarget: unknown }) => void)
        | undefined;
      expect(typeof scrimOnClick).toBe('function');

      const scrimNode = { id: 'scrim' };
      const innerChildNode = { id: 'dialog-child' };
      scrimOnClick?.({ target: innerChildNode, currentTarget: scrimNode });
      expect(onClose).not.toHaveBeenCalled();

      scrimOnClick?.({ target: scrimNode, currentTarget: scrimNode });
      expect(onClose).toHaveBeenCalledTimes(1);

      // Header Close button also closes cleanly
      const closeBtn = findElements(
        tree,
        (el) => el.type === 'button' && el.props['aria-label'] === enMsg.lobby.closeMatchSetupAria,
      )[0];
      expect(closeBtn).toBeDefined();
      (
        closeBtn?.props['onClick'] as
          | ((ev: { currentTarget: { blur: () => void } }) => void)
          | undefined
      )?.({
        currentTarget: { blur: vi.fn() },
      });
      expect(onClose).toHaveBeenCalledTimes(2);
    }
  });

  it('opens on stage by default for hosts and on preferences (interactive client settings) by default for non-host guests', () => {
    const hostHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, makeDrawerProps({ isHost: true })),
    );
    expect(hostHtml).toContain('data-settings-panel="stage"');

    const guestHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, makeDrawerProps({ isHost: false })),
    );
    expect(guestHtml).toContain('data-settings-panel="preferences"');
  });
});
