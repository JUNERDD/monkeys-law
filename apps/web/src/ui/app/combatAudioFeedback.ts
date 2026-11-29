import {
  DOWN_SPECIAL_DEPLOYMENTS,
  SMASH_CHARGE_COMMIT_TICKS,
  clamp,
  getFighterDef,
  resolveWorldClampBounds,
} from '@monkeys-law/shared';
import type {
  FighterDownSpecialKind,
  PackedPlayer,
  ServerSnapshot,
  SfxId,
  SfxSensoryEvent,
} from '@monkeys-law/shared';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import { hasPlayerDiscontinuity } from '../../render/interpolator/types.js';
import { enteredTelegraph } from './combatDangerAudio.js';
import { getCombatPresentationPhase } from './phaseFlags.js';

type FxPlayer = Pick<SfxEngine, 'play'>;

const HIT_SOUNDS = new Set<SfxId>(['hit_light', 'hit_heavy', 'hit_smash', 'meteor_spike']);
const ACTION_SOUNDS = new Set<SfxId>([
  'whoosh',
  'dash_whoosh',
  'zap',
  'pop',
  'knockback_heavy',
  'jump_whoosh',
  'double_jump',
  'skill_cast',
  'katana_slash',
  'frost_cast',
  'magic_cast',
  'chalk_peel',
  'chalk_draw',
  'parry_clang',
  'shield_break',
  'ultimate_burst',
  'ultimate_ready',
]);

export function playRoundCountdown(
  sfx: FxPlayer,
  snap: ServerSnapshot,
  previousSecond: number | null,
): number | null {
  if (getCombatPresentationPhase(snap.phase, snap.pveState) === 'ROUND_INTRO') {
    const second = Math.ceil(snap.phaseTimeLeftSec);
    if (second === previousSecond) return second;
    if (second >= 1 && second <= 3) sfx.play('countdown_tick');
    else if (second <= 0) sfx.play('countdown_go');
    return second;
  }
  if (
    previousSecond !== null &&
    previousSecond > 0 &&
    snap.phase === 'ROUND_ACTIVE' &&
    (snap.pveState?.waveIndex ?? 1) <= 1
  ) {
    sfx.play('countdown_go');
  }
  return null;
}

export function precedingCombatSnapshot(
  previous: ServerSnapshot | undefined,
  next: ServerSnapshot,
): ServerSnapshot | undefined {
  if (
    previous &&
    previous.phase === next.phase &&
    (previous.round === next.round ||
      (previous.pveState &&
        next.pveState?.missionId === previous.pveState.missionId &&
        next.pveState.waveIndex === previous.pveState.waveIndex + 1)) &&
    previous.arena.mapId === next.arena.mapId &&
    next.tick > previous.tick &&
    next.tick - previous.tick <= 6 &&
    (next.phase === 'ROUND_ACTIVE' || next.phase === 'LOBBY_WARMUP')
  ) {
    return previous;
  }
  return undefined;
}

function committedCharge(player: PackedPlayer): boolean {
  return player.actionState === 'smash_charge' && player.actionTick >= SMASH_CHARGE_COMMIT_TICKS;
}

