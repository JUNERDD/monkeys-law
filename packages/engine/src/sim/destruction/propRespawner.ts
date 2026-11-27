import {
  DT,
  MAX_STAGE_PROPS,
  PROP_RESPAWN_MAX_SEC,
  PROP_RESPAWN_MIN_SEC,
  PROP_STATS,
} from '@monkeys-law/shared';
import { getPlatformSurfaceYAtX } from '../maps.js';
import { BELT_MELEE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import { createPropFromAnchor } from '../stageLayouts.js';
import type { WorldState } from '../world.js';

/**
 * Periodically respawns destroyed props onto intact stage anchor positions every
 * `PROP_RESPAWN_MIN_SEC..PROP_RESPAWN_MAX_SEC` (`14..20s`), respecting anchor budget & `MAX_STAGE_PROPS`.
 */
export function stepPropRespawner(world: WorldState): void {
  if (world.phase !== 'ROUND_ACTIVE' && world.phase !== 'LOBBY_WARMUP') {
    return;
  }
  const anchors = world.arena.propAnchors;
  if (anchors.length === 0) {
    return;
  }

  world.arena.propRespawnTimer = Math.max(0, world.arena.propRespawnTimer - DT);
  if (world.arena.propRespawnTimer > 0) {
    return;
  }

  world.arena.propRespawnTimer =
    PROP_RESPAWN_MIN_SEC + world.mapRng() * (PROP_RESPAWN_MAX_SEC - PROP_RESPAWN_MIN_SEC);

  const cap = world.arena.beltPlane ? MAX_STAGE_PROPS : Math.min(anchors.length, MAX_STAGE_PROPS);
  if (world.arena.props.length >= cap) {
    return;
  }

  const activeAnchorIds = new Set<string>();
  for (let i = 0; i < world.arena.props.length; i++) {
    const aid = world.arena.props[i]?.anchorId;
    if (aid) {
      activeAnchorIds.add(aid);
    }
  }

  const candidates = [];
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    if (!anchor || activeAnchorIds.has(anchor.anchorId)) {
      continue;
    }
    if (world.pve !== null && anchor.anchorId.startsWith('egg_')) {
      // Never respawn already-triggered Easter egg shrines/monoliths/triad crystals,
      // but allow undiscovered eggs to respawn if accidentally knocked past the blast zone.
      const pve = world.pve;
      const alreadyUsed =
        (anchor.anchorId === 'egg_golden_paw' && pve.goldenPawTriggered) ||
        (anchor.anchorId === 'egg_oracle_monolith' && pve.oracleTriggered) ||
        (anchor.anchorId.startsWith('egg_arcade_triad_') &&
          (pve.arcadeGhostTriggered || pve.arcadeTriadBroken.includes(anchor.anchorId)));
      if (alreadyUsed) {
        continue;
      }
    }
    const stats = PROP_STATS[anchor.kind];
    const footY = anchor.y + stats.h * 0.5;
    // Confirm an intact supporting platform exists beneath the anchor
    let supported = false;
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (
        !plat ||
        plat.state === 'broken' ||
        plat.kind === 'bumper' ||
        plat.kind === 'spring' ||
        plat.kind === 'breakable_wall'
      ) {
        continue;
      }
      if (anchor.x >= plat.x - plat.w * 0.5 + 8 && anchor.x <= plat.x + plat.w * 0.5 - 8) {
        const surfY = getPlatformSurfaceYAtX(plat, anchor.x);
        if (Math.abs(surfY - footY) <= 45) {
          supported = true;
          break;
        }
      }
    }
    if (!supported) {
      continue;
    }
    // Avoid spawning right on top of a fighter
    let blockedByPlayer = false;
    for (let pi = 0; pi < world.players.length; pi++) {
      const p = world.players[pi];
      if (
        p &&
        p.lifecycle === 'ALIVE' &&
        isWithinZLane(world, p.z, anchor.z, BELT_MELEE_Z_TOLERANCE) &&
        Math.hypot(p.x - anchor.x, p.y - anchor.y) < 65
      ) {
        blockedByPlayer = true;
        break;
      }
    }
    if (!blockedByPlayer) {
      candidates.push(anchor);
    }
  }

  if (candidates.length === 0) {
    return;
  }

  const chosen = candidates[Math.floor(world.mapRng() * candidates.length) % candidates.length]!;
  const rawId = `${chosen.anchorId}_r${world.nextMapEntitySeq++}`;
  const id = rawId.length <= 64 ? rawId : rawId.slice(0, 64);
  const spawned = createPropFromAnchor(chosen, id);
  world.arena.props.push(spawned);
  world.events.push(
    { k: 'sfx', id: 'pop', x: spawned.x, y: spawned.y, vol: 0.55, pitch: 1.15 },
    {
      k: 'fx',
      preset: 'stars',
      x: spawned.x,
      y: spawned.y,
      color: PROP_STATS[spawned.kind].color,
      count: 3,
    },
  );
}
