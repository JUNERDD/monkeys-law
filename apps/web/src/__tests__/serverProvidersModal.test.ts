import { PROVIDER_SERVICES } from '@monkeys-law/shared';
import type {
  LlmStatusSummary,
  ProviderAccessResponse,
  ProviderListResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, getMessages } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import { HostByokModal } from '../ui/HostByokModal.js';
import { ServerProvidersModal } from '../ui/ServerProvidersModal.js';
import type { ServerProvidersModalProps } from '../ui/ServerProvidersModal.js';
import { WishModal } from '../ui/WishModal.js';
import {
  resolveInitialPreset,
  validateByokOperationPayload,
  validateByokSubmitPayload,
} from '../ui/byok/byokHelpers.js';
import { ArenaIcon, AwardGlyph, CategoryGlyph, FighterAvatar } from '../ui/icons.js';
import type { ArenaIconName } from '../ui/icons.js';
import { ServerProviderCredentialSection } from '../ui/providers/ServerProviderCredentialSection.js';
import { ServerProviderListView } from '../ui/providers/ServerProviderListView.js';
import {
  buildCreateProviderPayload,
  isEditConnectionDirty,
  resolveEditCredentialPayload,
  validateServerProviderBaseFields,
} from '../ui/providers/serverProviderHelpers.js';

function renderInLocale(locale: Locale, element: ReactElement): string {
  return renderToStaticMarkup(createElement(I18nProvider, { initialLocale: locale }, element))
    .replaceAll('&#x27;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"');
}

function captureElementTree(locale: Locale, renderFn: () => ReactNode): ReactNode {
  let captured: ReactNode = null;
  function CaptureHost() {
    captured = renderFn();
    return captured;
  }
  renderToStaticMarkup(
    createElement(I18nProvider, { initialLocale: locale }, createElement(CaptureHost)),
  );
  return captured;
}

function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
  acc: ReactElement<Record<string, unknown>>[] = [],
): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) {
    for (const child of node) {
      findElements(child, predicate, acc);
    }
    return acc;
  }
  if (isValidElement<Record<string, unknown>>(node)) {
    if (predicate(node)) {
      acc.push(node);
    }
    findElements(node.props['children'] as ReactNode, predicate, acc);
  }
  return acc;
}

