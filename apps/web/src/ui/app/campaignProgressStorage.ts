import {
  ALL_TOWN_NPC_IDS,
  EASTER_EGG_IDS,
  ForgedPveGearSchema,
  HeroPveProgressSchema,
  PVE_BOUNTY_IDS,
  PVE_CURIO_OFFER_IDS,
  PVE_TOWN_BUFF_IDS,
  PackedPveBountyProgressSchema,
  isMainChapterId,
  isSideQuestId,
} from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  ConservedEpochState,
  EasterEggId,
  ForgedPveGear,
  HeroPveProgress,
  MainChapterId,
  PackedPveBountyProgress,
  PveBountyId,
  PveCurioOfferId,
  PveTownBuffId,
  PveWorldMapNodeId,
  SideQuestId,
} from '@monkeys-law/shared';
import { getSafeLocalStorage } from '../../storage.js';
import type { StorageLike } from '../../storage.js';
import {
  extractIncomingFromPveState,
  isWorldMapNodeId,
  mergeCampaignProgress,
} from './campaignProgressMerge.js';
import { parseConservedEpochState } from './epochProgressMerge.js';

export { extractIncomingFromPveState, mergeCampaignProgress };

export const CAMPAIGN_PROGRESS_STORAGE_KEY = 'monkeys-law:campaign-progress:v3';
const LEGACY_V2_STORAGE_KEY = 'monkeys-law:campaign-progress:v2';
const LEGACY_V1_STORAGE_KEY = 'monkeys-law:campaign-progress:v1';
const LEGACY_VIBE_STORAGE_KEY = 'vibe-arena:campaign-progress:v1';

export interface LocalCampaignProgress {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly schemaVersion?: 1 | 2 | 3 | 4;
  readonly partyGold?: number;
  readonly unlockedNodeIds?: readonly PveWorldMapNodeId[];
  readonly completedNodeIds?: readonly PveWorldMapNodeId[];
  readonly heroProgress?: HeroPveProgress;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly talkedNpcIds?: readonly AllTownNpcId[];
  readonly activeTownBuff?: PveTownBuffId;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
}

export interface IncomingCampaignProgress {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly schemaVersion?: 1 | 2 | 3 | 4;
  readonly partyGold?: number;
  readonly unlockedNodeIds?: readonly string[];
  readonly completedNodeIds?: readonly string[];
  readonly heroProgress?: HeroPveProgress;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly talkedNpcIds?: readonly string[];
  readonly activeTownBuff?: PveTownBuffId | null;
  readonly authoritativeTownBuffClear?: boolean;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly string[];
  readonly purchasedCurioIds?: readonly string[];
  readonly epochState?: ConservedEpochState;
}

const EASTER_EGG_ID_SET: ReadonlySet<string> = new Set<string>(EASTER_EGG_IDS);
const NPC_ID_SET: ReadonlySet<string> = new Set<string>(ALL_TOWN_NPC_IDS);
const TOWN_BUFF_ID_SET: ReadonlySet<string> = new Set<string>(PVE_TOWN_BUFF_IDS);
const BOUNTY_ID_SET: ReadonlySet<string> = new Set<string>(PVE_BOUNTY_IDS);
const CURIO_ID_SET: ReadonlySet<string> = new Set<string>(PVE_CURIO_OFFER_IDS);

const EMPTY_PROGRESS: LocalCampaignProgress = {
  completedChapters: [],
  completedSideQuests: [],
  discoveredSecrets: [],
};