export function playLocalCombatTransitions(
  sfx: FxPlayer,
  previous: ServerSnapshot,
  next: ServerSnapshot,
  before: PackedPlayer,
  player: PackedPlayer,
): SfxSensoryEvent | undefined {
  if (player.lifecycle !== 'ALIVE' || hasPlayerDiscontinuity(before, player)) return undefined;
  if (next.phase === 'ROUND_ACTIVE' && enteredTelegraph(previous, next, before, player)) {
    sfx.play('danger_warning');
  }
  if (committedCharge(player) && !committedCharge(before)) {
    sfx.play('smash_charge', { focus: 'self' });
  }
  if (
    player.grounded &&
    !before.grounded &&
    before.vy >= 80 &&
    before.actionState !== 'respawn' &&
    player.actionState !== 'respawn'
  ) {
    sfx.play('land', { focus: 'self', vol: Math.min(1, 0.6 + before.vy / 1700) });
  }
  if (
    (player.actionState === 'side_smash' || player.actionState === 'up_smash') &&
    before.actionState !== player.actionState &&
    player.actionTick < next.tick - previous.tick
  ) {
    const echo = next.events.find(
      (ev): ev is SfxSensoryEvent =>
        ev.k === 'sfx' &&
        ev.id === 'whoosh' &&
        ev.pitch !== undefined &&
        ev.pitch >= 0.8 &&
        ev.pitch <= 1.05 &&
        ev.x !== undefined &&
        ev.y !== undefined &&
        (atCue(before, ev.x, ev.y) || atCue(player, ev.x, ev.y)),
    );
    sfx.play('smash_release', {
      focus: 'self',
      pitch: echo?.pitch ?? 0.8 + 0.25 * before.chargeRatio,
    });
    return echo;
  }
  return undefined;
}

function atCue(player: PackedPlayer, x: number, y: number): boolean {
  // Earlier emitters report stage Y, belt-scroll impacts include depth. Both are quantized in transit.
  return (
    Math.abs(player.x - x) <= 0.2 &&
    (Math.abs(player.y - y) <= 0.2 || Math.abs(player.y + (player.z ?? 0) - y) <= 0.2)
  );
}

function tookHit(before: PackedPlayer, player: PackedPlayer): boolean {
  return (
    player.damagePct > before.damagePct ||
    (player.hp ?? 0) < (before.hp ?? 0) ||
    player.hitstunTicks > before.hitstunTicks ||
    player.stocks < before.stocks
  );
}

function canEmitAction(id: SfxId, player: PackedPlayer, tickSpan: number): boolean {
  const action = player.actionState;
  if (id === 'ultimate_ready') return (player.ultimateCharge ?? 0) >= 100;
  if (id === 'dash_whoosh' && player.dashing) return true;
  if (id === 'shield_break') return action === 'dizzy';
  if (player.actionTick > tickSpan) return false;
  if (id === 'jump_whoosh' || id === 'double_jump')
    return action === 'jump' || action === 'up_special';
  if (action === 'parry') return id === 'parry_clang';
  if (
    action === 'special' ||
    action === 'up_special' ||
    action === 'down_special' ||
    action === 'ultimate' ||
    action === 'item_use'
  )
    return true;
  return (
    id === 'whoosh' &&
    (action.startsWith('jab_') ||
      action.endsWith('_tilt') ||
      action.endsWith('_air') ||
      action === 'side_smash' ||
      action === 'up_smash')
  );
}

type Deployment = (typeof DOWN_SPECIAL_DEPLOYMENTS)[keyof typeof DOWN_SPECIAL_DEPLOYMENTS];
const DEPLOYMENTS = Object.values(DOWN_SPECIAL_DEPLOYMENTS);
const BY_SKILL: Partial<Record<FighterDownSpecialKind, Deployment>> = DOWN_SPECIAL_DEPLOYMENTS;

function deployedBy(
  ev: SfxSensoryEvent,
  spec: Deployment,
  previous: ServerSnapshot,
  next: ServerSnapshot,
): PackedPlayer | undefined {
  const { x, y } = ev;
  if (x === undefined || y === undefined) return undefined;
  const drop = next.entities.find(
    (ent) =>
      ent.tag === spec.tag &&
      Math.abs(ent.x - x) <= 0.2 &&
      Math.abs(ent.y + (ent.z ?? 0) - y) <= 0.2 &&
      !previous.entities.some((old) => old.id === ent.id),
  );
  if (!drop) return undefined;
  // Two devices can be placed at exactly the same clamped point in one tick.
  if (
    next.events.some(
      (other) =>
        other !== ev &&
        other.k === 'sfx' &&
        other.id === ev.id &&
        other.pitch === ev.pitch &&
        other.x === x &&
        other.y === y,
    )
  )
    return undefined;
  const bounds = resolveWorldClampBounds(next.arena);
  let caster: PackedPlayer | undefined;
  for (const p of next.players) {
    if (
      p.actionState !== 'down_special' ||
      p.actionTick >= next.tick - previous.tick ||
      BY_SKILL[getFighterDef(p.fighterId).downSpecialKind] !== spec
    )
      continue;
    const before = previous.players.find((old) => old.id === p.id);
    if (!before || (before.actionState === p.actionState && before.actionTick <= p.actionTick))
      continue;
    const dx = p.facing * spec.offsetX;
    if (
      Math.abs(clamp(before.x + dx, bounds.left, bounds.right) - x) > 0.2 &&
      Math.abs(clamp(p.x + dx, bounds.left, bounds.right) - x) > 0.2
    )
      continue;
    if (caster) return undefined;
    caster = p;
  }
  return caster;
}

