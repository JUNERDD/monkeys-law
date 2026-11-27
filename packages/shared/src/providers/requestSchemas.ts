import { z } from 'zod';
import { API_KEY_MAX_LEN, API_KEY_MIN_LEN } from '../constants/compiler.js';
import { isPrintableAsciiKey } from '../prng.js';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  LlmProviderSchema,
  ProviderAuthTypeSchema,
  isAnthropicOAuthToken,
} from './types.js';
import { isLocalLoopbackUrl, isStructurallyValidBaseUrl, isValidModelId } from './validation.js';

// ---------------------------------------------------------------------------
// Provider Management & Host BYOK Operation Request Schemas
// ---------------------------------------------------------------------------

export const ProviderCreateRequestSchema = z
  .object({
    presetId: z.string().min(1).max(64),
    serviceId: z.string().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(80),
    protocol: LlmProviderSchema,
    authType: ProviderAuthTypeSchema,
    baseUrl: z.string().max(256),
    defaultModel: z.string().max(128),
    customModels: z.array(z.string().min(1).max(128)).max(32).optional(),
    apiKey: z.string().max(API_KEY_MAX_LEN).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.protocol === 'gemini' && val.baseUrl.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['baseUrl'],
        message: 'Custom baseUrl is forbidden when provider is gemini',
      });
    }
    if (
      val.protocol !== 'gemini' &&
      val.baseUrl.length > 0 &&
      !isStructurallyValidBaseUrl(val.baseUrl)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['baseUrl'],
        message:
          'baseUrl must be a valid URL without credentials, query, fragment, or path traversal',
      });
    }
    if (val.authType === 'none' && val.protocol !== 'openai_compat') {
      ctx.addIssue({
        code: 'custom',
        path: ['authType'],
        message: 'Keyless auth is only supported for local OpenAI-compatible providers',
      });
    }
    if (val.defaultModel.length > 0 && !isValidModelId(val.defaultModel, val.protocol)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultModel'],
        message: 'Invalid defaultModel identifier for selected provider',
      });
    }
    if (val.customModels) {
      for (let i = 0; i < val.customModels.length; i++) {
        const modelId = val.customModels[i]!;
        if (!isValidModelId(modelId, val.protocol)) {
          ctx.addIssue({
            code: 'custom',
            path: ['customModels', i],
            message: 'Invalid custom model identifier for selected provider',
          });
        }
      }
    }
    if (val.apiKey !== undefined && val.apiKey.length > 0) {
      if (!isPrintableAsciiKey(val.apiKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['apiKey'],
          message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
        });
      } else if (val.protocol === 'anthropic' && isAnthropicOAuthToken(val.apiKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['apiKey'],
          message: ANTHROPIC_OAUTH_TOKEN_ERROR,
        });
      }
    }
  });

export type ProviderCreateRequest = z.infer<typeof ProviderCreateRequestSchema>;

export const ProviderCredentialActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('keep') }).strict(),
  z.object({ action: z.literal('remove') }).strict(),
  z
    .object({
      action: z.literal('replace'),
      apiKey: z
        .string()
        .min(API_KEY_MIN_LEN)
        .max(API_KEY_MAX_LEN)
        .refine((v) => isPrintableAsciiKey(v), {
          message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
        }),
    })
    .strict(),
]);

export type ProviderCredentialAction = z.infer<typeof ProviderCredentialActionSchema>;

export const ProviderUpdateRequestSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    name: z.string().trim().min(1).max(80),
    baseUrl: z.string().max(256),
    defaultModel: z.string().max(128),
    customModels: z.array(z.string().min(1).max(128)).max(32).optional(),
    credential: ProviderCredentialActionSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.baseUrl.length > 0 && !isStructurallyValidBaseUrl(val.baseUrl)) {
      ctx.addIssue({
        code: 'custom',
        path: ['baseUrl'],
        message:
          'baseUrl must be a valid URL without credentials, query, fragment, or path traversal',
      });
    }
    if (val.defaultModel.length > 0 && !isValidModelId(val.defaultModel, 'openai_compat')) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultModel'],
        message: 'Invalid defaultModel identifier',
      });
    }
    if (val.customModels) {
      for (let i = 0; i < val.customModels.length; i++) {
        const modelId = val.customModels[i]!;
        if (!isValidModelId(modelId, 'openai_compat')) {
          ctx.addIssue({
            code: 'custom',
            path: ['customModels', i],
            message: 'Invalid custom model identifier',
          });
        }
      }
    }
  });