export function hasAnyCampaignProgress(progress: LocalCampaignProgress): boolean {
  return (
    progress.completedChapters.length > 0 ||
    progress.completedSideQuests.length > 0 ||
    progress.discoveredSecrets.length > 0 ||
    (progress.partyGold ?? 0) > 0 ||
    (progress.unlockedNodeIds?.length ?? 0) > 0 ||
    (progress.completedNodeIds?.length ?? 0) > 0 ||
    progress.heroProgress !== undefined ||
    (progress.forgedGear?.length ?? 0) > 0 ||
    (progress.talkedNpcIds?.length ?? 0) > 0 ||
    progress.activeTownBuff !== undefined ||
    (progress.activeBounties?.length ?? 0) > 0 ||
    (progress.completedBountyIds?.length ?? 0) > 0 ||
    (progress.purchasedCurioIds?.length ?? 0) > 0 ||
    progress.epochState !== undefined
  );
}

function parseForgedGearArray(raw: unknown): ForgedPveGear[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ForgedPveGear[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const parsed = ForgedPveGearSchema.safeParse(item);
    if (parsed.success && !seen.has(parsed.data.id)) {
      seen.add(parsed.data.id);
      out.push(parsed.data);
      if (out.length >= 24) break;
    }
  }
  return out;
}

function parseActiveBountiesArray(raw: unknown): PackedPveBountyProgress[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PackedPveBountyProgress[] = [];
  const seen = new Set<PveBountyId>();
  for (const item of raw) {
    const parsed = PackedPveBountyProgressSchema.safeParse(item);
    if (parsed.success && !seen.has(parsed.data.bountyId)) {
      seen.add(parsed.data.bountyId);
      out.push(parsed.data);
      if (out.length >= 4) break;
    }
  }
  return out;
}

function parseUniqueStringSet<T extends string>(
  raw: unknown,
  allowed: ReadonlySet<string>,
  cap: number,
): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return Array.from(
    new Set(raw.filter((v): v is T => typeof v === 'string' && allowed.has(v))),
  ).slice(0, cap);
}

