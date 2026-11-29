import { clamp } from '@monkeys-law/shared';
import type {
  BlastZone,
  EnemyArchetypeId,
  FighterId,
  KoType,
  PackedArena,
  PackedPlayer,
} from '@monkeys-law/shared';
import { CEL_DUST_TAN } from '../mascot/celArtStyle.js';
import type { ArenaCamera } from './arenaCamera.js';
import type { ArenaSensoryState } from './arenaSensoryState.js';
import type { DeathEchoPool } from './deathEchoPool.js';
import type { GroundDecalPool } from './groundDecalPool.js';
import { computeBlastZoneInwardNormal } from './particlePresetsKo.js';
import {
  koWakeAngle,
  koWakeViewEntry,
  rememberDepartingFighter,
  rememberKoExit,
} from './koTrajectory.js';
import { spawnLavaDisturbance } from './lavaKoDraw.js';
import type { ParticleSystem } from './particleSystem.js';
import type { ScreenFlashEdge } from './types.js';

export type KoDeathStyle = 'ragdoll_soul' | 'shatter' | 'boss_cataclysm' | 'blast_cannon';

export interface IncomingKoBurstEvent {
  readonly x: number;
  readonly y: number;
  readonly vx?: number;
  readonly vy?: number;
  readonly color?: string;
  readonly role?: PackedPlayer['role'];
  readonly deathStyle?: KoDeathStyle;
  readonly koType?: KoType | 'hp' | 'ringout' | 'blast';
  readonly fighterId?: FighterId;
  readonly enemyKind?: EnemyArchetypeId;
  readonly radius?: number;
  readonly facing?: 1 | -1;
  readonly actorId?: string;
  readonly playerId?: string;
}

export interface KoEffectTargets {
  readonly echoes: DeathEchoPool;
  readonly particles: ParticleSystem;
  readonly decals: GroundDecalPool;
  readonly sensory: ArenaSensoryState;
  readonly camera: ArenaCamera;
}

export interface KoActorParams {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly fighterId: FighterId;
  readonly enemyKind: EnemyArchetypeId | null;
  readonly color: string;
  readonly facing: 1 | -1;
}

export interface TrackedCombatant {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  fighterId: FighterId;
  enemyKind: EnemyArchetypeId | null;
  color: string;
  facing: 1 | -1;
  role: PackedPlayer['role'];
  team: PackedPlayer['team'];
  lifecycle: PackedPlayer['lifecycle'];
  koType: KoType | null | undefined;
  downedReviveProgress: number | undefined;
  lavaDepth?: number;
  lavaContactX?: number;
  seenSeq: number;
}

const KO_TRACKED_MATCH_RADIUS_SQ = 110 * 110;

export function findNearestTrackedCombatant(
  tracked: ReadonlyMap<string, TrackedCombatant>,
  ev: IncomingKoBurstEvent,
): TrackedCombatant | undefined {
  if (!Number.isFinite(ev.x) || !Number.isFinite(ev.y)) return undefined;
  let best: TrackedCombatant | undefined;
  let bestDistSq = KO_TRACKED_MATCH_RADIUS_SQ;
  for (const cand of tracked.values()) {
    if (ev.enemyKind && cand.enemyKind !== ev.enemyKind) continue;
    if (ev.fighterId && cand.fighterId !== ev.fighterId) continue;
    if (ev.role && cand.role && cand.role !== ev.role) continue;
    const dx = ev.x - cand.x;
    const dy = ev.y - cand.y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = cand;
    }
  }
  return best;
}

export function resolveNearestBlastEdge(x: number, y: number, bz: BlastZone): ScreenFlashEdge {
  const dLeft = Math.abs(x - bz.left);
  const dRight = Math.abs(bz.right - x);
  const dTop = Math.abs(y - bz.top);
  const dBottom = Math.abs(bz.bottom - y);
  const minD = Math.min(dLeft, dRight, dTop, dBottom);
  if (minD === dLeft) return 'left';
  if (minD === dRight) return 'right';
  if (minD === dTop) return 'top';
  return 'bottom';
}

export function isNearBlastZoneEdge(x: number, y: number, bz: BlastZone, margin = 150): boolean {
  return (
    Math.abs(x - bz.left) <= margin ||
    Math.abs(bz.right - x) <= margin ||
    Math.abs(y - bz.top) <= margin ||
    Math.abs(bz.bottom - y) <= margin
  );
}

