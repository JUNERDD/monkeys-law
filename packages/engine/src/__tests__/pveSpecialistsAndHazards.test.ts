import { describe, expect, it } from 'vitest';
import {
  ServerSnapshotSchema,
  decodeBinarySnapshot,
  encodeBinarySnapshot,
  getDifficultyPreset,
  getPveScrollStage,
  isFastValidSnapshotMessage,
  type CrossroadsWaveTwist,
  type PveScrollZoneDef,
} from '@monkeys-law/shared';
import {
  createEmptyTickPhysicsEvents,
  createPlayerState,
  createPveRuntimeState,
  createWorld,
  ensureHeroProgress,
  populateBeltScrollStage,
  type PlayerState,
  type WorldState,
} from '../index.js';
import { createBotContext } from '../sim/bots/helpers.js';
import { computePveEnemySpecialistInput } from '../sim/bots/pveEnemyBrain.js';
import { emitBossBanterIfEligible, stepBossChoreography } from '../sim/pve/bossBehaviors.js';
import {
  applyCrossroadsWaveTwistIfPending,
  stepBeltZoneHazard,
} from '../sim/pve/scrollZoneHazards.js';
import { buildServerSnapshot } from '../sim/snapshot.js';

function makeBeltPveWorld(
  missionId: 'ch1_crownhold_keep' | 'ch4_frostpeak_glacier' = 'ch1_crownhold_keep',
): {
  world: WorldState;
  hero: PlayerState;
} {
  const world = createWorld({
    matchId: 'unit_pve_spec',
    matchSeed: 1337,
    mapId: missionId === 'ch1_crownhold_keep' ? 'crownhold_keep' : 'frostpeak_glacier',
    matchMode: 'pve_campaign',
    phase: 'ROUND_ACTIVE',
    round: 1,
    totalRounds: 3,
  });
  world.pve = createPveRuntimeState(missionId, {
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    campaignElapsedSec: 0,
    returnChapterAfterSideQuest: null,
  });
  populateBeltScrollStage(world, missionId);
  const bp = world.arena.beltPlane!;
  const hero = createPlayerState({
    id: 'h1',
    name: 'Hero1',
    fighterId: 'bramble',
    team: 'heroes',
    role: 'hero',
    x: 600,
    y: bp.groundY - 22,
    hp: 260,
    maxHp: 260,
    stocks: 3,
  });
  hero.z = 0;
  hero.grounded = true;
  world.players.push(hero);
  ensureHeroProgress(world.pve, hero.id);
  return { world, hero };
}