function makeConnection(
  overrides: Partial<ServerProviderConnection> = {},
): ServerProviderConnection {
  return {
    connectionId: 'conn-openai-1',
    presetId: 'openai-api',
    serviceId: 'openai',
    name: 'OpenAI Primary',
    protocol: 'openai_compat',
    authType: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    customModels: [],
    discoveredModels: [],
    connected: true,
    hasCredential: true,
    verifiedModel: null,
    configurationId: 'cfg_sha256_abc',
    revision: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeModalProps(
  overrides: Partial<ServerProvidersModalProps> = {},
): ServerProvidersModalProps {
  const access: ProviderAccessResponse = {
    canManage: true,
    requiresToken: true,
  };
  return {
    access,
    adminToken: 'secret-token',
    onAdminTokenChange: () => {},
    onAccessChange: () => {},
    onClose: () => {},
    ...overrides,
  };
}

describe('ServerProvidersModal render states', () => {
  it('renders RAM-only admin token unlock gate when locked and requiresToken is true (EN & zh-CN)', () => {
    const lockedAccess: ProviderAccessResponse = {
      canManage: false,
      requiresToken: true,
    };

    const enHtml = renderInLocale(
      'en',
      createElement(ServerProvidersModal, makeModalProps({ access: lockedAccess, adminToken: '' })),
    );
    expect(enHtml).toContain('id="provider-admin-token"');
    expect(enHtml).toContain('type="password"');
    expect(enHtml).toContain(getMessages('en').providers.unlockTitle);
    expect(enHtml).toContain(getMessages('en').providers.ramOnlyTokenNote);
    expect(enHtml).not.toContain(getMessages('en').providers.lockSession);

    const zhHtml = renderInLocale(
      'zh-CN',
      createElement(ServerProvidersModal, makeModalProps({ access: lockedAccess, adminToken: '' })),
    );
    expect(zhHtml).toContain(getMessages('zh-CN').providers.unlockTitle);
    expect(zhHtml).toContain(getMessages('zh-CN').providers.unlockButton);
  });

  it('renders access denied notice when cannot manage and requiresToken is false', () => {
    const deniedAccess: ProviderAccessResponse = {
      canManage: false,
      requiresToken: false,
    };
    const html = renderInLocale(
      'en',
      createElement(ServerProvidersModal, makeModalProps({ access: deniedAccess, adminToken: '' })),
    );
    expect(html).toContain(getMessages('en').providers.accessDenied);
    expect(html).not.toContain('id="provider-admin-token"');
  });

  it('renders unlocked overview state with Lock Session and Close wiring', () => {
    const onAdminTokenChange = vi.fn();
    const onAccessChange = vi.fn();
    const onClose = vi.fn();
    const access: ProviderAccessResponse = {
      canManage: true,
      requiresToken: true,
    };

    const html = renderInLocale(
      'en',
      createElement(
        ServerProvidersModal,
        makeModalProps({ access, onAdminTokenChange, onAccessChange, onClose }),
      ),
    );
    expect(html).toContain(getMessages('en').providers.modalTitle);
    expect(html).toContain(getMessages('en').providers.lockSession);
    expect(html).toContain(getMessages('en').providers.noSavedConnections);
    expect(html).toContain(getMessages('en').providers.addProvider);

    const tree = captureElementTree('en', () =>
      ServerProvidersModal(makeModalProps({ access, onAdminTokenChange, onAccessChange, onClose })),
    );
    const modalEl = findElements(
      tree,
      (el) => el.props['titleId'] === 'server-providers-modal-title',
    )[0];
    expect(modalEl).toBeDefined();
    const headerButtons = findElements(
      modalEl?.props['headerRight'] as ReactNode,
      (el) => el.type === 'button',
    );
    expect(headerButtons).toHaveLength(2);
    (headerButtons[0]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAdminTokenChange).toHaveBeenCalledWith('');
    expect(onAccessChange).toHaveBeenCalledWith({ ...access, canManage: false });

    (headerButtons[1]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders ServerProviderListView cards with active default, credential issues, conflict, and verify banners', () => {
    const activeConn = makeConnection({
      connectionId: 'c1',
      name: 'Primary OpenAI',
      verifiedModel: 'gpt-4.1-mini',
    });
    const localConn = makeConnection({
      connectionId: 'c2',
      name: 'Local Ollama',
      serviceId: 'ollama',
      presetId: 'ollama-local',
      authType: 'none',
      hasCredential: false,
      connected: false,
      defaultModel: 'llama3.2',
      baseUrl: 'http://127.0.0.1:11434/v1',
      credentialIssue: 'missing',
    });
    const listData: ProviderListResponse = {
      defaultConnectionId: 'c1',
      connections: [activeConn, localConn],
      envFallbackActive: true,
      envFallbackProvider: 'gemini',
      envFallbackModel: 'gemini-4-hydrogen',
      credentialBackend: {
        backend: 'keychain',
        available: true,
        persistent: true,
        detail: 'macOS Keychain',
      },
    };

    const html = renderInLocale(
      'en',
      createElement(ServerProviderListView, {
        listData,
        loadingList: false,
        listError: 'Network hiccup',
        listConflict: true,
        busyCardId: null,
        confirmDeleteId: 'c2',
        reconnectingId: 'c2',
        reconnectKey: '',
        cardVerifyResults: {
          c1: { ok: true, model: 'gpt-4.1-mini', latencyMs: 142 },
        },
        cardVerifyErrors: { c2: 'Connection refused' },
        verifyingCardId: null,
        refreshingCardId: null,
        probedIssues: {},
        onReload: () => {},
        onOpenCatalog: () => {},
        onEditConnection: () => {},
        onClearDefault: () => {},
        onSetDefault: () => {},
        onVerify: () => {},
        onRefresh: () => {},
        onDisconnect: () => {},
        onStartReconnect: () => {},
        onSubmitReconnect: () => {},
        onCancelReconnect: () => {},
        onReconnectKeyChange: () => {},
        onRequestDelete: () => {},
        onConfirmDelete: () => {},
        onCancelDelete: () => {},
      }),
    );

    expect(html).toContain('Primary OpenAI');
    expect(html).toContain('Local Ollama');
    expect(html).toContain(getMessages('en').providers.activeDefaultBadge);
    expect(html).toContain(getMessages('en').providers.keylessBadge);
    expect(html).toContain(getMessages('en').providers.credentialMissingBadge);
    expect(html).toContain(getMessages('en').providers.confirmDelete);
    expect(html).toContain('Network hiccup');
    expect(html).toContain('Connection refused');
    expect(html).toContain('142');
    expect(html).toContain(getMessages('en').providers.reloadLatest);
  });

  it('renders ServerProviderCredentialSection with Anthropic OAuth warning', () => {
    const html = renderInLocale(
      'en',
      createElement(ServerProviderCredentialSection, {
        isEditMode: true,
        editingConnection: makeConnection({ protocol: 'anthropic', hasCredential: true }),
        selectedPreset: null,
        activeProtocol: 'anthropic',
        baseUrlChanged: true,
        credentialAction: 'replace',
        onCredentialActionChange: () => {},
        apiKey: 'sk-ant-oat01-forbidden-token',
        onApiKeyChange: () => {},
        disabled: false,
      }),
    );
    expect(html).toContain(getMessages('en').providers.anthropicOAuthForbidden);
    expect(html).not.toContain(getMessages('en').providers.credentialKeep);
  });
});

describe('Server provider & BYOK helpers and companion modals', () => {
  it('validates edit credentials, base fields, create payload, and dirty state accurately', () => {
    const messages = getMessages('en');
    const conn = makeConnection();

    expect(
      validateServerProviderBaseFields({
        activeProtocol: 'openai_compat',
        trimmedName: '',
        trimmedBaseUrl: '',
        trimmedModel: '',
        messages,
      }),
    ).toBe(messages.providers.nameRequired);

    expect(
      resolveEditCredentialPayload({
        editingConnection: conn,
        activeProtocol: 'openai_compat',
        baseUrlChanged: true,
        credentialAction: 'keep',
        trimmedKey: '',
        messages,
      }),
    ).toEqual({ ok: false, error: messages.providers.baseUrlReentryRequired });

    expect(
      resolveEditCredentialPayload({
        editingConnection: conn,
        activeProtocol: 'anthropic',
        baseUrlChanged: false,
        credentialAction: 'replace',
        trimmedKey: 'sk-ant-oat01-abc',
        messages,
      }),
    ).toEqual({ ok: false, error: messages.providers.anthropicOAuthForbidden });

    expect(
      isEditConnectionDirty({
        editingConnection: conn,
        activeProtocol: 'openai_compat',
        name: conn.name,
        baseUrl: conn.baseUrl,
        defaultModel: conn.defaultModel,
        customModels: [],
        credentialAction: 'keep',
        apiKey: '',
      }),
    ).toBe(false);

    const preset = PROVIDER_SERVICES[0]!.plans[0]!;
    const created = buildCreateProviderPayload({
      preset,
      activeProtocol: preset.protocol,
      authType: 'api_key',
      trimmedName: 'My Provider',
      trimmedBaseUrl: preset.baseUrl,
      trimmedModel: preset.defaultModel,
      customModels: [],
      trimmedKey: 'sk-valid-key-123',
      messages,
    });
    expect(created.ok).toBe(true);
  });

  it('validates BYOK payloads and renders HostByokModal zero-persistence security banner', () => {
    const messages = getMessages('en');
    const llmStatus: LlmStatusSummary = {
      llmMode: 'byok',
      provider: 'openai_compat',
      presetId: 'openai-api',
      model: 'gpt-4.1-mini',
      hasHostKey: true,
    };
    expect(resolveInitialPreset(llmStatus).presetId).toBe('openai-api');

    const op = validateByokOperationPayload({
      provider: 'openai_compat',
      presetId: 'openai-api',
      trimmedKey: '',
      trimmedModel: 'gpt-4.1-mini',
      trimmedBaseUrl: 'https://api.openai.com/v1',
      canUseActiveRoomKey: true,
      isLocalKeyless: false,
      messages,
    });
    expect(op).toEqual({
      ok: true,
      payload: {
        provider: 'openai_compat',
        presetId: 'openai-api',
        model: 'gpt-4.1-mini',
        baseUrl: 'https://api.openai.com/v1',
        useActiveRoomKey: true,
      },
    });

    const rejected = validateByokSubmitPayload({
      provider: 'anthropic',
      presetId: 'anthropic-api',
      trimmedKey: 'sk-ant-oat01-token',
      trimmedModel: 'claude-sonnet-4-5',
      trimmedBaseUrl: 'https://api.anthropic.com',
      isLocalKeyless: false,
      locale: 'en',
      messages,
    });
    expect(rejected).toEqual({ ok: false, error: messages.providers.anthropicOAuthForbidden });

    const html = renderInLocale(
      'en',
      createElement(HostByokModal, {
        llmStatus,
        onSubmit: async () => {},
        onRevoke: async () => {},
        onVerify: async () => ({ ok: true, model: 'gpt-4.1-mini', latencyMs: 80 }),
        onRefresh: async () => ({ ok: true, models: [] }),
        onClose: () => {},
      }),
    );
    expect(html).toContain(messages.byokModal.securityTitle);
    expect(html).toContain(messages.byokModal.revokeKey);
    expect(html).toContain(messages.byokModal.rotateKey);
  });

  it('renders WishModal composer & eviction modes and every domain icon group', () => {
    const wishComposerHtml = renderInLocale(
      'en',
      createElement(WishModal, {
        round: 1,
        matchId: 'm1',
        timeLeftSec: 12,
        localPlayerId: 'p1',
        wishSlots: [
          { playerId: 'p1', playerName: 'Hero', isBot: false, status: 'pending', submitted: false },
        ],
        activeRules: [],
        onSubmitWish: () => {},
        onVoteEvict: () => {},
        onVibeReact: () => {},
      }),
    );
    expect(wishComposerHtml).toContain(getMessages('en').wishModal.lockInWish);

    const voteHtml = renderInLocale(
      'en',
      createElement(WishModal, {
        round: 2,
        matchId: 'm1',
        timeLeftSec: 4,
        localPlayerId: 'p2',
        wishSlots: [
          { playerId: 'p1', playerName: 'Hero', isBot: false, status: 'ready', submitted: true },
        ],
        activeRules: [
          {
            slotIndex: 0,
            status: 'ACTIVE',
            activatedAtRound: 1,
            evictVotes: 2,
            rule: {
              id: 'r1',
              title: 'Slippery Arena',
              monkeyPawNote: 'No brakes allowed.',
              category: 'physics',
              iconEmoji: '🧊',
              fairnessMode: 'symmetric',
            },
          },
        ],
        onSubmitWish: () => {},
        onVoteEvict: () => {},
        onVibeReact: () => {},
      }),
    );
    expect(voteHtml).toContain('Slippery Arena');
    expect(voteHtml).toContain(getMessages('en').wishModal.crowdReactions);

    const sampleIcons: readonly ArenaIconName[] = [
      'paw',
      'dash',
      'crown',
      'lock',
      'server',
      'cpu',
      'shield',
      'star',
    ];
    for (const name of sampleIcons) {
      expect(renderToStaticMarkup(createElement(ArenaIcon, { name }))).toContain('<svg');
    }
    expect(renderToStaticMarkup(createElement(CategoryGlyph, { category: 'karma' }))).toContain(
      '<svg',
    );
    expect(renderToStaticMarkup(createElement(AwardGlyph, { awardId: 'boss_slayer' }))).toContain(
      '<svg',
    );
    expect(
      renderToStaticMarkup(
        createElement(FighterAvatar, { color: '#5ee08d', name: 'Bramble', isLeader: true }),
      ),
    ).toContain('aria-label="Bramble"');
  });
});