function cueActor(
  ev: SfxSensoryEvent,
  previous: ServerSnapshot,
  next: ServerSnapshot,
  impact: boolean,
): PackedPlayer | undefined {
  if (ev.x === undefined || ev.y === undefined) return undefined;
  if (ev.vol === undefined && (ev.id === 'zap' || ev.id === 'parry_clang')) {
    const deployment = DEPLOYMENTS.find((spec) => spec.sound === ev.id && spec.pitch === ev.pitch);
    if (deployment) return deployedBy(ev, deployment, previous, next);
  }
  let found: PackedPlayer | undefined;
  for (let i = 0; i < next.players.length; i++) {
    const player = next.players[i]!;
    const slot = previous.players[i];
    const before = slot?.id === player.id ? slot : previous.players.find((p) => p.id === player.id);
    if (!before || (!atCue(player, ev.x, ev.y) && !atCue(before, ev.x, ev.y))) continue;
    if (
      impact ? !tookHit(before, player) : !canEmitAction(ev.id, player, next.tick - previous.tick)
    )
      continue;
    if (found) return undefined;
    found = player;
  }
  return found;
}

export function singleImpactIn(events: ServerSnapshot['events']): boolean {
  let impacts = 0;
  for (const ev of events) {
    if (ev.k === 'sfx' && (HIT_SOUNDS.has(ev.id) || ev.id === 'ultimate_burst') && ++impacts > 1)
      return false;
  }
  return impacts === 1;
}

export function playCombatEvent(
  sfx: FxPlayer,
  ev: SfxSensoryEvent,
  previous: ServerSnapshot | undefined,
  next: ServerSnapshot,
  player: PackedPlayer | null,
  before: PackedPlayer | null,
  singleImpact: boolean,
): void {
  let id: SfxId | 'smash_release' = ev.id;
  let focus: 'self' | 'other' | undefined;
  const impact = HIT_SOUNDS.has(id) || id === 'combo_hit';
  if (previous && player && before?.id === player.id && (impact || ACTION_SOUNDS.has(id))) {
    const actor = cueActor(ev, previous, next, impact);
    if (actor) {
      if (actor.id === player.id) {
        focus = 'self';
      } else if (impact && (player.comboCount ?? 0) > (before.comboCount ?? 0)) {
        // Multiple simultaneous impacts have no attacker ID on the wire.
        if (singleImpact) focus = 'self';
      } else {
        focus = 'other';
      }
      if (
        id === 'whoosh' &&
        actor.id !== player.id &&
        (actor.actionState === 'side_smash' || actor.actionState === 'up_smash') &&
        ev.pitch !== undefined &&
        ev.pitch <= 1.05
      )
        id = 'smash_release';
    }
  }
  sfx.play(id, {
    ...(focus !== undefined ? { focus } : {}),
    ...(ev.vol !== undefined ? { vol: ev.vol } : {}),
    ...(ev.pitch !== undefined ? { pitch: ev.pitch } : {}),
    ...(ev.x !== undefined ? { x: ev.x } : {}),
    ...(ev.y !== undefined ? { y: ev.y } : {}),
  });
}
