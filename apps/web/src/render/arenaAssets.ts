import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type {
  ArenaEventKind,
  EnemyArchetypeId,
  FighterId,
  MapId,
  MapPickupKind,
} from '@monkeys-law/shared';
import { VFX_ATLAS_PATH } from './arena/vfxAtlasDraw.js';
import {
  BOSS_PATH_BY_ID,
  ENEMY_SPRITE_PATH_BY_ID,
  ENEMY_STRIP_PATH_BY_ID,
  EVENT_PATH_BY_ID,
  FIGHTER_PATH_BY_ID,
  FIGHTER_SPRITE_PATH_BY_ID,
  FIGHTER_STRIP_PATH_BY_ID,
  LEDGE_TILE_PATH_BY_MATERIAL,
  STAGE_PARALLAX_BY_ID,
  STAGE_PATH_BY_ID,
  STAGE_ROAD_TILE_BY_ID,
  WEAPON_PATH_BY_ID,
} from './assetCatalogPaths.js';
import type { LedgeTileMaterial } from './assetCatalogPaths.js';
import {
  createLoadedImageRecord,
  getOrLoadLruRecord,
  getOrLoadStaticRecord,
  releaseImageRecord,
  resolveReadyImage,
  type LoadedImageRecord,
} from './assetLoadHelpers.js';
import { PROPS_HAZARDS_ATLAS_PATH } from './props/propsHazardsAtlas.js';
import {
  SpriteFlashCache,
  getImageDimensions,
  type FlashSurface,
  type RenderImageSource,
} from './spriteFlashCache.js';

export type { FlashSurface, LedgeTileMaterial, LoadedImageRecord, RenderImageSource };
export { getImageDimensions };
export { resolveLedgeTileMaterial } from './assetCatalogPaths.js';
export { VFX_ATLAS_CELLS, VFX_ATLAS_CELL_SIZE, VFX_ATLAS_PATH } from './arena/vfxAtlasDraw.js';
export type { VfxAtlasCellName } from './arena/vfxAtlasDraw.js';
export {
  PROPS_HAZARDS_ATLAS_CELL_SIZE,
  PROPS_HAZARDS_ATLAS_PATH,
  PROPS_HAZARDS_CELLS,
} from './props/propsHazardsAtlas.js';
export type { PropsHazardsCellName } from './props/propsHazardsAtlas.js';

export interface ArenaAssetCacheOptions {
  readonly maxStageCache?: number;
  readonly maxBossCache?: number;
  readonly maxCombatantSpriteCache?: number;
}

const DEFAULT_MAX_STAGE_CACHE = 2;
const DEFAULT_MAX_BOSS_CACHE = 4;
const DEFAULT_MAX_COMBATANT_SPRITE_CACHE = 8;

export class ArenaAssetCache {
  private readonly maxStageCache: number;
  private readonly maxBossCache: number;
  private readonly maxCombatantSpriteCache: number;
  private readonly stageImages = new Map<MapId, LoadedImageRecord>();
  private readonly stageParallaxImages = new Map<string, LoadedImageRecord>();
  private readonly stageRoadTiles = new Map<string, LoadedImageRecord>();
  private readonly ledgeTiles = new Map<LedgeTileMaterial, LoadedImageRecord>();
  private readonly fighterImages = new Map<FighterId, LoadedImageRecord>();
  private readonly fighterSprites = new Map<FighterId, LoadedImageRecord>();
  private readonly fighterStrips = new Map<FighterId, LoadedImageRecord>();
  private readonly enemySprites = new Map<EnemyArchetypeId, LoadedImageRecord>();
  private readonly enemyStrips = new Map<EnemyArchetypeId, LoadedImageRecord>();
  private readonly weaponImages = new Map<MapPickupKind, LoadedImageRecord>();
  private readonly eventImages = new Map<ArenaEventKind, LoadedImageRecord>();
  private readonly bossImagesByPath = new Map<string, LoadedImageRecord>();
  private readonly flashCache = new SpriteFlashCache(48);
  private vfxAtlasRecord: LoadedImageRecord | null = null;
  private propsHazardsAtlasRecord: LoadedImageRecord | null = null;
  private tileAssetRevision = 0;
  private corePreloaded = false;

