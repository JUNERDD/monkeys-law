import type { TerminalDisconnectInfo } from '../../transport/GameTransport.js';
import { EN_MESSAGES } from '../locales/en.js';
import { ZH_CN_MESSAGES } from '../locales/zh-CN.js';
import type { Locale } from '../types.js';
import { localizeServerError } from './errors.js';

export const HAS_CJK_RE = /[\u3400-\u9fff]/;

const TERMINAL_REASON_ERROR_CODES: ReadonlySet<string> = new Set([
  'P2P_ROOM_OFFLINE',
  'P2P_SIGNALING_FAILED',
  'P2P_ICE_FAILED',
  'HOST_CLOSED',
  'ROOM_FULL',
  'ROOM_NOT_FOUND',
]);

const HTTP_STATUS_RE = /\bHTTP\s+(\d{3})\b/i;
const KEYRING_AVAILABLE_RE = /^OS keyring \(([^)]+)\) (?:is available|ready)\.?$/i;
const KEYRING_UNAVAILABLE_RE = /^OS keyring \(([^)]+)\) is unavailable\.?$/i;

const ZH_LLM_NOTICE_MAP: Readonly<Record<string, string>> = {
  'Host rotated BYOK API key in volatile room memory.': '房主已在房间内存中更换 AI 密钥。',
  'Host enabled BYOK AI mode for this room.': '房主已为本房间启用自带 AI 密钥模式。',
  'Host revoked BYOK key from room memory.': '房主已撤销房间内存中的 AI 密钥。',
  'No BYOK key was active in room memory.': '房间内存中当前未启用自带 AI 密钥。',
  'Reconnected player promoted to room host.': '重连玩家已接任房主。',
  'Host migrated — previous host BYOK key wiped from memory. Switched to Platform Free Pool.':
    '房主已转移——前房主 AI 密钥已从内存清除，现切换为平台免费额度。',
  'Host migrated — previous host BYOK key wiped from memory. Switched to Comedy Fallback Demo Mode.':
    '房主已转移——前房主 AI 密钥已从内存清除，现切换为喜剧演示规则库。',
  'Host migrated to the next connected player.': '房主已移交给下一位在线玩家。',
  'Host left the room.': '房主已离开房间。',
  'Platform free daily quota exhausted — switched to Comedy Fallback Demo Mode. Host can inject a BYOK key anytime.':
    '平台今日免费 AI 额度已用完，已切换为喜剧演示规则库。房主可随时配置自带 AI 密钥。',
  'Server default LLM provider updated.': '服务器默认 AI 模型服务商已更新。',
};

export function localizeLlmNotice(notice: string, locale: Locale): string {
  if (locale === 'en') {
    return notice;
  }
  return ZH_LLM_NOTICE_MAP[notice] ?? notice;
}

export function localizeTerminalDisconnect(info: TerminalDisconnectInfo, locale: Locale): string {
  if (!info.replaced) {
    const reasonCode = info.reason?.trim().toUpperCase();
    if (reasonCode && TERMINAL_REASON_ERROR_CODES.has(reasonCode)) {
      return localizeServerError(reasonCode, '', locale);
    }
  }
  if (locale === 'en') {
    return info.message || EN_MESSAGES.transport.connectionClosed;
  }
  if (info.replaced) {
    return '当前会话已被另一个标签页或窗口接管。';
  }
  if (info.reason === 'left_room') {
    return '已离开房间。';
  }
  if (info.reason === 'room_closed' || info.reason === 'idle_evicted') {
    return '房间已关闭。';
  }
  if (info.reason === 'server_shutdown') {
    return '服务器正在重启或关闭，连接已断开。';
  }
  if (info.reason === 'rate_limit_exceeded') {
    return '请求过于频繁，连接已被断开。';
  }
  if (info.reason === 'normal_close') {
    return '连接已正常关闭。';
  }
  if (info.reason === 'policy_disconnect') {
    return '由于服务器策略限制，连接已断开。';
  }
  if (info.reason && info.reason.length > 0) {
    return `已断开连接（${info.reason}）。`;
  }
  return ZH_CN_MESSAGES.transport.connectionClosed;
}

