import type { Locale } from '../../i18n/index.js';

export type MobileCopyKey =
  | 'worldMapResetZoom'
  | 'worldMapZoomIn'
  | 'worldMapZoomOut'
  | 'worldMapPanHint'
  | 'worldMapCloseDrawer'
  | 'storyTapToContinue'
  | 'lobbyOpenSetup'
  | 'lobbyOpenFighters'
  | 'hudRulesBadge'
  | 'hudSpectating'
  | 'hudSwitchCamera'
  | 'hudReviveAlly';

const FALLBACK_MOBILE_COPY: Readonly<
  Record<MobileCopyKey, { readonly en: string; readonly zh: string }>
> = {
  worldMapResetZoom: { en: 'Reset View', zh: '复位视角' },
  worldMapZoomIn: { en: 'Zoom In', zh: '放大地图' },
  worldMapZoomOut: { en: 'Zoom Out', zh: '缩小地图' },
  worldMapPanHint: {
    en: 'Drag to pan · Pinch to zoom · Double-tap to reset',
    zh: '拖拽平移 · 双指缩放 · 双击复位',
  },
  worldMapCloseDrawer: { en: 'Hide Details', zh: '收起详情' },
  storyTapToContinue: { en: 'Tap dialogue to continue', zh: '轻触对话框继续' },
  lobbyOpenSetup: { en: 'Match Setup', zh: '对局设置' },
  lobbyOpenFighters: { en: 'Fighters', zh: '选择角色' },
  hudRulesBadge: { en: 'Laws', zh: '法则' },
  hudSpectating: { en: 'Spectating', zh: '观战中' },
  hudSwitchCamera: { en: 'Switch Camera', zh: '切换视角' },
  hudReviveAlly: { en: 'Revive Ally', zh: '救援队友' },
};

/**
 * Reads PR3/PR4 `messages.mobile.*` keys with matched bilingual fallback so modules
 * typecheck and render cleanly standalone before cross-branch i18n consolidation.
 */
export function getMobileCopy(
  messages: { readonly mobile: unknown },
  locale: Locale,
  key: MobileCopyKey,
): string {
  const mobileRecord = messages.mobile as unknown as Partial<Record<string, unknown>>;
  const value = mobileRecord[key];
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  const fallback = FALLBACK_MOBILE_COPY[key];
  return locale === 'zh-CN' ? fallback.zh : fallback.en;
}

/**
 * Formats the compact rule-count badge for `TouchHudHeader` / collapsed `TopRuleBar`,
 * tolerating either a string label or a `(count: number) => string` formatter in `messages.mobile.hudRulesBadge`.
 */
export function formatHudRulesBadge(
  messages: { readonly mobile: unknown },
  locale: Locale,
  count: number,
): string {
  const mobileRecord = messages.mobile as unknown as Partial<Record<string, unknown>>;
  const raw = mobileRecord['hudRulesBadge'];
  if (typeof raw === 'function') {
    const result = (raw as (n: number) => unknown)(count);
    if (typeof result === 'string' && result.length > 0) {
      return result;
    }
  }
  if (typeof raw === 'string' && raw.length > 0) {
    return raw.includes('{count}') ? raw.replace('{count}', String(count)) : `${raw} ${count}`;
  }
  return locale === 'zh-CN' ? `法则 ${count}` : `Laws ${count}`;
}
