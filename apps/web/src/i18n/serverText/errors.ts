import { ANTHROPIC_OAUTH_TOKEN_ERROR } from '@monkeys-law/shared';
import { EN_MESSAGES } from '../locales/en.js';
import { ZH_CN_MESSAGES } from '../locales/zh-CN.js';
import type { Locale } from '../types.js';
import { HAS_CJK_RE } from './providers.js';

const ROOM_NOT_FOUND_RE = /^Room "([^"]+)" was not found\.$/;
const ROOM_CAPACITY_RE = /^Maximum active room capacity \((\d+)\) reached\.$/;
const PAYLOAD_TOO_LARGE_RE = /^Request body exceeds (\d+) byte limit\.$/;
const HTTP_FAILED_RE = /^Request failed \((\d+)\)$/;

const EN_ERROR_BY_CODE: Readonly<Record<string, string>> = {
  INVALID_MESSAGE: EN_MESSAGES.transport.invalidMessage,
  ROOM_NOT_FOUND: 'Room not found or already closed.',
  ROOM_FULL: 'This room is full (maximum 6 players).',
  ROOM_LIMIT_REACHED: 'Maximum active room capacity reached. Please try again later.',
  UNAUTHORIZED: 'Unauthorized or invalid credentials.',
  FORBIDDEN: 'Access denied.',
  NOT_FOUND: 'Requested provider connection was not found.',
  PROVIDER_NOT_FOUND: 'Requested provider connection was not found.',
  DECK_NOT_FOUND: 'Shared rule deck was not found.',
  MATCH_NOT_FOUND: 'Match rule snapshot was not found.',
  NO_ACTIVE_RULES: 'No active rules exist yet to save as a playable deck.',
  INVALID_DECK: 'Rule deck failed safety verification.',
  INVALID_PHASE: 'This action is not allowed in the current match phase.',
  NOT_A_WISHER: 'It is not your turn to submit a wish this round.',
  WISH_ALREADY_SUBMITTED: 'You have already locked in a wish for this round.',
  INSECURE_TRANSPORT: 'This action requires HTTPS or a local loopback connection.',
  INTERNAL_ERROR: 'Internal server error. Please try again shortly.',
  INVALID_RESPONSE: EN_MESSAGES.transport.invalidResponse,
  PROTOCOL_ERROR: EN_MESSAGES.transport.protocolError,
  INVALID_REQUEST: 'Invalid request or AI provider configuration.',
  INVALID_LLM_CONFIG: 'Invalid request or AI provider configuration.',
  INVALID_PROVIDER_CONFIG: 'Invalid request or AI provider configuration.',
  CONFLICT: 'This connection was modified elsewhere. Reload the latest version and try again.',
  BASE_URL_KEY_REENTRY_REQUIRED:
    'Changing the endpoint URL requires re-entering or removing the saved API key.',
  ANTHROPIC_OAUTH_TOKEN_FORBIDDEN: ANTHROPIC_OAUTH_TOKEN_ERROR,
  CREDENTIAL_BACKEND_UNAVAILABLE: 'The server credential store is currently unavailable.',
  CREDENTIAL_UNREADABLE: 'The stored credential could not be read. Re-enter the API key.',
  CREDENTIAL_MISSING: 'The stored API key is missing. Re-enter or reconnect with a valid API key.',
  PROVIDER_NOT_CONNECTED:
    'This provider connection is disconnected. Connect it before verifying or setting as default.',
  RATE_LIMITED: 'Too many requests. Please try again shortly.',
  INVALID_CONFIG: 'Invalid provider configuration. Check the API key, model ID, and endpoint URL.',
  SSRF_BLOCKED: 'Endpoint URL is blocked by server security policy.',
  HTTP_ERROR: 'The provider endpoint returned an HTTP error.',
  REDIRECT_BLOCKED: 'Redirects are blocked for provider requests.',
  RESPONSE_TOO_LARGE: 'Provider response exceeded the maximum allowed size.',
  TIMEOUT: 'Provider request timed out.',
  ABORTED: 'Provider request was aborted.',
  NETWORK_ERROR: 'Could not reach the provider endpoint due to a network error.',
  INVALID_RESPONSE_JSON: 'Provider returned an invalid or unexpected JSON response.',
  BAD_REQUEST: 'Invalid request parameters.',
  REQUEST_ABORTED: 'Request was aborted before completion.',
  INVALID_JSON: 'Request body must be valid JSON.',
  PAYLOAD_TOO_LARGE: 'Request body exceeded the maximum allowed size.',
  BODY_TOO_LARGE: 'Request body exceeded the maximum allowed size.',
  DM_SEAT_TAKEN: 'The Dungeon Master seat in this PvE room is already occupied.',
  INVALID_ROLE_FOR_MODE: 'That participant role is not available for the current match mode.',
  AGENT_TURN_LIMIT_REACHED: 'This agent session has reached the maximum decision turn limit.',
  WAIT_CONFLICT: 'Another wait request is already active for this agent session.',
  SPECTATOR_ACTION_FORBIDDEN: 'Spectators cannot perform combat or hero gameplay actions.',
  P2P_ROOM_OFFLINE: 'This P2P host room is offline or no longer accepting players.',
  P2P_SIGNALING_FAILED:
    'Could not reach the P2P signaling service. Check your connection and try again.',
  P2P_ICE_FAILED:
    'Direct P2P connection failed due to a strict NAT or firewall. Retry or configure a TURN relay.',
  HOST_CLOSED: 'The room host ended this P2P session.',
  HOST_UNAVAILABLE: 'Local P2P host server is unavailable. Please try again.',
};

