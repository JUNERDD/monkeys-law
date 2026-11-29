import { clamp } from '@monkeys-law/shared';
import type {
  EnemyArchetypeId,
  FighterId,
  GamePhase,
  MapId,
  PackedArena,
  PackedPlayer,
} from '@monkeys-law/shared';
import type { ArenaCamera } from './arenaCamera.js';
import type { ArenaSensoryState } from './arenaSensoryState.js';
import { DeathEchoPool } from './deathEchoPool.js';
import type { GroundDecalPool } from './groundDecalPool.js';
import {
  RecentKoBurstTracker,
  findNearestTrackedCombatant,
  isNearBlastZoneEdge,
  resolveNearestBlastEdge,
  triggerBossCataclysmEffect,
  triggerMinionRagdollEffect,
  triggerPvpKoCannonEffect,
  triggerShatterDeathEffect,
  triggerStarKoTwinkleEffect,
  type IncomingKoBurstEvent,
  type KoActorParams,
  type KoEffectTargets,
  type TrackedCombatant,
} from './koEffectsActions.js';
import type { ParticleSystem } from './particleSystem.js';
import { watchLavaCrossing } from './lavaKoDraw.js';
import type { WorldBounds } from './types.js';

export type { IncomingKoBurstEvent, KoDeathStyle } from './koEffectsActions.js';

/**
 * Coordinates client-side explosive KO & death sequences with zero per-frame allocations:
 * tracks active combatants across frames to catch `ALIVE -> ELIMINATED` transitions,
 * PvE enemy/boss lethal splices during `ROUND_ACTIVE`, and explicit `ko_burst` events
 * (with a spatial `(x, y)` cooldown window preventing duplicate fallback triggers).
 */
export class KoEffectsDirector {
  readonly echoes = new DeathEchoPool();

  private readonly tracked = new Map<string, TrackedCombatant>();
  private readonly trackedFreeList: TrackedCombatant[] = [];
  private readonly burstTracker = new RecentKoBurstTracker();
  private frameSeq = 0;
  private lastPhase: GamePhase | null = null;
  private lastMapId: MapId | null = null;
  private lastRound: number | null = null;

  handleKoBurstEvent(
    ev: IncomingKoBurstEvent,
    arena: PackedArena | null,
    particles: ParticleSystem,
    decals: GroundDecalPool,
    sensory: ArenaSensoryState,
    camera: ArenaCamera,
  ): void {
    const actorKey = ev.actorId ?? ev.playerId ?? null;
    const beltPlane = arena?.beltPlane;
    const prior =
      (actorKey ? this.tracked.get(actorKey) : undefined) ??
      (beltPlane || arena?.lavaY != null
        ? findNearestTrackedCombatant(this.tracked, ev)
        : undefined);
    const actor: KoActorParams = {
      x: Number.isFinite(ev.x) ? ev.x : (prior?.x ?? 0),
      y: Number.isFinite(ev.y) ? ev.y : (prior?.y ?? 0),
      vx: Number.isFinite(ev.vx) ? ev.vx! : (prior?.vx ?? 0),
      vy: Number.isFinite(ev.vy) ? ev.vy! : (prior?.vy ?? -180),
      radius: Number.isFinite(ev.radius) ? ev.radius! : (prior?.radius ?? 22),
      fighterId: (ev.fighterId ?? prior?.fighterId ?? 'bramble') as FighterId,
      enemyKind: (ev.enemyKind ?? prior?.enemyKind ?? null) as EnemyArchetypeId | null,
      color: ev.color ?? prior?.color ?? '#FF595E',
      facing: ev.facing ?? prior?.facing ?? 1,
    };
    this.burstTracker.record(actor.x, actor.y, actorKey ?? prior?.id ?? null);
    const role = ev.role ?? prior?.role;
    const targets: KoEffectTargets = { echoes: this.echoes, particles, decals, sensory, camera };

    if (ev.deathStyle === 'boss_cataclysm' || role === 'boss' || role === 'miniboss') {
      triggerBossCataclysmEffect(actor, targets);
      return;
    }
    if (ev.koType === 'star') {
      triggerStarKoTwinkleEffect(actor, targets);
      return;
    }
    if (
      ev.deathStyle === 'blast_cannon' ||
      ev.koType === 'ringout' ||
      ev.koType === 'blast' ||
      ev.koType === 'lava' ||
      ev.koType === 'side' ||
      ev.koType === 'bottom'
    ) {
      triggerPvpKoCannonEffect(
        actor,
        ev.koType === 'lava' ||
          (ev.koType == null &&
            arena != null &&
            arena.lavaY != null &&
            resolveNearestBlastEdge(actor.x, actor.y, arena.blastZone) === 'bottom'),
        arena?.blastZone ?? null,
        targets,
        arena?.lavaY,
        prior?.lavaContactX,
        ev.fighterId !== undefined || prior !== undefined,
      );
      return;
    }
    if (ev.deathStyle === 'shatter') {
      triggerShatterDeathEffect(actor, arena, targets);
      return;
    }
    if (beltPlane) {
      const laneGroundY = prior
        ? beltPlane.groundY + prior.z
        : clamp(
            actor.y + actor.radius,
            beltPlane.groundY + beltPlane.minZ,
            beltPlane.groundY + beltPlane.maxZ,
          );
      this.echoes.setNextGroundY(laneGroundY);
    }
    triggerMinionRagdollEffect(actor, arena, targets);
  }