  constructor(options: ArenaAssetCacheOptions = {}) {
    this.maxStageCache = Math.max(1, Math.floor(options.maxStageCache ?? DEFAULT_MAX_STAGE_CACHE));
    this.maxBossCache = Math.max(1, Math.floor(options.maxBossCache ?? DEFAULT_MAX_BOSS_CACHE));
    this.maxCombatantSpriteCache = Math.max(
      2,
      Math.floor(options.maxCombatantSpriteCache ?? DEFAULT_MAX_COMBATANT_SPRITE_CACHE),
    );
  }

  /**
   * Lightweight startup preload: warms the 6 fighter portraits and shared VFX + Props/Hazards
   * atlases. Stages, parallax, tiles, bosses, and legacy fighter sprites/strips load lazily only
   * if explicitly requested (combatants render in pure 2D vector-cel mode).
   */
  preloadAll(): void {
    if (this.corePreloaded || typeof Image === 'undefined') return;
    this.corePreloaded = true;

    for (const fighter of FIGHTER_CATALOG) {
      if (!this.fighterImages.has(fighter.id)) {
        const rec = this.loadImage(fighter.portraitPath);
        if (rec) this.fighterImages.set(fighter.id, rec);
      }
    }
    if (!this.vfxAtlasRecord) {
      this.vfxAtlasRecord = this.loadImage(VFX_ATLAS_PATH);
    }
    if (!this.propsHazardsAtlasRecord) {
      this.propsHazardsAtlasRecord = this.loadImage(PROPS_HAZARDS_ATLAS_PATH);
    }
  }

  getStageImage(mapId: MapId): RenderImageSource | null {
    return this.getOrLoadLru(
      this.stageImages,
      mapId,
      STAGE_PATH_BY_ID.get(mapId),
      this.maxStageCache,
    );
  }

  getStageParallaxMid(mapId: MapId): RenderImageSource | null {
    const path = STAGE_PARALLAX_BY_ID[mapId];
    return path
      ? this.getOrLoadLru(this.stageParallaxImages, path, path, this.maxStageCache)
      : null;
  }

  getStageRoadTile(mapId: MapId): RenderImageSource | null {
    const path = STAGE_ROAD_TILE_BY_ID[mapId];
    return path
      ? this.getOrLoadLru(
          this.stageRoadTiles,
          path,
          path,
          this.maxStageCache,
          undefined,
          this.bumpTileRevision,
        )
      : null;
  }

  getLedgeTile(material: LedgeTileMaterial): RenderImageSource | null {
    return this.getOrLoadStatic(
      this.ledgeTiles,
      material,
      LEDGE_TILE_PATH_BY_MATERIAL[material],
      undefined,
      this.bumpTileRevision,
    );
  }

  getTileAssetRevision(): number {
    return this.tileAssetRevision;
  }

  getFighterPortrait(fighterId: FighterId): RenderImageSource | null {
    return this.getOrLoadStatic(this.fighterImages, fighterId, FIGHTER_PATH_BY_ID.get(fighterId));
  }

  getFighterSprite(fighterId: FighterId): RenderImageSource | null {
    return this.getOrLoadStatic(
      this.fighterSprites,
      fighterId,
      FIGHTER_SPRITE_PATH_BY_ID.get(fighterId),
      `fighter:${fighterId}`,
    );
  }

  getFighterStrip(fighterId: FighterId): RenderImageSource | null {
    return this.getOrLoadStatic(
      this.fighterStrips,
      fighterId,
      FIGHTER_STRIP_PATH_BY_ID.get(fighterId),
      `fighter-strip:${fighterId}`,
    );
  }

  getCombatantSprite(
    fighterId: FighterId,
    enemyKind?: EnemyArchetypeId | null,
  ): RenderImageSource | null {
    if (enemyKind) {
      const path = ENEMY_SPRITE_PATH_BY_ID.get(enemyKind);
      if (path) {
        return this.getOrLoadLru(
          this.enemySprites,
          enemyKind,
          path,
          this.maxCombatantSpriteCache,
          `enemy:${enemyKind}`,
        );
      }
    }
    return this.getFighterSprite(fighterId);
  }

