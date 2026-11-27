import { z } from 'zod';
import { LlmProviderSchema, ProviderAuthTypeSchema } from './types.js';
import { isValidModelId } from './validation.js';

// ---------------------------------------------------------------------------
// Non-Secret Server Connection & Management Response DTO Schemas
// ---------------------------------------------------------------------------

export const DiscoveredModelSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(128)
      .refine((v) => isValidModelId(v, 'openai_compat'), {
        message: 'Invalid discovered model identifier',
      }),
    label: z.string().min(1).max(128).optional(),
  })
  .strict();

export type DiscoveredModel = z.infer<typeof DiscoveredModelSchema>;

export const CREDENTIAL_ISSUES = ['unreadable', 'missing'] as const;
export type CredentialIssue = (typeof CREDENTIAL_ISSUES)[number];
export const CredentialIssueSchema = z.enum(CREDENTIAL_ISSUES);

export const ServerProviderConnectionSchema = z
  .object({
    connectionId: z.string().min(1).max(64),
    presetId: z.string().min(1).max(64),
    serviceId: z.string().min(1).max(64),
    name: z.string().min(1).max(80),
    protocol: LlmProviderSchema,
    authType: ProviderAuthTypeSchema,
    baseUrl: z.string().max(256),
    defaultModel: z.string().max(128),
    customModels: z.array(z.string().min(1).max(128)).max(32),
    discoveredModels: z.array(DiscoveredModelSchema).max(200),
    connected: z.boolean(),
    hasCredential: z.boolean(),
    verifiedModel: z.string().min(1).max(128).nullable(),
    catalogError: z.string().max(256).optional(),
    credentialIssue: CredentialIssueSchema.optional(),
    configurationId: z.string().min(1).max(128),
    revision: z.number().int().min(1),
    createdAt: z.string().min(1).max(64),
    updatedAt: z.string().min(1).max(64),
  })
  .strict();

export type ServerProviderConnection = z.infer<typeof ServerProviderConnectionSchema>;

export const ServerConnectionsFileSchema = z
  .object({
    version: z.literal(1),
    defaultConnectionId: z.string().min(1).max(64).nullable(),
    connections: z.array(ServerProviderConnectionSchema).max(50),
  })
  .strict();

export type ServerConnectionsFile = z.infer<typeof ServerConnectionsFileSchema>;

export const CREDENTIAL_BACKEND_KINDS = [
  'keychain',
  'credential-manager',
  'secret-service',
  'encrypted-file',
  'memory',
  'unavailable',
] as const;
export type CredentialBackendKind = (typeof CREDENTIAL_BACKEND_KINDS)[number];
export const CredentialBackendKindSchema = z.enum(CREDENTIAL_BACKEND_KINDS);

export const CredentialBackendStatusSchema = z
  .object({
    available: z.boolean(),
    backend: CredentialBackendKindSchema,
    persistent: z.boolean(),
    detail: z.string().max(256),
  })
  .strict();

export type CredentialBackendStatus = z.infer<typeof CredentialBackendStatusSchema>;

export const ProviderVerifyResponseSchema = z
  .object({
    ok: z.boolean(),
    model: z.string().max(128),
    latencyMs: z.number().finite().nonnegative(),
    errorCode: z.string().min(1).max(64).optional(),
    message: z.string().max(256).optional(),
    connection: ServerProviderConnectionSchema.optional(),
  })
  .strict();

export type ProviderVerifyResponse = z.infer<typeof ProviderVerifyResponseSchema>;

export const ProviderRefreshResponseSchema = z
  .object({
    ok: z.boolean(),
    models: z.array(DiscoveredModelSchema).max(200),
    errorCode: z.string().min(1).max(64).optional(),
    message: z.string().max(256).optional(),
    connection: ServerProviderConnectionSchema.optional(),
  })
  .strict();

export type ProviderRefreshResponse = z.infer<typeof ProviderRefreshResponseSchema>;

export const ProviderListResponseSchema = z
  .object({
    defaultConnectionId: z.string().min(1).max(64).nullable(),
    connections: z.array(ServerProviderConnectionSchema).max(50),
    envFallbackActive: z.boolean(),
    envFallbackProvider: LlmProviderSchema.optional(),
    envFallbackModel: z.string().min(1).max(128).optional(),
    credentialBackend: CredentialBackendStatusSchema,
  })
  .strict();

export type ProviderListResponse = z.infer<typeof ProviderListResponseSchema>;

export const ProviderAccessResponseSchema = z
  .object({
    canManage: z.boolean(),
    requiresToken: z.boolean(),
    credentialBackend: CredentialBackendStatusSchema.optional(),
  })
  .strict();

export type ProviderAccessResponse = z.infer<typeof ProviderAccessResponseSchema>;
