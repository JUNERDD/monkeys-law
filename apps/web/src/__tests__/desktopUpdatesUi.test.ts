import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DesktopUpdateControls } from '../ui/start/DesktopUpdateControls.js';
import type { DesktopUpdates } from '../ui/start/useDesktopUpdates.js';
import {
  captureElementTree,
  extractNodeText,
  findElements,
  renderWithLocale,
} from './uiTestUtils.js';

function update(state: DesktopUpdates['status']['state']) {
  return {
    status: {
      state,
      currentVersion: '1.9.2',
      availableVersion: ['idle', 'checking', 'current', 'error'].includes(state) ? null : '1.10.0',
      percent: 42,
    },
    bridge: { onStatus: vi.fn(), check: vi.fn(), install: vi.fn(async () => true) },
  };
}

describe('desktop updates on the start screen', () => {
  it('keeps ordinary checks quiet, and shows download progress without offering to quit', () => {
    for (const state of ['idle', 'checking', 'current', 'error'] as const) {
      expect(
        renderWithLocale(
          'en',
          createElement(DesktopUpdateControls, {
            updates: update(state),
            location: 'home',
          }),
        ),
      ).toBe('');
    }
    const updates = update('downloading');
    const html = renderWithLocale(
      'zh-CN',
      createElement(DesktopUpdateControls, { updates, location: 'home' }),
    );
    expect(html).toContain('正在下载 v1.10.0 · 42%');
    expect(html).toContain('<progress');
    expect(html).not.toContain('重启并安装');
    expect(updates.bridge.install).not.toHaveBeenCalled();
  });

  it('passes the displayed release and interface language for confirmation when the player clicks', () => {
    const updates = update('ready');
    const tree = captureElementTree('zh-CN', () =>
      createElement(DesktopUpdateControls, { updates, location: 'home' }),
    );
    expect(extractNodeText(tree)).toContain('更新 v1.10.0 已就绪');
    const [button] = findElements(tree, (el) => el.type === 'button');
    expect(extractNodeText(button)).toBe('重启并安装');
    expect(updates.bridge.install).not.toHaveBeenCalled();
    (button!.props['onClick'] as () => void)();
    expect(updates.bridge.install).toHaveBeenCalledWith('1.10.0', 'zh-CN');
  });

  it('offers a retry after download or install errors and explains a read-only launch', () => {
    const render = (state: DesktopUpdates['status']['state']) =>
      renderWithLocale(
        'en',
        createElement(DesktopUpdateControls, { updates: update(state), location: 'settings' }),
      );
    expect(render('idle')).toContain('Installed version 1.9.2');
    expect(render('checking')).toContain('disabled=""');
    expect(render('current')).toContain('You’re up to date.');
    expect(render('error')).toContain('Check your connection');
    expect(render('locationError')).toContain('writable Applications folder');
    expect(render('installError')).toContain('Restart and install');
    const broken = update('downloadError');
    const tree = captureElementTree('zh-CN', () =>
      createElement(DesktopUpdateControls, { updates: broken, location: 'home' }),
    );
    const [retry] = findElements(tree, (el) => el.type === 'button');
    expect(extractNodeText(retry)).toBe('重新下载');
    (retry!.props['onClick'] as () => void)();
    expect(broken.bridge.check).toHaveBeenCalledOnce();
  });
});