  observeAndStep(
    phase: GamePhase,
    round: number,
    arena: PackedArena,
    players: readonly PackedPlayer[],
    dtSec: number,
    isAttractMode: boolean,
    particles: ParticleSystem,
    decals: GroundDecalPool,
    sensory: ArenaSensoryState,
    camera: ArenaCamera,
  ): void {
    if (
      isAttractMode ||
      (this.lastMapId !== null && this.lastMapId !== arena.mapId) ||
      (this.lastRound !== null && this.lastRound !== round)
    ) {
      this.releaseAllTracked();
      this.burstTracker.clear();
    } else if (dtSec > 0) {
      this.burstTracker.step(dtSec);
    }

    const sameActiveRound =
      !isAttractMode &&
      this.lastPhase === 'ROUND_ACTIVE' &&
      phase === 'ROUND_ACTIVE' &&
      this.lastMapId === arena.mapId &&
      this.lastRound === round;
    const targets: KoEffectTargets = { echoes: this.echoes, particles, decals, sensory, camera };

    this.frameSeq += 1;
    const seq = this.frameSeq;

    if (!isAttractMode) {
      const hasBelt = arena.beltPlane !== undefined;
      for (let i = 0; i < players.length; i++) {
        const p = players[i]!;
        const prev = this.tracked.get(p.id);
        const curRenderY = p.y + (hasBelt ? (p.z ?? 0) : 0);
        if (
          prev &&
          prev.lifecycle !== 'ELIMINATED' &&
          p.lifecycle === 'ELIMINATED' &&
          !this.burstTracker.consumeNear(p.id, prev.x, prev.y, p.x, curRenderY)
        ) {
          this.onActorEliminated(p, prev, arena, targets);
        }
        if (
          sameActiveRound &&
          prev?.lifecycle === 'ALIVE' &&
          p.lifecycle === 'FALLING' &&
          p.koType === 'star'
        ) {
          triggerStarKoTwinkleEffect({ ...prev, x: p.x, y: curRenderY }, targets, true);
        }
        if (prev) {
          watchLavaCrossing(prev, p, arena.lavaY, sameActiveRound, particles);
          this.copyToTracked(prev, p, seq, hasBelt);
        } else {
          const slot: TrackedCombatant = this.trackedFreeList.pop() ?? {
            id: p.id,
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vy: 0,
            radius: 22,
            fighterId: p.fighterId,
            enemyKind: null,
            role: p.role,
            team: p.team,
            color: p.color,
            facing: p.facing,
            lifecycle: p.lifecycle,
            koType: p.koType,
            downedReviveProgress: p.downedReviveProgress,
            seenSeq: seq,
          };
          slot.lavaContactX = undefined;
          slot.lavaDepth = arena.lavaY == null ? undefined : p.y + p.radius - arena.lavaY;
          this.copyToTracked(slot, p, seq, hasBelt);
          this.tracked.set(p.id, slot);
        }
      }

      for (const [id, prev] of this.tracked.entries()) {
        if (prev.seenSeq === seq) continue;
        if (
          sameActiveRound &&
          prev.lifecycle === 'ALIVE' &&
          (prev.team === 'enemies' || prev.team === 'neutral') &&
          !this.burstTracker.consumeNear(id, prev.x, prev.y)
        ) {
          this.onPveActorVanished(prev, arena, targets);
        }
        this.tracked.delete(id);
        this.trackedFreeList.push(prev);
      }
    }

    this.lastPhase = phase;
    this.lastMapId = arena.mapId;
    this.lastRound = round;

    this.echoes.step(dtSec, arena, particles, decals, (bx, by, isFinale) => {
      if (isFinale) {
        sensory.triggerScreenFlash('#FFFDF5', 50, 'all', 0.55, bx, by);
        sensory.triggerTraumaShake(0.95, 320, 0, 1);
        camera.triggerImpulse(0.08, 0, -10);
      } else {
        sensory.triggerTraumaShake(0.38, 120, bx - camera.camWorldX, by - camera.camWorldY);
      }
    });
  }

