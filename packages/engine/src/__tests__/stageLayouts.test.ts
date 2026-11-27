import { describe, expect, it } from 'vitest';
import {
  FIGHTER_BY_ID,
  MAP_IDS,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  PROP_STATS,
  PackedPlatformSchema,
  PackedPropSchema,
  getMapCatalogEntry,
  type MapId,
} from '@monkeys-law/shared';
import {
  STAGE_PLATFORM_BLUEPRINTS,
  STAGE_PROP_ANCHORS,
  createStagePlatforms,
  createStageProps,
  getStageLayout,
  getStagePropAnchors,
  getStageSecretAlcoves,
  type PlatformBlueprint,
  type PropAnchorBlueprint,
} from '../sim/stageLayouts.js';

const AUBERGOLIATH_RADIUS = FIGHTER_BY_ID.aubergoliath.radius; // 27

const STRICT_LAYOUT_MAP_IDS: readonly MapId[] = [
  'emerald_canopy',
  'frostpeak_glacier',
  'sunken_abyss',
  'astral_colosseum',
  'sunspire_bazaar',
  'clockwork_harbor',
  'whispering_bamboo',
  'obsidian_throne',
];

function getCentralSpawnDecks(
  platforms: readonly PlatformBlueprint[],
  corridorHalfWidth: number,
  playableBottom: number,
): readonly PlatformBlueprint[] {
  const maxDeckY = Math.min(playableBottom - 100, Math.max(420, playableBottom * 0.65));
  return platforms.filter(
    (p) =>
      p.kind === 'solid' &&
      !p.passThrough &&
      p.y > 40 &&
      p.y < maxDeckY &&
      Math.abs(p.x) <= Math.max(550, corridorHalfWidth),
  );
}

