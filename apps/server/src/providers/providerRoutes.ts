import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ProviderSecurityConfig, TransportFetchFn } from '@monkeys-law/compiler';
import { PROVIDER_SERVICES } from '@monkeys-law/shared';
import type { ServerConfig } from '../config.js';
import type { RoomManager } from '../rooms/roomManager.js';
import type { ProviderService } from './providerService.js';
import { handleAdminProviderRoutes } from './routes/adminRoutes.js';
import {
  authorizeProviderAdmin,
  handleProviderAccessRoute,
  requireJsonContentType,
} from './routes/authGuards.js';
import { handleHostByokVerifyOrRefreshRoute } from './routes/byokRoutes.js';
import {
  MAX_VERIFY_REFRESH_PER_MINUTE,
  SlidingMinuteRateLimiter,
  sendNoStoreJson,
} from './routes/httpHelpers.js';

// ---------------------------------------------------------------------------
// Provider Management & Host BYOK Verify/Refresh HTTP Route Dispatcher
// ---------------------------------------------------------------------------

export interface ProviderRoutesDeps {
  readonly config: ServerConfig;
  readonly providerService: ProviderService;
  readonly roomManager: RoomManager;
  readonly nowMs: () => number;
  readonly fetchImpl?: TransportFetchFn;
}

export function createProviderRouteHandler(
  deps: ProviderRoutesDeps,
): (req: IncomingMessage, res: ServerResponse, parsedUrl: URL) => Promise<boolean> {
  const adminOpLimiter = new SlidingMinuteRateLimiter(MAX_VERIFY_REFRESH_PER_MINUTE, deps.nowMs);
  const byokOpLimiter = new SlidingMinuteRateLimiter(MAX_VERIFY_REFRESH_PER_MINUTE, deps.nowMs);

  const byokSecurity: ProviderSecurityConfig = {
    allowLocalOllama: deps.config.allowLocalOllama,
    allowLocalProviders: deps.config.allowLocalLlmProviders,
    allowCustomBaseUrl: deps.config.allowCustomLlmBaseUrl,
  };

  return async (req: IncomingMessage, res: ServerResponse, parsedUrl: URL): Promise<boolean> => {
    const method = (req.method ?? 'GET').toUpperCase();
    const pathname = parsedUrl.pathname;

    // A. Host BYOK Verify & Refresh Routes (RAM-Only, ZERO Persistence)
    const byokOpMatch = /^\/api\/rooms\/([^/]+)\/llm-config\/(verify|refresh)\/?$/.exec(pathname);
    if (byokOpMatch?.[1] && byokOpMatch[2] && method === 'POST') {
      await handleHostByokVerifyOrRefreshRoute({
        req,
        res,
        roomCodeSegment: byokOpMatch[1],
        op: byokOpMatch[2] as 'verify' | 'refresh',
        config: deps.config,
        roomManager: deps.roomManager,
        byokOpLimiter,
        byokSecurity,
        fetchImpl: deps.fetchImpl,
      });
      return true;
    }

    // B. Public Read-Only Provider Metadata & Access Check
    if (method === 'GET' && pathname === '/api/providers/catalog') {
      sendNoStoreJson(res, 200, { services: PROVIDER_SERVICES });
      return true;
    }

    if (method === 'GET' && pathname === '/api/providers/access') {
      await handleProviderAccessRoute(req, res, deps.config, deps.providerService);
      return true;
    }

    // Only match remaining `/api/providers` and `/api/providers/*` paths
    if (pathname !== '/api/providers' && !pathname.startsWith('/api/providers/')) {
      return false;
    }

    // C. Admin-Guarded Server Provider Connection Routes
    if (!authorizeProviderAdmin(req, res, deps.config)) {
      return true;
    }

    if ((method === 'POST' || method === 'PUT') && !requireJsonContentType(req, res)) {
      return true;
    }

    await handleAdminProviderRoutes({
      req,
      res,
      method,
      parsedUrl,
      providerService: deps.providerService,
      adminOpLimiter,
    });
    return true;
  };
}