  draw(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    viewport?: WorldBounds,
    visible?: WorldBounds,
  ): void {
    this.echoes.draw(ctx, nowMs, viewport, visible);
  }

  clear(): void {
    this.echoes.clear();
    this.releaseAllTracked();
    this.burstTracker.clear();
    this.lastPhase = null;
    this.lastMapId = null;
    this.lastRound = null;
  }

  private onActorEliminated(
    p: PackedPlayer,
    prev: TrackedCombatant,
    arena: PackedArena,
    targets: KoEffectTargets,
  ): void {
    if (p.downedReviveProgress !== undefined) {
      const py = p.y + (arena.beltPlane ? (p.z ?? 0) : 0);
      targets.particles.spawnKo('shockwave', p.x, py, 8, '#FACC15', undefined, 2);
      targets.particles.spawnKo('star_burst', p.x, py, 6, p.color, undefined, 8);
      targets.decals.spawnOnSurface(arena, p.x, py + p.radius, p.radius * 1.1, 'crack');
      targets.sensory.triggerLocalHitstop(45);
      targets.sensory.triggerTraumaShake(0.42, 160, 0, 1);
      return;
    }
    const koType = p.koType ?? prev.koType;
    if (p.role === 'boss' || p.role === 'miniboss') {
      triggerBossCataclysmEffect(prev, targets);
    } else if (p.team === 'enemies' || p.team === 'neutral') {
      this.onPveActorVanished(prev, arena, targets);
    } else if (koType === 'star') {
      if (prev.lifecycle !== 'FALLING') triggerStarKoTwinkleEffect(prev, targets);
    } else {
      triggerPvpKoCannonEffect(
        prev,
        koType === 'lava',
        arena.blastZone,
        targets,
        arena.lavaY,
        prev.lavaContactX,
      );
    }
  }

  private onPveActorVanished(
    prev: TrackedCombatant,
    arena: PackedArena,
    targets: KoEffectTargets,
  ): void {
    if (prev.role === 'boss' || prev.role === 'miniboss') {
      triggerBossCataclysmEffect(prev, targets);
      return;
    }
    if (isNearBlastZoneEdge(prev.x, prev.y, arena.blastZone, 140)) {
      triggerPvpKoCannonEffect(prev, false, arena.blastZone, targets);
    }
    if (arena.beltPlane) {
      this.echoes.setNextGroundY(arena.beltPlane.groundY + prev.z);
    }
    triggerMinionRagdollEffect(prev, arena, targets);
  }

  private copyToTracked(
    dst: TrackedCombatant,
    src: PackedPlayer,
    seq: number,
    hasBelt: boolean,
  ): void {
    const z = hasBelt && typeof src.z === 'number' && Number.isFinite(src.z) ? src.z : 0;
    dst.id = src.id;
    dst.x = src.x;
    dst.y = src.y + z;
    dst.z = z;
    dst.vx = src.vx;
    dst.vy = src.vy;
    dst.radius = src.radius;
    dst.fighterId = src.fighterId;
    dst.enemyKind = src.enemyKind ?? null;
    dst.role = src.role;
    dst.team = src.team;
    dst.color = src.color;
    dst.facing = src.facing;
    dst.lifecycle = src.lifecycle;
    dst.koType = src.koType;
    dst.downedReviveProgress = src.downedReviveProgress;
    dst.seenSeq = seq;
  }

  private releaseAllTracked(): void {
    for (const rec of this.tracked.values()) this.trackedFreeList.push(rec);
    this.tracked.clear();
  }
}