const ZH_ERROR_BY_CODE: Readonly<Record<string, string>> = {
  ROOM_NOT_FOUND: '房间不存在或已关闭。',
  ROOM_FULL: '该房间已满（最多 6 名玩家）。',
  ROOM_LIMIT_REACHED: '当前活跃房间数已达服务器上限，请稍后再试。',
  UNAUTHORIZED: '未授权或凭证无效，请检查权限或管理令牌。',
  FORBIDDEN: '当前请求被拒绝，无权访问服务器模型管理接口。',
  NOT_FOUND: '未找到对应的模型服务连接。',
  PROVIDER_NOT_FOUND: '未找到对应的模型服务连接。',
  CONFLICT: '该连接已被其他操作更新（版本冲突），请重新加载最新配置后再试。',
  BASE_URL_KEY_REENTRY_REQUIRED:
    '修改接口地址（Base URL）后不能保留原密钥，请重新输入新 API 密钥或移除旧密钥。',
  ANTHROPIC_OAUTH_TOKEN_FORBIDDEN:
    '不支持 Claude 订阅令牌（sk-ant-oat*），请输入 Anthropic API 密钥。',
  CREDENTIAL_BACKEND_UNAVAILABLE: '服务端凭证存储当前不可用，无法保存或读取密钥。',
  CREDENTIAL_UNREADABLE: '无法解密或读取已保存的 API 密钥，请重新输入密钥。',
  CREDENTIAL_MISSING: '该连接缺少已保存的 API 密钥，请重新连接并输入密钥。',
  PROVIDER_NOT_CONNECTED: '该模型服务尚未连接，请先连接后再测试或设为默认。',
  INVALID_CONFIG: '模型服务配置无效，请检查 API 密钥、模型名称与接口地址。',
  SSRF_BLOCKED: '该接口地址未通过服务器安全策略校验（SSRF 拦截）。',
  HTTP_ERROR: '上游模型接口返回了 HTTP 错误，请检查密钥、模型名称或接口配额。',
  REDIRECT_BLOCKED: '出于安全限制，模型接口请求禁止自动重定向。',
  RESPONSE_TOO_LARGE: '上游模型接口返回的数据体积超出安全上限。',
  TIMEOUT: '连接上游模型接口超时，请稍后重试。',
  ABORTED: '模型接口请求已中止。',
  NETWORK_ERROR: '无法连接到上游模型接口，请检查网络或接口地址。',
  INVALID_RESPONSE: ZH_CN_MESSAGES.transport.invalidResponse,
  INVALID_RESPONSE_JSON: ZH_CN_MESSAGES.transport.invalidResponse,
  PROTOCOL_ERROR: ZH_CN_MESSAGES.transport.protocolError,
  BAD_REQUEST: '请求参数无效，请检查输入内容。',
  REQUEST_ABORTED: '请求在完成前已被中断。',
  INVALID_JSON: '请求体不是合法的 JSON 格式。',
  PAYLOAD_TOO_LARGE: '请求内容超出服务器允许的大小限制。',
  BODY_TOO_LARGE: '请求内容超出服务器允许的大小限制。',
  NOT_A_WISHER: '本回合未轮到你许愿。',
  WISH_ALREADY_SUBMITTED: '你本回合已经提交过愿望。',
  DECK_NOT_FOUND: '未找到对应的可玩规则卡组。',
  MATCH_NOT_FOUND: '未找到对应的房间或对局规则快照。',
  NO_ACTIVE_RULES: '当前对局暂无生效规则，无法保存为分享卡组。',
  INVALID_DECK: '该规则卡组未通过安全校验。',
  RATE_LIMITED: '操作过于频繁，请稍后再试。',
  INSECURE_TRANSPORT: '此操作需要 HTTPS 或本地回环连接。',
  INVALID_MESSAGE: ZH_CN_MESSAGES.transport.invalidMessage,
  INTERNAL_ERROR: '服务器内部错误，请稍后再试。',
  DM_SEAT_TAKEN: '该 PvE 房间的地下城主席位已被占用。',
  INVALID_ROLE_FOR_MODE: '当前对局模式不支持所选参与者角色。',
  AGENT_TURN_LIMIT_REACHED: '该智能体会话已达到本局决策回合上限。',
  WAIT_CONFLICT: '该智能体会话已有正在等待中的长轮询请求。',
  SPECTATOR_ACTION_FORBIDDEN: '观战席位不能执行战斗或勇者玩法操作。',
  P2P_ROOM_OFFLINE: '该 P2P 房主房间已离线或已关闭。',
  P2P_SIGNALING_FAILED: '无法连接到 P2P 握手信令服务，请检查网络后重试。',
  P2P_ICE_FAILED:
    'P2P 直连握手失败（可能处于严格对称型 NAT 或防火墙环境），请重试或检查 TURN 中继配置。',
  HOST_CLOSED: '房主已关闭本次 P2P 房间会话。',
  HOST_UNAVAILABLE: '本地 P2P 房主服务当前不可用，请重试。',
};

