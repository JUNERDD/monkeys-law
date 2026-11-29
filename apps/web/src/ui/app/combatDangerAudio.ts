import {
  BELT_AOE_Z_TOLERANCE,
  MAGMA_GEYSER_GEOMETRY,
  METEOR_IMPACT_GEOMETRY,
} from '@monkeys-law/shared';
import type { PackedEntity, PackedPlayer, PackedZone, ServerSnapshot } from '@monkeys-law/shared';

const HOSTILE_ENTITY_TELEGRAPHS = new Set([
  'boss_strike',
  'weld_harpoon_drop',
  'mirage_echo_pillar',
  'auditor_bell_toll',
  'vellum_collapse_pillar',
  'qasim_scale_beam',
  'solenne_edict_cleave',
  'vellum_redaction_beam',
  'zone_hazard',
  'lightning_storm',
  'meteor_telegraph',
]);

function threatens(
  area: PackedEntity | PackedZone,
  player: PackedPlayer,
  hasBelt: boolean,
): boolean {
  if (area.phase !== 'telegraph') return false;
  const dx = player.x - area.x;
  const dy = player.y - area.y;
  const playerZ = player.z ?? 0;
  if (!('kind' in area)) {
    // The shallow vent marker is harmless. Its eventual geyser is a column at depth zero.
    if (area.tag !== 'magma_vent' || (hasBelt && Math.abs(playerZ) > BELT_AOE_Z_TOLERANCE))
      return false;
    const { columnOffsetY, markerOffsetY, width, height } = MAGMA_GEYSER_GEOMETRY;
    return (
      Math.abs(dx) <= width / 2 + player.radius &&
      Math.abs(dy + markerOffsetY - columnOffsetY) <= height / 2 + player.radius
    );
  }
  if (!area.tag || !HOSTILE_ENTITY_TELEGRAPHS.has(area.tag)) return false;
  if (hasBelt && Math.abs((area.z ?? 0) - playerZ) > BELT_AOE_Z_TOLERANCE) return false;
  if (area.tag === 'meteor_telegraph') {
    return (
      Math.hypot(dx, dy + METEOR_IMPACT_GEOMETRY.markerOffsetY) <=
      METEOR_IMPACT_GEOMETRY.blastRadius + player.radius
    );
  }
  return (
    area.w !== undefined &&
    area.h !== undefined &&
    Math.abs(dx) <= area.w / 2 + player.radius &&
    Math.abs(dy) <= area.h / 2 + player.radius
  );
}

function newlyThreatened(
  oldAreas: readonly (PackedEntity | PackedZone)[],
  areas: readonly (PackedEntity | PackedZone)[],
  before: PackedPlayer,
  player: PackedPlayer,
  hasBelt: boolean,
): boolean {
  for (let i = 0; i < areas.length; i++) {
    const area = areas[i]!;
    if (!threatens(area, player, hasBelt)) continue;
    const slot = oldAreas[i];
    const previous = slot?.id === area.id ? slot : oldAreas.find((entry) => entry.id === area.id);
    if (!previous || !threatens(previous, before, hasBelt)) return true;
  }
  return false;
}

export function enteredTelegraph(
  previous: ServerSnapshot,
  next: ServerSnapshot,
  before: PackedPlayer,
  player: PackedPlayer,
): boolean {
  const belt = next.arena.beltPlane !== undefined;
  return (
    newlyThreatened(previous.entities, next.entities, before, player, belt) ||
    newlyThreatened(previous.zones, next.zones, before, player, belt)
  );
}