export function triggerMinionRagdollEffect(
  actor: KoActorParams,
  arena: PackedArena | null,
  targets: KoEffectTargets,
): void {
  targets.echoes.spawn({
    mode: 'minion_ragdoll',
    ...actor,
  });
  targets.particles.spawnKo('star_burst', actor.x, actor.y, 4, '#FFFFFF', undefined, 5);
  targets.particles.spawnKo('shockwave', actor.x, actor.y, 1, '#FFFFFF', undefined, 1);
  targets.particles.spawn('smoke', actor.x, actor.y + actor.radius * 0.4, 3, CEL_DUST_TAN);
  if (arena) {
    targets.decals.spawnOnSurface(
      arena,
      actor.x,
      actor.y + actor.radius,
      actor.radius * 0.9,
      'crack',
    );
  }
  targets.sensory.triggerLocalHitstop(45);
  targets.sensory.triggerTraumaShake(0.32, 130, actor.vx, actor.vy);
}

export function triggerShatterDeathEffect(
  actor: KoActorParams,
  arena: PackedArena | null,
  targets: KoEffectTargets,
): void {
  targets.particles.spawnKo('armor_shatter', actor.x, actor.y, 8, actor.color, undefined, 10);
  targets.particles.spawnKo('enemy_death_burst', actor.x, actor.y, 3, CEL_DUST_TAN, undefined, 4);
  targets.particles.spawnKo('shockwave', actor.x, actor.y, 2, '#FFFFFF', undefined, 2);
  if (arena) {
    targets.decals.spawnOnSurface(
      arena,
      actor.x,
      actor.y + actor.radius,
      actor.radius * 1.1,
      'scorch',
    );
  }
  targets.sensory.triggerLocalHitstop(45);
  targets.sensory.triggerTraumaShake(0.36, 150, actor.vx, actor.vy);
}

export function triggerBossCataclysmEffect(actor: KoActorParams, targets: KoEffectTargets): void {
  targets.echoes.spawn({
    mode: 'boss_cataclysm',
    ...actor,
    vx: 0,
    vy: 0,
  });
  targets.particles.spawnKo('shockwave', actor.x, actor.y, 2, '#FFE14D', undefined, 2);
  targets.particles.spawnKo('boss_explosion_chain', actor.x, actor.y, 4, actor.color, undefined, 6);
  targets.sensory.triggerLocalHitstop(110);
  targets.sensory.triggerScreenFlash('#FCA5A5', 55, 'all', 0.48, actor.x, actor.y);
  targets.sensory.triggerTraumaShake(0.95, 340, 0, -1);
  targets.camera.triggerImpulse(0.09, 0, -8);
}

export function triggerStarKoTwinkleEffect(
  actor: KoActorParams,
  targets: KoEffectTargets,
  fallingActorVisible = false,
): void {
  const angle = koWakeAngle(Math.PI / 2, actor.vx, actor.vy);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const view = targets.camera.getWorldViewportBounds(0);
  const entry = koWakeViewEntry(actor.x, actor.y, dx, dy, view);
  const x = actor.x + dx * entry;
  const y = actor.y + dy * entry;
  const echo = targets.echoes.spawn({ ...actor, mode: 'star_twinkle' });
  echo.followsFallingActor = fallingActorVisible;
  rememberDepartingFighter(echo, angle, targets.camera, view);
  targets.sensory.triggerScreenFlash('#FEF9C3', 38, 'top', 0.35, x, y);
}

