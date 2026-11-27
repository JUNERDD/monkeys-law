import {
  OPENCODE_GO_ANTHROPIC_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
  getProviderPreset,
  getProviderService,
} from '@monkeys-law/shared';
import type { LlmStatusSummary } from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { getMessages } from '../i18n/index.js';
import { HostByokModal } from '../ui/HostByokModal.js';
import {
  resolveInitialPreset,
  validateByokOperationPayload,
  validateByokSubmitPayload,
} from '../ui/byok/byokHelpers.js';
import { ProviderCatalogPicker } from '../ui/providers/ProviderCatalogPicker.js';
import { ProviderPlanSwitcher } from '../ui/providers/ProviderPlanSwitcher.js';
import { buildCreateProviderPayload } from '../ui/providers/serverProviderHelpers.js';
import { renderWithLocale } from './uiTestUtils.js';

describe('OpenCode provider UI (Host BYOK + Server Providers)', () => {
  it('lists OpenCode Zen and OpenCode Go in the provider catalog picker (EN & zh-CN)', () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      const html = renderWithLocale(
        locale,
        createElement(ProviderCatalogPicker, { onSelectService: () => {} }),
      );
      expect(html).toContain('OpenCode Zen');
      expect(html).toContain('OpenCode Go');
    }
  });

  it('renders the OpenCode plan switcher with protocol plans and opencode.ai hosts', () => {
    const zen = getProviderService('opencode')!;
    const go = getProviderService('opencode-go')!;

    const zenHtml = renderWithLocale(
      'en',
      createElement(ProviderPlanSwitcher, {
        service: zen,
        selectedPresetId: 'opencode',
        onSelectPreset: () => {},
      }),
    );
    expect(zenHtml).toContain('OpenCode Zen · OpenAI-compatible');
    expect(zenHtml).toContain('OpenCode Zen · Anthropic');
    expect(zenHtml).toContain('opencode.ai/inference/openai/v1');
    expect(zenHtml).toContain('opencode.ai/inference/anthropic');

    const goHtml = renderWithLocale(
      'zh-CN',
      createElement(ProviderPlanSwitcher, {
        service: go,
        selectedPresetId: 'opencode-go-anthropic',
        onSelectPreset: () => {},
      }),
    );
    expect(goHtml).toContain('OpenCode Go · OpenAI 兼容');
    expect(goHtml).toContain('OpenCode Go · Anthropic 兼容');
    expect(goHtml).toContain('opencode.ai/inference/go/openai/v1');
  });

  it('builds a valid Server Providers create payload for every OpenCode plan', () => {
    const messages = getMessages('en');
    for (const presetId of [
      'opencode',
      'opencode-anthropic',
      'opencode-go',
      'opencode-go-anthropic',
    ]) {
      const preset = getProviderPreset(presetId)!;
      const created = buildCreateProviderPayload({
        preset,
        activeProtocol: preset.protocol,
        authType: 'api_key',
        trimmedName: preset.defaultConnectionName.en,
        trimmedBaseUrl: preset.baseUrl,
        trimmedModel: preset.defaultModel,
        customModels: [],
        trimmedKey: 'sk-opencode-ui-key-1234',
        messages,
      });
      expect(created.ok, presetId).toBe(true);
      if (created.ok) {
        expect(created.payload).toMatchObject({
          presetId,
          protocol: preset.protocol,
          baseUrl: preset.baseUrl,
          defaultModel: preset.defaultModel,
          apiKey: 'sk-opencode-ui-key-1234',
        });
      }
    }
  });

  it('validates Host BYOK OpenCode payloads and renders the selected OpenCode preset', () => {
    const messages = getMessages('en');
    const llmStatus: LlmStatusSummary = {
      llmMode: 'byok',
      provider: 'openai_compat',
      presetId: 'opencode',
      model: 'deepseek-v4.1-flash',
      hasHostKey: true,
    };
    expect(resolveInitialPreset(llmStatus).presetId).toBe('opencode');

    const submit = validateByokSubmitPayload({
      provider: 'openai_compat',
      presetId: 'opencode',
      trimmedKey: 'sk-opencode-ui-key-1234',
      trimmedModel: 'deepseek-v4.1-flash',
      trimmedBaseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      isLocalKeyless: false,
      locale: 'en',
      messages,
    });
    expect(submit).toEqual({
      ok: true,
      payload: {
        provider: 'openai_compat',
        presetId: 'opencode',
        apiKey: 'sk-opencode-ui-key-1234',
        model: 'deepseek-v4.1-flash',
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      },
    });

    const op = validateByokOperationPayload({
      provider: 'anthropic',
      presetId: 'opencode-go-anthropic',
      trimmedKey: 'sk-opencode-ui-key-1234',
      trimmedModel: 'qwen4-max',
      trimmedBaseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
      canUseActiveRoomKey: false,
      isLocalKeyless: false,
      messages,
    });
    expect(op.ok).toBe(true);

    const missingKey = validateByokSubmitPayload({
      provider: 'openai_compat',
      presetId: 'opencode',
      trimmedKey: '',
      trimmedModel: 'deepseek-v4.1-flash',
      trimmedBaseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      isLocalKeyless: false,
      locale: 'en',
      messages,
    });
    expect(missingKey).toEqual({ ok: false, error: messages.byokModal.invalidApiKey });

    const html = renderWithLocale(
      'en',
      createElement(HostByokModal, {
        llmStatus,
        onSubmit: async () => {},
        onRevoke: async () => {},
        onVerify: async () => ({ ok: true, model: 'deepseek-v4.1-flash', latencyMs: 80 }),
        onRefresh: async () => ({ ok: true, models: [] }),
        onClose: () => {},
      }),
    );
    expect(html).toContain('OpenCode Zen');
    expect(html).toContain(OPENCODE_ZEN_OPENAI_BASE_URL);
    expect(html).toContain('deepseek-v4.1-flash');
  });
});
