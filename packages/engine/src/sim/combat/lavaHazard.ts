import {
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
} from '@monkeys-law/shared';
import { clearTransientCombatState, type WorldState } from '../world.js';
import {
  LAVA_TOUCH_DAMAGE_PCT,
  getLavaCauldronHalfWidth,
  pushCoalescedShake,
  type TickPhysicsEvents,
} from './combatTypes.js';

export function stepLavaHazard(world: WorldState, events: TickPhysicsEvents): void {
  const lavaY = world.arena.lavaY;
  if (lavaY === null) {
    return;
  }
  const cauldronHalfW = getLavaCauldronHalfWidth(world);
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE' || p.invulnTicks > 0 || p.team === 'neutral') {
      continue;
    }
    // Keep outer off-stage abyss zones open so downward Meteor Spikes KO cleanly past blastZone.bottom
    if (Math.abs(p.x) > cauldronHalfW) {
      continue;
    }
    if (p.y + p.radius >= lavaY) {
      // Lethal downward meteor spikes punch straight through the lava into the molten abyss
      if (p.hitstunTicks > 0 && p.vy > 950 && p.damagePct >= 100) {
        continue;
      }

      p.damagePct = clamp(p.damagePct + LAVA_TOUCH_DAMAGE_PCT, DAMAGE_PCT_MIN, DAMAGE_PCT_MAX);

      // Collect ALL intact non-passthrough overhead decks above the player (no stale 340px cutoff!)
      // and merge contiguous/abutting spans (gap < radius * 2.6) so ejection always steers
      // monotonically toward the nearest genuine open vertical shaft or outer edge (zero ping-pong!).
      const intervals: Array<{ left: number; right: number; maxBottom: number }> = [];
      for (let pi = 0; pi < world.arena.platforms.length; pi++) {
        const plat = world.arena.platforms[pi];
        if (
          !plat ||
          plat.state === 'broken' ||
          plat.passThrough ||
          plat.kind === 'bumper' ||
          plat.kind === 'spring' ||
          plat.kind === 'breakable_wall' ||
          plat.y < -40
        ) {
          continue;
        }
        const bottom = plat.y + plat.h * 0.5;
        if (bottom <= p.y + p.radius) {
          intervals.push({
            left: plat.x - plat.w * 0.5,
            right: plat.x + plat.w * 0.5,
            maxBottom: bottom,
          });
        }
      }
      intervals.sort((a, b) => a.left - b.left);

      const minPassableGap = clamp(Math.max(110, p.radius * 4.5), 110, 132);
      const mergedSpans: Array<{ left: number; right: number; maxBottom: number }> = [];
      for (let idx = 0; idx < intervals.length; idx++) {
        const seg = intervals[idx]!;
        const prev = mergedSpans[mergedSpans.length - 1];
        if (prev && seg.left - prev.right < minPassableGap) {
          prev.right = Math.max(prev.right, seg.right);
          prev.maxBottom = Math.max(prev.maxBottom, seg.maxBottom);
        } else {
          mergedSpans.push({ left: seg.left, right: seg.right, maxBottom: seg.maxBottom });
        }
      }

      const coverMargin = p.radius * 0.5;
      let coveringIdx = -1;
      for (let idx = 0; idx < mergedSpans.length; idx++) {
        const span = mergedSpans[idx]!;
        if (p.x >= span.left - coverMargin && p.x <= span.right + coverMargin) {
          coveringIdx = idx;
          break;
        }
      }

      let nextVx: number;
      let nextVy: number;
      if (coveringIdx >= 0) {
        const coveringSpan = mergedSpans[coveringIdx]!;
        const prevSpan = coveringIdx > 0 ? mergedSpans[coveringIdx - 1]! : null;
        const nextSpan =
          coveringIdx + 1 < mergedSpans.length ? mergedSpans[coveringIdx + 1]! : null;
        // Eject monotonically toward the closer real open escape shaft of the merged overhead span,
        // and never hurl fighters outward past +-LAVA_CAULDRON_HALF_WIDTH into an unguarded abyss!
        const leftBlockedByAbyss = !prevSpan && coveringSpan.left <= -cauldronHalfW + p.radius * 2;
        const rightBlockedByAbyss = !nextSpan && coveringSpan.right >= cauldronHalfW - p.radius * 2;
        const distLeft = Math.max(0, p.x - coveringSpan.left);
        const distRight = Math.max(0, coveringSpan.right - p.x);
        let ejectSign: -1 | 1;
        if (leftBlockedByAbyss && !rightBlockedByAbyss) {
          ejectSign = 1;
        } else if (rightBlockedByAbyss && !leftBlockedByAbyss) {
          ejectSign = -1;
        } else {
          ejectSign = distRight <= distLeft ? 1 : -1;
        }
        const targetX =
          ejectSign === 1
            ? nextSpan
              ? (coveringSpan.right + nextSpan.left) * 0.5
              : coveringSpan.right + p.radius * 3
            : prevSpan
              ? (prevSpan.right + coveringSpan.left) * 0.5
              : coveringSpan.left - p.radius * 3;
        const distToTarget = Math.abs(targetX - p.x);
        // Floor >= 185 exceeds 14-tick hitstun air-steer (dv ~ 180.8) so held stick / bot AI never creates a lip fixed-point!
        const ejectSpeed = clamp(distToTarget / 0.42, 185, 940);
        nextVx = ejectSign * ejectSpeed;
        const headroom = Math.max(24, p.y - p.radius - coveringSpan.maxBottom);
        const maxSafeUpSpeed = Math.sqrt(2 * Math.max(800, world.arena.gravityY) * headroom * 0.72);
        nextVy = -clamp(Math.min(410, maxSafeUpSpeed), 220, 410);
      } else {
        // Clear open sky shaft overhead -> gently center inside narrow shafts while launching straight up above the main deck!
        let leftSpan: { left: number; right: number } | null = null;
        let rightSpan: { left: number; right: number } | null = null;
        for (let idx = 0; idx < mergedSpans.length; idx++) {
          const span = mergedSpans[idx]!;
          if (span.right < p.x) {
            leftSpan = span;
          } else if (span.left > p.x && !rightSpan) {
            rightSpan = span;
          }
        }
        let shaftCenterX = p.x;
        if (leftSpan && rightSpan) {
          const shaftWidth = rightSpan.left - leftSpan.right;
          shaftCenterX =
            shaftWidth <= 260
              ? (leftSpan.right + rightSpan.left) * 0.5
              : clamp(p.x, leftSpan.right + 90, rightSpan.left - 90);
        } else if (leftSpan && p.x < leftSpan.right + 85) {
          shaftCenterX = leftSpan.right + 85;
        } else if (rightSpan && p.x > rightSpan.left - 85) {
          shaftCenterX = rightSpan.left - 85;
        }
        nextVx = clamp((shaftCenterX - p.x) * 3.2, -260, 260);
        const minClearVy = Math.sqrt(
          2 * Math.max(800, world.arena.gravityY) * Math.max(320, lavaY - 130),
        );
        nextVy = -clamp(Math.max(minClearVy, 780 + p.damagePct * 2.8), 860, 1420);
      }

      const nextVel = clampVector2D(nextVx, nextVy, TERMINAL_SPEED);
      p.vx = nextVel.x;
      p.vy = nextVel.y;
      p.grounded = false;
      p.standingPlatformId = null;
      p.ledgePlatformId = null;
      p.ledgeSide = null;
      p.ledgeGrabRefreshed = true;
      p.hitstunTicks = Math.max(p.hitstunTicks, 14);
      p.actionState = 'hitstun';
      p.actionTick = 0;
      p.actionDurationTicks = p.hitstunTicks;
      clearTransientCombatState(p);
      p.invulnTicks = 14;
      p.y = Math.min(p.y, lavaY - p.radius - 2);

      world.events.push(
        { k: 'sfx', id: 'lava_splash', x: p.x, y: lavaY },
        { k: 'fx', preset: 'flame', x: p.x, y: lavaY, color: '#F97316', count: 6 },
        { k: 'fx', preset: 'splash', x: p.x, y: lavaY, color: '#EA580C', count: 5 },
        {
          k: 'float',
          text: `LAVA +${LAVA_TOUCH_DAMAGE_PCT}%!`,
          textZh: `岩浆 +${LAVA_TOUCH_DAMAGE_PCT}%！`,
          x: p.x,
          y: lavaY - 26,
          color: '#F97316',
        },
      );
      pushCoalescedShake(world, 0.34, 145);

      void events;
    }
  }
}
