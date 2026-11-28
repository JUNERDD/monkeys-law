import { SyncCampaignProgressMessageSchema } from '@monkeys-law/shared';
import { isWorldMapNodeId } from './campaignProgressMerge.js';
import { hasAnyCampaignProgress, parseCampaignProgressJson } from './campaignProgressStorage.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';

export const CAMPAIGN_IMPORT_MAX_BYTES = 128 * 1024;

const saveSchema = SyncCampaignProgressMessageSchema.omit({ type: true, profileId: true }).partial({
  completedChapters: true,
  completedSideQuests: true,
  discoveredSecrets: true,
});

type ImportResult =
  | { readonly ok: true; readonly progress: LocalCampaignProgress }
  | { readonly ok: false; readonly error: 'invalid' | 'empty' | 'tooLarge' };

export function parseCampaignProgressImport(raw: string): ImportResult {
  if (
    raw.length > CAMPAIGN_IMPORT_MAX_BYTES ||
    new TextEncoder().encode(raw).length > CAMPAIGN_IMPORT_MAX_BYTES
  ) {
    return { ok: false, error: 'tooLarge' };
  }
  if (!raw.trim()) return { ok: false, error: 'empty' };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  const verified = saveSchema.safeParse(value);
  if (
    !verified.success ||
    ![...(verified.data.unlockedNodeIds ?? []), ...(verified.data.completedNodeIds ?? [])].every(
      isWorldMapNodeId,
    )
  ) {
    return { ok: false, error: 'invalid' };
  }

  const progress = parseCampaignProgressJson(raw);
  return hasAnyCampaignProgress(progress) ? { ok: true, progress } : { ok: false, error: 'empty' };
}
