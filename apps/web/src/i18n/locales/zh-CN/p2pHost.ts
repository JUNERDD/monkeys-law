import type { P2pHostMessages } from '../../types/p2pHost.js';

export const ZH_CN_P2P_HOST_MESSAGES: P2pHostMessages = {
  p2pHost: {
    modeTitle: '本机建房',
    modeBadge: 'P2P',
    tagline: '在桌面端一键搭建零延迟房主房间，好友输入 P2P 房号即可直连开战。',
    arenaModeDesc: '本机托管 · 房主零延迟，好友 P2P 直连',
    storyModeDesc: (total) => `碎冠纪元 · 本机 P2P 托管 ${total} 章合作战役`,
    hintTitle: '内置房主主机',
    hintBadge: '0ms 本机',
    hintFallbackAndByok:
      '开箱即用精选猴爪规则库，无需密钥即可畅玩；进入大厅后可随时配置房主 BYOK 密钥开启自定义 AI 许愿。',
    startingHostServer: '正在启动本机房主服务…',
    hostBridgeUnavailable: '本机 P2P 建房仅在桌面端应用中可用。',
    hostStartFailed: '启动本机 P2P 房主房间失败。',
    statusHostBadge: (guests) => `本机主机 · 已连 ${guests} 人`,
    statusHostCompact: (guests) => `主机 · ${guests}人`,
    statusHostPathBreakdown: (direct, relay) => `${direct} 直连 · ${relay} 中继`,
    statusGuestDirect: 'P2P 直连',
    statusGuestRelay: '中继连接',
    statusGuestConnecting: 'P2P 连接中',
    statusSignalingReconnecting: '信令重连中…',
    statusSignalingExpired: '房间码已过期（新玩家需重开房间加入）',
    statusBadgeAria: 'P2P 连接状态',
    copyRoomCodeAria: '复制 P2P 房间号',
    copyRoomCode: '复制房号',
    roomCodeCopied: '已复制房号',
    closeConfirmTitle: '仍有好友连接在你的房主房间，确定关闭游戏？',
    closeConfirmDetail: (guests) =>
      `当前有 ${guests} 位玩家正在连接。关闭窗口将立即结束房间并断开所有玩家。`,
  },
};