export function localizeCredentialBackendDetail(
  detail: string,
  backend: string,
  locale: Locale,
): string {
  const trimmed = detail.trim();
  if (locale === 'en') {
    return trimmed;
  }
  if (trimmed.length > 0 && HAS_CJK_RE.test(trimmed)) {
    return trimmed;
  }

  const backendLabels = ZH_CN_MESSAGES.providers.credentialBackends;
  const resolveBackendLabel = (key: string): string =>
    key in backendLabels ? backendLabels[key as keyof typeof backendLabels] : key;

  const availMatch = KEYRING_AVAILABLE_RE.exec(trimmed);
  if (availMatch?.[1]) {
    return `系统钥匙串（${resolveBackendLabel(availMatch[1])}）已就绪。`;
  }
  const unavailMatch = KEYRING_UNAVAILABLE_RE.exec(trimmed);
  if (unavailMatch?.[1]) {
    return `系统钥匙串（${resolveBackendLabel(unavailMatch[1])}）当前不可用。`;
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('volatile in-memory') || lower.includes('not persisted')) {
    return '易失性纯内存凭证存储（服务重启后不保留）。';
  }
  if (lower.includes('aes-256-gcm') || lower.includes('encrypted local credential file')) {
    return 'AES-256-GCM 加密本地凭证文件（0600 权限）。';
  }
  if (lower.includes('@napi-rs/keyring')) {
    return '未安装或无法加载可选的 @napi-rs/keyring 系统钥匙串模块。';
  }
  if (
    lower.includes('not supported on platform') ||
    lower.includes('not supported on this platform')
  ) {
    return '当前操作系统不支持系统钥匙串存储。';
  }
  if (lower.includes('keyring module is unavailable')) {
    return '系统钥匙串模块当前不可用。';
  }

  switch (backend) {
    case 'keychain':
      return 'macOS 钥匙串凭证存储已就绪。';
    case 'credential-manager':
      return 'Windows 凭据管理器凭证存储已就绪。';
    case 'secret-service':
      return 'Linux Secret Service 凭证存储已就绪。';
    case 'encrypted-file':
      return 'AES-256-GCM 加密本地凭证文件（0600 权限）。';
    case 'memory':
      return '易失性纯内存凭证存储（服务重启后不保留）。';
    case 'unavailable':
      return '服务端凭证存储当前不可用。';
    default:
      return '服务端凭证存储状态信息。';
  }
}

export function localizeCatalogError(error: string, locale: Locale): string {
  const trimmed = error.trim();
  if (!trimmed) {
    return '';
  }
  if (locale === 'en' || HAS_CJK_RE.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  const statusMatch = HTTP_STATUS_RE.exec(trimmed);
  if (statusMatch?.[1]) {
    const status = Number(statusMatch[1]);
    if (status === 401 || status === 403) {
      return `模型列表刷新失败：API 密钥无效或无访问权限（HTTP ${status}）。`;
    }
    if (status === 404) {
      return '模型列表刷新失败：该接口不支持模型列表发现端点（HTTP 404）。';
    }
    if (status === 429) {
      return '模型列表刷新失败：上游接口触发限流或配额不足（HTTP 429）。';
    }
    if (status >= 500) {
      return `模型列表刷新失败：上游模型服务暂时不可用（HTTP ${status}）。`;
    }
    return `模型列表刷新失败（HTTP ${status}）。`;
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return '模型列表刷新超时，请稍后重试。';
  }
  if (lower.includes('ssrf') || lower.includes('security policy')) {
    return '接口地址未通过服务器安全策略校验（SSRF 拦截）。';
  }
  if (lower.includes('redirect')) {
    return '出于安全限制，模型接口请求禁止自动重定向。';
  }
  if (lower.includes('too large') || lower.includes('size limit')) {
    return '上游模型接口返回的模型列表超出体积上限。';
  }
  if (lower.includes('json') || lower.includes('parse')) {
    return '上游模型接口返回了无法解析的响应格式。';
  }
  if (lower.includes('abort')) {
    return '模型列表刷新请求已中止。';
  }
  if (
    lower.includes('credential') ||
    lower.includes('api key') ||
    lower.includes('unauthorized') ||
    lower.includes('missing key')
  ) {
    return '缺少有效的 API 密钥，无法刷新模型列表。';
  }
  if (
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('reach')
  ) {
    return '无法连接到上游模型接口，请检查网络或接口地址。';
  }
  return '刷新模型列表失败，请检查密钥、接口地址或网络状态后重试。';
}