describe('Stage Layouts — All 12 Arenas (5 Standard + 7 Large/Grand/Colossal)', () => {
  it('resolves every canonical MapId via getStageLayout with unique IDs and within platform/prop caps', () => {
    expect(MAP_IDS).toHaveLength(12);

    for (const mapId of MAP_IDS) {
      const layout = getStageLayout(mapId);
      expect(layout.mapId).toBe(mapId);
      expect(layout.platforms).toBe(STAGE_PLATFORM_BLUEPRINTS[mapId]);
      expect(layout.propAnchors).toBe(STAGE_PROP_ANCHORS[mapId]);
      expect(getStagePropAnchors(mapId)).toBe(layout.propAnchors);

      expect(layout.platforms.length).toBeGreaterThanOrEqual(20);
      expect(layout.platforms.length).toBeLessThanOrEqual(MAX_STAGE_PLATFORMS);
      expect(layout.propAnchors.length).toBeGreaterThanOrEqual(12);
      expect(layout.propAnchors.length).toBeLessThanOrEqual(MAX_STAGE_PROPS);

      const platformIds = new Set(layout.platforms.map((p) => p.id));
      expect(platformIds.size, `${mapId} platform IDs must be unique`).toBe(
        layout.platforms.length,
      );

      const anchorIds = new Set(layout.propAnchors.map((a) => a.anchorId));
      expect(anchorIds.size, `${mapId} prop anchorIds must be unique`).toBe(
        layout.propAnchors.length,
      );

      // Instantiated platforms & props validate against shared wire schemas and preserve anchorId
      const instantiatedPlatforms = createStagePlatforms(mapId);
      const instantiatedProps = createStageProps(mapId);
      expect(instantiatedPlatforms).toHaveLength(layout.platforms.length);
      expect(instantiatedProps).toHaveLength(layout.propAnchors.length);

      for (const p of instantiatedPlatforms) {
        const packed = {
          id: p.id,
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          kind: p.kind,
          passThrough: p.passThrough,
          vx: p.vx,
          vy: p.vy,
          state: p.state,
          ...(p.conveyorSpeed !== undefined ? { conveyorSpeed: p.conveyorSpeed } : {}),
          ...(p.tilt !== undefined ? { tilt: p.tilt } : {}),
          ...(p.hp !== undefined ? { hp: p.hp } : {}),
          ...(p.maxHp !== undefined ? { maxHp: p.maxHp } : {}),
          ...(p.destructible !== undefined ? { destructible: p.destructible } : {}),
          ...(p.material !== undefined ? { material: p.material } : {}),
          ...(p.styleTag !== undefined ? { styleTag: p.styleTag } : {}),
        };
        expect(PackedPlatformSchema.safeParse(packed).success, `${mapId}:${p.id}`).toBe(true);
      }

      for (let i = 0; i < instantiatedProps.length; i++) {
        const prop = instantiatedProps[i]!;
        const anchor = layout.propAnchors[i]!;
        expect(prop.anchorId).toBe(anchor.anchorId);
        expect(prop.id).toBe(anchor.anchorId);
        const packed = {
          id: prop.id,
          kind: prop.kind,
          x: prop.x,
          y: prop.y,
          vx: prop.vx,
          vy: prop.vy,
          w: prop.w,
          h: prop.h,
          hp: prop.hp,
          maxHp: prop.maxHp,
          state: prop.state,
          ...(prop.anchorId ? { anchorId: prop.anchorId } : {}),
        };
        expect(PackedPropSchema.safeParse(packed).success, `${mapId}:${prop.id}`).toBe(true);
      }
    }
  });

  it('keeps all platform centers within playableBounds and all extents strictly inside blastZone across all 12 maps', () => {
    for (const mapId of MAP_IDS) {
      const catalog = getMapCatalogEntry(mapId);
      const { playableBounds: pb, blastZone: bz } = catalog;
      const { platforms, propAnchors } = getStageLayout(mapId);
      const isStrictMap = STRICT_LAYOUT_MAP_IDS.includes(mapId);

      for (const plat of platforms) {
        const ampX = plat.moveAmpX ?? 0;
        const ampY = plat.moveAmpY ?? 0;
        const minX = plat.x - ampX - plat.w * 0.5;
        const maxX = plat.x + ampX + plat.w * 0.5;
        const minY = plat.y - ampY - plat.h * 0.5;
        const maxY = plat.y + ampY + plat.h * 0.5;

        // Centers stay within playableBounds on all 12 maps
        expect(plat.x, `${mapId}:${plat.id} x >= playableBounds.left`).toBeGreaterThanOrEqual(
          pb.left,
        );
        expect(plat.x, `${mapId}:${plat.id} x <= playableBounds.right`).toBeLessThanOrEqual(
          pb.right,
        );
        expect(plat.y, `${mapId}:${plat.id} y >= playableBounds.top`).toBeGreaterThanOrEqual(
          pb.top,
        );
        expect(plat.y, `${mapId}:${plat.id} y <= playableBounds.bottom`).toBeLessThanOrEqual(
          pb.bottom,
        );

        // Full extents (including sinusoidal motion) stay strictly inside blastZone on all 12 maps
        expect(minX, `${mapId}:${plat.id} minX > bz.left`).toBeGreaterThan(bz.left);
        expect(maxX, `${mapId}:${plat.id} maxX < bz.right`).toBeLessThan(bz.right);
        expect(minY, `${mapId}:${plat.id} minY > bz.top`).toBeGreaterThan(bz.top);
        expect(maxY, `${mapId}:${plat.id} maxY < bz.bottom`).toBeLessThan(bz.bottom);

        // All 8 expansion maps keep full extents (with travel) inside playableBounds
        if (isStrictMap) {
          expect(minX, `${mapId}:${plat.id} minX >= pb.left`).toBeGreaterThanOrEqual(pb.left);
          expect(maxX, `${mapId}:${plat.id} maxX <= pb.right`).toBeLessThanOrEqual(pb.right);
          expect(minY, `${mapId}:${plat.id} minY >= pb.top`).toBeGreaterThanOrEqual(pb.top);
          expect(maxY, `${mapId}:${plat.id} maxY <= pb.bottom`).toBeLessThanOrEqual(pb.bottom);
        }
      }

      for (const anchor of propAnchors) {
        const stats = PROP_STATS[anchor.kind];
        const minX = anchor.x - stats.w * 0.5;
        const maxX = anchor.x + stats.w * 0.5;
        const minY = anchor.y - stats.h * 0.5;
        const maxY = anchor.y + stats.h * 0.5;

        expect(minX, `${mapId}:${anchor.anchorId} minX > bz.left`).toBeGreaterThan(bz.left);
        expect(maxX, `${mapId}:${anchor.anchorId} maxX < bz.right`).toBeLessThan(bz.right);
        expect(minY, `${mapId}:${anchor.anchorId} minY > bz.top`).toBeGreaterThan(bz.top);
        expect(maxY, `${mapId}:${anchor.anchorId} maxY < bz.bottom`).toBeLessThan(bz.bottom);

        if (isStrictMap) {
          expect(minX, `${mapId}:${anchor.anchorId} minX >= pb.left`).toBeGreaterThanOrEqual(
            pb.left,
          );
          expect(maxX, `${mapId}:${anchor.anchorId} maxX <= pb.right`).toBeLessThanOrEqual(
            pb.right,
          );
          expect(minY, `${mapId}:${anchor.anchorId} minY >= pb.top`).toBeGreaterThanOrEqual(pb.top);
          expect(maxY, `${mapId}:${anchor.anchorId} maxY <= pb.bottom`).toBeLessThanOrEqual(
            pb.bottom,
          );
        }
      }
    }
  });

  it('guarantees every prop anchor rests cleanly on a supporting platform with zero prop-vs-prop overlap on all 8 expansion maps', () => {
    for (const mapId of STRICT_LAYOUT_MAP_IDS) {
      const { platforms, propAnchors } = getStageLayout(mapId);

      for (const anchor of propAnchors) {
        const stats = PROP_STATS[anchor.kind];
        const propBottom = anchor.y + stats.h * 0.5;

        const support = platforms.find((plat) => {
          if (plat.kind === 'bumper' || plat.kind === 'spring' || plat.kind === 'breakable_wall') {
            return false;
          }
          const platTop = plat.y - plat.h * 0.5;
          const platLeft = plat.x - plat.w * 0.5;
          const platRight = plat.x + plat.w * 0.5;
          return (
            Math.abs(propBottom - platTop) <= 2 &&
            anchor.x - stats.w * 0.5 >= platLeft &&
            anchor.x + stats.w * 0.5 <= platRight
          );
        });
        expect(
          support,
          `${mapId}:${anchor.anchorId} at (${anchor.x}, ${anchor.y}) must rest cleanly on a platform`,
        ).toBeDefined();
      }

      // Pairwise prop overlap check
      for (let i = 0; i < propAnchors.length; i++) {
        const a = propAnchors[i]!;
        const sa = PROP_STATS[a.kind];
        for (let j = i + 1; j < propAnchors.length; j++) {
          const b = propAnchors[j]!;
          const sb = PROP_STATS[b.kind];
          const overlapX = (sa.w + sb.w) * 0.5 - Math.abs(a.x - b.x);
          const overlapY = (sa.h + sb.h) * 0.5 - Math.abs(a.y - b.y);
          expect(
            overlapX > 0 && overlapY > 0,
            `${mapId}: props ${a.anchorId} and ${b.anchorId} overlap`,
          ).toBe(false);
        }
      }
    }
  });

  it('guarantees zero overlap between central spawn decks (spawnCorridorHalfWidth) and any prop anchor or solid wall for aubergoliath (r=27)', () => {
    expect(AUBERGOLIATH_RADIUS).toBe(27);

    for (const mapId of MAP_IDS) {
      const catalog = getMapCatalogEntry(mapId);
      const { platforms, propAnchors } = getStageLayout(mapId);
      const spawnDecks = getCentralSpawnDecks(
        platforms,
        catalog.spawnCorridorHalfWidth,
        catalog.playableBounds.bottom,
      );
      expect(spawnDecks.length, `${mapId} must have >= 1 central spawn deck`).toBeGreaterThan(0);

      const solidWalls = platforms.filter((p) => p.kind === 'breakable_wall');

      // Check every solid wall never overlaps a standing aubergoliath anywhere inside a central spawn deck's corridor span
      for (const deck of spawnDecks) {
        const deckTop = deck.y - deck.h * 0.5;
        const margin = Math.min(deck.w * 0.24, AUBERGOLIATH_RADIUS + 36);
        let minX = deck.x - Math.max(0, deck.w * 0.5 - margin);
        let maxX = deck.x + Math.max(0, deck.w * 0.5 - margin);
        const cMin = Math.max(minX, -catalog.spawnCorridorHalfWidth);
        const cMax = Math.min(maxX, catalog.spawnCorridorHalfWidth);
        if (cMin <= cMax) {
          minX = cMin;
          maxX = cMax;
        }
        const playerCenterY = deckTop - AUBERGOLIATH_RADIUS;

        for (const wall of solidWalls) {
          const wallLeft = wall.x - wall.w * 0.5;
          const wallRight = wall.x + wall.w * 0.5;
          const wallTop = wall.y - wall.h * 0.5;
          const wallBottom = wall.y + wall.h * 0.5;
          const overlapsY =
            playerCenterY + AUBERGOLIATH_RADIUS > wallTop &&
            playerCenterY - AUBERGOLIATH_RADIUS < wallBottom;
          const overlapsX =
            maxX + AUBERGOLIATH_RADIUS > wallLeft && minX - AUBERGOLIATH_RADIUS < wallRight;
          expect(
            overlapsX && overlapsY,
            `${mapId}: central spawn deck ${deck.id} overlaps wall ${wall.id}`,
          ).toBe(false);
        }

        // On all 8 expansion maps, central solid spawn corridors have ZERO prop overlap
        if (STRICT_LAYOUT_MAP_IDS.includes(mapId)) {
          for (const anchor of propAnchors) {
            const stats = PROP_STATS[anchor.kind];
            const propLeft = anchor.x - stats.w * 0.5;
            const propRight = anchor.x + stats.w * 0.5;
            const propTop = anchor.y - stats.h * 0.5;
            const propBottom = anchor.y + stats.h * 0.5;
            const overlapsY =
              playerCenterY + AUBERGOLIATH_RADIUS > propTop &&
              playerCenterY - AUBERGOLIATH_RADIUS < propBottom;
            const overlapsX =
              maxX + AUBERGOLIATH_RADIUS > propLeft && minX - AUBERGOLIATH_RADIUS < propRight;
            expect(
              overlapsX && overlapsY,
              `${mapId}: central spawn deck ${deck.id} [${minX}..${maxX}] overlaps prop ${anchor.anchorId}`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('gives every lower-chamber vault spring on all 8 expansion maps an unobstructed vertical return shaft', () => {
    for (const mapId of STRICT_LAYOUT_MAP_IDS) {
      const { platforms } = getStageLayout(mapId);
      const vaultSprings = platforms.filter((p) => p.kind === 'spring' && p.styleTag === 'vault');
      expect(
        vaultSprings.length,
        `${mapId} must have at least 2 lower-chamber return springs`,
      ).toBeGreaterThanOrEqual(2);

      for (const spring of vaultSprings) {
        const shaftLeft = spring.x - AUBERGOLIATH_RADIUS;
        const shaftRight = spring.x + AUBERGOLIATH_RADIUS;
        // No non-passthrough solid ceiling between the spring and main deck (y=240..260) may block the shaft
        const blockingCeiling = platforms.find((plat) => {
          if (plat.id === spring.id || plat.passThrough || plat.kind === 'spring') {
            return false;
          }
          if (plat.y >= spring.y || plat.y < 120) {
            return false;
          }
          const platLeft = plat.x - plat.w * 0.5;
          const platRight = plat.x + plat.w * 0.5;
          return platRight > shaftLeft && platLeft < shaftRight;
        });
        expect(
          blockingCeiling,
          `${mapId}: vault spring ${spring.id} at x=${spring.x} is blocked above by ${blockingCeiling?.id}`,
        ).toBeUndefined();
      }
    }
  });

  it('includes all required Easter egg anchors and secret walls on their exact maps', () => {
    const findProp = (mapId: MapId, anchorId: string): PropAnchorBlueprint | undefined =>
      getStageLayout(mapId).propAnchors.find((a) => a.anchorId === anchorId);
    const findPlat = (mapId: MapId, id: string): PlatformBlueprint | undefined =>
      getStageLayout(mapId).platforms.find((p) => p.id === id);

    // 1. Golden Paw Shrine (`egg_golden_paw`) on crownhold_keep & emerald_canopy
    const keepPaw = findProp('crownhold_keep', 'egg_golden_paw');
    expect(keepPaw).toBeDefined();
    expect(Math.abs(keepPaw!.x)).toBeGreaterThan(
      getMapCatalogEntry('crownhold_keep').spawnCorridorHalfWidth,
    );
    expect(keepPaw!.y).toBeLessThan(-250);

    const canopyPaw = findProp('emerald_canopy', 'egg_golden_paw');
    expect(canopyPaw).toBeDefined();
    expect(canopyPaw!.x).toBe(0);
    expect(canopyPaw!.y).toBe(-690);

    // 2. Arcade Triad Resonance Crystals (`egg_arcade_triad_1..3`) on neon_arcade
    for (const id of ['egg_arcade_triad_1', 'egg_arcade_triad_2', 'egg_arcade_triad_3'] as const) {
      const crystal = findProp('neon_arcade', id);
      expect(crystal, `neon_arcade missing ${id}`).toBeDefined();
      expect(crystal!.kind).toBe('crystal');
    }

    // 3. Referee Tea Room secret wall (`secret_tearoom_wall`) & typed alcove metadata on sky_citadel & sunken_abyss
    const skyWall = findPlat('sky_citadel', 'secret_tearoom_wall');
    expect(skyWall).toBeDefined();
    expect(skyWall!.kind).toBe('breakable_wall');
    expect(skyWall!.destructible).toBe(true);
    expect(skyWall!.x).toBeGreaterThan(800);
    const skyAlcoves = getStageSecretAlcoves('sky_citadel');
    expect(skyAlcoves).toHaveLength(1);
    expect(skyAlcoves[0]).toMatchObject({
      id: 'referee_tearoom',
      wallPlatformId: 'secret_tearoom_wall',
      minX: 1030,
      stashX: 1140,
      stashY: 426,
    });
    expect(getStageLayout('sky_citadel').secretAlcoves).toBe(skyAlcoves);

    const abyssWall = findPlat('sunken_abyss', 'secret_tearoom_wall');
    expect(abyssWall).toBeDefined();
    expect(abyssWall!.kind).toBe('breakable_wall');
    expect(abyssWall!.material).toBe('crystal');
    expect(abyssWall!.x).toBe(-1920);
    expect(abyssWall!.y).toBe(380);
    const abyssAlcoves = getStageSecretAlcoves('sunken_abyss');
    expect(abyssAlcoves).toHaveLength(1);
    expect(abyssAlcoves[0]).toMatchObject({
      id: 'referee_tearoom',
      wallPlatformId: 'secret_tearoom_wall',
      maxX: -1930,
      stashX: -2010,
      stashY: 436,
    });
    expect(getStageLayout('sunken_abyss').secretAlcoves).toBe(abyssAlcoves);
    expect(getStageSecretAlcoves('crownhold_keep')).toHaveLength(0);

    // 4. Oracle Monolith (`egg_oracle_monolith`) on frostpeak_glacier, astral_colosseum & obsidian_throne
    const glacierOracle = findProp('frostpeak_glacier', 'egg_oracle_monolith');
    expect(glacierOracle).toBeDefined();
    expect(glacierOracle!.x).toBe(1680);
    expect(glacierOracle!.y).toBe(-460);

    const astralOracle = findProp('astral_colosseum', 'egg_oracle_monolith');
    expect(astralOracle).toBeDefined();
    expect(astralOracle!.x).toBe(-1980);
    expect(astralOracle!.y).toBe(-540);

    const obsidianOracle = findProp('obsidian_throne', 'egg_oracle_monolith');
    expect(obsidianOracle).toBeDefined();
    expect(obsidianOracle!.x).toBe(-1980);
    expect(obsidianOracle!.y).toBe(-540);

    // 5. Expansion Easter eggs & secret alcoves on sunspire_bazaar & clockwork_harbor
    const sunspirePaw = findProp('sunspire_bazaar', 'egg_golden_paw');
    expect(sunspirePaw).toBeDefined();
    expect(sunspirePaw!.x).toBe(0);
    expect(sunspirePaw!.y).toBe(-580);

    for (const id of ['egg_arcade_triad_1', 'egg_arcade_triad_2', 'egg_arcade_triad_3'] as const) {
      const crystal = findProp('clockwork_harbor', id);
      expect(crystal, `clockwork_harbor missing ${id}`).toBeDefined();
      expect(crystal!.kind).toBe('crystal');
    }
    const harborWall = findPlat('clockwork_harbor', 'secret_tearoom_wall');
    expect(harborWall).toBeDefined();
    expect(harborWall!.kind).toBe('breakable_wall');
    expect(harborWall!.x).toBe(1920);
    const harborAlcoves = getStageSecretAlcoves('clockwork_harbor');
    expect(harborAlcoves).toHaveLength(1);
    expect(harborAlcoves[0]).toMatchObject({
      id: 'referee_tearoom',
      wallPlatformId: 'secret_tearoom_wall',
      minX: 1930,
      stashX: 2010,
      stashY: 436,
    });
  });

  it('implements signature stage mechanics and exact layout budgets for all 8 expansion maps', () => {
    // Emerald Canopy (34 platforms, 22 props)
    const canopy = getStageLayout('emerald_canopy');
    expect(canopy.platforms).toHaveLength(34);
    expect(canopy.propAnchors).toHaveLength(22);
    expect(canopy.platforms.find((p) => p.id === 'canopy_heart_bridge')?.kind).toBe(
      'breakable_floor',
    );
    expect(
      canopy.platforms.filter((p) => p.kind === 'spring' && p.bounceSpeed === 980).length,
    ).toBe(2);
    expect(canopy.platforms.some((p) => p.kind === 'crumbling')).toBe(true);

    // Frostpeak Glacier (36 platforms, 24 props)
    const glacier = getStageLayout('frostpeak_glacier');
    expect(glacier.platforms).toHaveLength(36);
    expect(glacier.propAnchors).toHaveLength(24);
    expect(
      glacier.platforms.some((p) => p.kind === 'breakable_floor' && p.material === 'glass'),
    ).toBe(true);
    expect(glacier.platforms.some((p) => p.kind === 'conveyor' && p.conveyorSpeed === 240)).toBe(
      true,
    );
    expect(glacier.platforms.some((p) => p.kind === 'conveyor' && p.conveyorSpeed === -240)).toBe(
      true,
    );
    expect(
      glacier.platforms.filter(
        (p) => p.kind === 'moving' && Math.abs(p.x) === 820 && p.moveAmpY === 220,
      ).length,
    ).toBe(2);

    // Sunken Abyss (38 platforms, 26 props)
    const abyss = getStageLayout('sunken_abyss');
    expect(abyss.platforms).toHaveLength(38);
    expect(abyss.propAnchors).toHaveLength(26);
    expect(
      abyss.platforms.filter((p) => p.kind === 'spring' && p.bounceSpeed === 940).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      abyss.platforms.filter((p) => p.kind === 'breakable_wall' && p.material === 'crystal').length,
    ).toBeGreaterThanOrEqual(3);

    // Astral Colosseum (42 platforms, 28 props)
    const astral = getStageLayout('astral_colosseum');
    expect(astral.platforms).toHaveLength(42);
    expect(astral.propAnchors).toHaveLength(28);
    const dais = astral.platforms.find((p) => p.id === 'astral_coronation_dais');
    expect(dais).toBeDefined();
    expect(dais!.w).toBeGreaterThanOrEqual(1400);
    expect(dais!.y).toBe(260);
    expect(
      astral.platforms.filter(
        (p) =>
          p.kind === 'moving' && Math.abs(p.x) === 1150 && p.moveAmpX === 180 && p.moveAmpY === 140,
      ).length,
    ).toBe(2);
    expect(astral.platforms.filter((p) => p.kind === 'bumper').length).toBeGreaterThanOrEqual(4);
    expect(astral.platforms.some((p) => p.id === 'astral_void_catwalk' && p.y === 720)).toBe(true);

    // Sunspire Bazaar (large: 34 platforms, 23 props)
    const sunspire = getStageLayout('sunspire_bazaar');
    expect(sunspire.platforms).toHaveLength(34);
    expect(sunspire.propAnchors).toHaveLength(23);
    expect(sunspire.platforms.some((p) => p.kind === 'breakable_floor')).toBe(true);
    expect(
      sunspire.platforms.filter((p) => p.kind === 'breakable_wall').length,
    ).toBeGreaterThanOrEqual(2);
    expect(sunspire.platforms.filter((p) => p.kind === 'moving' && p.moveAmpY === 200).length).toBe(
      2,
    );
    expect(sunspire.platforms.some((p) => p.kind === 'crumbling')).toBe(true);

    // Clockwork Harbor (grand: 36 platforms, 25 props)
    const harbor = getStageLayout('clockwork_harbor');
    expect(harbor.platforms).toHaveLength(36);
    expect(harbor.propAnchors).toHaveLength(25);
    expect(harbor.platforms.filter((p) => p.kind === 'conveyor').length).toBe(2);
    expect(harbor.platforms.filter((p) => p.kind === 'breakable_floor').length).toBe(2);
    expect(harbor.platforms.filter((p) => p.kind === 'breakable_wall').length).toBe(3);

    // Whispering Bamboo (standard: 26 platforms, 16 props)
    const bamboo = getStageLayout('whispering_bamboo');
    expect(bamboo.platforms).toHaveLength(26);
    expect(bamboo.propAnchors).toHaveLength(16);
    expect(bamboo.platforms.some((p) => p.kind === 'breakable_floor')).toBe(true);
    expect(bamboo.platforms.filter((p) => p.kind === 'breakable_wall').length).toBe(2);
    expect(bamboo.platforms.some((p) => p.kind === 'crumbling')).toBe(true);

    // Obsidian Throne (colossal: 40 platforms, 28 props)
    const obsidian = getStageLayout('obsidian_throne');
    expect(obsidian.platforms).toHaveLength(40);
    expect(obsidian.propAnchors).toHaveLength(28);
    expect(
      obsidian.platforms.find((p) => p.id === 'obsidian_tribunal_dais')?.w,
    ).toBeGreaterThanOrEqual(1400);
    expect(obsidian.platforms.filter((p) => p.kind === 'bumper').length).toBeGreaterThanOrEqual(4);
    expect(obsidian.platforms.filter((p) => p.kind === 'breakable_floor').length).toBe(4);
    expect(obsidian.platforms.filter((p) => p.kind === 'breakable_wall').length).toBe(2);
  });
});
