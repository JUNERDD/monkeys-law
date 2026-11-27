import type { ProviderListResponse } from '@monkeys-law/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { getServerProviderStatus } from '../../transport/providerApi.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import type { ProbedIssueEntry, ServerProviderModalView } from './serverProviderHelpers.js';

export interface UseCredentialStatusProbesParams {
  readonly canManage: boolean;
  readonly view: ServerProviderModalView;
  readonly listData: ProviderListResponse | null;
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
}

export function useCredentialStatusProbes({
  canManage,
  view,
  listData,
  apiOptions,
  mountedRef,
}: UseCredentialStatusProbesParams) {
  const [probedIssues, setProbedIssues] = useState<Readonly<Record<string, ProbedIssueEntry>>>({});
  const probedStatusKeysRef = useRef<Set<string>>(new Set());

  const resetProbes = useCallback(() => {
    probedStatusKeysRef.current.clear();
    setProbedIssues({});
  }, []);

  // Probe local credential readability for saved API-key connections in the overview list
  // so missing/unreadable credential badges surface automatically (zero upstream network calls).
  // Outcomes are stored in dedicated `probedIssues` state (keyed by connectionId + revision)
  // so silent post-mutation list reloads never wipe sibling connections' badges.
  useEffect(() => {
    if (!canManage || view !== 'list' || !listData) {
      return;
    }
    const probedStatusKeys = probedStatusKeysRef.current;
    const candidates = listData.connections.filter((conn) => {
      if (conn.authType !== 'api_key' || !conn.hasCredential || conn.credentialIssue) {
        return false;
      }
      const key = `${conn.connectionId}:${conn.revision}`;
      return !probedStatusKeys.has(key);
    });
    if (candidates.length === 0) {
      return;
    }
    let active = true;
    const pendingKeys = new Set<string>();
    for (const conn of candidates) {
      const key = `${conn.connectionId}:${conn.revision}`;
      probedStatusKeys.add(key);
      pendingKeys.add(key);
    }
    void Promise.allSettled(
      candidates.map(async (conn) => {
        const statusRes = await getServerProviderStatus(conn.connectionId, apiOptions);
        return { conn, statusRes };
      }),
    ).then((results) => {
      if (!active || !mountedRef.current) {
        for (const key of pendingKeys) {
          probedStatusKeys.delete(key);
        }
        pendingKeys.clear();
        return;
      }
      const nextEntries: Record<string, ProbedIssueEntry> = {};
      let hasUpdates = false;
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const candidate = candidates[i];
        if (!result || !candidate) {
          continue;
        }
        const key = `${candidate.connectionId}:${candidate.revision}`;
        pendingKeys.delete(key);
        if (result.status !== 'fulfilled') {
          probedStatusKeys.delete(key);
          continue;
        }
        const { statusRes } = result.value;
        const resolvedRevision = statusRes.connection.revision;
        probedStatusKeys.add(`${candidate.connectionId}:${resolvedRevision}`);
        const resolvedIssue = statusRes.credentialIssue ?? statusRes.connection.credentialIssue;
        nextEntries[candidate.connectionId] = {
          revision: resolvedRevision,
          ...(resolvedIssue !== undefined ? { issue: resolvedIssue } : {}),
        };
        hasUpdates = true;
      }
      if (!hasUpdates) {
        return;
      }
      setProbedIssues((prev) => ({ ...prev, ...nextEntries }));
    });
    return () => {
      active = false;
      for (const key of pendingKeys) {
        probedStatusKeys.delete(key);
      }
      pendingKeys.clear();
    };
  }, [canManage, apiOptions, listData, mountedRef, view]);

  return { probedIssues, resetProbes };
}