function localizeInvalidRequestZh(message: string): string {
  const lower = message.toLowerCase();
  if (message.includes(ANTHROPIC_OAUTH_TOKEN_ERROR) || lower.includes('sk-ant-oat')) {
    return '不支持 Claude 订阅令牌（sk-ant-oat*），请输入 Anthropic API 密钥。';
  }
  if (lower.includes('room creation')) return '创建房间参数无效，请检查后重试。';
  if (lower.includes('deck identifier')) return '分享卡组标识符无效。';
  if (lower.includes('room code')) return '房间号格式无效。';
  if (lower.includes('connection identifier')) return '模型服务连接标识符无效。';
  if (lower.includes('content-type')) return '请求头 Content-Type 必须为 application/json。';
  if (lower.includes('malformed json') || lower.includes('valid json')) {
    return '请求体不是合法的 JSON 格式。';
  }
  if (lower.includes('aborted')) return '请求在完成前已被中断。';
  if (lower.includes('expectedrevision')) return '连接版本号无效，请刷新列表后重试。';
  if (lower.includes('baseurl') || lower.includes('base url')) {
    return ZH_CN_MESSAGES.byokModal.invalidBaseUrl;
  }
  if (lower.includes('apikey') || lower.includes('api key')) {
    return ZH_CN_MESSAGES.byokModal.invalidApiKey;
  }
  if (lower.includes('model')) return ZH_CN_MESSAGES.byokModal.invalidModel;
  return '请求参数或 AI 接口配置无效，请检查输入后重试。';
}