export function parseCampaignProgressJson(raw: string | null): LocalCampaignProgress {
  if (!raw) return { ...EMPTY_PROGRESS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_PROGRESS };
    const rec = parsed as Record<string, unknown>;
    const completedChapters = Array.isArray(rec['completedChapters'])
      ? Array.from(new Set(rec['completedChapters'].filter(isMainChapterId))).slice(0, 24)
      : [];
    const completedSideQuests = Array.isArray(rec['completedSideQuests'])
      ? Array.from(new Set(rec['completedSideQuests'].filter(isSideQuestId))).slice(0, 12)
      : [];
    const discoveredSecrets = Array.isArray(rec['discoveredSecrets'])
      ? Array.from(
          new Set(
            rec['discoveredSecrets'].filter(
              (v): v is EasterEggId => typeof v === 'string' && EASTER_EGG_ID_SET.has(v),
            ),
          ),
        ).slice(0, 18)
      : [];

    const rawGold = rec['partyGold'];
    const partyGold =
      typeof rawGold === 'number' && Number.isFinite(rawGold) && rawGold >= 0
        ? Math.min(999999, Math.floor(rawGold))
        : undefined;
    const unlockedNodeIds = Array.isArray(rec['unlockedNodeIds'])
      ? Array.from(new Set(rec['unlockedNodeIds'].filter(isWorldMapNodeId))).slice(0, 64)
      : undefined;
    const completedNodeIds = Array.isArray(rec['completedNodeIds'])
      ? Array.from(new Set(rec['completedNodeIds'].filter(isWorldMapNodeId))).slice(0, 64)
      : undefined;
    const parsedHero =
      rec['heroProgress'] !== undefined
        ? HeroPveProgressSchema.safeParse(rec['heroProgress'])
        : null;
    const heroProgress = parsedHero?.success ? parsedHero.data : undefined;
    const forgedGear = parseForgedGearArray(rec['forgedGear']);
    const talkedNpcIds = parseUniqueStringSet<AllTownNpcId>(rec['talkedNpcIds'], NPC_ID_SET, 24);
    const activeTownBuff =
      typeof rec['activeTownBuff'] === 'string' && TOWN_BUFF_ID_SET.has(rec['activeTownBuff'])
        ? (rec['activeTownBuff'] as PveTownBuffId)
        : undefined;
    const activeBounties = parseActiveBountiesArray(rec['activeBounties']);
    const completedBountyIds = parseUniqueStringSet<PveBountyId>(
      rec['completedBountyIds'],
      BOUNTY_ID_SET,
      24,
    );
    const purchasedCurioIds = parseUniqueStringSet<PveCurioOfferId>(
      rec['purchasedCurioIds'],
      CURIO_ID_SET,
      16,
    );
    const epochState = parseConservedEpochState(rec['epochState']);
    const schemaVersion =
      rec['schemaVersion'] === 4
        ? (4 as const)
        : rec['schemaVersion'] === 3
          ? (3 as const)
          : rec['schemaVersion'] === 2
            ? (2 as const)
            : rec['schemaVersion'] === 1
              ? (1 as const)
              : undefined;

    return {
      completedChapters,
      completedSideQuests,
      discoveredSecrets,
      ...(schemaVersion !== undefined ? { schemaVersion } : {}),
      ...(partyGold !== undefined ? { partyGold } : {}),
      ...(unlockedNodeIds !== undefined ? { unlockedNodeIds } : {}),
      ...(completedNodeIds !== undefined ? { completedNodeIds } : {}),
      ...(heroProgress !== undefined ? { heroProgress } : {}),
      ...(forgedGear !== undefined ? { forgedGear } : {}),
      ...(talkedNpcIds !== undefined ? { talkedNpcIds } : {}),
      ...(activeTownBuff !== undefined ? { activeTownBuff } : {}),
      ...(activeBounties !== undefined ? { activeBounties } : {}),
      ...(completedBountyIds !== undefined ? { completedBountyIds } : {}),
      ...(purchasedCurioIds !== undefined ? { purchasedCurioIds } : {}),
      ...(epochState !== undefined ? { epochState } : {}),
    };
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

export function loadLocalCampaignProgress(storage?: StorageLike | null): LocalCampaignProgress {
  const target = getSafeLocalStorage(storage);
  if (!target) return { ...EMPTY_PROGRESS };
  try {
    const v3Raw = target.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY);
    if (v3Raw !== null) return parseCampaignProgressJson(v3Raw);
    const legacyRaw =
      target.getItem(LEGACY_V2_STORAGE_KEY) ??
      target.getItem(LEGACY_V1_STORAGE_KEY) ??
      target.getItem(LEGACY_VIBE_STORAGE_KEY);
    if (legacyRaw !== null) {
      const migrated = parseCampaignProgressJson(legacyRaw);
      if (hasAnyCampaignProgress(migrated)) saveLocalCampaignProgress(migrated, target);
      return migrated;
    }
    return { ...EMPTY_PROGRESS };
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

export function saveLocalCampaignProgress(
  progress: LocalCampaignProgress,
  storage?: StorageLike | null,
): void {
  const target = getSafeLocalStorage(storage);
  if (!target) return;
  try {
    target.setItem(CAMPAIGN_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function mergeAndPersistCampaignProgress(
  prev: LocalCampaignProgress,
  incoming: IncomingCampaignProgress,
  storage?: StorageLike | null,
): { readonly progress: LocalCampaignProgress; readonly changed: boolean } {
  const freshStored = loadLocalCampaignProgress(storage);
  const withStored = mergeCampaignProgress(prev, freshStored);
  const withIncoming = mergeCampaignProgress(withStored.progress, incoming);
  const finalProgress = withIncoming.progress;

  if (
    freshStored.activeTownBuff !== finalProgress.activeTownBuff ||
    mergeCampaignProgress(freshStored, finalProgress).changed
  ) {
    saveLocalCampaignProgress(finalProgress, storage);
  }

  const changed = withStored.changed || withIncoming.changed;
  return { progress: changed ? finalProgress : prev, changed };
}
