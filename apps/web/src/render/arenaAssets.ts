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
  type ImageDimensions,
  type LoadedImageRecord,
  type RenderImageSource,
} from './assetLoadHelpers.js';

export type { ImageDimensions, LoadedImageRecord, RenderImageSource };
export { getImageDimensions };

export interface ArenaAssetCacheOptions {
  readonly maxStageCache?: number;
  readonly maxBossCache?: number;
}

const DEFAULT_MAX_STAGE_CACHE = 2;
const DEFAULT_MAX_BOSS_CACHE = 4;

export class ArenaAssetCache {
  private readonly maxStageCache: number;
  private readonly maxBossCache: number;
  private readonly stageImages = new Map<MapId, LoadedImageRecord>();
  private readonly stageParallaxImages = new Map<string, LoadedImageRecord>();
  private readonly fighterImages = new Map<FighterId, LoadedImageRecord>();
  private readonly bossImagesByPath = new Map<string, LoadedImageRecord>();
  private corePreloaded = false;

  constructor(options: ArenaAssetCacheOptions = {}) {
    this.maxStageCache = Math.max(1, Math.floor(options.maxStageCache ?? DEFAULT_MAX_STAGE_CACHE));
    this.maxBossCache = Math.max(1, Math.floor(options.maxBossCache ?? DEFAULT_MAX_BOSS_CACHE));
  }

  /**
   * Lightweight startup preload: warms only the 6 fighter portraits (used by off-screen
   * magnifiers and HUD). PvP stage backdrops, midground parallax, and boss portraits load lazily
   * via bounded LRU caches. All combat actors, props, terrain, and VFX render in pure 2D cel-vector.
   */
  preloadAll(): void {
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
      this.maxStageCache,
    );
  }

  getStageParallaxMid(mapId: MapId): RenderImageSource | null {
    const path = STAGE_PARALLAX_BY_ID[mapId];
    return path
      ? getOrLoadLruRecord(this.stageParallaxImages, path, path, this.maxStageCache)
      : null;
  }

  getFighterPortrait(fighterId: FighterId): RenderImageSource | null {
    return getOrLoadStaticRecord(this.fighterImages, fighterId, FIGHTER_PATH_BY_ID.get(fighterId));
  }

  getBossPortrait(enemyKind: EnemyArchetypeId): RenderImageSource | null {
    const path = BOSS_PATH_BY_ID.get(enemyKind);
    return path ? getOrLoadLruRecord(this.bossImagesByPath, path, path, this.maxBossCache) : null;
  }

  getCachedStageCount(): number {
    return this.stageImages.size;
  }

  clear(): void {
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
}

export const arenaAssets = new ArenaAssetCache();