describe('pveEnemyBrain (computePveEnemySpecialistInput)', () => {
  it('guards with frontal shield, attacks up close, and advances for bastion_knight', () => {
    const { world, hero } = makeBeltPveWorld();
    const knight = createPlayerState({
      id: 'e_knight',
      name: 'Bastion Knight',
      fighterId: 'aubergoliath',
      team: 'enemies',
      role: 'elite',
      enemyKind: 'bastion_knight',
      isBot: true,
      x: 720,
      y: hero.y,
      hp: 180,
      maxHp: 180,
    });
    knight.z = 0;
    knight.grounded = true;
    knight.facing = -1;
    knight.shieldHp = 80;
    world.players.push(knight);
    const ctx = createBotContext(world, knight);

    // Hero attacking in front -> raises frontal tower shield
    hero.actionState = 'jab_1';
    const guardInput = computePveEnemySpecialistInput(world, knight, ctx, hero, 120, () => 0.9);
    expect(guardInput?.shield).toBe(true);
    expect(guardInput?.moveX).toBe(0);

    // Hero idle and close -> melee swing
    hero.actionState = 'idle';
    knight.x = hero.x + 60;
    const attackInput = computePveEnemySpecialistInput(world, knight, ctx, hero, 60, () => 0.9);
    expect(attackInput?.attack).toBe(true);

    // Hero far -> advances toward hero
    knight.x = hero.x + 260;
    const advanceInput = computePveEnemySpecialistInput(world, knight, ctx, hero, 260, () => 0.9);
    expect(advanceInput?.moveX).toBeLessThan(0);
  });

  it('kites when rushed, lobs goblin_bomb at mid-range, and advances when far for bomb_goblin', () => {
    const { world, hero } = makeBeltPveWorld();
    const goblin = createPlayerState({
      id: 'e_gob',
      name: 'Bomb Goblin',
      fighterId: 'zestlock',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'bomb_goblin',
      isBot: true,
      x: hero.x + 80,
      y: hero.y,
      hp: 90,
      maxHp: 90,
    });
    goblin.z = 0;
    goblin.grounded = true;
    world.players.push(goblin);
    const ctx = createBotContext(world, goblin);

    // Rushed (< 125px) -> retreats away from hero and hops
    const retreatInput = computePveEnemySpecialistInput(world, goblin, ctx, hero, 80, () => 0.2);
    expect(retreatInput?.moveX).toBeGreaterThan(0);
    expect(retreatInput?.jump).toBe(true);

    // Mid-range (240px) with cooldown ready -> lobs goblin_bomb projectile
    goblin.x = hero.x + 240;
    goblin.abilityCooldown = 0;
    const lobInput = computePveEnemySpecialistInput(world, goblin, ctx, hero, 240, () => 0.9);
    expect(lobInput?.moveX).toBe(0);
    expect(goblin.abilityCooldown).toBeGreaterThan(0);
    expect(world.entities.some((e) => e.projectileKind === 'goblin_bomb')).toBe(true);

    // Far (> 340px) with cooldown active -> closes distance
    goblin.x = hero.x + 420;
    const chaseInput = computePveEnemySpecialistInput(world, goblin, ctx, hero, 420, () => 0.9);
    expect(chaseInput?.moveX).toBeLessThan(0);
  });

  it('summons undead minions, kites when rushed, and fires dark_bolt for necromancer_adept', () => {
    const { world, hero } = makeBeltPveWorld();
    const necro = createPlayerState({
      id: 'e_necro',
      name: 'Necromancer Adept',
      fighterId: 'gilded',
      team: 'enemies',
      role: 'elite',
      enemyKind: 'necromancer_adept',
      isBot: true,
      x: hero.x + 280,
      y: hero.y,
      hp: 150,
      maxHp: 150,
    });
    necro.z = 0;
    necro.grounded = true;
    necro.necroSummonCooldownSec = 0;
    necro.abilityCooldown = 0;
    world.players.push(necro);
    const ctx = createBotContext(world, necro);

    const initialPlayers = world.players.length;
    const castInput = computePveEnemySpecialistInput(world, necro, ctx, hero, 280, () => 0.1);
    expect(castInput?.moveX).toBe(0);
    expect(world.players.length).toBe(initialPlayers + 1);
    expect(necro.necroSummonCooldownSec).toBeGreaterThan(0);
    expect(world.entities.some((e) => e.projectileKind === 'dark_bolt')).toBe(false);
    world.matchTick = necro.botNextAttackTick;
    computePveEnemySpecialistInput(world, necro, ctx, hero, 280, () => 0.9);
    expect(world.entities.some((e) => e.projectileKind === 'dark_bolt')).toBe(true);
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'magic_cast')).toBe(true);

    // Rushed (< 155px) -> retreats
    necro.x = hero.x + 100;
    const backInput = computePveEnemySpecialistInput(world, necro, ctx, hero, 100, () => 0.9);
    expect(backInput?.moveX).toBeGreaterThan(0);
  });

  it('triggers ground slam downSkill, melee attack, and lumbering advance for siege_brute, plus z-lane fallback for generic enemies', () => {
    const { world, hero } = makeBeltPveWorld();
    const brute = createPlayerState({
      id: 'e_brute',
      name: 'Siege Brute',
      fighterId: 'aubergoliath',
      team: 'enemies',
      role: 'miniboss',
      enemyKind: 'siege_brute',
      isBot: true,
      x: hero.x + 110,
      y: hero.y,
      hp: 260,
      maxHp: 260,
    });
    brute.z = 0;
    brute.downSpecialCooldown = 0;
    world.players.push(brute);
    const bruteCtx = createBotContext(world, brute);

    const slamInput = computePveEnemySpecialistInput(world, brute, bruteCtx, hero, 110, () => 0.5);
    expect(slamInput?.downSkill).toBe(true);

    brute.downSpecialCooldown = 4;
    brute.x = hero.x + 70;
    const meleeInput = computePveEnemySpecialistInput(world, brute, bruteCtx, hero, 70, () => 0.5);
    expect(meleeInput?.attack).toBe(true);

    brute.x = hero.x + 250;
    const marchInput = computePveEnemySpecialistInput(world, brute, bruteCtx, hero, 250, () => 0.5);
    expect(marchInput?.moveX).toBeLessThan(0);

    // Generic enemy aligns z-lane when misaligned and returns null when already aligned
    const raider = createPlayerState({
      id: 'e_raider',
      name: 'Raider',
      fighterId: 'bramble',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      isBot: true,
      x: hero.x + 120,
      y: hero.y,
      hp: 100,
      maxHp: 100,
    });
    raider.z = 95;
    world.players.push(raider);
    const raiderCtx = createBotContext(world, raider);
    const alignInput = computePveEnemySpecialistInput(
      world,
      raider,
      raiderCtx,
      hero,
      120,
      () => 0.5,
    );
    expect(alignInput?.moveY).toBeLessThan(0);

    raider.z = 0;
    expect(
      computePveEnemySpecialistInput(world, raider, raiderCtx, hero, 120, () => 0.5),
    ).toBeNull();
  });
});