function localizeInvalidPhaseZh(message: string): string {
  if (message.includes('At least 2 combatants')) {
    return '至少需要 2 名参战者（或开启自动补齐机器人）才能开始对局。';
  }
  if (message.includes('only be changed in the lobby')) return '仅可在热身大厅中修改房间设置。';
  if (message.includes('Fighter selection is only available')) return '仅可在热身大厅中切换斗士。';
  if (message.includes('only be started from the lobby')) return '仅可在热身大厅中开始对局。';
  if (message.includes('Play Again is only available')) return '仅可在对局结束后重新开始。';
  if (message.includes('Cannot vote to evict')) return '当前阶段无法对该规则进行淘汰投票。';
  if (message.includes('STALE_EPOCH') || message.includes('Wish rejected')) {
    return '当前许愿阶段已结束或回合已过期，请等待下一回合。';
  }
  return '当前对局阶段不允许此操作。';
}

export function localizeServerError(
  code: string | undefined,
  message: string,
  locale: Locale,
): string {
  if (locale === 'en') {
    if (message.trim().length > 0) {
      return message;
    }
    return (code ? EN_ERROR_BY_CODE[code] : undefined) ?? (message || 'Request failed.');
  }

  if (message.includes(ANTHROPIC_OAUTH_TOKEN_ERROR)) {
    return '不支持 Claude 订阅令牌（sk-ant-oat*），请输入 Anthropic API 密钥。';
  }

  const roomNotFound = ROOM_NOT_FOUND_RE.exec(message);
  if (roomNotFound?.[1]) return `未找到房间“${roomNotFound[1]}”。`;

  const capMatch = ROOM_CAPACITY_RE.exec(message);
  if (capMatch?.[1]) return `当前服务器房间数已达上限（${capMatch[1]} 个）。`;

  const payloadMatch = PAYLOAD_TOO_LARGE_RE.exec(message);
  if (payloadMatch?.[1]) return `请求内容超出大小限制（${payloadMatch[1]} 字节）。`;

  const httpMatch = HTTP_FAILED_RE.exec(message);
  if (httpMatch?.[1]) return `请求失败（HTTP ${httpMatch[1]}）。`;

  if (code === 'INVALID_PHASE') {
    return localizeInvalidPhaseZh(message);
  }
  if (
    code === 'INVALID_LLM_CONFIG' ||
    code === 'INVALID_PROVIDER_CONFIG' ||
    code === 'INVALID_REQUEST'
  ) {
    return localizeInvalidRequestZh(message);
  }
  if (code && code in ZH_ERROR_BY_CODE) {
    return ZH_ERROR_BY_CODE[code]!;
  }

  if (HAS_CJK_RE.test(message)) {
    return message;
  }
  const lower = message.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error')
  ) {
    return '网络请求失败，请检查网络连接后重试。';
  }
  if (lower.includes('baseurl') || lower.includes('base url')) {
    return ZH_CN_MESSAGES.byokModal.invalidBaseUrl;
  }
  if (lower.includes('apikey') || lower.includes('api key')) {
    return ZH_CN_MESSAGES.byokModal.invalidApiKey;
  }
  if (lower.includes('model')) {
    return ZH_CN_MESSAGES.byokModal.invalidModel;
  }
  return '请求失败，请稍后重试。';
}
