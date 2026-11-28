import { createInitialEpochState } from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  parseCampaignProgressImport,
  CAMPAIGN_IMPORT_MAX_BYTES,
} from '../ui/app/campaignProgressImport.js';
import {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  loadLocalCampaignProgress,
  saveLocalCampaignProgress,
} from '../ui/app/campaignProgressStorage.js';
import { MemoryStorage } from './uiTestUtils.js';

describe('campaign save import', () => {
  it('recognizes a legacy value and the current save with epoch and map progress', () => {
    const legacy = parseCampaignProgressImport('{"completedChapters":["ch1_crownhold_keep"]}');
    expect(legacy).toEqual({
      ok: true,
      progress: {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
      },
    });
    const current = {
      schemaVersion: 4,
      partyGold: 850,
      unlockedNodeIds: ['node_ch1_keep'],
      epochState: createInitialEpochState(),
    };
    const parsed = parseCampaignProgressImport(JSON.stringify(current));
    expect(parsed).toMatchObject({ ok: true, progress: current });
  });

  it('rejects malformed, incomplete, unsupported and empty values as well as oversized UTF-8', () => {
    for (const text of [
      'null',
      '[]',
      '"{}"',
      '{"',
      '{"unexpected":5}',
      '{"partyGold":42,"schemaVersion":8}',
      '{"partyGold":25,"completedChapters":["unknown"]}',
      '{"partyGold":25,"unlockedNodeIds":["bogus"]}',
      '{"partyGold":25,"heroProgress":{}}',
      '{"partyGold": -9}',
    ]) {
      expect(parseCampaignProgressImport(text), text).toEqual({ ok: false, error: 'invalid' });
    }
    for (const text of ['   ', '{}', '{"schemaVersion":3,"completedChapters":[],"partyGold":0}']) {
      expect(parseCampaignProgressImport(text)).toEqual({ ok: false, error: 'empty' });
    }
    for (const text of [
      ' '.repeat(CAMPAIGN_IMPORT_MAX_BYTES + 1),
      '金'.repeat(Math.ceil(CAMPAIGN_IMPORT_MAX_BYTES / 3)),
    ]) {
      expect(parseCampaignProgressImport(text)).toEqual({ ok: false, error: 'tooLarge' });
    }
  });

  it('replaces the saved record only when storage accepts the write and reads it on restart', () => {
    const stored = new MemoryStorage();
    const previous = JSON.stringify({ completedChapters: ['ch1_crownhold_keep'], partyGold: 10 });
    stored.setItem(CAMPAIGN_PROGRESS_STORAGE_KEY, previous);
    const preview = parseCampaignProgressImport('{"partyGold":320}');
    expect(stored.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY)).toBe(previous);
    if (!preview.ok) throw new Error('Expected validated progress');
    const blocked = {
      getItem: stored.getItem.bind(stored),
      removeItem: () => {},
      setItem: () => {
        throw new Error('Quota exceeded');
      },
    };
    expect(saveLocalCampaignProgress(preview.progress, blocked)).toBe(false);
    expect(stored.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY)).toBe(previous);
    expect(saveLocalCampaignProgress(preview.progress, stored)).toBe(true);
    expect(loadLocalCampaignProgress(stored)).toEqual(preview.progress);
    expect(loadLocalCampaignProgress(stored).completedChapters).toEqual([]);
  });
});
