import {
  MAX_STAGE_PROPS,
  MAX_ZONES_PER_ROOM,
  PROP_STATS,
  PVE_BEACON_GEOMETRY,
  clamp,
  getDifficultyPreset,
} from '@monkeys-law/shared';
import { findSafeSpawnPoint, getLandablePlatforms, getPlatformSurfaceYAtX } from '../maps.js';
import { ENGINE_OWNER_MOD_ID, type PropState, type WorldState } from '../world.js';

export function spawnCorruptedCrystals(world: WorldState, count: number): string[] {
  const pve = world.pve;
  if (!pve) {
    return [];
  }
  const landable = getLandablePlatforms(world);
  const pb = world.arena.playableBounds;
  const preset = getDifficultyPreset(world.difficulty);
  const crystalHp = Math.max(20, Math.round(36 * preset.pve.enemyHpMult));
  const stats = PROP_STATS.crystal;

  // Prefer distinct platforms spaced across the stage
  const candidates = landable
    .filter((p) => p.w >= 120 && p.y > pb.top + 80 && p.y < pb.bottom - 60)
    .sort((a, b) => a.x - b.x);
  const pool = candidates.length > 0 ? candidates : landable;
  if (pool.length === 0) {
    return [];
  }

  // Ensure room within MAX_STAGE_PROPS by clearing oldest non-egg generic props if needed
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    while (world.arena.props.length >= MAX_STAGE_PROPS) {
      const rmIdx = world.arena.props.findIndex(
        (pr) => !pr.corrupted && !(pr.anchorId && pr.anchorId.startsWith('egg_')),
      );
      if (rmIdx === -1) break;
      world.arena.props.splice(rmIdx, 1);
    }
    if (world.arena.props.length >= MAX_STAGE_PROPS) {
      break;
    }

    const pickIdx =
      count <= 1
        ? Math.floor(pool.length / 2)
        : Math.min(pool.length - 1, Math.round((i / (count - 1)) * (pool.length - 1)));
    const plat = pool[pickIdx]!;
    const offset = ((i % 3) - 1) * Math.min(48, plat.w * 0.2);
    const cx = clamp(plat.x + offset, plat.x - plat.w * 0.36, plat.x + plat.w * 0.36);
    const cy = getPlatformSurfaceYAtX(plat, cx) - stats.h * 0.5;
    const propId = `pve_corrupt_crys_${pve.waveIndex}_${i + 1}_${world.nextMapEntitySeq++}`;

    const bp = world.arena.beltPlane;
    const crysZ = bp
      ? clamp(
          bp.minZ + 22 + ((i + 0.5) / Math.max(1, count)) * Math.max(20, bp.maxZ - bp.minZ - 44),
          bp.minZ + 22,
          bp.maxZ - 22,
        )
      : undefined;
    const crystal: PropState = {
      id: propId,
      anchorId: null,
      kind: 'crystal',
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      w: stats.w,
      h: stats.h,
      hp: crystalHp,
      maxHp: crystalHp,
      state: 'intact',
      fuseTicks: 0,
      grounded: true,
      standingPlatformId: plat.id,
      lastHitBy: null,
      corrupted: true,
      ...(crysZ !== undefined ? { z: crysZ } : {}),
    };

    world.arena.props.push(crystal);
    ids.push(propId);
    world.events.push({
      k: 'fx',
      preset: 'ultimate_aura',
      x: cx,
      y: cy + (crysZ ?? 0),
      color: '#A855F7',
      count: 5,
    });
  }

  return ids;
}

export function setupBeaconHoldoutZone(world: WorldState): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  const { spawnRadius, lift, radius } = PVE_BEACON_GEOMETRY;
  const centerSpawn = findSafeSpawnPoint(world, 0, 1, spawnRadius, 0, { preferredSide: 0 });
  pve.beaconX = centerSpawn.x;
  pve.beaconY = centerSpawn.y - lift;
  pve.beaconIntegrity = 100;
  pve.waveFocusX = pve.beaconX;
  pve.waveFocusY = pve.beaconY;

  for (let zi = world.zones.length - 1; zi >= 0; zi--) {
    if (world.zones[zi]?.tag === 'pve_beacon') {
      world.zones.splice(zi, 1);
    }
  }

  if (world.zones.length < MAX_ZONES_PER_ROOM) {
    const zId = `pve_beacon_${world.nextEngineEntitySeq++}`;
    world.zones.push({
      id: zId,
      ownerModId: ENGINE_OWNER_MOD_ID,
      x: pve.beaconX,
      y: pve.beaconY,
      radius,
      effect: 'custom',
      strength: 0,
      color: '#10B981',
      ttl: 999,
      tag: 'pve_beacon',
      persistent: true,
      visualKind: 'overdrive_beacon',
      shape: 'circle',
      phase: 'active',
      label: 'HEART BEACON',
      labelZh: '守护灯塔',
    });
    pve.beaconZoneId = zId;
  }
}
