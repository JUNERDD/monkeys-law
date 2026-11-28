import type { MobileMessages } from '../../types/mobile.js';

export const ZH_CN_MOBILE_MESSAGES: MobileMessages = {
  mobile: {
    lazyModal: {
      loading: '正在加载面板...',
      errorTitle: '面板加载失败',
      errorSubtitle: '当前对局不受影响，仍在安全运行。',
      errorHint: '请检查网络连接，或在版本更新后点击重试。',
      retry: '重试',
      close: '关闭',
    },
    share: {
      saveDeckAction: '保存规则牌组',
      shareDeckAction: '分享牌组链接',
      copyLinkAction: '复制牌组链接',
      deckShareTitle: '猴爪法则规则牌组',
      deckShareText: (count) => `来挑战这套包含 ${count} 条规则的猴爪法则牌组！`,
      sharedSuccess: '已分享！',
      copiedSuccess: '链接已复制',
      manualCopyHint: '当前环境无法自动复制，请长按选中下方链接手动复制。',
      shareUrlAria: '可分享的规则牌组链接',
    },
    graphics: {
      highRefreshLabel: '高刷模式 (120Hz)',
      highRefreshDesc: '在 120Hz 及以上移动端屏幕上解除 60fps 分频限制（会增加耗电与发热）。',
    },
    wishQuickFill: '填入编辑',
    wishQuickLock: '直接锁定',
    wishIdeasHeading: '快捷许愿灵感',
    wishCollapseKeyboard: '收起键盘',
    worldMapResetZoom: '复位视角',
    worldMapZoomIn: '放大地图',
    worldMapZoomOut: '缩小地图',
    worldMapPanHint: '拖动平移 · 双指缩放 · 双击复位',
    worldMapCloseDrawer: '收起详情',
    storyTapToContinue: '轻触对话继续',
    lobbyOpenSetup: '房间设置',
    lobbyOpenFighters: '选择斗士',
  },
};
