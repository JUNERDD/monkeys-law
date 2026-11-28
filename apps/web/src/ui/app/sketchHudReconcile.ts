import { SKETCH_CHALK_INITIAL, isSketchBrawlMode } from '@monkeys-law/shared';
import type {
  MapId,
  MatchMode,
  PackedPlatform,
  PackedPlayer,
  ServerSnapshot,
} from '@monkeys-law/shared';

function isSketchPlatform(plat: PackedPlatform): boolean {
  return plat.id.startsWith('skp_') || Boolean(plat.styleTag?.startsWith('ink_'));
}

/**
 * Reconciles `chalk` and `heldSketchId` fields on HUD players when transitioning into or out of
 * Sketch Brawl, preserving exact array and element references when no change is required.
 */
export function reconcileSketchHudPlayers(
  players: PackedPlayer[],
  matchMode: MatchMode,
): PackedPlayer[] {
  const isSketchMode = isSketchBrawlMode(matchMode);
  let mutated = false;
  let next: PackedPlayer[] | null = null;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    let updated: PackedPlayer = p;
    if (isSketchMode) {
      if (
        p.team !== 'enemies' &&
        p.team !== 'neutral' &&
        p.lifecycle === 'ALIVE' &&
        p.chalk === undefined
      ) {
        updated = { ...p, chalk: SKETCH_CHALK_INITIAL };
      }
    } else if (p.chalk !== undefined || p.heldSketchId !== undefined) {
      const { chalk: _chalk, heldSketchId: _sketchId, ...rest } = p;
      updated = rest;
    }

    if (updated !== p) {
      if (!mutated) {
        mutated = true;
        next = players.slice(0, i);
      }
      next!.push(updated);
    } else if (mutated) {
      next!.push(p);
    }
  }

  return mutated && next ? next : players;
}

/**
 * Reconciles `arena.mapId` and removes stranded sketch platforms (`skp_*` / `ink_*`) when
 * leaving Sketch Brawl, preserving the exact `arena` reference when unchanged.
 */
export function reconcileSketchHudArena(
  arena: ServerSnapshot['arena'],
  nextMapId: MapId,
  matchMode: MatchMode,
): ServerSnapshot['arena'] {
  const mapChanged = arena.mapId !== nextMapId;
  const shouldStripSketchPlats =
    !isSketchBrawlMode(matchMode) && arena.platforms.some(isSketchPlatform);

  if (!mapChanged && !shouldStripSketchPlats) {
    return arena;
  }
  return {
    ...arena,
    ...(mapChanged ? { mapId: nextMapId } : {}),
    ...(shouldStripSketchPlats
      ? { platforms: arena.platforms.filter((plat) => !isSketchPlatform(plat)) }
      : {}),
  };
}