describe('bossBehaviors (stepBossChoreography & emitBossBanterIfEligible)', () => {
  it('executes all 3 boss choreography patterns across phases 1..3 and respects stun/cooldown guards', () => {
    const { world, hero } = makeBeltPveWorld('ch4_frostpeak_glacier');
    const boss = createPlayerState({
      id: 'e_boss_cryovex',
      name: 'Cryovex',
      fighterId: 'peachy',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'cryovex',
      isBot: true,
      x: hero.x + 120,
      y: hero.y,
      hp: 800,
      maxHp: 1000,
    });
    boss.z = 0;
    boss.bossPhase = 2;
    boss.bossActionCooldownSec = 0;
    boss.bossPatternIdx = 0;
    world.players.push(boss);

    const events = createEmptyTickPhysicsEvents();
    const heroHpBefore = hero.hp;
    const releasePattern = (afterWarning?: () => void) => {
      stepBossChoreography(world, events);
      expect(boss.bossAim).toBeDefined();
      afterWarning?.();
      for (let t = 0; t < getDifficultyPreset(world.difficulty).pve.bossWindupTicks; t++) {
        world.matchTick++;
        stepBossChoreography(world, events);
      }
    };

    // Pattern 0: Lane charge + shockwave slam
    releasePattern();
    expect(boss.bossPatternIdx).toBe(1);
    expect(boss.vx).toBeLessThan(0);
    expect(hero.hp).toBeLessThan(heroHpBefore);
    expect(world.events.some((e) => e.k === 'fx' && e.preset === 'shockwave')).toBe(true);

    // Guard: cooldown prevents immediate re-fire
    const entitiesBefore = world.entities.length;
    stepBossChoreography(world, events);
    expect(boss.bossPatternIdx).toBe(1);
    expect(world.entities.length).toBe(entitiesBefore);

    // Pattern 1: Multi-lane projectile volley (Phase 3 fires 3 bolts with frost emoji!)
    boss.bossPhase = 3;
    boss.bossActionCooldownSec = 0;
    releasePattern();
    const volley = world.entities.filter((e) => e.tag === 'boss_volley');
    expect(volley).toHaveLength(3);
    expect(volley.every((e) => e.emoji === '❄️')).toBe(true);

    // The column stays on the lane marked at the warning even when the hero dodges.
    boss.bossActionCooldownSec = 0;
    const marked = { x: hero.x, z: hero.z };
    releasePattern(() => {
      hero.x += 160;
      hero.z += 65;
    });
    const strike = world.entities.find((e) => e.tag === 'boss_strike');
    expect(strike).toBeDefined();
    expect(strike).toMatchObject(marked);
    expect(strike?.phase).toBe('telegraph');

    // Guard: hitstun prevents boss actions
    boss.bossActionCooldownSec = 0;
    boss.hitstunTicks = 10;
    stepBossChoreography(world, events);
    expect(boss.bossPatternIdx).toBe(3);
  });

  it('keeps final-phase collapse pillar telegraphs valid in JSON and binary snapshots', () => {
    const { world, hero } = makeBeltPveWorld();
    const boss = createPlayerState({
      id: 'vellum',
      name: 'High Censor Vellum',
      fighterId: 'gilded',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'censor_vellum',
      x: hero.x + 120,
      y: hero.y,
    });
    boss.bossPhase = 3;
    boss.bossPatternIdx = 2;
    boss.bossAim = { x: hero.x, y: hero.y, z: hero.z };
    world.players.push(boss);

    stepBossChoreography(world, createEmptyTickPhysicsEvents());
    const snapshot = buildServerSnapshot(world);
    const frame = { type: 'SNAPSHOT', snapshot } as const;
    const pillars = snapshot.entities.filter((entity) => entity.tag === 'vellum_collapse_pillar');
    expect(pillars).toHaveLength(3);
    expect(pillars.every((entity) => entity.phase === 'telegraph')).toBe(true);
    expect(ServerSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(isFastValidSnapshotMessage(frame)).toBe(true);
    expect(decodeBinarySnapshot(encodeBinarySnapshot(frame))?.snapshot.entities).toEqual(
      snapshot.entities,
    );
  });

  it('emits deduplicated intro, enrage, high_combo, and hero_down banter triggers per boss phase', () => {
    const { world } = makeBeltPveWorld();
    const boss = createPlayerState({
      id: 'e_boss_crag',
      name: 'Warden Crag',
      fighterId: 'aubergoliath',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'warden_crag',
      isBot: true,
      x: 900,
      y: 190,
      hp: 450,
      maxHp: 1000,
    });
    boss.bossPhase = 1;
    world.players.push(boss);

    for (const trigger of ['intro', 'enrage', 'high_combo', 'hero_down'] as const) {
      expect(emitBossBanterIfEligible(world, trigger)).toBe(true);
      // Duplicate in same phase is suppressed
      expect(emitBossBanterIfEligible(world, trigger)).toBe(false);
    }

    expect(world.pve!.pendingEffects).toHaveLength(4);
    expect(world.pve!.pendingEffects.map((e) => e.trigger)).toEqual([
      'intro',
      'enrage',
      'high_combo',
      'hero_down',
    ]);
    expect(world.pve!.pendingEffects[0]!.bossHpPct).toBe(45);

    // Advancing bossPhase allows enrage banter to fire again for Phase 2!
    boss.bossPhase = 2;
    expect(emitBossBanterIfEligible(world, 'enrage')).toBe(true);
    expect(world.pve!.pendingEffects).toHaveLength(5);
  });
});

describe('scrollZoneHazards (all 6 zone hazards & all 7 pendingWaveTwist variants)', () => {
  it('executes all 6 zone.hazard types and ignores hazard: none', () => {
    const baseZone = getPveScrollStage('ch1_crownhold_keep').zones[0]!;
    const makeZone = (hazard: PveScrollZoneDef['hazard']): PveScrollZoneDef => ({
      ...baseZone,
      ...(hazard !== undefined ? { hazard } : {}),
    });

    // 1. catapult_barrage & 2. rolling_barrels -> arena_meteor zone_hazard
    for (const haz of ['catapult_barrage', 'rolling_barrels'] as const) {
      const { world } = makeBeltPveWorld();
      world.pve!.scrollZoneHazardTimer = 0;
      stepBeltZoneHazard(world, makeZone(haz));
      expect(
        world.entities.some((e) => e.tag === 'zone_hazard' && e.projectileKind === 'arena_meteor'),
      ).toBe(true);
      expect(world.pve!.scrollZoneHazardTimer).toBe(5.5);
    }

    // 3. void_beams & 4. lava_plumes -> telegraphed lightning_strike column
    for (const [haz, expectedColor] of [
      ['void_beams', '#A855F7'],
      ['lava_plumes', '#EA580C'],
    ] as const) {
      const { world } = makeBeltPveWorld();
      world.pve!.scrollZoneHazardTimer = 0;
      stepBeltZoneHazard(world, makeZone(haz));
      const col = world.entities.find(
        (e) => e.tag === 'zone_hazard' && e.projectileKind === 'lightning_strike',
      );
      expect(col).toBeDefined();
      expect(col?.color).toBe(expectedColor);
      expect(col?.phase).toBe('telegraph');
    }

    // 5. rapid_current (-85 vx) & 6. ice_gust (-65 vx) -> pushes alive heroes westward
    for (const [haz, expectedDelta] of [
      ['rapid_current', -85],
      ['ice_gust', -65],
    ] as const) {
      const { world, hero } = makeBeltPveWorld();
      hero.vx = 0;
      world.pve!.scrollZoneHazardTimer = 0;
      stepBeltZoneHazard(world, makeZone(haz));
      expect(hero.vx).toBe(expectedDelta);
    }

    // 7. none -> no-op
    const { world, hero } = makeBeltPveWorld();
    const entitiesBefore = world.entities.length;
    hero.vx = 0;
    world.pve!.scrollZoneHazardTimer = 0;
    stepBeltZoneHazard(world, makeZone('none'));
    expect(world.entities).toHaveLength(entitiesBefore);
    expect(hero.vx).toBe(0);
  });

  it('applies all 7 Crossroads pendingWaveTwist variants and clears pendingWaveTwist to none', () => {
    const zone = getPveScrollStage('ch1_crownhold_keep').zones[0]!;
    const twists: readonly Exclude<CrossroadsWaveTwist, 'none'>[] = [
      'goblin_ambush',
      'barrel_bonanza',
      'cursed_loot_rain',
      'golden_chicken_stampede',
      'titan_feast_frenzy',
      'mini_boss_brawl',
      'tax_collector_raid',
    ];

    for (const twist of twists) {
      const { world } = makeBeltPveWorld();
      world.pve!.pendingWaveTwist = twist;
      applyCrossroadsWaveTwistIfPending(world, zone);
      expect(world.pve!.pendingWaveTwist).toBe('none');

      if (twist === 'goblin_ambush') {
        expect(world.pve!.pendingSpawns).toHaveLength(2);
        expect(world.pve!.pendingSpawns.every((s) => s.archetypeId === 'bomb_goblin')).toBe(true);
      } else if (twist === 'barrel_bonanza' || twist === 'cursed_loot_rain') {
        expect(world.entities.some((e) => e.lootKind === 'gold_sack')).toBe(true);
        expect(world.entities.some((e) => e.lootKind === 'food_drumstick')).toBe(true);
      } else if (twist === 'golden_chicken_stampede' || twist === 'titan_feast_frenzy') {
        expect(world.entities.some((e) => e.lootKind === 'titan_tonic')).toBe(true);
        expect(world.entities.some((e) => e.lootKind === 'food_roast_feast')).toBe(true);
      } else if (twist === 'mini_boss_brawl') {
        expect(
          world.pve!.pendingSpawns.some(
            (s) => s.archetypeId === 'bastion_knight' && s.role === 'miniboss',
          ),
        ).toBe(true);
      } else if (twist === 'tax_collector_raid') {
        expect(
          world.pve!.pendingSpawns.some(
            (s) => s.archetypeId === 'treasure_mimic' && s.role === 'elite',
          ),
        ).toBe(true);
      }
    }
  });
});
