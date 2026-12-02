import { describe, expect, it } from 'vitest';
import {
  SKETCH_CHALK_HIT_REFUND,
  SKETCH_CHALK_INITIAL,
  SKETCH_CHALK_MAX,
  SKETCH_CHALK_REGEN_PER_SEC,
  SKETCH_CHALK_SHATTER_REFUND,
  SKETCH_INTERRUPT_COOLDOWN_TICKS,
  SKETCH_MAX_CONSTRUCTS_PER_PLAYER,
  STAGE_ITEM_STATS,
  DT,
  getWeaponDef,
} from '@monkeys-law/shared';
import { startPlayerAttack } from '../sim/combat/attackKit.js';
import { getActiveAttackHitbox } from '../sim/combat/hitboxes.js';
import { applyWeaponGrantToPlayer } from '../sim/combat/weaponGrants.js';
import { throwHeldItem, triggerHeldItem } from '../sim/combat/weapons.js';
import { damageDestructiblePlatform } from '../sim/destruction/terrainDestruction.js';
import { performPlayerJump } from '../sim/physics/playerActions.js';
import { grantChalkOnCombatHit, tryAbsorbWithSketchShield } from '../sim/sketch.js';
import { stepSketchBots } from '../sim/sketch/sketchBots.js';
import { MatchMachine } from '../state/matchMachine.js';

const LLM_STATUS = { llmMode: 'fallback_only', hasHostKey: false } as const;

function advanceUntil(machine: MatchMachine, predicate: () => boolean, maxTicks = 500): boolean {
  for (let i = 0; i < maxTicks; i++) {
    if (predicate()) return true;
    machine.tick();
  }
  return predicate();
}

