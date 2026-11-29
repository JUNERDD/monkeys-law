import { isThunderColumnTag, type ServerSnapshot, type SfxSensoryEvent } from '@monkeys-law/shared';

type PositionedSound = SfxSensoryEvent & { x: number; y: number };

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= 0.2; // Packed entity coordinates are rounded to tenths.
}

function legacyColumn(
  snap: ServerSnapshot,
  x: number,
  y: number,
  color: string | undefined,
  surfaceContact: boolean,
  next?: ServerSnapshot,
): boolean | undefined {
  let found = false;
  for (const ent of snap.entities) {
    if (
      ent.kind !== 'lightning_strike' ||
      ent.ownerModId !== '__engine__' ||
      ent.shape !== 'column' ||
      !(ent.phase === 'active' || (next && ent.phase === 'telegraph')) ||
      !near(ent.x, x) ||
      (color !== undefined && ent.color !== color)
    )
      continue;
    if (next?.entities.some((current) => current.id === ent.id)) continue;
    const z = snap.arena.beltPlane ? (ent.z ?? 0) : 0;
    if (surfaceContact) {
      if (ent.h === undefined || Math.abs(y - (ent.y + z)) > ent.h * 0.5 + 0.2) continue;
    } else if (!near(ent.y + z + 180, y)) continue;
    // Older servers also emitted this group for non-electrical boss mechanisms.
    // If the sources coincide exactly, the old packet cannot attribute the sound.
    if (!isThunderColumnTag(ent.tag)) return false;
    found = true;
  }
  return found || undefined;
}

export function isThunderDischarge(
  ev: SfxSensoryEvent,
  index: number,
  snap: ServerSnapshot,
  previous: ServerSnapshot | undefined,
): ev is PositionedSound {
  if ((ev.id !== 'boom' && ev.id !== 'zap') || ev.x === undefined || ev.y === undefined)
    return false;
  // The engine emits these three entries together on activation. Match their order so a
  // nearby arc, warning or explosion in the same snapshot keeps its own sound.
  const flash = snap.events[index + 1];
  const wave = snap.events[index + 2];
  if (
    flash?.k !== 'fx' ||
    flash.preset !== 'lightning' ||
    flash.count !== 6 ||
    wave?.k !== 'fx' ||
    wave.preset !== 'shockwave' ||
    wave.count !== 1 ||
    !near(ev.x, flash.x) ||
    !near(ev.x, wave.x)
  )
    return false;
  const surfaceContact = near(ev.y, flash.y) && near(ev.y, wave.y);
  if (!surfaceContact && !(near(ev.y + 20, flash.y) && near(ev.y + 40, wave.y))) return false;
  // The explicit boom in the existing wire vocabulary survives both codecs and can be
  // recognized on the first packet, even after the short-lived column has expired.
  if (ev.id === 'boom') return true;
  const current = legacyColumn(snap, ev.x, ev.y, flash.color, surfaceContact);
  if (current === false) return false;
  const expired = previous && legacyColumn(previous, ev.x, ev.y, flash.color, surfaceContact, snap);
  return expired !== false && (current === true || expired === true);
}
