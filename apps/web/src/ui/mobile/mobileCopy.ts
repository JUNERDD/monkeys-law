import type { Locale } from '../../i18n/index.js';

export type MobileCopyKey =
  | 'worldMapResetZoom'
  | 'worldMapZoomIn'
  | 'worldMapZoomOut'
  | 'worldMapPanHint'
  | 'worldMapCloseDrawer'
  | 'storyTapToContinue'
  | 'lobbyOpenSetup'
  | 'lobbyOpenFighters';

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
};

/**
 * Reads PR3 `messages.mobile.*` keys added by `safearea-ime-author`, falling back
 * to matched bilingual copy when evaluated standalone before branch integration.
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