  getCombatantStrip(
    fighterId: FighterId,
    enemyKind?: EnemyArchetypeId | null,
  ): RenderImageSource | null {
    if (enemyKind) {
      const path = ENEMY_STRIP_PATH_BY_ID.get(enemyKind);
      if (!path) return null;
      return this.getOrLoadLru(
        this.enemyStrips,
        enemyKind,
        path,
        this.maxCombatantSpriteCache,
        `enemy-strip:${enemyKind}`,
      );
    }
    return this.getFighterStrip(fighterId);
  }

  getWeaponIcon(kind: MapPickupKind): RenderImageSource | null {
    return this.getOrLoadStatic(this.weaponImages, kind, WEAPON_PATH_BY_ID.get(kind));
  }

  getEventIcon(kind: ArenaEventKind): RenderImageSource | null {
    return this.getOrLoadStatic(this.eventImages, kind, EVENT_PATH_BY_ID.get(kind));
  }

  getBossPortrait(enemyKind: EnemyArchetypeId): RenderImageSource | null {
    const path = BOSS_PATH_BY_ID.get(enemyKind);
    return path ? this.getOrLoadLru(this.bossImagesByPath, path, path, this.maxBossCache) : null;
  }

  getVfxAtlas(): RenderImageSource | null {
    if (!this.vfxAtlasRecord) {
      if (typeof Image === 'undefined') return null;
      this.vfxAtlasRecord = this.loadImage(VFX_ATLAS_PATH);
      if (!this.vfxAtlasRecord) return null;
    }
    return resolveReadyImage(this.vfxAtlasRecord);
  }

  getPropsHazardsAtlas(): RenderImageSource | null {
    if (!this.propsHazardsAtlasRecord) {
      if (typeof Image === 'undefined') return null;
      this.propsHazardsAtlasRecord = this.loadImage(PROPS_HAZARDS_ATLAS_PATH);
      if (!this.propsHazardsAtlasRecord) return null;
    }
    return resolveReadyImage(this.propsHazardsAtlasRecord);
  }

  getWhiteFlashSprite(key: string, source?: RenderImageSource | null): FlashSurface | null {
    return this.flashCache.getWhiteFlashSprite(key, source);
  }

  getCachedStageCount(): number {
    return this.stageImages.size;
  }

  getFlashCacheSize(): number {
    return this.flashCache.getSize();
  }

  clear(): void {
    const maps = [
      this.stageImages,
      this.stageParallaxImages,
      this.stageRoadTiles,
      this.ledgeTiles,
      this.fighterImages,
      this.fighterSprites,
      this.fighterStrips,
      this.enemySprites,
      this.enemyStrips,
      this.weaponImages,
      this.eventImages,
      this.bossImagesByPath,
    ];
    for (const m of maps) {
      for (const rec of m.values()) releaseImageRecord(rec, this.flashCache);
      m.clear();
    }
    if (this.vfxAtlasRecord) {
      releaseImageRecord(this.vfxAtlasRecord, this.flashCache);
      this.vfxAtlasRecord = null;
    }
    if (this.propsHazardsAtlasRecord) {
      releaseImageRecord(this.propsHazardsAtlasRecord, this.flashCache);
      this.propsHazardsAtlasRecord = null;
    }
    this.flashCache.clear();
    this.tileAssetRevision = 0;
    this.corePreloaded = false;
  }

  private readonly bumpTileRevision = (): void => {
    this.tileAssetRevision += 1;
  };

  private getOrLoadStatic<K>(
    cache: Map<K, LoadedImageRecord>,
    key: K,
    src: string | undefined,
    flashKey?: string,
    onReady?: () => void,
  ): RenderImageSource | null {
    return getOrLoadStaticRecord(cache, key, src, this.flashCache, flashKey, onReady);
  }

  private getOrLoadLru<K>(
    cache: Map<K, LoadedImageRecord>,
    key: K,
    src: string | undefined,
    maxEntries: number,
    flashKey?: string,
    onReady?: () => void,
  ): RenderImageSource | null {
    return getOrLoadLruRecord(cache, key, src, maxEntries, this.flashCache, flashKey, onReady);
  }

  private loadImage(
    src: string,
    flashKey?: string,
    onReady?: () => void,
  ): LoadedImageRecord | null {
    return createLoadedImageRecord(src, this.flashCache, flashKey, onReady);
  }
}

export const arenaAssets = new ArenaAssetCache();
