import { SKETCH_CHALK_INITIAL, isPveMatchMode, isSketchBrawlMode } from '@monkeys-law/shared';
import type {
  GamePhase,
  MapId,
  MatchMode,
  PackedPlatform,
  PackedPlayer,
  ServerSnapshot,
} from '@monkeys-law/shared';

function isSketchPlatform(plat: PackedPlatform): boolean {
  return plat.id.startsWith('skp_') || Boolean(plat.styleTag?.startsWith('ink_'));
}

export function hasPlayerArmorHudChanged(prev: PackedPlayer, next: PackedPlayer): boolean {
  return (
    Math.round(prev.armorHp ?? -1) !== Math.round(next.armorHp ?? -1) ||
    Math.round(prev.maxArmorHp ?? -1) !== Math.round(next.maxArmorHp ?? -1) ||
    (prev.armorBroken ?? false) !== (next.armorBroken ?? false)
  );
}

/**
 * Reconciles mode-scoped `chalk`, `heldSketchId`, and PvP armor fields on HUD players when
 * transitioning between modes, preserving exact array and element references when unchanged.
 */
export function reconcileSketchHudPlayers(
  players: PackedPlayer[],
  matchMode: MatchMode,
): PackedPlayer[] {
  const isSketchMode = isSketchBrawlMode(matchMode);
  const isPve = isPveMatchMode(matchMode);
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

    if (
      isPve &&
      (updated.armorHp !== undefined ||
        updated.maxArmorHp !== undefined ||
        updated.armorBroken !== undefined)
    ) {
      const { armorHp: _a, maxArmorHp: _ma, armorBroken: _ab, ...rest } = updated;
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
 * Reconciles `arena.mapId`, removes stranded sketch platforms when leaving Sketch Brawl, and
 * clears stale collapse zone state on map/mode/phase transitions, preserving object identity
 * when unchanged.
 */
export function reconcileSketchHudArena(
  arena: ServerSnapshot['arena'],
  nextMapId: MapId,
  matchMode: MatchMode,
  phase?: GamePhase,
): ServerSnapshot['arena'] {
  const mapChanged = arena.mapId !== nextMapId;
  const shouldStripSketchPlats =
    !isSketchBrawlMode(matchMode) && arena.platforms.some(isSketchPlatform);
  const shouldClearCollapse =
    (mapChanged ||
      isPveMatchMode(matchMode) ||
      (phase !== undefined && phase !== 'ROUND_ACTIVE')) &&
    (arena.collapseBounds !== undefined ||
      arena.collapseProgress !== undefined ||
      arena.shrinkWarning);

  if (!mapChanged && !shouldStripSketchPlats && !shouldClearCollapse) {
    return arena;
  }
  const { collapseBounds: _cb, collapseProgress: _cp, ...baseArena } = arena;
  return {
    ...(shouldClearCollapse ? baseArena : arena),
    ...(shouldClearCollapse ? { shrinkWarning: false } : {}),
    ...(mapChanged ? { mapId: nextMapId } : {}),
    ...(shouldStripSketchPlats
      ? { platforms: arena.platforms.filter((plat) => !isSketchPlatform(plat)) }
      : {}),
  };
}