export type ProviderUpdateRequest = z.infer<typeof ProviderUpdateRequestSchema>;

export const ProviderConnectRequestSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    apiKey: z.string().max(API_KEY_MAX_LEN).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.apiKey !== undefined && val.apiKey.length > 0 && !isPrintableAsciiKey(val.apiKey)) {
      ctx.addIssue({
        code: 'custom',
        path: ['apiKey'],
        message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
      });
    }
  });

export type ProviderConnectRequest = z.infer<typeof ProviderConnectRequestSchema>;

export const ProviderDisconnectRequestSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
  })
  .strict();

export type ProviderDisconnectRequest = z.infer<typeof ProviderDisconnectRequestSchema>;

export const ProviderDefaultRequestSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
  })
  .strict();

export type ProviderDefaultRequest = z.infer<typeof ProviderDefaultRequestSchema>;

export const ProviderVerifyRequestSchema = z
  .object({
    model: z
      .string()
      .min(1)
      .max(128)
      .refine((v) => isValidModelId(v, 'openai_compat'), {
        message: 'Invalid model identifier',
      })
      .optional(),
  })
  .strict();

export type ProviderVerifyRequest = z.infer<typeof ProviderVerifyRequestSchema>;

function makeHostByokOpRequestSchema() {
  return z
    .object({
      provider: LlmProviderSchema,
      apiKey: z.string().max(API_KEY_MAX_LEN).optional(),
      model: z.string().min(1).max(128).optional(),
      baseUrl: z
        .string()
        .min(1)
        .max(256)
        .refine(isStructurallyValidBaseUrl, {
          message:
            'baseUrl must be a valid URL without credentials, query, fragment, or path traversal',
        })
        .optional(),
      presetId: z.string().min(1).max(64).optional(),
      useActiveRoomKey: z.boolean().optional(),
    })
    .strict()
    .superRefine((val, ctx) => {
      if (val.provider === 'gemini' && val.baseUrl !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['baseUrl'],
          message: 'Custom baseUrl is forbidden when provider is gemini',
        });
      }
      if (val.model !== undefined && !isValidModelId(val.model, val.provider)) {
        ctx.addIssue({
          code: 'custom',
          path: ['model'],
          message: 'Invalid model identifier for selected provider',
        });
      }
      const rawKey = val.apiKey ?? '';
      if (rawKey.length > 0) {
        if (!isPrintableAsciiKey(rawKey)) {
          ctx.addIssue({
            code: 'custom',
            path: ['apiKey'],
            message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
          });
        } else if (val.provider === 'anthropic' && isAnthropicOAuthToken(rawKey)) {
          ctx.addIssue({
            code: 'custom',
            path: ['apiKey'],
            message: ANTHROPIC_OAUTH_TOKEN_ERROR,
          });
        }
      } else if (!val.useActiveRoomKey) {
        const isLocalKeylessEligible =
          val.provider === 'openai_compat' &&
          val.baseUrl !== undefined &&
          isLocalLoopbackUrl(val.baseUrl);
        if (!isLocalKeylessEligible) {
          ctx.addIssue({
            code: 'custom',
            path: ['apiKey'],
            message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
          });
        }
      }
    });
}

export const HostByokVerifyRequestSchema = makeHostByokOpRequestSchema();
export type HostByokVerifyRequest = z.infer<typeof HostByokVerifyRequestSchema>;

export const HostByokRefreshRequestSchema = makeHostByokOpRequestSchema();
export type HostByokRefreshRequest = z.infer<typeof HostByokRefreshRequestSchema>;
