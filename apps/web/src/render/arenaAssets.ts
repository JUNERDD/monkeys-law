import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, MapId } from '@monkeys-law/shared';
import {
  BOSS_PATH_BY_ID,
  FIGHTER_PATH_BY_ID,
  STAGE_PARALLAX_BY_ID,
  STAGE_PATH_BY_ID,
} from './assetCatalogPaths.js';
import {
  createLoadedImageRecord,
  getImageDimensions,
  getOrLoadLruRecord,
  getOrLoadStaticRecord,
  releaseImageRecord,
  resolveReadyImage,
  type ImageDimensions,
  type LoadedImageRecord,
  type RenderImageSource,
} from './assetLoadHelpers.js';
import {
  installBackgroundVramPurge,
  isMobileVramEnvironment,
  type BackgroundPurgeOptions,
} from './vramBudget.js';

export type { ImageDimensions, LoadedImageRecord, RenderImageSource };
export { getImageDimensions };

export interface ArenaAssetCacheOptions {
  readonly maxStageCache?: number;
  readonly maxBossCache?: number;
}

const DEFAULT_MAX_STAGE_CACHE = 2;
const MOBILE_MAX_STAGE_CACHE = 1;
const DEFAULT_MAX_BOSS_CACHE = 4;

export class ArenaAssetCache {
  private readonly explicitMaxStageCache: number | null;
  private readonly maxBossCache: number;
  private readonly stageImages = new Map<MapId, LoadedImageRecord>();
  private readonly stageParallaxImages = new Map<string, LoadedImageRecord>();
  private readonly fighterImages = new Map<FighterId, LoadedImageRecord>();
  private readonly bossImagesByPath = new Map<string, LoadedImageRecord>();
  private corePreloaded = false;
  private disposeBackgroundPurge: (() => void) | null = null;

  constructor(options: ArenaAssetCacheOptions = {}) {
    this.explicitMaxStageCache =
      options.maxStageCache !== undefined ? Math.max(1, Math.floor(options.maxStageCache)) : null;
    this.maxBossCache = Math.max(1, Math.floor(options.maxBossCache ?? DEFAULT_MAX_BOSS_CACHE));
  }

  getMaxStageCache(): number {
    return (
      this.explicitMaxStageCache ??
      (isMobileVramEnvironment() ? MOBILE_MAX_STAGE_CACHE : DEFAULT_MAX_STAGE_CACHE)
    );
  }

  /**
   * Registers a safe long-background `visibilitychange` purge (evicts non-pinned offscreen
   * sprite/belt caches & clears `hitFlashScratch` after >= 15s hidden) with clean teardown.
   */
  registerBackgroundPurge(options?: BackgroundPurgeOptions): () => void {
    this.disposeBackgroundPurge?.();
    const teardown = installBackgroundVramPurge(options);
    this.disposeBackgroundPurge = teardown;
    return () => {
      teardown();
      if (this.disposeBackgroundPurge === teardown) {
        this.disposeBackgroundPurge = null;
      }
    };
  }

  /**
   * Lightweight startup preload: warms only the 6 fighter portraits (used by off-screen
   * magnifiers and HUD) and arms the long-background VRAM purge listener once.
   */
  preloadAll(): void {
    if (!this.disposeBackgroundPurge) {
      this.disposeBackgroundPurge = installBackgroundVramPurge();
    }
    if (this.corePreloaded || typeof Image === 'undefined') return;
    this.corePreloaded = true;

    for (const fighter of FIGHTER_CATALOG) {
      if (!this.fighterImages.has(fighter.id)) {
        const rec = createLoadedImageRecord(fighter.portraitPath);
        if (rec) this.fighterImages.set(fighter.id, rec);
      }
    }
  }

  getStageImage(mapId: MapId): RenderImageSource | null {
    return getOrLoadLruRecord(
      this.stageImages,
      mapId,
      STAGE_PATH_BY_ID.get(mapId),
      this.getMaxStageCache(),
    );
  }

  getStageParallaxMid(mapId: MapId): RenderImageSource | null {
    const path = STAGE_PARALLAX_BY_ID[mapId];
    return path
      ? getOrLoadLruRecord(this.stageParallaxImages, path, path, this.getMaxStageCache())
      : null;
  }

  getFighterPortrait(fighterId: FighterId): RenderImageSource | null {
    return getOrLoadStaticRecord(this.fighterImages, fighterId, FIGHTER_PATH_BY_ID.get(fighterId));
  }

  getBossPortrait(enemyKind: EnemyArchetypeId): RenderImageSource | null {
    const path = BOSS_PATH_BY_ID.get(enemyKind);
    return path ? getOrLoadLruRecord(this.bossImagesByPath, path, path, this.maxBossCache) : null;
  }

  getReadyPortrait(fighterId: FighterId, enemyKind?: EnemyArchetypeId): RenderImageSource | null {
    const path = enemyKind && BOSS_PATH_BY_ID.get(enemyKind);
    const rec = enemyKind
      ? path && this.bossImagesByPath.get(path)
      : this.fighterImages.get(fighterId);
    return rec ? resolveReadyImage(rec) : null;
  }

  getCachedStageCount(): number {
    return this.stageImages.size;
  }

  clear(): void {
    this.disposeBackgroundPurge?.();
    this.disposeBackgroundPurge = null;
    const maps = [
      this.stageImages,
      this.stageParallaxImages,
      this.fighterImages,
      this.bossImagesByPath,
    ];
    for (const m of maps) {
      for (const rec of m.values()) releaseImageRecord(rec);
      m.clear();
    }
    this.corePreloaded = false;
  }

  dispose(): void {
    this.clear();
  }
}

export const arenaAssets = new ArenaAssetCache();