export function triggerPvpKoCannonEffect(
  actor: KoActorParams,
  isLava: boolean,
  bz: BlastZone | null,
  targets: KoEffectTargets,
  lavaY?: number | null,
  lavaContactX?: number,
  hasIdentity = true,
): void {
  const cx = bz ? clamp(actor.x, bz.left, bz.right) : actor.x;
  const cy = bz ? clamp(actor.y, bz.top, bz.bottom) : actor.y;
  const inwardNormal = isLava ? -Math.PI * 0.5 : computeBlastZoneInwardNormal(cx, cy, bz);
  const edge: ScreenFlashEdge = isLava
    ? 'bottom'
    : bz
      ? resolveNearestBlastEdge(cx, cy, bz)
      : Math.abs(cx) >= Math.abs(cy)
        ? cx < 0
          ? 'left'
          : 'right'
        : cy < 0
          ? 'top'
          : 'bottom';

  const angle = koWakeAngle(inwardNormal, actor.vx, actor.vy);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const view = targets.camera.getWorldViewportBounds(0);
  const entry = koWakeViewEntry(cx, cy, dx, dy, view);
  const x = cx + dx * entry;
  const y = cy + dy * entry;
  if (isLava && lavaY != null) {
    // Old snapshots may start below the melt. Recover their contact along the last flight line.
    const contactX = lavaContactX ?? cx + (actor.vy > 0 ? ((lavaY - cy) * actor.vx) / actor.vy : 0);
    spawnLavaDisturbance(
      targets.particles,
      contactX,
      lavaY,
      lavaContactX === undefined ? 'entry' : 'steam',
    );
  } else {
    const wake = targets.particles.spawnKo('ko_blast_cannon', cx, cy, 1, actor.color, angle, 1);
    rememberKoExit(wake, x, y, view);
    if (hasIdentity) {
      const echo = targets.echoes.spawn({ ...actor, mode: 'ring_out' });
      rememberDepartingFighter(echo, angle, targets.camera, view);
    }
    targets.particles.spawnKo('sparks', cx, cy, 10, '#F8D597', angle, 10);
    targets.particles.spawnKo('smoke', cx, cy, 2, CEL_DUST_TAN, angle, 5);
  }

  targets.sensory.triggerLocalHitstop(55);
  targets.sensory.triggerScreenFlash(isLava ? '#FB923C' : '#FFFFFF', 42, edge, 0.38, x, y);
  targets.sensory.triggerTraumaShake(0.78, 260, Math.cos(inwardNormal), Math.sin(inwardNormal));
  targets.camera.triggerImpulse(0.045, Math.cos(inwardNormal) * 14, Math.sin(inwardNormal) * 14);
}

interface RecentKoBurstStamp {
  x: number;
  y: number;
  ttlSec: number;
  actorKey: string | null;
}

const MAX_RECENT_BURST_STAMPS = 16;
const KO_BURST_DEDUP_TTL_SEC = 0.35;
const KO_BURST_SPATIAL_RADIUS = 140;

/**
 * Zero-GC spatial `(x, y)` + `actorKey` cooldown window that suppresses duplicate
 * `observeAndStep` KO triggers when an authoritative `ko_burst` already fired nearby.
 */
export class RecentKoBurstTracker {
  private readonly active: RecentKoBurstStamp[] = [];
  private readonly freeList: RecentKoBurstStamp[] = [];

  record(x: number, y: number, actorKey: string | null): void {
    const stamp =
      this.active.length >= MAX_RECENT_BURST_STAMPS
        ? this.active.shift()!
        : (this.freeList.pop() ?? { x: 0, y: 0, ttlSec: 0, actorKey: null });
    stamp.x = x;
    stamp.y = y;
    stamp.ttlSec = KO_BURST_DEDUP_TTL_SEC;
    stamp.actorKey = actorKey;
    this.active.push(stamp);
  }

  step(dtSec: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i]!;
      s.ttlSec -= dtSec;
      if (s.ttlSec <= 0) {
        const lastIdx = this.active.length - 1;
        if (i !== lastIdx) this.active[i] = this.active[lastIdx]!;
        this.active.pop();
        this.freeList.push(s);
      }
    }
  }

  consumeNear(id: string, x1: number, y1: number, x2?: number, y2?: number): boolean {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i]!;
      const byId = s.actorKey !== null && s.actorKey === id;
      const byPos =
        Math.hypot(s.x - x1, s.y - y1) <= KO_BURST_SPATIAL_RADIUS ||
        (x2 !== undefined &&
          y2 !== undefined &&
          Math.hypot(s.x - x2, s.y - y2) <= KO_BURST_SPATIAL_RADIUS);
      if (byId || byPos) {
        const lastIdx = this.active.length - 1;
        if (i !== lastIdx) this.active[i] = this.active[lastIdx]!;
        this.active.pop();
        this.freeList.push(s);
        return true;
      }
    }
    return false;
  }

  clear(): void {
    while (this.active.length > 0) this.freeList.push(this.active.pop()!);
  }
}
