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
      availableVersion: state === 'available' ? '1.10.0' : null,
    },
    bridge: { onStatus: vi.fn(), check: vi.fn(), openDownload: vi.fn(async () => true) },
  };
}

describe('desktop updates on the start screen', () => {
  it('keeps background checks quiet and offers a versioned download when a release is available', async () => {
    for (const state of ['idle', 'checking', 'current', 'error'] as const) {
      const home = createElement(DesktopUpdateControls, {
        updates: update(state),
        location: 'home',
      });
      expect(renderWithLocale('en', home)).toBe('');
    }
    const updates = update('available');
    const tree = captureElementTree('en', () =>
      createElement(DesktopUpdateControls, { updates, location: 'home' }),
    );
    const [download] = findElements(tree, (el) => el.type === 'button');
    expect(extractNodeText(download)).toBe('Download update v1.10.0');
    expect(updates.bridge.openDownload).not.toHaveBeenCalled();
    await (download!.props['onClick'] as () => Promise<void>)();
    expect(updates.bridge.openDownload).toHaveBeenCalledOnce();
  });

  it('shows the installed version, check outcome and retry action in settings', () => {
    const render = (state: DesktopUpdates['status']['state']) =>
      renderWithLocale(
        'zh-CN',
        createElement(DesktopUpdateControls, { updates: update(state), location: 'settings' }),
      );
    expect(render('idle')).toContain('已安装版本 1.9.2');
    expect(render('checking')).toContain('正在检查更新');
    expect(render('checking')).toContain('aria-disabled="true"');
    expect(render('current')).toContain('已是最新版本');
    expect(render('available')).toContain('发现新版本 1.10.0');
    expect(render('available')).toContain('在浏览器中下载');
    expect(render('error')).toContain('请检查网络连接后重试');

    const updates = update('error');
    const tree = captureElementTree('zh-CN', () =>
      createElement(DesktopUpdateControls, { updates, location: 'settings' }),
    );
    const [check] = findElements(tree, (el) => el.type === 'button');
    expect(check!.props['aria-disabled']).toBe(false);
    (check!.props['onClick'] as () => void)();
    expect(updates.bridge.check).toHaveBeenCalledOnce();
  });
});