describe('Ink Forge Sketch Brawl 30Hz Simulation', () => {
  it('commits constructs & weapons, delivers human sensory events, enforces quotas & warning throttle', () => {
    const machine = new MatchMachine({
      matchSeed: 4242,
      config: { matchMode: 'sketch_brawl', autoFillBots: true, botFillCount: 2, totalRounds: 3 },
    });
    const added = machine.addPlayer({ id: 'p1', name: 'Inker', isBot: false });
    expect(added.ok).toBe(true);
    const p1 = added.player!;
    expect(p1.chalk).toBe(SKETCH_CHALK_INITIAL);

    // B1: Human COMMIT_SKETCH splices sensory events into pendingSensoryEvents so next tick emits them
    p1.chalk = SKETCH_CHALK_MAX;
    const firstPlat = machine.commitSketch('p1', {
      strokes: [
        [
          { x: p1.x - 60, y: p1.y + 40 },
          { x: p1.x + 60, y: p1.y + 42 },
        ],
      ],
    });
    expect(firstPlat.ok).toBe(true);
    expect(firstPlat.sketch?.kind).toBe('platform');
    expect(machine.world.events).toHaveLength(0);
    const firstTick = machine.tick();
    expect(firstTick.sideEffects.filter((e) => e.type === 'SKETCH_DEFINED')).toHaveLength(1);
    expect(firstTick.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'chalk_draw')).toBe(
      true,
    );
    expect(firstTick.snapshot.events.some((e) => e.k === 'fx' && e.preset === 'chalk_dust')).toBe(
      true,
    );
    expect(firstTick.snapshot.events.some((e) => e.k === 'float')).toBe(true);

    // Draw 3 more platforms (4 total) -> per-player cap (3) cleanly evicts oldest
    p1.chalk = SKETCH_CHALK_MAX;
    for (let i = 1; i < 4; i++) {
      p1.sketchCooldownTicks = 0;
      const res = machine.commitSketch('p1', {
        strokes: [
          [
            { x: p1.x - 60, y: p1.y + 40 - i * 10 },
            { x: p1.x + 60, y: p1.y + 42 - i * 10 },
          ],
        ],
      });
      expect(res.ok).toBe(true);
      expect(res.sketch?.kind).toBe('platform');
    }

    const ownedInkPlatforms = machine.world.arena.platforms.filter(
      (pl) => pl.sketchOwnerId === 'p1',
    );
    expect(ownedInkPlatforms).toHaveLength(SKETCH_MAX_CONSTRUCTS_PER_PLAYER);

    const effects = machine.drainPendingSideEffects();
    expect(effects.filter((e) => e.type === 'SKETCH_DEFINED')).toHaveLength(3);

    // Draw a scoped ranged weapon -> equips railgun with heldSketchId, speed penalty & peel SFX
    p1.chalk = SKETCH_CHALK_MAX;
    p1.sketchCooldownTicks = 0;
    const gun = machine.commitSketch('p1', {
      strokes: [
        [
          { x: p1.x - 40, y: p1.y + 20 },
          { x: p1.x - 36, y: p1.y - 25 },
          { x: p1.x + 64, y: p1.y - 25 },
        ],
        [
          { x: p1.x - 5, y: p1.y - 44 },
          { x: p1.x + 25, y: p1.y - 44 },
        ],
      ],
    });
    expect(gun.ok).toBe(true);
    expect(p1.heldItem).toBe('railgun');
    expect(p1.heldSketchId).toBe(gun.sketch?.id);
    expect(p1.heldSketchSpec?.scopedLaser).toBe(true);

    const tickRes = machine.tick();
    expect(tickRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'chalk_peel')).toBe(true);
    const packedP1 = tickRes.snapshot.players.find((pl) => pl.id === 'p1');
    expect(packedP1?.chalk).toBeDefined();
    expect(packedP1?.heldSketchId).toBe(gun.sketch?.id);
    expect(machine.getRoomStatePayload(LLM_STATUS).sketches).toBeDefined();

    // B8: Human INSUFFICIENT_CHALK warning floats are throttled per player within 10 ticks
    p1.chalk = 0;
    p1.sketchCooldownTicks = 0;
    const rej1 = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 0.8, angleRad: 0 },
    });
    const rej2 = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 0.8, angleRad: 0 },
    });
    expect(rej1).toEqual({ ok: false, reason: 'INSUFFICIENT_CHALK' });
    expect(rej2).toEqual({ ok: false, reason: 'INSUFFICIENT_CHALK' });
    const warnSnap = machine.tick().snapshot;
    const needFloats = warnSnap.events.filter((e) => e.k === 'float' && e.text.startsWith('NEED '));
    expect(needFloats).toHaveLength(1);
  });

  it('rejects sketch commits outside sketch_brawl mode and regenerates chalk deterministically', () => {
    const std = new MatchMachine({ config: { matchMode: 'standard' } });
    std.addPlayer({ id: 'p1', name: 'Std', isBot: false });
    const rejected = std.commitSketch('p1', {
      gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBe('INVALID_MODE');

    // Deterministic 150-tick simulation in sketch_brawl with bots active
    const runMatch = () => {
      const m = new MatchMachine({
        matchSeed: 7777,
        config: { matchMode: 'sketch_brawl', autoFillBots: true, botFillCount: 4 },
      });
      m.addPlayer({ id: 'h1', name: 'Hero', isBot: false });
      m.startMatch();
      let lastSnap = m.tick().snapshot;
      for (let t = 0; t < 150; t++) {
        lastSnap = m.tick().snapshot;
      }
      return {
        sketches: m.world.sketches.map((s) => `${s.id}:${s.kind}:${s.sizeRatio}`),
        players: lastSnap.players.map((p) => `${p.id}:${p.x}:${p.y}:${p.chalk}`),
      };
    };

    expect(runMatch()).toEqual(runMatch());
  });

  it('B2: keeps Ink Ledge intact when landed on or damaged to 50% HP, and erases immediately without rebuilding when shattered by an enemy', () => {
    const machine = new MatchMachine({
      matchSeed: 2026,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Builder', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Breaker', isBot: false }).player!;
    p1.x = 0;
    p1.y = -40;
    p2.x = 80;
    p2.y = -40;
    p1.chalk = 100;
    p2.chalk = 20;

    const ledgeRes = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'platform', sizeRatio: 0.6, angleRad: 0, offsetX: 0, offsetY: 50 },
    });
    expect(ledgeRes.ok).toBe(true);
    const ledge = machine.world.arena.platforms.find((pl) => pl.sketchId === ledgeRes.sketch!.id)!;
    expect(ledge.kind).toBe('passthrough');
    expect(ledge.passThrough).toBe(true);
    expect(ledge.destructible).toBe(true);
    expect(ledge.state).toBe('intact');

    // Land p1 onto the Ink Ledge and hold for 45 ticks (> 1.15s crumble timer)
    p1.x = ledge.x;
    p1.y = ledge.y - ledge.h * 0.5 - p1.radius - 4;
    p1.vy = 180;
    p2.x = ledge.x + 60;
    p2.y = ledge.y - ledge.h * 0.5 - p2.radius;
    p2.chalk = 20;
    for (let t = 0; t < 45; t++) {
      machine.tick();
    }
    const stillThere = machine.world.arena.platforms.find((pl) => pl.id === ledge.id);
    expect(stillThere).toBeDefined();
    expect(stillThere?.state).toBe('intact');
    // p2 only received passive regen (never unearned +16 shatter refund)
    const maxExpectedRegen = 20 + 45 * SKETCH_CHALK_REGEN_PER_SEC * DT + 0.5;
    expect(p2.chalk).toBeLessThanOrEqual(maxExpectedRegen);

    // 50% HP damage cracks the Ink Ledge without prematurely shattering on subsequent ticks
    const halfDamage = Math.ceil((ledge.maxHp ?? 30) * 0.5);
    const dmgRes = damageDestructiblePlatform(machine.world, ledge, halfDamage);
    expect(dmgRes.broken).toBe(false);
    expect(ledge.state).toBe('cracked');
    for (let t = 0; t < 5; t++) {
      machine.tick();
    }
    expect(machine.world.arena.platforms.some((pl) => pl.id === ledge.id)).toBe(true);

    // Enemy melee shattering removes the ledge on the exact tick it hits 0 HP, grants +16 CHALK, and never rebuilds
    p2.x = ledge.x + 28;
    p2.y = ledge.y;
    p2.facing = -1;
    p2.heldItem = 'hammer';
    p2.heldItemUses = 2;
    p2.heldItemMaxUses = 2;
    p2.chalk = 10;
    machine.ingestInput('p2', {
      seq: 1,
      moveX: -1,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    let shatteredOnTick = false;
    let sawChalkFloat = false;
    for (let t = 0; t < 15; t++) {
      const tickRes = machine.tick();
      if (!machine.world.arena.platforms.some((pl) => pl.id === ledge.id)) {
        shatteredOnTick = true;
        sawChalkFloat = tickRes.snapshot.events.some(
          (e) => e.k === 'float' && e.text === `+${SKETCH_CHALK_SHATTER_REFUND} CHALK`,
        );
        break;
      }
    }
    expect(shatteredOnTick).toBe(true);
    expect(sawChalkFloat).toBe(true);
    expect(p2.chalk).toBeGreaterThanOrEqual(10 + SKETCH_CHALK_SHATTER_REFUND);

    // Advance 20 more ticks to ensure stepDynamicStageMechanics never rebuilds the broken sketch ledge
    for (let t = 0; t < 20; t++) {
      machine.tick();
    }
    expect(machine.world.arena.platforms.some((pl) => pl.id === ledge.id)).toBe(false);
  });

  it('B3: reflects real incoming enemy projectiles off curved ink walls without destroying them, ignores non-reflectable entities, and expires ink springs after 3 real bounces', () => {
    const machine = new MatchMachine({
      matchSeed: 999,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Waller', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Shooter', isBot: false }).player!;
    p1.x = 0;
    p1.y = 0;
    p2.x = 260;
    p2.y = 0;
    p1.chalk = 100;

    // Curved vertical barrier wall in front of p1
    const wallRes = machine.commitSketch('p1', {
      strokes: [
        [
          { x: 60, y: -60 },
          { x: 84, y: 0 },
          { x: 60, y: 60 },
        ],
      ],
    });
    expect(wallRes.ok).toBe(true);
    const wall = machine.world.arena.platforms.find((pl) => pl.sketchId === wallRes.sketch!.id)!;
    expect(wall.sketchReflects).toBe(true);

    // Real incoming projectile starting OUTSIDE the wall, flying into it on Step 5
    machine.world.entities.push(
      {
        id: 'proj_incoming_1',
        ownerModId: '__engine__',
        kind: 'slime_shot',
        projectileKind: 'slime_shot',
        ownerPlayerId: 'p2',
        ownerTeam: p2.team,
        x: wall.x + wall.w * 0.5 + 18,
        y: wall.y,
        vx: -600,
        vy: 0,
        radius: 11,
        solid: false,
        bounciness: 0,
        color: '#84CC16',
        emoji: '🟢',
        ttl: 0.4,
        tag: 'slime_shot',
        damage: 9,
        baseKb: 220,
        kbScaling: 260,
      },
      // Non-reflectable supply crate & planted spring_mine_trap overlapping the wall must NEVER be reflected
      {
        id: 'crate_overlap_1',
        ownerModId: '__engine__',
        kind: 'supply_crate',
        projectileKind: 'supply_crate',
        ownerPlayerId: 'p2',
        ownerTeam: p2.team,
        x: wall.x,
        y: wall.y,
        vx: 0,
        vy: 0,
        radius: 18,
        solid: false,
        bounciness: 0,
        color: '#F59E0B',
        emoji: '📦',
        ttl: 5,
        tag: 'supply_crate',
      },
      {
        id: 'mine_overlap_1',
        ownerModId: '__engine__',
        kind: 'spring_mine',
        projectileKind: 'spring_mine_trap',
        ownerPlayerId: 'p2',
        ownerTeam: p2.team,
        x: wall.x,
        y: wall.y,
        vx: 0,
        vy: 0,
        radius: 16,
        solid: false,
        bounciness: 0.2,
        color: '#F43F5E',
        emoji: '💣',
        ttl: 8,
        tag: 'spring_mine',
        armedTimer: 0.5,
      },
    );

    machine.tick();
    const proj = machine.world.entities.find((e) => e.id === 'proj_incoming_1');
    expect(proj).toBeDefined();
    expect(proj?.reflected).toBe(true);
    expect(proj?.vx).toBeGreaterThan(0);
    expect(proj?.ownerPlayerId).toBe('p1');
    expect(proj?.ownerTeam).toBe(p1.team);
    expect(proj?.ttl).toBeGreaterThanOrEqual(1.3);
    expect(wall.sketchReflects).toBe(false);

    const crate = machine.world.entities.find((e) => e.id === 'crate_overlap_1');
    const mine = machine.world.entities.find((e) => e.id === 'mine_overlap_1');
    expect(crate?.reflected).toBeUndefined();
    expect(crate?.ownerPlayerId).toBe('p2');
    expect(mine?.reflected).toBeUndefined();
    expect(mine?.ownerPlayerId).toBe('p2');

    // Reflected projectile continues flying cleanly on the next tick without colliding with the wall
    machine.tick();
    const projNext = machine.world.entities.find((e) => e.id === 'proj_incoming_1');
    expect(projNext).toBeDefined();
    expect(projNext?.vx).toBeGreaterThan(0);

    // Real 3-bounce Ink Spring expiry (non-mirage test)
    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    const springRes = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'spring', sizeRatio: 0.5, angleRad: 0, offsetX: -120, offsetY: 20 },
    });
    expect(springRes.ok).toBe(true);
    const spring = machine.world.arena.platforms.find(
      (pl) => pl.sketchId === springRes.sketch!.id,
    )!;
    expect(spring.sketchSpringUsesLeft).toBe(3);

    for (let bounce = 1; bounce <= 3; bounce++) {
      p1.x = spring.x;
      p1.y = spring.y - spring.h * 0.5 - p1.radius - 2;
      p1.vx = 0;
      p1.vy = 200;
      p1.actionState = 'fall';
      machine.tick();
      expect(p1.vy).toBeLessThan(-400);
      expect(spring.sketchSpringUsesLeft).toBe(3 - bounce);
    }

    // Next tick erases the depleted spring
    const eraseTick = machine.tick();
    expect(machine.world.arena.platforms.some((pl) => pl.id === spring.id)).toBe(false);
    expect(eraseTick.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'chalk_erase')).toBe(
      true,
    );
  });

  it('B4: final melee swing applies forged damage multipliers and preserves heldSketchId during item_use', () => {
    const machine = new MatchMachine({
      matchSeed: 4040,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Smith', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Dummy', isBot: false }).player!;
    p1.x = -20;
    p1.y = 0;
    p1.facing = 1;
    p1.chalk = 100;
    p2.x = 34;
    p2.y = 0;
    p2.damagePct = 0;

    const forge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(forge.ok).toBe(true);
    expect(p1.heldItem).toBe('hammer');
    const sketchId = p1.heldSketchId!;
    const baseSpec = getWeaponDef('hammer').meleeSpec!;
    const expectedDamage = Math.round(baseSpec.damage * p1.heldSketchSpec!.damageMult);
    expect(expectedDamage).toBeGreaterThan(baseSpec.damage);

    // Exhaust down to final charge (1 use left) and swing
    p1.heldItemUses = 1;
    machine.ingestInput('p1', {
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });

    let sawMidSwingHeldSketchId = false;
    let sawScaledHitboxDamage = false;
    for (let t = 0; t < baseSpec.durationTicks + 4; t++) {
      const tickRes = machine.tick();
      if (p1.actionState === 'item_use') {
        expect(p1.heldItem).toBeNull();
        expect(p1.heldSketchId).toBeNull();
        const packed = tickRes.snapshot.players.find((pl) => pl.id === 'p1');
        if (packed?.heldSketchId === sketchId) {
          sawMidSwingHeldSketchId = true;
        }
        const hb = getActiveAttackHitbox(p1);
        if (hb && hb.damage === expectedDamage) {
          sawScaledHitboxDamage = true;
        }
      }
    }

    expect(sawMidSwingHeldSketchId).toBe(true);
    expect(sawScaledHitboxDamage).toBe(true);
    expect(p2.damagePct).toBe(expectedDamage);
    expect(p1.activeWeaponSketchId).toBeNull();
    expect(p1.activeWeaponSketchMeleeSpec).toBeNull();
    const afterSnap = machine.tick().snapshot.players.find((pl) => pl.id === 'p1');
    expect(afterSnap?.heldSketchId).toBeUndefined();
  });

  it('B5 & B6: resets speedMult across KO respawn, Sudden Death, and round reset while keeping nextSketchSeq monotonic and emitting sketches: []', () => {
    const machine = new MatchMachine({
      matchSeed: 5050,
      config: { matchMode: 'sketch_brawl', autoFillBots: false, totalRounds: 3, stocks: 2 },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Heavy', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Rival', isBot: false }).player!;
    expect(machine.startMatch().ok).toBe(true);
    expect(advanceUntil(machine, () => machine.getPhase() === 'ROUND_ACTIVE')).toBe(true);

    // Forge heavy hammer -> speedMult < 1
    p1.chalk = 100;
    const forge1 = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(forge1.ok).toBe(true);
    expect(p1.mods.speedMult).toBeLessThan(0.95);

    // 1) KO clears heldSketchId & restores speedMult immediately and after respawn
    p1.y = machine.world.arena.blastZone.bottom + 80;
    const koTick = machine.tick();
    expect(p1.lifecycle).toBe('ELIMINATED');
    expect(p1.heldSketchId).toBeNull();
    expect(p1.mods.speedMult).toBe(1);
    expect(koTick.snapshot.players.find((pl) => pl.id === 'p1')?.heldSketchId).toBeUndefined();
    expect(advanceUntil(machine, () => p1.lifecycle === 'ALIVE', 120)).toBe(true);
    expect(p1.mods.speedMult).toBe(1);

    // 2) Untimed PvP ROUND_ACTIVE never enters Sudden Death or wipes forged weapons when phaseTimeLeftSec is 0
    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    const forge2 = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(forge2.ok).toBe(true);
    expect(p1.mods.speedMult).toBeLessThan(0.95);
    expect(machine.world.phaseTimeLeftSec).toBe(0);
    machine.tick();
    expect(machine.world.arena.suddenDeath).toBe(false);
    expect(p1.heldSketchSpec).not.toBeNull();
    expect(p1.mods.speedMult).toBeLessThan(0.95);

    // 3) Round reset clears forged weapon, restores speedMult = 1, keeps nextSketchSeq monotonic, and emits sketches: []
    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    const forge3 = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(forge3.ok).toBe(true);
    expect(p1.mods.speedMult).toBeLessThan(0.95);
    const seqBeforeRound2 = machine.world.nextSketchSeq;
    expect(seqBeforeRound2).toBeGreaterThan(3);

    p2.stocks = 0;
    p2.lifecycle = 'ELIMINATED';
    expect(advanceUntil(machine, () => machine.getPhase() === 'WISH_PHASE', 300)).toBe(true);
    // Advance past wish phase timeout into Round 2 ROUND_INTRO
    expect(
      advanceUntil(
        machine,
        () => machine.getPhase() === 'ROUND_INTRO' && machine.world.round === 2,
        1200,
      ),
    ).toBe(true);

    expect(p1.mods.speedMult).toBe(1);
    expect(machine.world.nextSketchSeq).toBe(seqBeforeRound2);
    expect(machine.getRoomStatePayload(LLM_STATUS).sketches).toEqual([]);

    // Next sketch in Round 2 uses strictly higher monotonic ID
    expect(advanceUntil(machine, () => machine.getPhase() === 'ROUND_ACTIVE', 150)).toBe(true);
    p1.chalk = 100;
    const r2Sketch = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
    });
    expect(r2Sketch.ok).toBe(true);
    expect(r2Sketch.sketch?.id).toBe(`sk_${seqBeforeRound2}`);
  });

  it('B9: sketched spring_mine applies synthesized damage multiplier on enemy detonation', () => {
    const machine = new MatchMachine({
      matchSeed: 9090,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Trapper', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Target', isBot: false }).player!;
    p1.x = 0;
    p1.y = 0;
    p1.chalk = 100;
    p2.x = 260;
    p2.y = 0;
    p2.damagePct = 0;

    const forge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'explosive', sizeRatio: 1.0, angleRad: 0, attachment: 'fuse_mine' },
    });
    expect(forge.ok).toBe(true);
    expect(p1.heldItem).toBe('spring_mine');
    const baseMineDamage = STAGE_ITEM_STATS.spring_mine.damage;
    const expectedMineDamage = Math.round(baseMineDamage * p1.heldSketchSpec!.damageMult);
    expect(expectedMineDamage).toBeGreaterThan(baseMineDamage);

    machine.ingestInput('p1', {
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    machine.tick();
    const mine = machine.world.entities.find((e) => e.projectileKind === 'spring_mine_trap')!;
    expect(mine).toBeDefined();
    expect(mine.damage).toBe(expectedMineDamage);

    // Wait for arming timer, then walk p2 directly onto the armed mine
    mine.armedTimer = 0;
    p2.x = mine.x;
    p2.y = mine.y;
    machine.tick();
    expect(p2.damagePct).toBe(expectedMineDamage);
  });

  it('B10: clears constructs, sketches, shields, and forged weapons on same-map mode switch and preserves sketch_brawl on playAgain remix', () => {
    const machine = new MatchMachine({
      matchSeed: 1010,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Host', isBot: false }).player!;
    machine.addPlayer({ id: 'p2', name: 'Guest', isBot: false });
    p1.chalk = 100;

    // Commit a curved wall + heavy forged weapon in LOBBY_WARMUP
    expect(
      machine.commitSketch('p1', {
        gamepadPreset: { kind: 'wall', sizeRatio: 0.6, angleRad: Math.PI * 0.5 },
      }).ok,
    ).toBe(true);
    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    expect(
      machine.commitSketch('p1', {
        gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
      }).ok,
    ).toBe(true);
    expect(p1.sketchShieldTicks).toBeGreaterThan(0);
    expect(p1.mods.speedMult).toBeLessThan(0.95);
    expect(machine.world.arena.platforms.some((pl) => pl.sketchId !== undefined)).toBe(true);
    expect(machine.world.sketches.length).toBe(2);

    // Switch matchMode -> standard on the SAME map
    machine.updateConfig({ matchMode: 'standard' });
    expect(machine.world.arena.platforms.some((pl) => pl.sketchId !== undefined)).toBe(false);
    expect(machine.world.sketches).toHaveLength(0);
    expect(machine.world.pendingDefinedSketches).toHaveLength(0);
    expect(p1.sketchShieldTicks).toBe(0);
    expect(p1.sketchCooldownTicks).toBe(0);
    expect(p1.heldItem).toBeNull();
    expect(p1.heldSketchId).toBeNull();
    expect(p1.heldSketchSpec).toBeNull();
    expect(p1.mods.speedMult).toBe(1);
    expect(machine.getRoomStatePayload(LLM_STATUS).sketches).toBeUndefined();

    // Shield guard ignores stale sketchShieldTicks outside sketch_brawl
    p1.sketchShieldTicks = 12;
    expect(tryAbsorbWithSketchShield(machine.world, p1, 8)).toBe(false);

    // playAgain('remix') preserves sketch_brawl mode
    machine.updateConfig({ matchMode: 'sketch_brawl' });
    expect(machine.startMatch().ok).toBe(true);
    machine.playAgain('remix');
    expect(machine.getConfig().matchMode).toBe('sketch_brawl');
    expect(machine.world.matchMode).toBe('sketch_brawl');
  });

  it('B17 & combat helpers: bots never emit NEED X CHALK floats, and Ink Guard + combat hit chalk refund work as specified', () => {
    const machine = new MatchMachine({
      matchSeed: 1717,
      config: { matchMode: 'sketch_brawl', autoFillBots: true, botFillCount: 4 },
    });
    const p1 = machine.addPlayer({ id: 'h1', name: 'Hero', isBot: false }).player!;
    expect(machine.startMatch().ok).toBe(true);
    expect(advanceUntil(machine, () => machine.getPhase() === 'ROUND_ACTIVE')).toBe(true);

    // Pin bots in the 44..52 chalk zone where unaffordable attached presets previously triggered floats
    for (let t = 0; t < 200; t++) {
      for (const pl of machine.world.players) {
        if (pl.isBot) {
          pl.chalk = 44 + (t % 9);
          pl.heldItem = null;
          pl.sketchCooldownTicks = 0;
        }
      }
      const snap = machine.tick().snapshot;
      const needFloats = snap.events.filter((e) => e.k === 'float' && e.text.startsWith('NEED '));
      expect(needFloats).toHaveLength(0);
    }

    // Direct unit checks for tryAbsorbWithSketchShield & grantChalkOnCombatHit
    p1.sketchShieldTicks = 10;
    p1.sketchCooldownTicks = 0;
    expect(tryAbsorbWithSketchShield(machine.world, p1, 10, true)).toBe(false);
    expect(p1.sketchShieldTicks).toBe(10);

    expect(tryAbsorbWithSketchShield(machine.world, p1, 10)).toBe(true);
    expect(p1.sketchShieldTicks).toBe(0);
    expect(machine.world.events.some((e) => e.k === 'float' && e.text === 'INK GUARD!')).toBe(true);

    p1.sketchShieldTicks = 10;
    expect(tryAbsorbWithSketchShield(machine.world, p1, 18)).toBe(false);
    expect(p1.sketchShieldTicks).toBe(0);
    expect(p1.sketchCooldownTicks).toBeGreaterThanOrEqual(SKETCH_INTERRUPT_COOLDOWN_TICKS);

    p1.chalk = 50;
    grantChalkOnCombatHit(machine.world, p1);
    expect(p1.chalk).toBe(50 + SKETCH_CHALK_HIT_REFUND);
    p1.chalk = SKETCH_CHALK_MAX - 1;
    grantChalkOnCombatHit(machine.world, p1);
    expect(p1.chalk).toBe(SKETCH_CHALK_MAX);

    // No combat chalk grant outside sketch_brawl
    machine.world.matchMode = 'standard';
    p1.chalk = 50;
    grantChalkOnCombatHit(machine.world, p1);
    expect(p1.chalk).toBe(50);
  });

  it('Round-2 Item 1: clears pending out-of-tick sketch sensory events across START_MATCH, ABORT_MATCH, PLAY_AGAIN, LOAD_DECK, map change, and mode exit', () => {
    const hasChalkEvent = (
      events: readonly { readonly k: string; readonly id?: string; readonly preset?: string }[],
    ) =>
      events.some(
        (e) =>
          (e.k === 'sfx' && (e.id === 'chalk_draw' || e.id === 'chalk_peel')) ||
          (e.k === 'fx' && e.preset === 'chalk_dust'),
      );

    // 1. START_MATCH clears lobby sketch events while preserving ROUND_INTRO countdown SFX
    const mStart = new MatchMachine({
      matchSeed: 6101,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const sp1 = mStart.addPlayer({ id: 'p1', name: 'A', isBot: false }).player!;
    mStart.addPlayer({ id: 'p2', name: 'B', isBot: false });
    sp1.chalk = 100;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    expect(mStart.startMatch().ok).toBe(true);
    const startSnap = mStart.tick().snapshot;
    expect(hasChalkEvent(startSnap.events)).toBe(false);
    expect(startSnap.events.some((e) => e.k === 'sfx' && e.id === 'countdown_tick')).toBe(true);

    // 2. ABORT_MATCH & PLAY_AGAIN clear in-match pending sketch sensory events
    expect(advanceUntil(mStart, () => mStart.getPhase() === 'ROUND_ACTIVE')).toBe(true);
    sp1.chalk = 100;
    sp1.sketchCooldownTicks = 0;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    expect(mStart.abortMatch('p1').ok).toBe(true);
    expect(hasChalkEvent(mStart.tick().snapshot.events)).toBe(false);

    sp1.chalk = 100;
    sp1.sketchCooldownTicks = 0;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    mStart.playAgain('remix');
    expect(hasChalkEvent(mStart.tick().snapshot.events)).toBe(false);

    // 3. UPDATE_ROOM_CONFIG mapId change clears pending sketch sensory events
    sp1.chalk = 100;
    sp1.sketchCooldownTicks = 0;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    const nextMap = mStart.getConfig().mapId === 'sky_citadel' ? 'magma_foundry' : 'sky_citadel';
    mStart.updateConfig({ mapId: nextMap });
    expect(hasChalkEvent(mStart.tick().snapshot.events)).toBe(false);

    // 4. UPDATE_ROOM_CONFIG exiting sketch_brawl on same map clears pending sketch sensory events
    sp1.chalk = 100;
    sp1.sketchCooldownTicks = 0;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    mStart.updateConfig({ matchMode: 'standard' });
    expect(hasChalkEvent(mStart.tick().snapshot.events)).toBe(false);

    // 5. LOAD_DECK clears pending sketch sensory events
    mStart.updateConfig({ matchMode: 'sketch_brawl' });
    sp1.chalk = 100;
    sp1.sketchCooldownTicks = 0;
    expect(
      mStart.commitSketch('p1', {
        gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
      }).ok,
    ).toBe(true);
    mStart.loadDeck({
      schemaVersion: 1,
      deckId: 'deck_test_1',
      title: 'Test Deck',
      createdAt: '2026-11-28T00:00:00Z',
      rules: [],
    });
    expect(hasChalkEvent(mStart.tick().snapshot.events)).toBe(false);
  });

  it('Round-2 Item 2: keeps final-shot forged slime_blaster visual in item_use and aligns snapshot heldSketchId 1:1 with activeWeaponKind on mid-swing replacements', () => {
    const machine = new MatchMachine({
      matchSeed: 6202,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Blaster', isBot: false }).player!;
    machine.addPlayer({ id: 'p2', name: 'Target', isBot: false });
    p1.chalk = 100;

    // A) Final-ammo forged slime_blaster keeps activeWeaponKind='slime_blaster' & heldSketchId during 5-tick firing animation
    const blasterForge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'ranged', sizeRatio: 0.45, angleRad: 0, attachment: 'none' },
    });
    expect(blasterForge.ok).toBe(true);
    expect(p1.heldItem).toBe('slime_blaster');
    const blasterSketchId = p1.heldSketchId!;
    p1.heldItemUses = 1;
    machine.ingestInput('p1', {
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    const fireSnap = machine.tick().snapshot;
    expect(p1.actionState).toBe('item_use');
    expect(p1.activeWeaponKind).toBe('slime_blaster');
    expect(p1.heldItem).toBeNull();
    expect(getActiveAttackHitbox(p1)).toBeNull();
    expect(fireSnap.players.find((pl) => pl.id === 'p1')?.heldSketchId).toBe(blasterSketchId);
    // Let 5-tick animation complete (release attack button so next press has a clean rising edge)
    machine.ingestInput('p1', {
      seq: 2,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    expect(advanceUntil(machine, () => p1.actionState !== 'item_use', 15)).toBe(true);
    expect(
      machine.tick().snapshot.players.find((pl) => pl.id === 'p1')?.heldSketchId,
    ).toBeUndefined();

    // B1) Mid-swing stage hammer + forged bomb commit -> emits undefined during swing, then bomb sketchId after swing
    applyWeaponGrantToPlayer(machine.world, p1, 'hammer', 2);
    machine.ingestInput('p1', {
      seq: 3,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    machine.tick();
    expect(p1.actionState).toBe('item_use');
    expect(p1.activeWeaponKind).toBe('hammer');
    expect(p1.activeWeaponSketchId).toBeNull();

    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    const bombForge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'explosive', sizeRatio: 0.5, angleRad: 0, attachment: 'none' },
    });
    expect(bombForge.ok).toBe(true);
    const bombSketchId = bombForge.sketch!.id;
    const midStageSwingSnap = machine.tick().snapshot;
    expect(p1.actionState).toBe('item_use');
    expect(midStageSwingSnap.players.find((pl) => pl.id === 'p1')?.heldSketchId).toBeUndefined();
    machine.ingestInput('p1', {
      seq: 4,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    expect(advanceUntil(machine, () => p1.actionState !== 'item_use', 25)).toBe(true);
    expect(machine.tick().snapshot.players.find((pl) => pl.id === 'p1')?.heldSketchId).toBe(
      bombSketchId,
    );

    // B2) Final swing forged hammer sk_1 + mid-swing stage katana pickup -> keeps sk_1 during swing, then undefined after swing
    p1.chalk = 100;
    p1.sketchCooldownTicks = 0;
    const hammerForge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 0.9, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(hammerForge.ok).toBe(true);
    const hammerSketchId = hammerForge.sketch!.id;
    p1.heldItemUses = 1;
    machine.ingestInput('p1', {
      seq: 5,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    machine.tick();
    expect(p1.actionState).toBe('item_use');
    expect(p1.activeWeaponSketchId).toBe(hammerSketchId);

    applyWeaponGrantToPlayer(machine.world, p1, 'katana', 3);
    expect(p1.heldItem).toBe('katana');
    expect(p1.heldSketchId).toBeNull();
    const midPickupSnap = machine.tick().snapshot;
    expect(p1.actionState).toBe('item_use');
    expect(midPickupSnap.players.find((pl) => pl.id === 'p1')?.heldSketchId).toBe(hammerSketchId);
    expect(advanceUntil(machine, () => p1.actionState !== 'item_use', 25)).toBe(true);
    expect(
      machine.tick().snapshot.players.find((pl) => pl.id === 'p1')?.heldSketchId,
    ).toBeUndefined();
  });

  it('Round-2 Item 4: bouncing on a cracked Ink Spring restores cracked state instead of intact after bounce flash decays', () => {
    const machine = new MatchMachine({
      matchSeed: 6404,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Bouncer', isBot: false }).player!;
    p1.x = 0;
    p1.y = 0;
    p1.chalk = 100;

    const springRes = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'spring', sizeRatio: 0.5, angleRad: 0, offsetX: 160, offsetY: 50 },
    });
    expect(springRes.ok).toBe(true);
    const spring = machine.world.arena.platforms.find(
      (pl) => pl.sketchId === springRes.sketch!.id,
    )!;
    // Wait for spawn flash to decay while p1 stands clear of the spring
    for (let t = 0; t < 10; t++) {
      machine.tick();
    }
    expect(spring.state).toBe('intact');

    // Damage spring to <= 55% HP -> transitions to 'cracked'
    const dmg = Math.ceil((spring.maxHp ?? 30) * 0.5);
    expect(damageDestructiblePlatform(machine.world, spring, dmg).broken).toBe(false);
    expect(spring.state).toBe('cracked');

    // Bounce p1 on the cracked spring -> enters 'active' flash, then move p1 clear while flash decays
    p1.x = spring.x;
    p1.y = spring.y - spring.h * 0.5 - p1.radius - 2;
    p1.vx = 0;
    p1.vy = 200;
    p1.actionState = 'fall';
    machine.tick();
    expect(p1.vy).toBeLessThan(-400);
    expect(spring.state).toBe('active');
    expect(spring.sketchSpringUsesLeft).toBe(2);

    p1.x = spring.x - 200;
    // Let activeFlashTimer decay -> must restore 'cracked' (NOT 'intact')!
    for (let t = 0; t < 12; t++) {
      machine.tick();
    }
    expect(spring.activeFlashTimer).toBe(0);
    expect(spring.state).toBe('cracked');

    // Subsequent non-lethal hit does not re-trigger becameCracked (vol: 0.85, count: 4)
    machine.world.events.length = 0;
    damageDestructiblePlatform(machine.world, spring, 1);
    expect(spring.state).toBe('cracked');
    const crackSfx = machine.world.events.find((e) => e.k === 'sfx');
    expect(crackSfx?.k === 'sfx' ? crackSfx.vol : null).toBe(0.55);
  });

  it('stepSketchBots directly commits emergency Ink Ledge, defensive Ink Wall, and affordable forged weapons', () => {
    const machine = new MatchMachine({
      matchSeed: 8101,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const bot = machine.addPlayer({ id: 'b1', name: 'InkBot', isBot: true }).player!;
    const foe = machine.addPlayer({ id: 'p2', name: 'Foe', isBot: false }).player!;
    const world = machine.world;
    world.phase = 'ROUND_ACTIVE';
    world.matchTick = 10;

    // 1. Off-stage falling bot with 0 jumps & chalk >= 30 commits a recovery Ink Ledge underneath itself
    bot.x = 560;
    bot.y = 180;
    bot.vx = 0;
    bot.vy = 220;
    bot.grounded = false;
    bot.jumpsLeft = 0;
    bot.chalk = 30;
    bot.sketchCooldownTicks = 0;
    bot.hitstunTicks = 0;

    const sketchesBeforeLedge = world.sketches.length;
    stepSketchBots(world);
    expect(world.sketches.length).toBe(sketchesBeforeLedge + 1);
    const ledgeSketch = world.sketches[world.sketches.length - 1]!;
    expect(ledgeSketch.ownerId).toBe('b1');
    expect(ledgeSketch.kind).toBe('platform');
    const ledgePlat = world.arena.platforms.find((pl) => pl.sketchId === ledgeSketch.id);
    expect(ledgePlat).toBeDefined();
    expect(ledgePlat?.styleTag).toBe('ink_platform');
    expect(ledgePlat?.y).toBeGreaterThan(bot.y);
    expect(bot.chalk).toBeLessThan(30);

    // Non-multiple-of-10 ticks do not evaluate bot sketches
    bot.sketchCooldownTicks = 0;
    bot.chalk = 40;
    world.matchTick = 11;
    stepSketchBots(world);
    expect(world.sketches.length).toBe(sketchesBeforeLedge + 1);

    // 2. Threatened grounded bot with an incoming hostile projectile commits a defensive Ink Wall
    bot.x = 0;
    bot.y = 0;
    bot.vx = 0;
    bot.vy = 0;
    bot.facing = 1;
    bot.grounded = true;
    bot.jumpsLeft = 2;
    bot.chalk = 34;
    bot.sketchCooldownTicks = 0;
    bot.hitstunTicks = 0;
    world.entities.push({
      id: 'incoming_threat_1',
      ownerModId: '__engine__',
      kind: 'slime_shot',
      projectileKind: 'slime_shot',
      ownerPlayerId: foe.id,
      ownerTeam: foe.team,
      x: bot.x + 120,
      y: bot.y + 12,
      vx: -420,
      vy: 0,
      radius: 11,
      solid: false,
      bounciness: 0,
      color: '#84CC16',
      emoji: '🟢',
      ttl: 1.0,
      tag: 'slime_shot',
      damage: 9,
      baseKb: 220,
      kbScaling: 260,
    });
    world.botRng = () => 0.1;
    world.matchTick = 20;

    const sketchesBeforeWall = world.sketches.length;
    stepSketchBots(world);
    expect(world.sketches.length).toBe(sketchesBeforeWall + 1);
    const wallSketch = world.sketches[world.sketches.length - 1]!;
    expect(wallSketch.ownerId).toBe('b1');
    expect(wallSketch.kind).toBe('wall');
    const wallPlat = world.arena.platforms.find((pl) => pl.sketchId === wallSketch.id);
    expect(wallPlat).toBeDefined();
    expect(wallPlat?.styleTag).toBe('ink_wall');
    expect(wallPlat?.x).toBeGreaterThan(bot.x);
    expect(bot.chalk).toBeLessThan(34);

    // 3. Unarmed neutral bot with chalk >= 44 crafts an affordable sketched weapon
    world.entities.length = 0;
    world.events.length = 0;
    bot.heldItem = null;
    bot.heldItemUses = 0;
    bot.heldSketchId = null;
    bot.heldSketchSpec = null;
    bot.chalk = 44;
    bot.sketchCooldownTicks = 0;
    bot.hitstunTicks = 0;
    world.botRng = () => 0.1;
    world.matchTick = 30;

    stepSketchBots(world);
    expect(bot.heldSketchId).not.toBeNull();
    expect(bot.heldItem).not.toBeNull();
    expect(bot.heldSketchSpec).not.toBeNull();
    expect(bot.chalk).toBeLessThan(44);
    expect(world.events.some((e) => e.k === 'float' && e.text.startsWith('NEED '))).toBe(false);
  });

  it('startPlayerAttack and performPlayerJump clear activeWeaponSketchId and activeWeaponSketchMeleeSpec on unarmed attack or jump cancel', () => {
    const machine = new MatchMachine({
      matchSeed: 8202,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Canceller', isBot: false }).player!;
    const world = machine.world;
    p1.x = 0;
    p1.y = 0;
    p1.facing = 1;

    const beginFinalForgedSwing = () => {
      p1.chalk = SKETCH_CHALK_MAX;
      p1.sketchCooldownTicks = 0;
      const forge = machine.commitSketch('p1', {
        gamepadPreset: { kind: 'melee', sizeRatio: 0.9, angleRad: 0, attachment: 'heavy_head' },
      });
      expect(forge.ok).toBe(true);
      const sketchId = p1.heldSketchId!;
      p1.heldItemUses = 1;
      expect(triggerHeldItem(world, p1, 1, 0)).toBe(true);
      expect(p1.actionState).toBe('item_use');
      expect(p1.heldItem).toBeNull();
      expect(p1.activeWeaponSketchId).toBe(sketchId);
      expect(p1.activeWeaponSketchMeleeSpec).not.toBeNull();
    };

    // 1. Unarmed startPlayerAttack clears lingering active sketch melee state
    p1.grounded = true;
    beginFinalForgedSwing();
    expect(startPlayerAttack(world, p1, 0, 0, 'fresh')).toBe(true);
    expect(p1.actionState).toBe('jab_1');
    expect(p1.activeWeaponKind).toBeNull();
    expect(p1.activeWeaponSketchId).toBeNull();
    expect(p1.activeWeaponSketchMeleeSpec).toBeNull();

    // 2. Grounded performPlayerJump clears active sketch melee state
    p1.grounded = true;
    p1.coyoteTicks = 0;
    beginFinalForgedSwing();
    expect(performPlayerJump(world, p1)).toBe(true);
    expect(p1.actionState).toBe('jump');
    expect(p1.grounded).toBe(false);
    expect(p1.activeWeaponKind).toBeNull();
    expect(p1.activeWeaponSketchId).toBeNull();
    expect(p1.activeWeaponSketchMeleeSpec).toBeNull();

    // 3. Airborne double-jump performPlayerJump clears active sketch melee state
    p1.grounded = false;
    p1.coyoteTicks = 0;
    p1.jumpsLeft = 1;
    beginFinalForgedSwing();
    expect(performPlayerJump(world, p1)).toBe(true);
    expect(p1.actionState).toBe('jump');
    expect(p1.jumpsLeft).toBe(0);
    expect(p1.activeWeaponKind).toBeNull();
    expect(p1.activeWeaponSketchId).toBeNull();
    expect(p1.activeWeaponSketchMeleeSpec).toBeNull();
  });

  it('throwHeldItem scales thrown sketched weapon projectile damage, clears held/active sketch fields, and restores speedMult to 1', () => {
    const machine = new MatchMachine({
      matchSeed: 8303,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Thrower', isBot: false }).player!;
    const world = machine.world;
    p1.x = 0;
    p1.y = 0;
    p1.facing = 1;
    p1.chalk = SKETCH_CHALK_MAX;

    const forge = machine.commitSketch('p1', {
      gamepadPreset: { kind: 'melee', sizeRatio: 1.0, angleRad: 0, attachment: 'heavy_head' },
    });
    expect(forge.ok).toBe(true);
    expect(p1.heldItem).toBe('hammer');
    expect(p1.heldSketchId).not.toBeNull();
    expect(p1.heldSketchSpec).not.toBeNull();
    expect(p1.heldSketchSpec!.speedPenaltyMult).toBeLessThan(1);
    expect(p1.mods.speedMult).toBeLessThan(1);

    const thrownKind = p1.heldItem!;
    const weaponDef = getWeaponDef(thrownKind);
    const expectedThrowDamage = Math.round(weaponDef.throwDamage * p1.heldSketchSpec!.damageMult);
    expect(expectedThrowDamage).toBeGreaterThan(weaponDef.throwDamage);

    // Seed active sketch melee fields too so throwHeldItem's full cleanup path is directly asserted
    p1.activeWeaponKind = thrownKind;
    p1.activeWeaponSketchId = p1.heldSketchId;
    p1.activeWeaponSketchMeleeSpec = weaponDef.meleeSpec!;

    expect(throwHeldItem(world, p1, 1, 0)).toBe(true);

    const thrownProj = world.entities.find(
      (e) => e.projectileKind === 'thrown_weapon' && e.ownerPlayerId === 'p1',
    );
    expect(thrownProj).toBeDefined();
    expect(thrownProj?.tag).toBe(thrownKind);
    expect(thrownProj?.damage).toBe(expectedThrowDamage);
    expect(thrownProj?.baseKb).toBe(weaponDef.throwBaseKb);
    expect(thrownProj?.kbScaling).toBe(320);

    expect(p1.heldItem).toBeNull();
    expect(p1.heldItemUses).toBe(0);
    expect(p1.heldItemMaxUses).toBe(0);
    expect(p1.heldSketchId).toBeNull();
    expect(p1.heldSketchSpec).toBeNull();
    expect(p1.activeWeaponKind).toBeNull();
    expect(p1.activeWeaponSketchId).toBeNull();
    expect(p1.activeWeaponSketchMeleeSpec).toBeNull();
    expect(p1.mods.speedMult).toBe(1);
  });
});
