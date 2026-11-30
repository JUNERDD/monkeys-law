import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_COMBATANTS,
  MAX_PLAYERS,
  MAX_PVE_HERO_STOCKS,
  PHASE_DURATIONS,
  PROP_RESPAWN_MAX_SEC,
  RoomStatePayloadSchema,
  ServerSnapshotSchema,
  TICK_RATE,
  UP_SPECIAL_COOLDOWN_SEC,
  computeSquadRelicBonuses,
  getCampaignMission,
  getPveScrollStage,
  isMainChapterId,
  type CampaignMissionId,
  type DifficultyLevel,
  type LlmStatusSummary,
  type ModRuntimePort,
} from '@monkeys-law/shared';

const TEST_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};
import { startPlayerUpSpecial } from '../sim/combat/upSpecials.js';
import { stepPropsAndCollisions } from '../sim/destruction.js';
import {
  CircuitBreaker,
  MERCY_COURIER_DURATION_SEC,
  MatchMachine,
  ResourceQuotaTracker,
  addPlayerUltimateCharge,
  applyCombatHit,
  applyModCommands,
  applyWeaponGrantToPlayer,
  assertWorldFinite,
  buildServerSnapshot,
  createEmptyTickPhysicsEvents,
  createStageItemEntity,
  damageDestructiblePlatform,
  damageProp,
  detonateBombEntity,
  finalizePveEnemyDefeat,
  findPlatform,
  findPlayer,
  ingestPlayerInput,
  recomputeAllModifiers,
  resolveActiveAttackHitboxes,
  reviveDownedHeroesOnWaveClear,
  startPlayerDownSpecial,
  startPlayerUltimate,
  stepCombatProjectiles,
  stepPhysics,
  stepPlayerUltimate,
  stepPropRespawner,
  type MatchSideEffect,
} from '../index.js';

function createPveMachine(opts?: {
  missionId?: CampaignMissionId;
  difficulty?: DifficultyLevel;
  playerCount?: number;
  seed?: number;
}) {
  const missionId = opts?.missionId ?? 'ch1_crownhold_keep';
  const difficulty = opts?.difficulty ?? 'normal';
  const playerCount = opts?.playerCount ?? 1;
  const machine = new MatchMachine({
    roomId: `pve_${missionId}_${difficulty}`,
    roomCode: 'PVE1',
    matchSeed: opts?.seed ?? 4242,
    config: {
      matchMode: getCampaignMission(missionId).isSideQuest ? 'pve_side_quest' : 'pve_campaign',
      campaignMissionId: missionId,
      difficulty,
      stocks: 3,
      autoFillBots: false,
    },
  });

  const fighters = ['bramble', 'voltbean', 'aubergoliath', 'peachy', 'zestlock', 'gilded'] as const;
  for (let i = 0; i < playerCount; i++) {
    machine.addPlayer({
      id: `h${i + 1}`,
      name: `Hero${i + 1}`,
      fighterId: fighters[i % fighters.length]!,
      isBot: false,
    });
  }
  return machine;
}

function advanceTicks(machine: MatchMachine, ticks: number): MatchSideEffect[] {
  const collected: MatchSideEffect[] = [];
  for (let t = 0; t < ticks; t++) {
    const res = machine.tick();
    assertWorldFinite(machine.world);
    collected.push(...res.sideEffects);
  }
  return collected;
}

function enterWaveActive(machine: MatchMachine, hostId = 'h1'): MatchSideEffect[] {
  const effects: MatchSideEffect[] = [];
  if (machine.getPhase() === 'LOBBY_WARMUP') {
    const started = machine.startMatch();
    expect(started.ok).toBe(true);
    effects.push(...machine.drainPendingSideEffects());
  }
  if (machine.getPhase() === 'STORY_BRIEFING') {
    const skipped = machine.skipStory(hostId);
    expect(skipped.ok).toBe(true);
    effects.push(...machine.drainPendingSideEffects());
  }
  const introTicks = PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3;
  effects.push(...advanceTicks(machine, introTicks));
  return effects;
}

function triggerCurrentBeltZone(machine: MatchMachine): MatchSideEffect[] {
  const pve = machine.world.pve;
  if (!pve || pve.stageStyle !== 'belt_scroll' || !isMainChapterId(pve.missionId)) {
    return [];
  }
  if (pve.scrollZoneActive) {
    return [];
  }
  const spec = getPveScrollStage(pve.missionId);
  const zone = spec.zones[pve.scrollZoneIndex];
  if (!zone) {
    return [];
  }
  const hero =
    machine.world.players.find((p) => p.team === 'heroes' && p.lifecycle === 'ALIVE') ??
    machine.world.players.find((p) => p.team === 'heroes');
  if (hero) {
    hero.x = zone.triggerX + 30;
    hero.y = spec.beltPlane.groundY - hero.radius;
    hero.z = 0;
    hero.vx = 0;
    hero.vy = 0;
  }
  return advanceTicks(machine, 2);
}

function clearCurrentWave(machine: MatchMachine): MatchSideEffect[] {
  const pve = machine.world.pve;
  if (!pve) return [];
  const effects: MatchSideEffect[] = [];
  if (pve.stageStyle === 'belt_scroll' && isMainChapterId(pve.missionId)) {
    effects.push(...triggerCurrentBeltZone(machine));
  }
  const hero = machine.world.players.find((p) => p.team === 'heroes' && p.role === 'hero')!;
  const events = createEmptyTickPhysicsEvents();

  if (pve.stageStyle === 'belt_scroll' && isMainChapterId(pve.missionId)) {
    const spec = getPveScrollStage(pve.missionId);
    const zone = spec.zones[pve.scrollZoneIndex];
    if (zone) {
      const blockers = machine.world.arena.props.filter(
        (pr) =>
          (pr.kind === 'castle_gate' || pr.corrupted) &&
          pr.x >= zone.lockMinX - 80 &&
          pr.x <= zone.lockMaxX + 120,
      );
      for (const b of blockers) {
        damageProp(machine.world, b, 5000, 0, 0, hero.id, events);
      }
    }
  } else if (pve.waveKind === 'crystal_purge') {
    const corrupted = machine.world.arena.props.filter((pr) => pr.corrupted);
    for (const c of corrupted) {
      damageProp(machine.world, c, 500, 0, 0, hero.id, events);
    }
  }

  effects.push(...clearAllActiveEnemiesByHp(machine), ...advanceTicks(machine, 3));
  return effects;
}

function clearAllBeltZones(machine: MatchMachine): MatchSideEffect[] {
  const effects: MatchSideEffect[] = [];
  for (let guard = 0; guard < 12 && machine.getPhase() === 'ROUND_ACTIVE'; guard++) {
    effects.push(...triggerCurrentBeltZone(machine));
    effects.push(...clearCurrentWave(machine));
  }
  return effects;
}

function advanceToBeltBossZone(machine: MatchMachine): void {
  for (let guard = 0; guard < 10 && machine.getPhase() === 'ROUND_ACTIVE'; guard++) {
    triggerCurrentBeltZone(machine);
    if (machine.world.pve?.waveKind === 'boss_battle') {
      return;
    }
    clearCurrentWave(machine);
  }
}

function advanceToBeltZoneWithEnemy(machine: MatchMachine, enemyKind: string): void {
  const pve = machine.world.pve;
  if (!pve || !isMainChapterId(pve.missionId)) return;
  const spec = getPveScrollStage(pve.missionId);
  const targetIdx = spec.zones.findIndex(
    (z) =>
      z.spawns.some((s) => s.archetypeId === enemyKind) ||
      (z.reinforcementWaves ?? []).some((rw) => rw.spawns.some((s) => s.archetypeId === enemyKind)),
  );
  if (targetIdx < 0) return;
  for (let guard = 0; guard < 10 && pve.scrollZoneIndex < targetIdx; guard++) {
    clearCurrentWave(machine);
  }
  triggerCurrentBeltZone(machine);
}

function clearAllActiveEnemiesByHp(machine: MatchMachine): MatchSideEffect[] {
  const hero = machine.world.players.find((p) => p.team === 'heroes' && p.role === 'hero')!;
  const events = createEmptyTickPhysicsEvents();
  const waveIndex = machine.world.pve?.waveIndex;
  const effects: MatchSideEffect[] = [];
  // Flush pending staggered spawns, timed reinforcementWaves, and outpost_defense holdout timers
  for (let guard = 0; guard < 35; guard++) {
    if (machine.getPhase() !== 'ROUND_ACTIVE') {
      break;
    }
    const enemies = machine.world.players.filter((p) => p.team === 'enemies');
    for (const enemy of enemies) {
      enemy.invulnTicks = 0;
      enemy.counterStanceTicks = 0;
      enemy.actionState = 'idle';
      applyCombatHit(machine.world, events, {
        attacker: hero,
        victim: enemy,
        damage: Math.max(5000, enemy.maxHp + 500),
        baseKb: 100,
        kbScaling: 100,
        dirX: 1,
        dirY: -0.5,
        attackKind: 'side_smash',
        ignoreShield: true,
        ignoreCounter: true,
      });
    }
    const pve = machine.world.pve;
    const noEnemies = machine.world.players.every((p) => p.team !== 'enemies');
    const pendingReinforcements =
      pve?.scrollZoneTriggeredReinforcements.some((done) => !done) ?? false;
    const pendingHoldout = (pve?.scrollZoneHoldoutRemainingSec ?? 0) > 0;
    if (
      pve &&
      pve.pendingSpawns.length === 0 &&
      noEnemies &&
      !pendingReinforcements &&
      !pendingHoldout &&
      (pve.stageStyle !== 'belt_scroll' || !pve.scrollZoneActive)
    ) {
      break;
    }
    for (const h of machine.world.players) {
      if (h.team === 'heroes') {
        h.invulnTicks = Math.max(h.invulnTicks, 65);
      }
    }
    for (let i = 0; i < TICK_RATE; i++) {
      effects.push(...machine.tick().sideEffects);
      if (machine.getPhase() !== 'ROUND_ACTIVE' || machine.world.pve?.waveIndex !== waveIndex) {
        return effects;
      }
    }
  }
  return effects;
}

describe('Online Co-op PvE Campaign Engine (@monkeys-law/engine)', () => {
  it('supports solo 1P & 4P co-op start, auto-syncs chapter mapId, enforces host auth, applies dynamic story briefing, and disables PvP Sudden Death', () => {
    const machine = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2 });

    // Auto-sync mapId when switching campaignMissionId in LOBBY_WARMUP
    machine.updateConfig({ campaignMissionId: 'ch4_frostpeak_glacier' });
    expect(machine.getConfig().mapId).toBe('frostpeak_glacier');
    expect(machine.world.arena.mapId).toBe('frostpeak_glacier');
    machine.updateConfig({ campaignMissionId: 'ch1_crownhold_keep' });
    expect(machine.getConfig().mapId).toBe('crownhold_keep');

    // Non-host rejected on syncCampaignProgress
    expect(
      machine.syncCampaignProgress('h2', {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
      }),
    ).toEqual({ ok: false, reason: 'UNAUTHORIZED' });

    // Start PvE match -> STORY_BRIEFING + PVE_STORY_BRIEFING_REQUESTED side effect
    expect(machine.startMatch().ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    const startEffects = machine.drainPendingSideEffects();
    const storyReq = startEffects.find((e) => e.type === 'PVE_STORY_BRIEFING_REQUESTED');
    expect(storyReq).toBeDefined();
    expect(storyReq?.type === 'PVE_STORY_BRIEFING_REQUESTED' && storyReq.squadNames).toEqual([
      'Hero1',
      'Hero2',
    ]);

    // Stale epoch rejected; matching epoch updates dialogueLines & storySource
    expect(
      machine.applyDynamicStoryBriefing('stale_epoch', {
        source: 'gemini',
        lines: [
          {
            speaker: 'Referee',
            speakerZh: '裁判',
            portraitId: 'referee',
            text: 'Stale',
            textZh: '过期',
          },
        ],
      }),
    ).toBe(false);

    if (storyReq?.type === 'PVE_STORY_BRIEFING_REQUESTED') {
      expect(
        machine.applyDynamicStoryBriefing(storyReq.epoch, {
          source: 'gemini',
          lines: [
            {
              speaker: 'Referee',
              speakerZh: '裁判',
              portraitId: 'referee',
              text: 'Hero1 and Hero2, breach Crownhold Keep!',
              textZh: 'Hero1 与 Hero2，突入王冠堡垒！',
            },
            {
              speaker: 'Warden Crag',
              speakerZh: '堡垒守卫克拉格',
              portraitId: 'boss_warden_crag',
              text: 'None shall pass!',
              textZh: '无人可通过！',
            },
          ],
        }),
      ).toBe(true);
    }

    // Non-host rejected on advanceStory & skipStory
    expect(machine.advanceStory('h2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.skipStory('h2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });

    // Host advances dialogue line 0 -> 1, then final line -> ROUND_INTRO
    expect(machine.advanceStory('h1').ok).toBe(true);
    expect(machine.world.pve?.dialogueIndex).toBe(1);
    expect(machine.world.pve?.storySource).toBe('gemini');
    expect(machine.advanceStory('h1').ok).toBe(true);
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    // Solo 1P PvE starts cleanly and NEVER ends via PvP contendersCount<=1 or Sudden Death!
    const solo = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1 });
    enterWaveActive(solo);
    expect(solo.getPhase()).toBe('ROUND_ACTIVE');
    expect(solo.world.players.filter((p) => p.team === 'heroes').length).toBe(1);
    solo.world.phaseTimeLeftSec = 0.05;
    advanceTicks(solo, 90); // > 2s KO beat + timer past 0
    expect(solo.getPhase()).toBe('ROUND_ACTIVE');
    expect(solo.world.arena.suddenDeath).toBe(false);
  });

  it('enforces zero friendly-fire across melee, projectiles, bombs, crystals, barrels, zones, ultimates, counters & solid push', () => {
    const machine = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2 });
    enterWaveActive(machine);
    triggerCurrentBeltZone(machine);

    const h1 = findPlayer(machine.world, 'h1')!;
    const h2 = findPlayer(machine.world, 'h2')!;
    const enemy = machine.world.players.find((p) => p.team === 'enemies')!;
    expect(h1.team).toBe('heroes');
    expect(h2.team).toBe('heroes');
    expect(enemy.team).toBe('enemies');

    h1.invulnTicks = 0;
    h2.invulnTicks = 0;
    enemy.invulnTicks = 0;
    h1.damagePct = 40;
    h2.damagePct = 40;
    h1.x = 700;
    h1.y = 140;
    h1.z = 0;
    h2.x = 730;
    h2.y = 140;
    h2.z = 0;
    enemy.z = 0;
    h1.vx = 0;
    h1.vy = 0;
    h2.vx = 0;
    h2.vy = 0;

    const events = createEmptyTickPhysicsEvents();

    // 1. Direct combat hit + active melee hitbox
    const ffOutcome = applyCombatHit(machine.world, events, {
      attacker: h1,
      victim: h2,
      damage: 25,
      baseKb: 500,
      kbScaling: 400,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
    });
    expect(ffOutcome).toBe('ignored');
    expect(h2.damagePct).toBe(40);
    expect(h2.vx).toBe(0);

    h1.actionState = 'jab_1';
    h1.actionTick = 3;
    h1.actionDurationTicks = 10;
    h1.facing = 1;
    h1.attackHitTargets.clear();
    resolveActiveAttackHitboxes(machine.world, events);
    expect(h2.damagePct).toBe(40);

    // 2. Projectile passes through teammate without damaging or consuming
    machine.world.entities.push({
      id: 'test_proj_ff',
      ownerModId: '__engine__',
      kind: 'volt_bolt',
      projectileKind: 'volt_bolt',
      ownerPlayerId: h1.id,
      x: h2.x,
      y: h2.y,
      vx: 500,
      vy: 0,
      radius: 14,
      solid: false,
      static: false,
      bounciness: 0,
      color: '#FACC15',
      emoji: '⚡',
      ttl: 1.5,
      tag: 'volt_bolt',
      persistent: false,
      damage: 20,
      baseKb: 300,
      kbScaling: 300,
    });
    const removed = new Set<string>();
    stepCombatProjectiles(machine.world, events, removed);
    expect(h2.damagePct).toBe(40);
    expect(removed.has('test_proj_ff')).toBe(false);

    // 3. Thrown bomb detonation damages hostile enemy, ZERO damage to allied hero
    enemy.x = 745;
    enemy.y = 140;
    enemy.z = 0;
    const enemyHpBefore = enemy.hp;
    detonateBombEntity(
      machine.world,
      {
        id: 'test_bomb_ff',
        ownerModId: '__engine__',
        kind: 'thrown_bomb',
        projectileKind: 'thrown_bomb',
        ownerPlayerId: h1.id,
        x: 720,
        y: 140,
        z: 0,
        vx: 0,
        vy: 0,
        radius: 16,
        solid: false,
        static: false,
        bounciness: 0.4,
        color: '#F97316',
        emoji: '💣',
        ttl: 0.1,
        tag: 'thrown_bomb',
        persistent: false,
        blastRadius: 140,
        damage: 24,
        baseKb: 420,
        kbScaling: 350,
      },
      events,
      removed,
    );
    expect(h2.damagePct).toBe(40);
    expect(enemy.hp).toBeLessThan(enemyHpBefore);

    // 4. Crystal shatter heals nearby co-op ally and applies ZERO knockback to ally
    const crystal = machine.world.arena.props.find((pr) => pr.kind === 'crystal')!;
    if (crystal) {
      crystal.x = 725;
      crystal.y = 140;
      crystal.z = 0;
      damageProp(machine.world, crystal, 200, 0, 0, h1.id, events);
      expect(h2.damagePct).toBeLessThan(40); // healed!
      expect(h2.vx).toBe(0);
    }

    // 5. Barrel explosion owned by h1 deals ZERO damage to h2
    const h2DmgBeforeBarrel = h2.damagePct;
    const barrel = machine.world.arena.props.find((pr) => pr.kind === 'barrel');
    if (barrel) {
      barrel.x = 730;
      barrel.y = 140;
      barrel.z = 0;
      damageProp(machine.world, barrel, 500, 0, 0, h1.id, events);
      expect(h2.damagePct).toBe(h2DmgBeforeBarrel);
    }

    // 6. Thorn Counter splash triggered by enemy hit deals ZERO damage to nearby ally h2
    h1.fighterId = 'bramble';
    h1.counterStanceTicks = 10;
    h2.x = h1.x + 25;
    h2.y = h1.y;
    applyCombatHit(machine.world, events, {
      attacker: enemy,
      victim: h1,
      damage: 10,
      baseKb: 200,
      kbScaling: 200,
      dirX: -1,
      dirY: -0.5,
      attackKind: 'jab_1',
    });
    expect(h2.damagePct).toBe(h2DmgBeforeBarrel);

    // 7. Acid Pool zone & Ultimate (crimson_flurry) deal ZERO damage to ally h2
    h1.fighterId = 'zestlock';
    h1.downSpecialCooldown = 0;
    startPlayerDownSpecial(machine.world, h1, 0, events);
    const acidPool = machine.world.zones.find((z) => z.visualKind === 'acid_pool');
    if (acidPool) {
      acidPool.x = h2.x;
      acidPool.y = h2.y;
      acidPool.damageTimer = 0.01;
    }
    stepPhysics(machine.world);
    expect(h2.damagePct).toBe(h2DmgBeforeBarrel);

    h1.fighterId = 'bramble';
    h1.ultimateCharge = 100;
    h1.ultimateActiveTicks = 0;
    startPlayerUltimate(machine.world, h1, 1, events);
    h1.actionTick = 6;
    stepPlayerUltimate(machine.world, h1, events);
    expect(h2.damagePct).toBe(h2DmgBeforeBarrel);

    // 8. Solid push separation between overlapping allies applies horizontal separation with ZERO knockback impulse
    h1.x = 0;
    h1.y = 140;
    h2.x = 10;
    h2.y = 140;
    h1.vx = 300;
    h2.vx = -300;
    h1.dashTimer = 0.2;
    const collideEvs = stepPhysics(machine.world).collideEvents;
    expect(
      collideEvs.some(
        (ev) =>
          (ev.playerAId === h1.id && ev.playerBId === h2.id) ||
          (ev.playerAId === h2.id && ev.playerBId === h1.id),
      ),
    ).toBe(false);
  });

  it('keeps a moving hero and a buffered attack live on the last KO while rescuing a downed teammate', () => {
    const machine = createPveMachine({ missionId: 'sq_sprite_sanctuary', playerCount: 2 });
    enterWaveActive(machine);
    const world = machine.world;
    const hero = findPlayer(world, 'h1')!;
    const ally = findPlayer(world, 'h2')!;
    const enemies = world.players.filter((p) => p.team === 'enemies');
    const lastEnemy = enemies.pop()!;
    for (const enemy of enemies) finalizePveEnemyDefeat(world, enemy, null, 'hp');
    lastEnemy.x = world.arena.blastZone.right + 160;

    const loot = createStageItemEntity(world, 'hammer', -500, -150);
    const hazard = { ...loot, id: 'enemy_hammer', ownerTeam: 'enemies' as const };
    world.entities.push(loot, hazard);
    ally.lifecycle = 'ELIMINATED';
    ally.stocks = 0;
    hero.damagePct = 37;
    hero.stocks = 2;
    hero.upSpecialCooldown = 3;
    hero.grounded = false;
    hero.standingPlatformId = null;
    hero.x = 40;
    hero.y = world.arena.playableBounds.top + 80;
    hero.vx = 180;
    hero.vy = -240;
    hero.hitstunTicks = 2;
    const position = { x: hero.x, y: hero.y };
    const input = { moveX: 1, moveY: 0, jump: false, special: false, shield: false };
    machine.ingestInput(hero.id, { ...input, seq: 1, attack: true });
    machine.ingestInput(hero.id, { ...input, seq: 2, attack: false });
    const cleared = machine.tick();

    expect(cleared.phaseChanged).toBe(false);
    expect(cleared.roomStateChanged).toBe(true);
    expect(cleared.snapshot).toMatchObject({
      phase: 'ROUND_ACTIVE',
      round: 2,
      roundTick: 0,
      phaseTimeLeftSec: 0,
      pveState: { waveIndex: 2, enemiesRemaining: 4, objective: { kind: 'beacon_holdout' } },
    });
    expect(cleared.snapshot.events.some((event) => event.k === 'ko_burst')).toBe(true);
    expect(
      cleared.snapshot.events.some(
        (event) =>
          ((event.k === 'voice' || event.k === 'sfx') &&
            [
              'countdown_tick',
              'countdown_go',
              'announce_ready',
              'announce_fight',
              'event_alert',
              'announce_wave_start',
            ].includes(event.id)) ||
          (event.k === 'announce' && event.voiceId === 'announce_wave_start'),
      ),
    ).toBe(false);
    expect(ally).toMatchObject({ lifecycle: 'ALIVE', stocks: 1 });
    expect(world.entities).toContain(loot);
    expect(world.entities).not.toContain(hazard);
    expect(hero).toMatchObject({ lifecycle: 'ALIVE', damagePct: 37, stocks: 2, hitstunTicks: 1 });
    expect(hero.x).toBeGreaterThan(position.x);
    expect(hero.y).toBeLessThan(position.y);
    expect(hero.vx).toBeGreaterThan(0);
    expect(hero.vy).toBeLessThan(0);
    expect(hero.upSpecialCooldown).toBeGreaterThan(2.9);
    expect(hero.upSpecialCooldown).toBeLessThan(3);
    expect(hero.actionBuffers.attack.ticksLeft).toBeGreaterThan(0);

    const next = machine.tick().snapshot;
    expect(next.tick).toBe(cleared.snapshot.tick + 1);
    expect(next.players.find((p) => p.id === hero.id)).toMatchObject({
      actionState: 'forward_air',
      lastAckSeq: 2,
    });
    expect(hero.actionBuffers.attack.ticksLeft).toBe(0);
  });

  it('implements dual minion KO (HP + ring-out), Boss 20% ring-out break anti-cheese, Phase 2 enrage, and Hard/Nightmare boss mutator delivery', () => {
    // Arena trial shrine covers ring-out minion KO, consecutive waves and Boss 20% ring-out break.
    const arenaMachine = createPveMachine({
      missionId: 'sq_sprite_sanctuary',
      difficulty: 'hard',
      playerCount: 2,
    });
    enterWaveActive(arenaMachine);

    // Ring-out a minion cleanly without deducting hero stocks
    const heroStocksBefore = findPlayer(arenaMachine.world, 'h1')!.stocks;
    const minion = arenaMachine.world.players.find((p) => p.team === 'enemies')!;
    expect(minion).toBeDefined();
    const defeatedBefore = arenaMachine.world.pve!.enemiesDefeatedInWave;
    minion.x = arenaMachine.world.arena.blastZone.right + 120;
    advanceTicks(arenaMachine, 2);
    expect(findPlayer(arenaMachine.world, minion.id)).toBeUndefined();
    expect(arenaMachine.world.pve!.enemiesDefeatedInWave).toBeGreaterThan(defeatedBefore);
    expect(findPlayer(arenaMachine.world, 'h1')!.stocks).toBe(heroStocksBefore);

    // Clear Wave 1 (elimination) -> Wave 2 (beacon_holdout) -> Wave 3 (boss_battle)
    clearCurrentWave(arenaMachine);
    expect(arenaMachine.getPhase()).toBe('ROUND_ACTIVE');
    expect(arenaMachine.world.pve!.waveIndex).toBe(2);
    clearCurrentWave(arenaMachine);
    expect(arenaMachine.getPhase()).toBe('ROUND_ACTIVE');
    expect(arenaMachine.world.pve!.waveIndex).toBe(3);

    const arenaBoss = arenaMachine.world.players.find((p) => p.role === 'boss')!;
    expect(arenaBoss).toBeDefined();
    expect(arenaBoss.bossPhase).toBe(1);
    const fullArenaBossHp = arenaBoss.maxHp;

    // Boss Ring-Out Break: deals -20% maxHp, NEVER instant-kills, resets damagePct, slams back to center dais!
    arenaBoss.damagePct = 140;
    arenaBoss.x = arenaMachine.world.arena.blastZone.right + 150;
    advanceTicks(arenaMachine, 2);
    expect(findPlayer(arenaMachine.world, arenaBoss.id)).toBeDefined();
    expect(arenaBoss.hp).toBeLessThanOrEqual(Math.ceil(fullArenaBossHp * 0.8) + 1);
    expect(arenaBoss.hp).toBeGreaterThan(fullArenaBossHp * 0.65);
    expect(arenaBoss.damagePct).toBeLessThanOrEqual(60);
    expect(Math.abs(arenaBoss.x)).toBeLessThanOrEqual(
      arenaMachine.world.arena.spawnCorridorHalfWidth + 20,
    );

    // Part B: Belt-scroll main chapter (`ch1_crownhold_keep`) seamless zone progression, Phase 2 enrage & Boss Chaos Mutator delivery!
    const machine = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      difficulty: 'hard',
      playerCount: 2,
    });
    enterWaveActive(machine);
    // Clear Zone 0 (ambush) & Zone 1 (gate_breach) seamlessly without WAVE_CLEAR freeze, then advance to Boss Arena
    clearCurrentWave(machine);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.pve?.scrollBounds?.goArrow).toBe(true);
    clearCurrentWave(machine);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.pve?.scrollBounds?.goArrow).toBe(true);
    advanceToBeltBossZone(machine);

    const boss = machine.world.players.find((p) => p.role === 'boss')!;
    expect(boss).toBeDefined();
    expect(boss.bossPhase).toBe(1);
    const fullBossHp = boss.maxHp;

    // Drop boss below 50% HP -> Phase 2 Enrage + Boss Mutator emits PVE_BOSS_MUTATOR_REQUESTED!
    const hero = findPlayer(machine.world, 'h1')!;
    boss.invulnTicks = 0;
    const events = createEmptyTickPhysicsEvents();
    applyCombatHit(machine.world, events, {
      attacker: hero,
      victim: boss,
      damage: fullBossHp * 0.55,
      baseKb: 100,
      kbScaling: 100,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(boss.bossPhase).toBe(2);
    expect(boss.bossEnraged).toBe(true);
    expect(
      machine.world.events.some((e) => e.k === 'voice' && e.id === 'announce_boss_enrage'),
    ).toBe(true);

    // Drain enrage side effect on next tick & install the Boss Chaos Mutator!
    const enrageEffects = advanceTicks(machine, 1);
    const mutatorReq = enrageEffects.find((e) => e.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(mutatorReq).toBeDefined();
    if (mutatorReq?.type === 'PVE_BOSS_MUTATOR_REQUESTED') {
      const installed = machine.installBossMutator(mutatorReq.epoch, {
        meta: {
          id: 'boss_mut_gravity',
          title: 'Gravity Crush',
          titleZh: '重力碾压',
          category: 'physics',
          iconEmoji: '👑',
          fairnessMode: 'symmetric',
          monkeyPawNote: 'Heavy arena gravity!',
          monkeyPawNoteZh: '重压来袭！',
        },
        code: 'export function onTick() {}',
      });
      expect(installed).toBe(true);
      expect(machine.getActiveRules().length).toBe(1);
    }

    // Finish boss -> CHAPTER_COMPLETE with 3 relic choices & next chapter ch_1b_river_rapids!
    clearCurrentWave(machine);
    expect(machine.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(machine.world.pve?.relicChoices.length).toBe(3);
    expect(machine.world.pve?.nextMissionId).toBe('ch_1b_river_rapids');
  });

  it('exercises all encounter kinds across arena shrines (elimination, crystal_purge, beacon_holdout, mirror_duel, boss_battle) and belt-scroll zones (ambush, gate_breach, miniboss_lock, mimic, boss_arena)', () => {
    const ev = createEmptyTickPhysicsEvents();

    // 1. Arena elimination + crystal_purge (`sq_forge_trials` W1..W2)
    const sqForge = createPveMachine({ missionId: 'sq_forge_trials', playerCount: 1 });
    enterWaveActive(sqForge);
    expect(sqForge.world.pve?.waveKind).toBe('elimination');
    clearCurrentWave(sqForge);
    expect(sqForge.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqForge.world.pve?.waveKind).toBe('crystal_purge');
    const corrupted = sqForge.world.arena.props.filter((pr) => pr.corrupted);
    expect(corrupted.length).toBeGreaterThanOrEqual(3);
    const enemyForge = sqForge.world.players.find((p) => p.team === 'enemies');
    const heroForge = findPlayer(sqForge.world, 'h1')!;
    // Enemies cannot damage their own corrupted crystals
    if (enemyForge) {
      expect(damageProp(sqForge.world, corrupted[0]!, 500, 0, 0, enemyForge.id, ev)).toBe(false);
    }
    for (const c of corrupted) {
      damageProp(sqForge.world, c, 500, 0, 0, heroForge.id, ev);
    }
    advanceTicks(sqForge, 2);
    // Enemies remain -> crystal_purge switches objective to clearing remaining enemies and stays ROUND_ACTIVE
    expect(sqForge.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqForge.world.pve?.waveObjectiveLabel).toBe('Defeat Remaining Enemies');
    clearAllActiveEnemiesByHp(sqForge);
    advanceTicks(sqForge, 2);
    expect(sqForge.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqForge.world.pve?.waveIndex).toBe(3);

    // 2. Arena beacon_holdout (`sq_sprite_sanctuary` W2 — untimed; clears only once all assaulting enemies are defeated)
    const sqBeacon = createPveMachine({ missionId: 'sq_sprite_sanctuary', playerCount: 1 });
    enterWaveActive(sqBeacon);
    clearCurrentWave(sqBeacon);
    expect(sqBeacon.world.pve?.waveKind).toBe('beacon_holdout');
    expect(sqBeacon.world.pve?.waveTimeLeftSec).toBeNull();
    expect(buildServerSnapshot(sqBeacon.world).pveState?.objective?.timeLeftSec).toBeUndefined();
    expect(sqBeacon.world.zones.some((z) => z.id === sqBeacon.world.pve?.beaconZoneId)).toBe(true);
    clearCurrentWave(sqBeacon);
    expect(sqBeacon.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqBeacon.world.pve?.waveKind).toBe('boss_battle');

    // 3. Belt-scroll miniboss_lock + treasure_mimic (`ch4_frostpeak_glacier` — seamless GO! transition)
    const ch4 = createPveMachine({ missionId: 'ch4_frostpeak_glacier', playerCount: 1 });
    enterWaveActive(ch4);
    clearCurrentWave(ch4);
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    expect(ch4.world.pve?.scrollBounds?.goArrow).toBe(true);
    advanceToBeltZoneWithEnemy(ch4, 'treasure_mimic');
    expect(ch4.world.pve?.waveTimeLeftSec).toBeNull();
    expect(buildServerSnapshot(ch4.world).pveState?.objective?.timeLeftSec).toBeUndefined();
    expect(ch4.world.players.some((p) => p.enemyKind === 'treasure_mimic')).toBe(true);
    expect(ch4.world.players.some((p) => p.role === 'miniboss')).toBe(true);
    clearCurrentWave(ch4);
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    expect(ch4.world.pve?.scrollBounds?.goArrow).toBe(true);

    // 4. mirror_duel (sq_shadow_mirror Wave 1 — clones hero fighterIds!)
    const mirror = createPveMachine({ missionId: 'sq_shadow_mirror', playerCount: 2 });
    enterWaveActive(mirror);
    expect(mirror.world.pve?.waveKind).toBe('mirror_duel');
    const mirrors = mirror.world.players.filter((p) => p.enemyKind === 'dark_clone');
    expect(mirrors.length).toBeGreaterThanOrEqual(2);
    expect(mirrors.some((m) => m.fighterId === 'bramble')).toBe(true);
    expect(mirrors.some((m) => m.fighterId === 'voltbean')).toBe(true);
  });

  it('triggers all 6 interactive Easter eggs & unlocks Ch 8 Archon Null Phase 3B True Ending', () => {
    const ev = createEmptyTickPhysicsEvents();

    // Egg 1: easter_golden_paw (crownhold_keep)
    const m1 = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1 });
    enterWaveActive(m1);
    const paw = m1.world.arena.props.find((pr) => pr.anchorId === 'egg_golden_paw')!;
    expect(paw).toBeDefined();
    const entitiesBefore = m1.world.entities.length;
    damageProp(m1.world, paw, 200, 0, 0, 'h1', ev);
    expect(m1.world.pve?.discoveredSecrets).toContain('easter_golden_paw');
    expect(m1.world.entities.length).toBeGreaterThanOrEqual(entitiesBefore + 3);

    // Egg 2: easter_arcade_ghost (neon_arcade)
    const m6 = createPveMachine({ missionId: 'ch6_neon_arcade', playerCount: 1 });
    enterWaveActive(m6);
    for (const aid of ['egg_arcade_triad_1', 'egg_arcade_triad_2', 'egg_arcade_triad_3']) {
      const crystal = m6.world.arena.props.find((pr) => pr.anchorId === aid)!;
      expect(crystal).toBeDefined();
      damageProp(m6.world, crystal, 200, 0, 0, 'h1', ev);
    }
    expect(m6.world.pve?.discoveredSecrets).toContain('easter_arcade_ghost');
    expect(m6.world.entities.some((e) => e.label === 'DEV GHOST')).toBe(true);

    // Egg 3: easter_referee_tearoom (sky_citadel)
    const m3 = createPveMachine({ missionId: 'ch3_sky_citadel', playerCount: 1 });
    enterWaveActive(m3);
    const wall = findPlatform(m3.world, 'secret_tearoom_wall')!;
    expect(wall).toBeDefined();
    damageDestructiblePlatform(m3.world, wall, 500, wall.x, wall.y);
    expect(wall.state).toBe('broken');
    const h3 = findPlayer(m3.world, 'h1')!;
    h3.x = 1140;
    h3.y = 420;
    h3.vx = 0;
    h3.vy = 0;
    advanceTicks(m3, 2);
    expect(m3.world.pve?.discoveredSecrets).toContain('easter_referee_tearoom');

    // Egg 4: easter_mercy_courier (ch1 Zone 2 / waveIndex 2)
    clearCurrentWave(m1);
    expect(m1.world.pve?.waveIndex).toBe(2);
    triggerCurrentBeltZone(m1);
    const courier = m1.world.players.find((p) => p.role === 'courier')!;
    expect(courier).toBeDefined();
    expect(courier.team).toBe('neutral');
    // Keep enemy far away & hero idle for 12s so courier takes 0 hero damage
    const lockMin = m1.world.pve?.scrollBounds?.minX ?? 2050;
    const lockMax = m1.world.pve?.scrollBounds?.maxX ?? 3350;
    for (let t = 0; t < Math.ceil(MERCY_COURIER_DURATION_SEC * TICK_RATE) + 5; t++) {
      const h1m = findPlayer(m1.world, 'h1')!;
      h1m.x = lockMin + 80;
      h1m.y = 190;
      h1m.vx = 0;
      h1m.vy = 0;
      h1m.invulnTicks = 15;
      for (const enemy of m1.world.players) {
        if (enemy.team === 'enemies') {
          enemy.x = lockMax - 80;
          enemy.y = 190;
          enemy.vx = 0;
          enemy.vy = 0;
        }
      }
      m1.tick();
    }
    expect(m1.world.pve?.discoveredSecrets).toContain('easter_mercy_courier');
    expect(courier.team).toBe('heroes');
    expect(courier.role).toBe('ally');

    // Egg 5: easter_oracle_prophecy (frostpeak_glacier)
    const m4 = createPveMachine({ missionId: 'ch4_frostpeak_glacier', playerCount: 1 });
    enterWaveActive(m4);
    const monolith = m4.world.arena.props.find((pr) => pr.anchorId === 'egg_oracle_monolith')!;
    expect(monolith).toBeDefined();
    const h4 = findPlayer(m4.world, 'h1')!;
    h4.ultimateCharge = 0;
    h4.x = monolith.x;
    h4.y = monolith.y;
    h4.z = monolith.z ?? 0;
    const oracleEffects = advanceTicks(m4, 2);
    expect(m4.world.pve?.discoveredSecrets).toContain('easter_oracle_prophecy');
    expect(h4.ultimateCharge).toBeGreaterThanOrEqual(40);
    const oracleEff = oracleEffects.find((e) => e.type === 'PVE_ORACLE_TRIGGERED');
    expect(oracleEff).toBeDefined();
    if (oracleEff?.type === 'PVE_ORACLE_TRIGGERED') {
      expect(
        m4.applyOracleProphecy(oracleEff.epoch, {
          title: 'Starbound Omen',
          titleZh: '星界预言',
          text: 'Hero1 shall shatter the Null Sovereign.',
          textZh: 'Hero1 终将击碎虚无君主。',
          source: 'gemini',
        }),
      ).toBe(true);
      expect(m4.world.pve?.oracleProphecy?.title).toBe('Starbound Omen');
    }

    // Egg 6: easter_true_ending (Ch 8 Archon Null 3-Phase + Awakened 3B -> CAMPAIGN_VICTORY + keeper_of_secrets!)
    const m8 = createPveMachine({ missionId: 'ch8_astral_colosseum', playerCount: 2 });
    expect(
      m8.syncCampaignProgress('h1', {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: ['sq_sprite_sanctuary'],
        discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'],
      }).ok,
    ).toBe(true);
    enterWaveActive(m8);
    expect(m8.world.pve?.trueEndingUnlocked).toBe(true);

    // Advance Zones 0 -> 1 -> 2 -> 3 (Archon Null Boss Arena)
    const ch8Zones = getPveScrollStage('ch8_astral_colosseum').zones.length;
    for (let zi = 0; zi < ch8Zones - 1; zi++) {
      clearCurrentWave(m8);
    }
    triggerCurrentBeltZone(m8);
    expect(m8.world.pve?.waveIndex).toBe(ch8Zones);
    const archon = m8.world.players.find((p) => p.enemyKind === 'archon_null')!;
    expect(archon).toBeDefined();
    const h8 = findPlayer(m8.world, 'h1')!;
    archon.invulnTicks = 0;

    // Trigger Phase 2 (<= 66%) then Phase 3 Awakened (<= 33%)
    const h8DmgScale = Math.max(1, h8.mods.damageDealtMult);
    applyCombatHit(m8.world, ev, {
      attacker: h8,
      victim: archon,
      damage: (archon.maxHp * 0.4) / h8DmgScale,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(archon.bossPhase).toBe(2);

    // Clear Phase-2 transition i-frames before pushing into Phase 3B
    archon.invulnTicks = 0;
    applyCombatHit(m8.world, ev, {
      attacker: h8,
      victim: archon,
      damage: (archon.maxHp * 0.35) / h8DmgScale,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(archon.bossPhase).toBe(3);
    expect(m8.world.pve?.awakenedPhase3Triggered).toBe(true);

    // Defeat Archon Null -> CAMPAIGN_VICTORY + easter_true_ending + keeper_of_secrets award!
    clearCurrentWave(m8);
    expect(m8.getPhase()).toBe('CAMPAIGN_VICTORY');
    expect(m8.world.pve?.discoveredSecrets).toContain('easter_true_ending');
    const awards = m8.getAwards() ?? [];
    expect(awards.some((a) => a.id === 'boss_slayer')).toBe(true);
    expect(awards.some((a) => a.id === 'keeper_of_secrets')).toBe(true);
  });

  it('handles Squad Relic draft, stat application, side-quest detour return, co-op Revive Ring, Nightmare no-auto-revive, team wipe & retry preserving relics/secrets', () => {
    const machine = createPveMachine({
      missionId: 'ch2_emerald_canopy',
      difficulty: 'nightmare',
      playerCount: 2,
    });
    enterWaveActive(machine);

    // Discover golden paw secret before wiping so we can verify retry preserves secrets!
    const paw = machine.world.arena.props.find((pr) => pr.anchorId === 'egg_golden_paw')!;
    damageProp(machine.world, paw, 200, 0, 0, 'h1', createEmptyTickPhysicsEvents());
    expect(machine.world.pve?.discoveredSecrets).toContain('easter_golden_paw');

    // Down Hero 2 on Nightmare -> autoReviveSec is null (NO solo auto-revive!)
    const h1 = findPlayer(machine.world, 'h1')!;
    const h2 = findPlayer(machine.world, 'h2')!;
    h2.stocks = 1;
    h2.potions = 0;
    h2.y = machine.world.arena.blastZone.bottom + 80;
    advanceTicks(machine, 2);
    expect(h2.stocks).toBe(0);
    expect(h2.lifecycle).toBe('ELIMINATED');
    expect(h2.respawnTimer).toBe(0);

    // Keep h1 far from h2's downed position for 60 ticks -> h2 stays downed on Nightmare
    h1.x = h2.x + 420;
    h1.y = 140;
    advanceTicks(machine, 60);
    expect(h2.lifecycle).toBe('ELIMINATED');

    // Move h1 inside REVIVE_RING_RADIUS of h2 -> Co-op Revive Ring fills & rescues h2!
    h1.x = h2.x;
    h1.y = h2.y;
    h1.z = h2.z;
    h1.vx = 0;
    h1.vy = 0;
    for (let t = 0; t < 160; t++) {
      h1.x = h2.x;
      h1.y = h2.y;
      h1.z = h2.z;
      h1.invulnTicks = 10;
      for (const e of machine.world.players) {
        if (e.team === 'enemies') {
          e.x = h2.x + 600;
          e.y = 140;
        }
      }
      machine.tick();
      if (h2.lifecycle === 'ALIVE') break;
    }
    expect(h2.lifecycle).toBe('ALIVE');
    expect(h2.stocks).toBe(1);
    expect(machine.world.telemetry.byPlayer.get('h1')?.teammateRevives).toBeGreaterThanOrEqual(1);

    // Wave-Clear auto-revive check
    h2.stocks = 0;
    h2.lifecycle = 'ELIMINATED';
    reviveDownedHeroesOnWaveClear(machine.world);
    expect(h2.lifecycle).toBe('ALIVE');
    expect(h2.stocks).toBe(1);

    // Simultaneous Team Wipe -> CAMPAIGN_DEFEAT -> RETRY_CHAPTER preserves discovered secrets!
    h1.stocks = 1;
    h2.stocks = 1;
    h1.potions = 0;
    h2.potions = 0;
    h1.y = machine.world.arena.blastZone.bottom + 80;
    h2.y = machine.world.arena.blastZone.bottom + 80;
    advanceTicks(machine, 3);
    expect(machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    expect(machine.retryChapter('h2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.retryChapter('h1').ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    expect(machine.world.pve?.missionId).toBe('ch2_emerald_canopy');
    expect(machine.world.pve?.discoveredSecrets).toContain('easter_golden_paw');

    // Clear all belt-scroll zones of Ch 2 -> CHAPTER_COMPLETE -> PICK_RELIC -> detour side quest -> back to Ch 3!
    enterWaveActive(machine);
    clearAllBeltZones(machine);
    expect(machine.getPhase()).toBe('CHAPTER_COMPLETE');
    const choices = machine.world.pve!.relicChoices;
    expect(choices.length).toBe(3);
    expect(machine.world.pve?.unlockedSideQuestId).toBe('sq_sprite_sanctuary');

    // Invalid / non-host relic picks rejected
    expect(machine.pickRelic('h2', choices[0]!)).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.pickRelic('h1', choices[0]!).ok).toBe(true);
    expect(machine.pickRelic('h1', choices[1]!)).toEqual({ ok: false, reason: 'ALREADY_PICKED' });
    expect(machine.world.pve!.activeRelicIds).toContain(choices[0]!);

    // Verify relic weapon bonus uses application (relic_item_smith) & MAX_PVE_HERO_STOCKS cap
    machine.world.pve!.activeRelicIds.push('relic_item_smith', 'relic_titan_heart');
    machine.world.pve!.relicBonuses = {
      ...machine.world.pve!.relicBonuses,
      weaponBonusUses: 2,
      extraStocks: 10, // should still clamp hero stocks <= MAX_PVE_HERO_STOCKS
    };
    const heroForWeapon = findPlayer(machine.world, 'h1')!;
    applyWeaponGrantToPlayer(machine.world, heroForWeapon, 'katana');
    expect(heroForWeapon.heldItemUses).toBeGreaterThanOrEqual(6);

    // Detour to unlocked side quest -> complete all 3 waves -> grants relic_canopy_grace & returns to ch3_sky_citadel!
    expect(machine.nextChapter('h1', 'sq_sprite_sanctuary').ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    expect(machine.world.pve?.missionId).toBe('sq_sprite_sanctuary');
    expect(findPlayer(machine.world, 'h1')!.stocks).toBeLessThanOrEqual(MAX_PVE_HERO_STOCKS);

    enterWaveActive(machine);
    for (let w = 1; w <= 3; w++) {
      clearCurrentWave(machine);
    }
    expect(machine.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(machine.world.pve?.activeRelicIds).toContain('relic_canopy_grace');
    expect(machine.world.pve?.nextMissionId).toBe('ch3_sky_citadel');
  });

  it('keeps RoomStatePayload.players <= 6 while ServerSnapshot.players holds up to 16 active combatants and passes strict Zod validation', () => {
    const machine = createPveMachine({
      missionId: 'ch8_astral_colosseum',
      difficulty: 'nightmare',
      playerCount: 6,
    });
    enterWaveActive(machine);
    triggerCurrentBeltZone(machine);

    // Advance enough ticks for all wave enemies to spawn alongside 6 heroes
    advanceTicks(machine, 45);

    const snapRes = machine.tick();
    const roomState = machine.getRoomStatePayload(TEST_LLM_STATUS);

    expect(roomState.players.length).toBe(MAX_PLAYERS);
    expect(roomState.players.every((p) => p.id.startsWith('h'))).toBe(true);
    expect(roomState.pveState).toBeDefined();
    expect(RoomStatePayloadSchema.safeParse(roomState).success).toBe(true);

    expect(snapRes.snapshot.players.length).toBeGreaterThan(MAX_PLAYERS);
    expect(snapRes.snapshot.players.length).toBeLessThanOrEqual(MAX_ACTIVE_COMBATANTS);
    expect(snapRes.snapshot.pveState).toBeDefined();
    expect(ServerSnapshotSchema.safeParse(snapRes.snapshot).success).toBe(true);

    // Input ingestion and item pickups remain safe under 6P PvE
    expect(
      ingestPlayerInput(machine.world, 'h1', {
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: false,
        attack: true,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    machine.world.entities.push(
      createStageItemEntity(machine.world, 'peach_heal', 0, 120, '__map__'),
    );
    const qt = new ResourceQuotaTracker(0);
    const cb = new CircuitBreaker();
    void qt;
    void cb;
    advanceTicks(machine, 10);
    assertWorldFinite(machine.world);
  });

  it('executes mid-round Boss Mutator onRoundStart immediately, supports sq_monkey_archive W2 dual mutators, and fences stale async epochs across transitions', () => {
    const resetCalls: Array<{ round: number; seed: number; modId?: string }> = [];
    const roundStartCalls: string[] = [];
    const loadedCodes = new Map<string, string>();
    const mockRuntime: ModRuntimePort = {
      loadMod(modId, code) {
        loadedCodes.set(modId, code);
        return { ok: true, info: { modId, hooks: ['onRoundStart', 'onTick'], initCpuMs: 0.2 } };
      },
      resetRound(roundIndex, matchSeed, modId) {
        resetCalls.push({ round: roundIndex, seed: matchSeed, ...(modId ? { modId } : {}) });
      },
      hasHook(_modId, hook) {
        return hook === 'onRoundStart' || hook === 'onTick';
      },
      dispatchHook(modId, hook) {
        if (hook === 'onRoundStart') {
          roundStartCalls.push(modId);
          return {
            ok: true,
            cpuMs: 0.4,
            timedOut: false,
            oom: false,
            batchTooLarge: false,
            storeTooLarge: false,
            commands: [
              { type: 'setArenaRule', patch: { gravityY: 1450, themeTint: '#7C3AED' } },
              {
                type: 'spawnZone',
                id: `${modId}_void`,
                opts: {
                  x: 0,
                  y: 120,
                  radius: 140,
                  effect: 'gravity',
                  strength: 180,
                  color: '#7C3AED',
                  ttl: 12,
                  tag: 'boss_void',
                },
              },
              { type: 'announce', text: `ACTIVATED ${modId}`, tone: 'warning' },
            ],
          };
        }
        return {
          ok: true,
          cpuMs: 0.1,
          timedOut: false,
          oom: false,
          batchTooLarge: false,
          storeTooLarge: false,
          commands: [],
        };
      },
      unloadMod(modId) {
        loadedCodes.delete(modId);
      },
      disposeAll() {
        loadedCodes.clear();
      },
    };

    const machine = new MatchMachine({
      roomId: 'pve_archive_dual',
      roomCode: 'ARCH',
      matchSeed: 5150,
      modRuntime: mockRuntime,
      config: {
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_monkey_archive',
        difficulty: 'hard',
        stocks: 3,
        autoFillBots: false,
      },
    });
    machine.addPlayer({ id: 'h1', name: 'Hero1', fighterId: 'bramble', isBot: false });

    // Start -> advance 1 line -> late Gemini story briefing MUST be rejected when dialogueIndex > 0!
    machine.startMatch();
    const startEffs = machine.drainPendingSideEffects();
    const storyReq = startEffs.find((e) => e.type === 'PVE_STORY_BRIEFING_REQUESTED');
    expect(storyReq).toBeDefined();
    expect(machine.advanceStory('h1').ok).toBe(true);
    expect(machine.world.pve?.dialogueIndex).toBe(1);
    if (storyReq?.type === 'PVE_STORY_BRIEFING_REQUESTED') {
      expect(
        machine.applyDynamicStoryBriefing(storyReq.epoch, {
          source: 'gemini',
          lines: [
            {
              speaker: 'Referee',
              speakerZh: '裁判',
              portraitId: 'referee',
              text: 'Too late',
              textZh: '太晚了',
            },
          ],
        }),
      ).toBe(false);
    }

    // Enter Wave 1 -> verify PvE wave starts untimed (phaseTimeLeftSec === 0) and W1 mutator fires onRoundStart mid-round!
    const w1Effects = enterWaveActive(machine);
    expect(machine.world.phaseTimeLeftSec).toBe(0);
    expect(machine.world.pve?.waveTimeLeftSec).toBeNull();
    // Step 5 ticks so roundTick > 0 (simulating async worker compile finishing mid-round!)
    advanceTicks(machine, 5);
    expect(machine.world.roundTick).toBeGreaterThanOrEqual(5);

    const w1MutReq = w1Effects.find((e) => e.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(w1MutReq).toBeDefined();
    if (w1MutReq?.type === 'PVE_BOSS_MUTATOR_REQUESTED') {
      const ok = machine.installBossMutator(w1MutReq.epoch, {
        meta: {
          id: 'boss_mut_gravity_crush',
          title: 'Gravity Crush',
          titleZh: '重力碾压',
          category: 'physics',
          iconEmoji: '👑',
          fairnessMode: 'symmetric',
          monkeyPawNote: 'Heavy gravity!',
          monkeyPawNoteZh: '重压来袭！',
        },
        code: 'export function onRoundStart() {}',
      });
      expect(ok).toBe(true);
      // One-shot epoch consumption: replaying same epoch returns false
      expect(
        machine.installBossMutator(w1MutReq.epoch, {
          meta: {
            id: 'boss_mut_dup',
            title: 'Dup',
            category: 'physics',
            iconEmoji: '👑',
            fairnessMode: 'symmetric',
            monkeyPawNote: 'Dup',
          },
          code: 'export function onRoundStart() {}',
        }),
      ).toBe(false);
      // Immediate onRoundStart execution at roundTick > 0!
      expect(resetCalls.some((c) => c.modId === 'boss_mut_gravity_crush')).toBe(true);
      expect(roundStartCalls.filter((id) => id === 'boss_mut_gravity_crush').length).toBe(1);
      expect(machine.world.arena.gravityY).toBeGreaterThan(machine.world.arena.baseGravityY);
      expect(machine.world.arena.themeTint).toBe('#7C3AED');
      expect(machine.world.zones.some((z) => z.tag === 'boss_void')).toBe(true);
      // Subsequent ticks do NOT double-fire onRoundStart
      advanceTicks(machine, 3);
      expect(roundStartCalls.filter((id) => id === 'boss_mut_gravity_crush').length).toBe(1);
    }

    // Clear Wave 1 -> Wave 2 (sq_monkey_archive W2: Double Rule Chaos, mutatorCount = 2!)
    const w2Effects = clearCurrentWave(machine);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.pve?.waveIndex).toBe(2);

    const w2MutReqs = w2Effects.filter((e) => e.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(w2MutReqs.length).toBe(2);
    expect(resetCalls.filter((c) => c.round === 2 && !c.modId)).toHaveLength(1);
    expect(roundStartCalls.filter((id) => id === 'boss_mut_gravity_crush')).toHaveLength(2);
    const [reqA, reqB] = w2MutReqs;
    expect(
      reqA &&
        reqB &&
        reqA.type === 'PVE_BOSS_MUTATOR_REQUESTED' &&
        reqB.type === 'PVE_BOSS_MUTATOR_REQUESTED',
    ).toBe(true);

    // Install BOTH Wave 2 mutators out of order (first reqA, then reqB) -> BOTH must succeed!
    if (
      reqA?.type === 'PVE_BOSS_MUTATOR_REQUESTED' &&
      reqB?.type === 'PVE_BOSS_MUTATOR_REQUESTED'
    ) {
      expect(
        machine.installBossMutator(reqA.epoch, {
          meta: {
            id: 'boss_mut_dual_a',
            title: 'Dual A',
            category: 'chaos',
            iconEmoji: '⚡',
            fairnessMode: 'symmetric',
            monkeyPawNote: 'A',
          },
          code: 'export function onRoundStart() {}',
        }),
      ).toBe(true);
      expect(
        machine.installBossMutator(reqB.epoch, {
          meta: {
            id: 'boss_mut_dual_b',
            title: 'Dual B',
            category: 'hazard',
            iconEmoji: '🔥',
            fairnessMode: 'symmetric',
            monkeyPawNote: 'B',
          },
          code: 'export function onRoundStart() {}',
        }),
      ).toBe(true);
      expect(machine.getActiveRules().length).toBeGreaterThanOrEqual(2);
      expect(roundStartCalls).toContain('boss_mut_dual_a');
      expect(roundStartCalls).toContain('boss_mut_dual_b');
    }

    // Stale mutator epoch fencing across CAMPAIGN_DEFEAT -> retryChapter -> Wave 1!
    const w3Effects = clearCurrentWave(machine); // Wave 3 requests another mutator.
    const w3Mut = w3Effects.find((e) => e.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(w3Mut).toBeDefined();
    const h1 = findPlayer(machine.world, 'h1')!;
    h1.stocks = 1;
    h1.x = machine.world.arena.blastZone.right + 140;
    advanceTicks(machine, 3);
    expect(machine.getPhase()).toBe('CAMPAIGN_DEFEAT');
    expect(machine.retryChapter('h1').ok).toBe(true);
    enterWaveActive(machine);
    if (w3Mut?.type === 'PVE_BOSS_MUTATOR_REQUESTED') {
      expect(
        machine.installBossMutator(w3Mut.epoch, {
          meta: {
            id: 'stale_mut',
            title: 'Stale',
            category: 'chaos',
            iconEmoji: '💀',
            fairnessMode: 'symmetric',
            monkeyPawNote: 'Stale',
          },
          code: 'export function onRoundStart() {}',
        }),
      ).toBe(false);
    }

    // Stale Oracle epoch fencing across chapter transition (Ch 4 -> CHAPTER_COMPLETE)!
    const m4 = createPveMachine({ missionId: 'ch4_frostpeak_glacier', playerCount: 1 });
    enterWaveActive(m4);
    const monolith = m4.world.arena.props.find((pr) => pr.anchorId === 'egg_oracle_monolith')!;
    const h4 = findPlayer(m4.world, 'h1')!;
    h4.x = monolith.x;
    h4.y = monolith.y;
    h4.z = monolith.z ?? 0;
    const oracleEffs = advanceTicks(m4, 2);
    const oracleReq = oracleEffs.find((e) => e.type === 'PVE_ORACLE_TRIGGERED');
    expect(oracleReq).toBeDefined();
    // Clear all Ch 4 belt-scroll zones -> CHAPTER_COMPLETE clears pending Oracle epoch so late delivery is rejected!
    clearAllBeltZones(m4);
    expect(m4.getPhase()).toBe('CHAPTER_COMPLETE');
    if (oracleReq?.type === 'PVE_ORACLE_TRIGGERED') {
      expect(
        m4.applyOracleProphecy(oracleReq.epoch, {
          title: 'Late Omen',
          titleZh: '迟来的预言',
          text: 'Should be fenced.',
          textZh: '应被拦截。',
          source: 'gemini',
        }),
      ).toBe(false);
    }
  });

  it('preserves orphaned entity/zone/barrel team hostility after owner removal and purges enemy hazards across waves', () => {
    const machine = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2 });
    enterWaveActive(machine);
    triggerCurrentBeltZone(machine);

    const h1 = findPlayer(machine.world, 'h1')!;
    const h2 = findPlayer(machine.world, 'h2')!;
    const enemy = machine.world.players.find((p) => p.team === 'enemies')!;
    const ev = createEmptyTickPhysicsEvents();

    // 1. Hero h1 casts Peachy Blossom Vortex + Zestlock Acid Pool + spawns hero volt_bolt + ignites barrel, then LEAVES!
    h1.invulnTicks = 0;
    h2.invulnTicks = 0;
    h2.damagePct = 0;
    h2.x = 740;
    h2.y = 140;
    h2.z = 0;
    h1.x = 730;
    h1.y = 140;
    h1.z = 0;

    h1.fighterId = 'peachy';
    h1.ultimateCharge = 100;
    startPlayerUltimate(machine.world, h1, 1, ev);
    const vortex = machine.world.zones.find((z) => z.visualKind === 'blossom_vortex')!;
    expect(vortex.ownerTeam).toBe('heroes');
    vortex.damageTimer = 0.01;

    h1.fighterId = 'zestlock';
    h1.downSpecialCooldown = 0;
    startPlayerDownSpecial(machine.world, h1, 0, ev);
    const acid = machine.world.zones.find((z) => z.visualKind === 'acid_pool')!;
    expect(acid.ownerTeam).toBe('heroes');
    acid.x = h2.x;
    acid.y = h2.y;
    acid.damageTimer = 0.01;

    machine.world.entities.push({
      id: 'orphan_hero_bolt',
      ownerModId: '__engine__',
      kind: 'volt_bolt',
      projectileKind: 'volt_bolt',
      ownerPlayerId: h1.id,
      ownerTeam: 'heroes',
      x: h2.x,
      y: h2.y,
      vx: 400,
      vy: 0,
      radius: 14,
      solid: false,
      bounciness: 0,
      color: '#FACC15',
      emoji: '⚡',
      ttl: 1.2,
      tag: 'volt_bolt',
      damage: 18,
      baseKb: 300,
      kbScaling: 300,
    });

    const barrel = machine.world.arena.props.find((pr) => pr.kind === 'barrel');
    if (barrel) {
      barrel.x = h2.x + 10;
      barrel.y = h2.y;
      barrel.z = 0;
      // Ignite barrel with h1
      damageProp(machine.world, barrel, 5, 0, 0, h1.id, ev);
      expect(barrel.lastHitTeam).toBe('heroes');
      barrel.fuseTicks = 1;
    }

    // Remove h1 completely so findPlayer(world, h1.id) === undefined!
    expect(machine.removePlayer('h1', 'left')).toBe(true);
    expect(findPlayer(machine.world, 'h1')).toBeUndefined();

    // Keep enemies away so ONLY h1's orphaned hazards overlap h2
    for (const e of machine.world.players) {
      if (e.team === 'enemies') {
        e.x = 1550;
        e.y = 140;
      }
    }
    stepPhysics(machine.world);
    // Teammate h2 MUST take ZERO friendly-fire damage from h1's orphaned vortex, acid, projectile & barrel!
    expect(h2.damagePct).toBe(0);

    // 2. Enemy casts projectile + zone then is killed -> surviving enemy takes ZERO friendly-fire!
    const otherEnemy = machine.world.players.find((p) => p.team === 'enemies' && p.id !== enemy.id);
    if (otherEnemy) {
      otherEnemy.invulnTicks = 0;
      const hpBefore = otherEnemy.hp;
      machine.world.entities.push({
        id: 'orphan_enemy_bolt',
        ownerModId: '__engine__',
        kind: 'volt_bolt',
        projectileKind: 'volt_bolt',
        ownerPlayerId: enemy.id,
        ownerTeam: 'enemies',
        x: otherEnemy.x,
        y: otherEnemy.y,
        z: otherEnemy.z,
        vx: 300,
        vy: 0,
        radius: 16,
        solid: false,
        bounciness: 0,
        color: '#EF4444',
        emoji: '⚡',
        ttl: 2.0,
        tag: 'volt_bolt',
        damage: 25,
        baseKb: 300,
        kbScaling: 300,
      });
      machine.world.zones.push({
        id: 'orphan_enemy_acid',
        ownerModId: '__engine__',
        ownerPlayerId: enemy.id,
        ownerTeam: 'enemies',
        x: otherEnemy.x,
        y: otherEnemy.y,
        radius: 100,
        effect: 'sticky',
        strength: 200,
        color: '#84CC16',
        ttl: 4,
        tag: 'acid_pool',
        visualKind: 'acid_pool',
        shape: 'rect',
        w: 220,
        h: 48,
        phase: 'active',
        damageTimer: 0.01,
      });
      finalizePveEnemyDefeat(machine.world, enemy, h2, 'hp');
      stepPhysics(machine.world);
      expect(otherEnemy.hp).toBe(hpBefore);
    }

    // 3. Clearing belt-scroll zone purges lingering enemy hazards seamlessly while unlocking GO!
    clearCurrentWave(machine);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.pve?.scrollBounds?.goArrow).toBe(true);
    expect(machine.world.entities.some((e) => e.ownerTeam === 'enemies')).toBe(false);
    expect(machine.world.zones.some((z) => z.ownerTeam === 'enemies')).toBe(false);
  });

  it('enforces PvE ally auto-fill vs zero PvP bot leakage, canonical PvE config sync, strict nextChapter/retryChapter rules, and playAgain remix Ch 1 reset', () => {
    // 1. Canonical PvE config sync in constructor & updateConfig (autoFillBots defaults to false in PvE!)
    const sqDefault = new MatchMachine({
      roomId: 'cfg_sq',
      config: { matchMode: 'pve_side_quest' },
    });
    expect(sqDefault.getConfig().campaignMissionId).toBe('sq_monkey_archive');
    expect(sqDefault.getConfig().mapId).toBe('neon_arcade');
    expect(sqDefault.getConfig().autoFillBots).toBe(false);

    const pveDefaultSolo = new MatchMachine({
      roomId: 'cfg_pve_solo',
      config: { matchMode: 'pve_campaign' },
    });
    expect(pveDefaultSolo.getConfig().autoFillBots).toBe(false);
    pveDefaultSolo.addPlayer({ id: 'h1', name: 'SoloHero', isBot: false });
    expect(pveDefaultSolo.startMatch().ok).toBe(true);
    expect(pveDefaultSolo.world.players.filter((p) => p.isBot).length).toBe(0);
    expect(pveDefaultSolo.getRoomStatePayload(TEST_LLM_STATUS).players.length).toBe(1);

    const mismatch = new MatchMachine({
      roomId: 'cfg_mis',
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'sq_forge_trials',
        mapId: 'sky_citadel',
      },
    });
    expect(mismatch.getConfig().matchMode).toBe('pve_side_quest');
    expect(mismatch.getConfig().campaignMissionId).toBe('sq_forge_trials');
    expect(mismatch.getConfig().mapId).toBe('magma_foundry');
    expect(mismatch.getConfig().autoFillBots).toBe(false);

    // Trying to override mapId in PvE lobby keeps mission's canonical map
    mismatch.updateConfig({
      matchMode: 'pve_campaign',
      campaignMissionId: 'ch2_emerald_canopy',
      mapId: 'neon_arcade',
    });
    expect(mismatch.getConfig().mapId).toBe('emerald_canopy');
    expect(mismatch.world.arena.mapId).toBe('emerald_canopy');

    // 2. Switching PvP -> PvE automatically disables autoFillBots and strips leftover PvP bots in lobby;
    // explicit host opt-in (autoFillBots: true) persists across subsequent PvE mission/difficulty patches!
    const leakTest = new MatchMachine({
      roomId: 'pvp_to_pve',
      matchSeed: 7777,
      config: { matchMode: 'standard', autoFillBots: true, botFillCount: 4 },
    });
    leakTest.addPlayer({ id: 'h1', name: 'Host', isBot: false });
    expect(leakTest.startMatch().ok).toBe(true);
    expect(leakTest.world.players.filter((p) => p.isBot).length).toBe(3);

    // Return to lobby -> switch to PvE WITHOUT specifying autoFillBots -> defaults to false & strips lobby bots!
    leakTest.playAgain('replay');
    expect(leakTest.world.players.filter((p) => p.isBot).length).toBe(3);
    leakTest.updateConfig({
      matchMode: 'pve_campaign',
      campaignMissionId: 'ch1_crownhold_keep',
    });
    expect(leakTest.getConfig().autoFillBots).toBe(false);
    expect(leakTest.world.players.filter((p) => p.isBot).length).toBe(0);
    expect(leakTest.startMatch().ok).toBe(true);
    expect(leakTest.world.players.filter((p) => p.isBot).length).toBe(0);
    expect(leakTest.getRoomStatePayload(TEST_LLM_STATUS).players.length).toBe(1);

    // Now test explicit host opt-in: autoFillBots: true with botFillCount: 4 persists across chapter/difficulty updates!
    leakTest.playAgain('replay');
    leakTest.updateConfig({ autoFillBots: true, botFillCount: 4 });
    leakTest.updateConfig({ difficulty: 'hard', campaignMissionId: 'ch2_emerald_canopy' });
    expect(leakTest.getConfig().autoFillBots).toBe(true);
    expect(leakTest.startMatch().ok).toBe(true);
    const allyBots = leakTest.world.players.filter((p) => p.isBot);
    expect(allyBots.length).toBe(3);
    expect(allyBots.every((b) => b.team === 'heroes' && b.role === 'ally')).toBe(true);
    expect(leakTest.getRoomStatePayload(TEST_LLM_STATUS).players.length).toBe(4);

    // 3. Strict nextChapter validation, unpicked relic auto-grant, retryChapter blocked in CHAPTER_COMPLETE, and playAgain('remix')!
    const m = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1 });
    enterWaveActive(m);
    clearAllBeltZones(m);
    expect(m.getPhase()).toBe('CHAPTER_COMPLETE');
    const firstRelicChoice = m.world.pve!.relicChoices[0]!;

    // Block infinite relic farming via retryChapter in CHAPTER_COMPLETE!
    expect(m.retryChapter('h1')).toEqual({ ok: false, reason: 'INVALID_PHASE' });
    // Block arbitrary mission skip to Ch 8 or locked side quest!
    expect(m.nextChapter('h1', 'ch8_astral_colosseum')).toEqual({
      ok: false,
      reason: 'INVALID_MISSION',
    });
    expect(m.nextChapter('h1', 'sq_sprite_sanctuary')).toEqual({
      ok: false,
      reason: 'INVALID_MISSION',
    });

    // Advancing without picking a relic auto-grants relicChoices[0]!
    expect(m.nextChapter('h1').ok).toBe(true);
    expect(m.getPhase()).toBe('STORY_BRIEFING');
    expect(m.world.pve?.missionId).toBe('ch_1b_river_rapids');
    expect(m.world.pve?.activeRelicIds).toContain(firstRelicChoice);

    // playAgain('remix') ("New Campaign Run") resets to Ch 1 Crownhold Keep, clears relics, and launches STORY_BRIEFING!
    m.playAgain('remix');
    expect(m.getPhase()).toBe('STORY_BRIEFING');
    expect(m.getConfig().matchMode).toBe('pve_campaign');
    expect(m.getConfig().campaignMissionId).toBe('ch1_crownhold_keep');
    expect(m.getConfig().mapId).toBe('crownhold_keep');
    expect(m.world.pve?.activeRelicIds.length).toBe(0);
  });

  it('protects egg_* props from enemies & respawns undiscovered eggs, saves FALLING heroes on wave clear, cleans allied courier ring-out, hands over disconnected-host intermission controls, and syncs addDamage to PvE HP', () => {
    const machine = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 3 });
    enterWaveActive(machine);
    triggerCurrentBeltZone(machine);
    const ev = createEmptyTickPhysicsEvents();

    // 1. Enemy cannot damage/destroy egg_golden_paw; if undiscovered egg is lost off-stage, stepPropRespawner respawns it!
    const paw = machine.world.arena.props.find((pr) => pr.anchorId === 'egg_golden_paw')!;
    const enemy = machine.world.players.find((p) => p.team === 'enemies')!;
    expect(damageProp(machine.world, paw, 500, 0, 0, enemy.id, ev)).toBe(false);
    expect(paw.hp).toBe(paw.maxHp);

    // Simulate undiscovered egg knocked off blast zone -> stepPropRespawner restores it!
    machine.world.arena.props = machine.world.arena.props.filter((pr) => pr.id !== paw.id);
    machine.world.arena.propRespawnTimer = 0;
    for (let attempt = 0; attempt < 25; attempt++) {
      machine.world.arena.propRespawnTimer = 0;
      stepPropRespawner(machine.world);
      if (machine.world.arena.props.some((pr) => pr.anchorId === 'egg_golden_paw')) {
        break;
      }
    }
    expect(machine.world.arena.props.some((pr) => pr.anchorId === 'egg_golden_paw')).toBe(true);
    void PROP_RESPAWN_MAX_SEC;

    // 2. Mod addDamage decrements PvE enemy HP & marks mercyCourierDamaged on neutral courier!
    const qt = new ResourceQuotaTracker(0);
    const enemyHp0 = enemy.hp;
    applyModCommands(
      machine.world,
      'boss_mut_test',
      [{ type: 'addDamage', playerId: enemy.id, delta: 25 }],
      qt,
    );
    expect(enemy.hp).toBe(Math.max(0, enemyHp0 - 25));

    // 3. Hero in FALLING (mid Star-KO, stocks=1) when Wave 1 clears is saved to ALIVE without losing stock!
    const h2 = findPlayer(machine.world, 'h2')!;
    h2.stocks = 1;
    h2.lifecycle = 'FALLING';
    h2.fallTicks = 8;
    h2.koType = 'star';
    reviveDownedHeroesOnWaveClear(machine.world);
    expect(h2.lifecycle).toBe('ALIVE');
    expect(h2.stocks).toBe(1);
    expect(h2.fallTicks).toBe(0);

    // 4. Allied peach_courier ring-out removes it cleanly instead of leaving an ELIMINATED corpse!
    clearCurrentWave(machine);
    triggerCurrentBeltZone(machine); // Ch 1 Zone 2 spawns mercy courier
    const courier = machine.world.players.find((p) => p.enemyKind === 'peach_courier')!;
    expect(courier).toBeDefined();
    // Test Mod addDamage sets mercyCourierDamaged on neutral courier
    applyModCommands(
      machine.world,
      'boss_mut_test',
      [{ type: 'addDamage', playerId: courier.id, delta: 10 }],
      qt,
    );
    expect(machine.world.pve?.mercyCourierDamaged).toBe(true);
    // Switch courier to allied hero role and ring it out -> must splice cleanly!
    courier.team = 'heroes';
    courier.role = 'ally';
    courier.y = machine.world.arena.blastZone.bottom + 120;
    advanceTicks(machine, 2);
    expect(findPlayer(machine.world, courier.id)).toBeUndefined();

    // 5. Disconnected-host PvE intermission handover (h1 disconnects -> h2 authorized, h3 NOT authorized!)
    const h1 = findPlayer(machine.world, 'h1')!;
    const h3 = findPlayer(machine.world, 'h3')!;
    h1.stocks = 1;
    h2.stocks = 1;
    h3.stocks = 1;
    h1.potions = 0;
    h2.potions = 0;
    h3.potions = 0;
    h1.y = machine.world.arena.blastZone.bottom + 120;
    h2.y = machine.world.arena.blastZone.bottom + 120;
    h3.y = machine.world.arena.blastZone.bottom + 120;
    advanceTicks(machine, 3);
    expect(machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    // While h1 connected, h2 is rejected
    expect(machine.retryChapter('h2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    // Disconnect h1 (still in 15s grace window, hostPlayerId still h1) -> h3 still rejected, lowest-joined h2 succeeds!
    expect(machine.disconnectPlayer('h1')).toBe(true);
    expect(machine.retryChapter('h3')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.retryChapter('h2').ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
  });

  it('runs Ch 5 Magma Foundry, Ch 7 Sunken Abyss, sq_forge_trials, and verifies representative Squad Relic combat effects', () => {
    // 1. Ch 5 Magma Foundry full clear across all belt-scroll zones
    const ch5 = createPveMachine({
      missionId: 'ch5_magma_foundry',
      difficulty: 'normal',
      playerCount: 1,
    });
    enterWaveActive(ch5);
    expect(ch5.world.arena.mapId).toBe('magma_foundry');
    const ch5Zones = getPveScrollStage('ch5_magma_foundry').zones.length;
    for (let zi = 0; zi < ch5Zones; zi++) {
      triggerCurrentBeltZone(ch5);
      if (zi === ch5Zones - 1) {
        const cinder = ch5.world.players.find((p) => p.enemyKind === 'cinder_ignis')!;
        expect(cinder).toBeDefined();
      }
      clearCurrentWave(ch5);
    }
    expect(ch5.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(ch5.world.pve?.unlockedSideQuestId).toBe('sq_forge_trials');

    // 2. Detour into sq_forge_trials (arena shrine) -> clear all 3 waves -> relic_molten_edge guaranteed!
    expect(ch5.nextChapter('h1', 'sq_forge_trials').ok).toBe(true);
    enterWaveActive(ch5);
    for (let w = 1; w <= 3; w++) {
      clearCurrentWave(ch5);
    }
    expect(ch5.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(ch5.world.pve?.activeRelicIds).toContain('relic_molten_edge');
    expect(ch5.world.pve?.nextMissionId).toBe('ch6_neon_arcade');

    // 3. Ch 7 Sunken Abyss full clear (incl. dark_clone minibosses + Maelstrom boss!)
    const ch7 = createPveMachine({
      missionId: 'ch7_sunken_abyss',
      difficulty: 'normal',
      playerCount: 2,
    });
    enterWaveActive(ch7);
    expect(ch7.world.arena.gravityY).toBe(1180);
    const ch7Zones = getPveScrollStage('ch7_sunken_abyss').zones.length;
    let sawDarkClone = false;
    for (let zi = 0; zi < ch7Zones; zi++) {
      triggerCurrentBeltZone(ch7);
      if (ch7.world.players.some((p) => p.enemyKind === 'dark_clone')) {
        sawDarkClone = true;
      }
      if (zi === ch7Zones - 1) {
        expect(ch7.world.players.some((p) => p.enemyKind === 'maelstrom')).toBe(true);
      }
      clearCurrentWave(ch7);
    }
    expect(sawDarkClone).toBe(true);
    expect(ch7.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(ch7.world.pve?.unlockedSideQuestId).toBe('sq_shadow_mirror');

    // 4. Direct runtime combat effects of representative Squad Relics
    const relicRun = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1 });
    enterWaveActive(relicRun);
    triggerCurrentBeltZone(relicRun);
    const hero = findPlayer(relicRun.world, 'h1')!;
    const enemy = relicRun.world.players.find((p) => p.team === 'enemies')!;
    const pve = relicRun.world.pve!;
    const ev = createEmptyTickPhysicsEvents();

    // Baseline without relics
    const baseSpeed = hero.mods.speedMult;
    const baseJump = hero.mods.jumpMult;
    const baseKbTaken = hero.mods.knockbackTakenMult;
    hero.ultimateCharge = 0;
    addPlayerUltimateCharge(relicRun.world, hero, 20, false);
    const baseUltGain = hero.ultimateCharge;

    // Equip vamp_fang, volt_tempo, iron_guard, crit_edge, sky_feather, molten_edge, canopy_grace
    pve.activeRelicIds.push(
      'relic_vamp_fang',
      'relic_volt_tempo',
      'relic_iron_guard',
      'relic_crit_edge',
      'relic_sky_feather',
      'relic_molten_edge',
      'relic_canopy_grace',
    );
    pve.relicBonuses = computeSquadRelicBonuses(pve.activeRelicIds);
    recomputeAllModifiers(relicRun.world);

    expect(hero.mods.speedMult).toBeGreaterThan(baseSpeed);
    expect(hero.mods.jumpMult).toBeGreaterThan(baseJump);
    expect(hero.mods.knockbackTakenMult).toBeLessThan(baseKbTaken);

    // Ult charge mult (`relic_volt_tempo`)
    hero.ultimateCharge = 0;
    addPlayerUltimateCharge(relicRun.world, hero, 20, false);
    expect(hero.ultimateCharge).toBeGreaterThan(baseUltGain);

    // Healing mult (`relic_canopy_grace`)
    hero.damagePct = 60;
    applyWeaponGrantToPlayer(relicRun.world, hero, 'peach_heal');
    expect(hero.damagePct).toBeLessThan(35);

    // Up-special cooldown reduction (`relic_sky_feather`: 0.8x of UP_SPECIAL_COOLDOWN_SEC)
    hero.upSpecialUsed = false;
    hero.upSpecialCooldown = 0;
    startPlayerUpSpecial(relicRun.world, hero, 0, ev);
    expect(hero.upSpecialCooldown).toBeCloseTo(UP_SPECIAL_COOLDOWN_SEC * 0.8, 3);

    // Vamp fang heal-on-KO (`relic_vamp_fang`)
    hero.damagePct = 50;
    enemy.invulnTicks = 0;
    applyCombatHit(relicRun.world, ev, {
      attacker: hero,
      victim: enemy,
      damage: enemy.maxHp + 500,
      baseKb: 100,
      kbScaling: 100,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(hero.damagePct).toBeLessThan(50);
  });

  it('preserves team attribution on orphaned bomb/projectile prop hits (#2A/#2B), blocks solid Mod egg_* crush & cleans enemy-ignited barrels across waves (#2C), and avoids double-emitting installBossMutator onRoundStart events (#4)', () => {
    // --- #2A: Orphaned hero bomb -> untouched barrel -> zero ally friendly-fire ---
    const m2a = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2, seed: 9101 });
    enterWaveActive(m2a);
    triggerCurrentBeltZone(m2a);
    const h1a = findPlayer(m2a.world, 'h1')!;
    const h2a = findPlayer(m2a.world, 'h2')!;
    h2a.invulnTicks = 0;
    h2a.damagePct = 0;
    h2a.z = 0;
    for (const e of m2a.world.players) {
      if (e.team === 'enemies') {
        e.x = 1550;
        e.y = 140;
      }
    }
    const untouchedBarrelA = m2a.world.arena.props.find((pr) => pr.kind === 'barrel')!;
    expect(untouchedBarrelA).toBeDefined();
    untouchedBarrelA.lastHitBy = null;
    delete untouchedBarrelA.lastHitTeam;
    untouchedBarrelA.x = h2a.x + 24;
    untouchedBarrelA.y = h2a.y;
    untouchedBarrelA.z = 0;

    m2a.world.entities.push({
      id: 'orphan_hero_bomb',
      ownerModId: '__engine__',
      kind: 'thrown_bomb',
      projectileKind: 'thrown_bomb',
      ownerPlayerId: h1a.id,
      ownerTeam: 'heroes',
      x: untouchedBarrelA.x,
      y: untouchedBarrelA.y,
      z: 0,
      vx: 0,
      vy: 0,
      radius: 14,
      solid: false,
      bounciness: 0.4,
      color: '#F97316',
      emoji: '💣',
      ttl: 0.01,
      tag: 'thrown_bomb',
      damage: 24,
      baseKb: 380,
      kbScaling: 380,
    });
    expect(m2a.removePlayer('h1', 'left')).toBe(true);
    expect(findPlayer(m2a.world, 'h1')).toBeUndefined();

    stepPhysics(m2a.world);
    // Barrel detonated by h1's orphaned bomb, but h2 takes ZERO friendly-fire damage!
    expect(m2a.world.arena.props.some((pr) => pr.id === untouchedBarrelA.id)).toBe(false);
    expect(h2a.damagePct).toBe(0);

    // --- #2B: Orphaned enemy projectile vs egg_golden_paw & corrupted crystal; orphaned hero bolt vs barrel ---
    const m2b = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2, seed: 9102 });
    enterWaveActive(m2b);
    triggerCurrentBeltZone(m2b);
    const h1b = findPlayer(m2b.world, 'h1')!;
    const h2b = findPlayer(m2b.world, 'h2')!;
    const enemyB = m2b.world.players.find((p) => p.team === 'enemies')!;
    const pawB = m2b.world.arena.props.find((pr) => pr.anchorId === 'egg_golden_paw')!;
    expect(pawB).toBeDefined();
    pawB.z = 0;
    const pawHpBefore = pawB.hp;

    // Add a corrupted crystal prop directly to test enemy-owned orphaned projectile immunity
    const corruptCrystalId = 'test_corrupt_crystal_2b';
    m2b.world.arena.props.push({
      id: corruptCrystalId,
      anchorId: null,
      kind: 'crystal',
      x: pawB.x + 120,
      y: pawB.y,
      z: 0,
      vx: 0,
      vy: 0,
      w: 36,
      h: 48,
      hp: 40,
      maxHp: 40,
      state: 'intact',
      fuseTicks: 0,
      grounded: true,
      standingPlatformId: pawB.standingPlatformId,
      lastHitBy: null,
      corrupted: true,
    });

    m2b.world.entities.push(
      {
        id: 'orphan_enemy_bolt_egg',
        ownerModId: '__engine__',
        kind: 'volt_bolt',
        projectileKind: 'volt_bolt',
        ownerPlayerId: enemyB.id,
        ownerTeam: 'enemies',
        x: pawB.x,
        y: pawB.y,
        z: 0,
        vx: 300,
        vy: 0,
        radius: 16,
        solid: false,
        bounciness: 0,
        color: '#EF4444',
        emoji: '⚡',
        ttl: 1.5,
        tag: 'volt_bolt',
        damage: 200,
        baseKb: 300,
        kbScaling: 300,
      },
      {
        id: 'orphan_enemy_bolt_crystal',
        ownerModId: '__engine__',
        kind: 'volt_bolt',
        projectileKind: 'volt_bolt',
        ownerPlayerId: enemyB.id,
        ownerTeam: 'enemies',
        x: pawB.x + 120,
        y: pawB.y,
        z: 0,
        vx: 300,
        vy: 0,
        radius: 16,
        solid: false,
        bounciness: 0,
        color: '#EF4444',
        emoji: '⚡',
        ttl: 1.5,
        tag: 'volt_bolt',
        damage: 200,
        baseKb: 300,
        kbScaling: 300,
      },
    );
    // Kill enemy so owner is spliced out before stepPhysics!
    finalizePveEnemyDefeat(m2b.world, enemyB, h1b, 'hp');
    stepPhysics(m2b.world);

    expect(pawB.hp).toBe(pawHpBefore);
    expect(m2b.world.pve?.goldenPawTriggered).toBe(false);
    expect(m2b.world.pve?.discoveredSecrets).not.toContain('easter_golden_paw');
    const survivingCorrupt = m2b.world.arena.props.find((pr) => pr.id === corruptCrystalId);
    expect(survivingCorrupt).toBeDefined();
    expect(survivingCorrupt?.hp).toBe(40);

    // Orphaned hero volt_bolt -> untouched barrel -> ignites with lastHitTeam === 'heroes' -> zero ally FF on explode!
    h2b.invulnTicks = 0;
    h2b.damagePct = 0;
    h2b.z = 0;
    for (const e of m2b.world.players) {
      if (e.team === 'enemies') {
        e.x = 1550;
        e.y = 140;
      }
    }
    const barrelB = m2b.world.arena.props.find((pr) => pr.kind === 'barrel')!;
    barrelB.lastHitBy = null;
    delete barrelB.lastHitTeam;
    barrelB.state = 'intact';
    barrelB.hp = barrelB.maxHp;
    barrelB.x = h2b.x + 20;
    barrelB.y = h2b.y;
    barrelB.z = 0;

    m2b.world.entities.push({
      id: 'orphan_hero_bolt_barrel',
      ownerModId: '__engine__',
      kind: 'volt_bolt',
      projectileKind: 'volt_bolt',
      ownerPlayerId: h1b.id,
      ownerTeam: 'heroes',
      x: barrelB.x,
      y: barrelB.y,
      z: 0,
      vx: 350,
      vy: 0,
      radius: 16,
      solid: false,
      bounciness: 0,
      color: '#FACC15',
      emoji: '⚡',
      ttl: 1.5,
      tag: 'volt_bolt',
      damage: 10,
      baseKb: 200,
      kbScaling: 200,
    });
    expect(m2b.removePlayer('h1', 'left')).toBe(true);
    stepPhysics(m2b.world);
    expect(barrelB.state).toBe('ignited');
    expect(barrelB.lastHitTeam).toBe('heroes');

    // Expire fuse right beside h2b -> zero friendly-fire!
    barrelB.fuseTicks = 1;
    stepPhysics(m2b.world);
    expect(m2b.world.arena.props.some((pr) => pr.id === barrelB.id)).toBe(false);
    expect(h2b.damagePct).toBe(0);

    // --- #2C: Solid Mod entity cannot crush egg_* & enemy-ignited barrel cleaned up on zone clear ---
    const m2c = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1, seed: 9103 });
    enterWaveActive(m2c);
    triggerCurrentBeltZone(m2c);
    const pawC = m2c.world.arena.props.find((pr) => pr.anchorId === 'egg_golden_paw')!;
    const pawCHp0 = pawC.hp;
    m2c.world.entities.push({
      id: 'mod_boss_anvil',
      ownerModId: 'boss_mut_anvil',
      kind: 'boss_anvil',
      x: pawC.x,
      y: pawC.y,
      z: pawC.z ?? 0,
      vx: 0,
      vy: 600,
      radius: 26,
      solid: true,
      static: false,
      bounciness: 0.2,
      color: '#475569',
      emoji: '🪨',
      ttl: 3,
      tag: 'boss_anvil',
    });
    stepPhysics(m2c.world);
    expect(pawC.hp).toBe(pawCHp0);
    expect(m2c.world.pve?.goldenPawTriggered).toBe(false);

    // Ignite a barrel by an enemy, then clear Zone 0 -> barrel MUST be cleaned up seamlessly!
    const barrelC = m2c.world.arena.props.find((pr) => pr.kind === 'barrel')!;
    const enemyC = m2c.world.players.find((p) => p.team === 'enemies')!;
    damageProp(m2c.world, barrelC, 5, 0, 0, enemyC.id, createEmptyTickPhysicsEvents());
    expect(barrelC.state).toBe('ignited');
    expect(barrelC.lastHitTeam).toBe('enemies');
    clearCurrentWave(m2c);
    expect(m2c.getPhase()).toBe('ROUND_ACTIVE');
    expect(m2c.world.pve?.scrollBounds?.goArrow).toBe(true);
    expect(m2c.world.arena.props.some((pr) => pr.id === barrelC.id)).toBe(false);

    // --- #4: installBossMutator must NOT double-emit onRoundStart sensory events ---
    const mockModRuntime: ModRuntimePort = {
      loadMod: (modId) => ({
        ok: true,
        info: { modId, hooks: ['onRoundStart'], initCpuMs: 0.2 },
      }),
      unloadMod: () => {},
      disposeAll: () => {},
      hasHook: (_modId, hook) => hook === 'onRoundStart',
      dispatchHook: (_modId, hook) => {
        if (hook === 'onRoundStart') {
          return {
            ok: true,
            cpuMs: 0.2,
            timedOut: false,
            oom: false,
            batchTooLarge: false,
            storeTooLarge: false,
            commands: [
              { type: 'announce', text: 'BOSS MUTATION ONLINE!', tone: 'warning', icon: '⚡' },
            ],
          };
        }
        return {
          ok: true,
          cpuMs: 0.1,
          timedOut: false,
          oom: false,
          batchTooLarge: false,
          storeTooLarge: false,
          commands: [],
        };
      },
      resetRound: () => {},
    };
    const m4 = new MatchMachine({
      roomId: 'pve_mut_events',
      roomCode: 'MUT4',
      matchSeed: 9104,
      modRuntime: mockModRuntime,
      config: {
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_monkey_archive',
        difficulty: 'normal',
        stocks: 3,
        autoFillBots: false,
      },
    });
    m4.addPlayer({ id: 'h1', name: 'Hero1', isBot: false, fighterId: 'bramble' });
    const w1MutEffects = [...enterWaveActive(m4), ...m4.drainPendingSideEffects()];
    const mutFx = w1MutEffects.find((fx) => fx.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(mutFx?.type).toBe('PVE_BOSS_MUTATOR_REQUESTED');
    // Advance 1 tick so roundTick > 0 and clear tick T events before installing mutator mid-round
    m4.tick();
    m4.world.events.length = 0;

    const installed =
      mutFx?.type === 'PVE_BOSS_MUTATOR_REQUESTED'
        ? m4.installBossMutator(mutFx.epoch, {
            meta: {
              id: 'boss_mut_once',
              title: 'Single Emit Test',
              titleZh: '单次触发测试',
              category: 'chaos',
              iconEmoji: '⚡',
              fairnessMode: 'symmetric',
              monkeyPawNote: 'Emits one announce on round start.',
              monkeyPawNoteZh: '开局播报一次。',
            },
            code: 'export function onRoundStart() {}',
          })
        : false;
    expect(installed).toBe(true);

    // Immediate snapshot at tick T MUST NOT contain the onRoundStart announce event!
    const snapT = buildServerSnapshot(m4.world);
    const onRoundStartAtT = snapT.events.filter(
      (ev) => ev.k === 'announce' && ev.text === 'BOSS MUTATION ONLINE!',
    );
    expect(onRoundStartAtT.length).toBe(0);

    // Next tick (T + 1) MUST emit the onRoundStart announce event ONCE!
    const tickT1 = m4.tick();
    const onRoundStartAtT1 = tickT1.snapshot.events.filter(
      (ev) => ev.k === 'announce' && ev.text === 'BOSS MUTATION ONLINE!',
    );
    expect(onRoundStartAtT1.length).toBe(1);
  });

  it('preserves lastHitTeam across orphaned high-speed wall-slams on barrels and corrupted crystals', () => {
    // 1. Orphaned hero launches enemy into untouched barrel beside ally -> zero friendly-fire!
    const m1 = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2, seed: 9201 });
    enterWaveActive(m1);
    triggerCurrentBeltZone(m1);
    const h1 = findPlayer(m1.world, 'h1')!;
    const h2 = findPlayer(m1.world, 'h2')!;
    const e1 = m1.world.players.find((p) => p.team === 'enemies')!;
    expect(e1).toBeDefined();

    // Move other enemies away so only e1 interacts with the barrel
    for (const p of m1.world.players) {
      if (p.team === 'enemies' && p.id !== e1.id) {
        p.x = 1550;
        p.y = 140;
      }
    }
    h2.invulnTicks = 0;
    h2.damagePct = 0;
    h2.z = 0;
    e1.invulnTicks = 0;
    e1.z = 0;

    // Hero h1 launches enemy e1 (stamps lastHitBy + lastHitTeam = 'heroes')
    const hitOutcome1 = applyCombatHit(m1.world, createEmptyTickPhysicsEvents(), {
      attacker: h1,
      victim: e1,
      damage: 5,
      baseKb: 950,
      kbScaling: 0,
      dirX: 1,
      dirY: 0,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(hitOutcome1).toBe('hit');
    expect(e1.lastHitBy).toBe(h1.id);
    expect(e1.lastHitTeam).toBe('heroes');

    // Hero h1 leaves before e1 slams into an untouched barrel next to ally h2
    expect(m1.removePlayer('h1', 'left')).toBe(true);
    expect(findPlayer(m1.world, 'h1')).toBeUndefined();

    const barrel1 = m1.world.arena.props.find((pr) => pr.kind === 'barrel')!;
    expect(barrel1).toBeDefined();
    barrel1.lastHitBy = null;
    delete barrel1.lastHitTeam;
    barrel1.state = 'intact';
    barrel1.hp = 10;
    barrel1.x = h2.x + 24;
    barrel1.y = h2.y;
    barrel1.z = 0;

    e1.x = barrel1.x - 10;
    e1.y = barrel1.y;
    e1.z = 0;
    e1.vx = 900;
    e1.vy = 0;
    e1.hitstunTicks = 15;

    stepPhysics(m1.world);
    // Barrel detonated by orphaned hero's launch, but co-op ally h2 takes ZERO friendly-fire!
    expect(m1.world.arena.props.some((pr) => pr.id === barrel1.id)).toBe(false);
    expect(h2.damagePct).toBe(0);

    // 2. Orphaned enemy launches hero into corrupted crystal -> crystal remains immune!
    const m2 = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 2, seed: 9202 });
    enterWaveActive(m2);
    triggerCurrentBeltZone(m2);
    const hero1 = findPlayer(m2.world, 'h1')!;
    const hero2 = findPlayer(m2.world, 'h2')!;
    const enemy1 = m2.world.players.find((p) => p.team === 'enemies')!;
    expect(enemy1).toBeDefined();
    hero1.invulnTicks = 0;
    hero1.z = 0;
    enemy1.z = 0;

    // Enemy launches hero1 (stamps lastHitBy + lastHitTeam = 'enemies')
    const hitOutcome2 = applyCombatHit(m2.world, createEmptyTickPhysicsEvents(), {
      attacker: enemy1,
      victim: hero1,
      damage: 5,
      baseKb: 950,
      kbScaling: 0,
      dirX: 1,
      dirY: 0,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(hitOutcome2).toBe('hit');
    expect(hero1.lastHitBy).toBe(enemy1.id);
    expect(hero1.lastHitTeam).toBe('enemies');

    // Ally hero2 KOs enemy1 so enemy1 is spliced from world.players before impact
    finalizePveEnemyDefeat(m2.world, enemy1, hero2, 'hp');
    expect(findPlayer(m2.world, enemy1.id)).toBeUndefined();

    const corruptCrystalId = 'test_corrupt_crystal_wall_slam';
    m2.world.arena.props.push({
      id: corruptCrystalId,
      anchorId: null,
      kind: 'crystal',
      x: hero1.x + 12,
      y: hero1.y,
      z: 0,
      vx: 0,
      vy: 0,
      w: 36,
      h: 48,
      hp: 40,
      maxHp: 40,
      state: 'intact',
      fuseTicks: 0,
      grounded: true,
      standingPlatformId: hero1.standingPlatformId,
      lastHitBy: null,
      corrupted: true,
    });

    hero1.vx = 900;
    hero1.vy = 0;
    hero1.hitstunTicks = 15;

    stepPhysics(m2.world);
    const survivingCrystal = m2.world.arena.props.find((pr) => pr.id === corruptCrystalId);
    expect(survivingCrystal).toBeDefined();
    expect(survivingCrystal?.hp).toBe(40);
  });

  it('keeps PvE ROUND_ACTIVE untimed indefinitely and clears beacon_holdout, mimic, crystal_purge & boss_battle strictly by defeating enemies (preserving wipe defeat & intermission timers)', () => {
    const ev = createEmptyTickPhysicsEvents();

    // (a) Untimed PvE ROUND_ACTIVE: phaseTimeLeftSec === 0 from tick 0 and never times out even after 20+ minutes
    const longRun = createPveMachine({ missionId: 'sq_forge_trials', playerCount: 1, seed: 9301 });
    enterWaveActive(longRun);
    expect(longRun.getPhase()).toBe('ROUND_ACTIVE');
    expect(longRun.world.phaseTimeLeftSec).toBe(0);
    expect(longRun.world.pve?.waveTimeLeftSec).toBeNull();

    const startSnap = buildServerSnapshot(longRun.world);
    expect(ServerSnapshotSchema.safeParse(startSnap).success).toBe(true);
    expect(startSnap.phaseTimeLeftSec).toBe(0);
    expect(startSnap.pveState?.objective?.timeLeftSec).toBeUndefined();
    const startRoom = longRun.getRoomStatePayload(TEST_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(startRoom).success).toBe(true);
    expect(startRoom.phaseTimeLeftSec).toBe(0);

    // Simulate >20 minutes elapsed with hero & enemies alive -> stays ROUND_ACTIVE with zero Sudden Death!
    longRun.world.pve!.campaignElapsedSec = 1300;
    longRun.world.pve!.waveElapsedSec = 1300;
    const longHero = findPlayer(longRun.world, 'h1')!;
    for (let t = 0; t < 180; t++) {
      longHero.invulnTicks = 10;
      for (const e of longRun.world.players) {
        if (e.team === 'enemies') {
          e.x = -700;
          e.y = 120;
          e.vx = 0;
          e.vy = 0;
        }
      }
      longRun.tick();
    }
    expect(longRun.getPhase()).toBe('ROUND_ACTIVE');
    expect(longRun.world.phaseTimeLeftSec).toBe(0);
    expect(longRun.world.arena.suddenDeath).toBe(false);
    expect(longRun.world.arena.shrinkWarning).toBe(false);

    // The new encounter remains untimed after the last enemy falls.
    clearAllActiveEnemiesByHp(longRun);
    advanceTicks(longRun, 3);
    expect(longRun.getPhase()).toBe('ROUND_ACTIVE');
    expect(longRun.world.phaseTimeLeftSec).toBe(0);

    // (b1) crystal_purge (sq_forge_trials W2): destroying crystals alone does NOT clear while enemies remain;
    // clearing remaining enemies after crystals finishes the wave.
    expect(longRun.world.pve?.waveKind).toBe('crystal_purge');
    expect(longRun.world.pve?.waveTimeLeftSec).toBeNull();
    const forgeHero = findPlayer(longRun.world, 'h1')!;
    for (const c of longRun.world.arena.props.filter((pr) => pr.corrupted)) {
      damageProp(longRun.world, c, 500, 0, 0, forgeHero.id, ev);
    }
    advanceTicks(longRun, 5);
    expect(longRun.getPhase()).toBe('ROUND_ACTIVE');
    expect(longRun.world.pve?.waveObjectiveLabel).toBe('Defeat Remaining Enemies');
    expect(longRun.world.pve?.waveObjectiveLabelZh).toBe('消灭剩余敌人');
    expect(buildServerSnapshot(longRun.world).pveState?.enemiesRemaining).toBeGreaterThan(0);

    clearAllActiveEnemiesByHp(longRun);
    advanceTicks(longRun, 3);
    expect(longRun.getPhase()).toBe('ROUND_ACTIVE');
    expect(longRun.world.pve?.waveIndex).toBe(3);

    // (b2) beacon_holdout (sq_sprite_sanctuary W2): NEVER clears on timer expiration (even >60s); clears ONLY when all enemies defeated
    const sqBeacon = createPveMachine({
      missionId: 'sq_sprite_sanctuary',
      playerCount: 1,
      seed: 9302,
    });
    enterWaveActive(sqBeacon);
    clearCurrentWave(sqBeacon);
    expect(sqBeacon.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqBeacon.world.pve?.waveKind).toBe('beacon_holdout');
    expect(sqBeacon.world.pve?.waveTimeLeftSec).toBeNull();
    const beaconSnap = buildServerSnapshot(sqBeacon.world);
    expect(beaconSnap.pveState?.objective?.timeLeftSec).toBeUndefined();
    expect(beaconSnap.pveState?.objective?.target).toBe(4);

    // Park hero inside beacon ring and simulate 65 seconds elapsed while enemies stay alive far away
    sqBeacon.world.pve!.waveElapsedSec = 65;
    const beaconHero = findPlayer(sqBeacon.world, 'h1')!;
    for (let t = 0; t < 60; t++) {
      beaconHero.x = sqBeacon.world.pve!.beaconX;
      beaconHero.y = sqBeacon.world.pve!.beaconY;
      beaconHero.vx = 0;
      beaconHero.vy = 0;
      beaconHero.invulnTicks = 10;
      for (const e of sqBeacon.world.players) {
        if (e.team === 'enemies') {
          e.x = -800;
          e.y = 120;
          e.vx = 0;
          e.vy = 0;
        }
      }
      sqBeacon.tick();
    }
    expect(sqBeacon.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqBeacon.world.pve?.waveTimeLeftSec).toBeNull();
    expect(sqBeacon.world.pve?.beaconIntegrity).toBeGreaterThanOrEqual(60);

    clearAllActiveEnemiesByHp(sqBeacon);
    advanceTicks(sqBeacon, 3);
    expect(sqBeacon.getPhase()).toBe('ROUND_ACTIVE');
    expect(sqBeacon.world.pve?.waveKind).toBe('boss_battle');

    // (b3) Belt-scroll mimic encounter (Ch 4 miniboss_lock): mimic NEVER escapes on timer expiration (>60s),
    // and zone unlocks GO! ONLY once ALL zone enemies are defeated.
    const ch4 = createPveMachine({
      missionId: 'ch4_frostpeak_glacier',
      playerCount: 1,
      seed: 9303,
    });
    enterWaveActive(ch4);
    advanceToBeltZoneWithEnemy(ch4, 'treasure_mimic');
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    expect(ch4.world.pve?.waveTimeLeftSec).toBeNull();
    expect(buildServerSnapshot(ch4.world).pveState?.objective?.timeLeftSec).toBeUndefined();

    // Simulate >60s elapsed -> mimic does NOT escape and zone stays locked
    ch4.world.pve!.waveElapsedSec = 65;
    const ch4Hero = findPlayer(ch4.world, 'h1')!;
    const ch4MinX = ch4.world.pve?.scrollBounds?.minX ?? 2450;
    const ch4MaxX = ch4.world.pve?.scrollBounds?.maxX ?? 3800;
    for (let t = 0; t < 60; t++) {
      ch4Hero.invulnTicks = 10;
      ch4Hero.x = ch4MinX + 80;
      for (const e of ch4.world.players) {
        if (e.team === 'enemies') {
          e.x = ch4MaxX - 80;
          e.y = 190;
          e.vx = 0;
          e.vy = 0;
        }
      }
      ch4.tick();
    }
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    const mimic = ch4.world.players.find((p) => p.enemyKind === 'treasure_mimic')!;
    expect(mimic).toBeDefined();

    // Defeat ONLY the mimic -> zone stays locked while other enemies remain!
    finalizePveEnemyDefeat(ch4.world, mimic, ch4Hero, 'hp');
    advanceTicks(ch4, 3);
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    expect(ch4.world.pve?.scrollBounds?.locked).toBe(false);
    expect(buildServerSnapshot(ch4.world).pveState?.enemiesRemaining).toBeGreaterThan(0);

    // Defeat remaining enemies -> zone unlocks GO! seamlessly!
    clearAllActiveEnemiesByHp(ch4);
    advanceTicks(ch4, 3);
    expect(ch4.getPhase()).toBe('ROUND_ACTIVE');
    expect(ch4.world.pve?.scrollBounds?.goArrow).toBe(true);

    // (c) All-heroes-wiped defeat still triggers CAMPAIGN_DEFEAT cleanly in untimed belt-scroll PvE
    const wipeRun = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      playerCount: 1,
      seed: 9304,
    });
    enterWaveActive(wipeRun);
    expect(wipeRun.world.phaseTimeLeftSec).toBe(0);
    const soloHero = findPlayer(wipeRun.world, 'h1')!;
    soloHero.stocks = 1;
    soloHero.potions = 0;
    soloHero.y = wipeRun.world.arena.blastZone.bottom + 120;
    advanceTicks(wipeRun, 3);
    expect(wipeRun.getPhase()).toBe('CAMPAIGN_DEFEAT');
    expect(wipeRun.world.phaseTimeLeftSec).toBeGreaterThan(20);
  });

  it('previews the first wave during chapter intro and publishes the live next objective with its enemies', () => {
    const mission = getCampaignMission('sq_forge_trials');
    const wave1Def = mission.waves[0]!;
    const wave2Def = mission.waves[1]!;

    const m = createPveMachine({
      missionId: 'sq_forge_trials',
      difficulty: 'hard',
      playerCount: 1,
      seed: 9401,
    });
    expect(m.startMatch().ok).toBe(true);
    expect(m.getPhase()).toBe('STORY_BRIEFING');

    // Skip story -> immediately enters Wave 1 ROUND_INTRO
    expect(m.skipStory('h1').ok).toBe(true);
    expect(m.getPhase()).toBe('ROUND_INTRO');

    const w1IntroSnap = buildServerSnapshot(m.world);
    expect(ServerSnapshotSchema.safeParse(w1IntroSnap).success).toBe(true);
    expect(w1IntroSnap.pveState?.waveIndex).toBe(1);
    expect(w1IntroSnap.pveState?.enemiesRemaining).toBe(0);
    expect(w1IntroSnap.pveState?.objective).toBeDefined();
    expect(w1IntroSnap.pveState?.objective?.kind).toBe(wave1Def.kind);
    expect(w1IntroSnap.pveState?.objective?.label).toBe(wave1Def.label);
    expect(w1IntroSnap.pveState?.objective?.labelZh).toBe(wave1Def.labelZh);
    expect(w1IntroSnap.pveState?.objective?.progress).toBe(0);
    expect(w1IntroSnap.pveState?.objective?.timeLeftSec).toBeUndefined();
    const expectedW1Target = w1IntroSnap.pveState?.objective?.target ?? 0;
    expect(expectedW1Target).toBeGreaterThan(0);

    // Advance into Wave 1 ROUND_ACTIVE -> target matches ROUND_INTRO prediction and enemies spawn once
    advanceTicks(m, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    const w1ActiveSnap = buildServerSnapshot(m.world);
    expect(w1ActiveSnap.pveState?.waveIndex).toBe(1);
    expect(w1ActiveSnap.pveState?.objective?.target).toBe(expectedW1Target);
    expect(w1ActiveSnap.pveState?.enemiesRemaining).toBe(expectedW1Target);

    clearCurrentWave(m);
    const w2Snap = buildServerSnapshot(m.world);
    expect(ServerSnapshotSchema.safeParse(w2Snap).success).toBe(true);
    expect(w2Snap.phase).toBe('ROUND_ACTIVE');
    expect(w2Snap.pveState?.waveIndex).toBe(2);
    expect(w2Snap.pveState?.enemiesRemaining).toBeGreaterThan(0);
    expect(w2Snap.pveState?.objective).toMatchObject({
      kind: wave2Def.kind,
      label: wave2Def.label,
      labelZh: wave2Def.labelZh,
      progress: 0,
      target: wave2Def.objectiveTarget,
    });

    // Also verify belt-scroll ROUND_INTRO exposes Zone 1/N metadata cleanly with 0 pre-spawned enemies
    const beltM = createPveMachine({ missionId: 'ch1_crownhold_keep', playerCount: 1, seed: 9405 });
    expect(beltM.startMatch().ok).toBe(true);
    expect(beltM.skipStory('h1').ok).toBe(true);
    expect(beltM.getPhase()).toBe('ROUND_INTRO');
    const beltIntroSnap = buildServerSnapshot(beltM.world);
    expect(beltIntroSnap.pveState?.stageStyle).toBe('belt_scroll');
    expect(beltIntroSnap.pveState?.waveIndex).toBe(1);
    expect(beltIntroSnap.pveState?.totalWaves).toBe(
      getPveScrollStage('ch1_crownhold_keep').zones.length,
    );
    expect(beltIntroSnap.pveState?.enemiesRemaining).toBe(0);
  });

  it('guards boss_battle wave clear while boss is FALLING and purges leftover adds on boss defeat', () => {
    const m = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      playerCount: 1,
      seed: 9402,
    });
    enterWaveActive(m);
    // Advance through preceding zones to reach boss_arena
    advanceToBeltBossZone(m);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.waveKind).toBe('boss_battle');

    const boss = m.world.players.find((p) => p.role === 'boss')!;
    const hero = findPlayer(m.world, 'h1')!;
    expect(boss).toBeDefined();

    // Ensure at least one support add is ALIVE alongside the boss + queue a pending add
    const minionArchetype =
      getCampaignMission('ch1_crownhold_keep').waves[0]!.spawns[0]!.archetypeId;
    if (!m.world.players.some((p) => p.team === 'enemies' && p.role !== 'boss')) {
      m.world.pve!.pendingSpawns.push({
        archetypeId: minionArchetype,
        role: 'minion',
        side: 1,
        delayRemainingSec: 0,
      });
      advanceTicks(m, 2);
    }
    m.world.pve!.pendingSpawns.push({
      archetypeId: minionArchetype,
      role: 'minion',
      side: -1,
      delayRemainingSec: 15,
    });
    expect(m.world.players.some((p) => p.team === 'enemies' && p.role !== 'boss')).toBe(true);

    // Boss enters FALLING state (not yet eliminated) -> wave MUST NOT clear early!
    boss.lifecycle = 'FALLING';
    boss.fallTicks = 0;
    boss.hp = 10;
    hero.invulnTicks = 60;
    advanceTicks(m, 3);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');

    // Finalize boss defeat while support adds & pendingSpawns still exist -> purges all adds and clears chapter!
    finalizePveEnemyDefeat(m.world, boss, hero, 'hp');
    advanceTicks(m, 3);
    expect(m.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(m.world.players.filter((p) => p.team === 'enemies')).toHaveLength(0);
    expect(m.world.pve?.pendingSpawns).toHaveLength(0);
  });

  it('keeps crystal_purge waveObjectiveProgress synchronized when corrupted crystals are culled by blast-zone or lava', () => {
    const m = createPveMachine({
      missionId: 'sq_forge_trials',
      playerCount: 1,
      seed: 9403,
    });
    enterWaveActive(m);
    clearCurrentWave(m);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.waveKind).toBe('crystal_purge');

    const crystals = m.world.arena.props.filter((pr) => pr.corrupted);
    expect(crystals.length).toBeGreaterThanOrEqual(2);

    // 1) Blast-zone culling of corrupted crystal #1 notifies onPvePropDestroyed
    const c1 = crystals[0]!;
    c1.x = m.world.arena.blastZone.right + 160;
    c1.y = 0;
    stepPhysics(m.world);
    expect(m.world.arena.props.some((pr) => pr.id === c1.id)).toBe(false);
    expect(m.world.pve?.corruptedCrystalIds.includes(c1.id)).toBe(false);
    expect(m.world.pve?.waveObjectiveProgress).toBe(1);

    // 2) Lava culling of corrupted crystal #2 notifies onPvePropDestroyed
    const c2 = crystals[1]!;
    const remainingBeforeLava = m.world.pve!.corruptedCrystalIds.length;
    m.world.arena.lavaY = 520;
    c2.x = 0;
    c2.y = 530;
    c2.grounded = false;
    stepPropsAndCollisions(m.world, createEmptyTickPhysicsEvents(), new Set());
    expect(m.world.arena.props.some((pr) => pr.id === c2.id)).toBe(false);
    expect(m.world.pve?.corruptedCrystalIds.includes(c2.id)).toBe(false);
    expect(m.world.pve?.corruptedCrystalIds.length).toBeLessThan(remainingBeforeLava);
    expect(m.world.pve?.waveObjectiveProgress).toBe(
      crystals.length - (m.world.pve?.corruptedCrystalIds.length ?? 0),
    );
  });

  it('completes solo final-stock top-blast-zone Star-KO cleanly before triggering CAMPAIGN_DEFEAT (B5)', () => {
    const m = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      playerCount: 1,
      seed: 9501,
    });
    enterWaveActive(m);

    const hero = findPlayer(m.world, 'h1')!;
    const bz = m.world.arena.blastZone;
    hero.stocks = 1;
    hero.invulnTicks = 0;
    hero.x = 0;
    hero.y = bz.top - 40;
    hero.vy = -800;

    // Tick 1: Hero enters 18-tick Star-KO (`FALLING`, `stocks === 1`, `respawnTimer === 0`).
    // Must stay ROUND_ACTIVE without premature frame-1 defeat or spurious downedTicks.
    m.tick();
    expect(hero.lifecycle).toBe('FALLING');
    expect(hero.koType).toBe('star');
    expect(hero.stocks).toBe(1);
    expect(hero.respawnTimer).toBe(0);
    expect(hero.downedTicks).toBe(0);
    expect(hero.downedReviveProgress).toBe(0);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');

    // Mid-flight through Star-KO: still in-flight contender, not prematurely defeated
    advanceTicks(m, 10);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(hero.lifecycle).toBe('FALLING');
    expect(hero.stocks).toBe(1);
    expect(hero.downedTicks).toBe(0);

    // Finish the remaining Star-KO ticks: finalizeStockLoss + onPveHeroStockLoss run cleanly,
    // decrementing stocks to 0, incrementing falls telemetry, and then entering CAMPAIGN_DEFEAT.
    advanceTicks(m, 12);
    expect(m.getPhase()).toBe('CAMPAIGN_DEFEAT');
    expect(hero.stocks).toBe(0);
    expect(hero.lifecycle).toBe('ELIMINATED');
    expect(m.world.telemetry.byPlayer.get(hero.id)?.falls ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('prevents mid-air co-op revive progress during final-stock Star-KO and allows on-stage revive after landing downed (B5)', () => {
    const m = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      difficulty: 'nightmare',
      playerCount: 2,
      seed: 9502,
    });
    enterWaveActive(m);

    const h1 = findPlayer(m.world, 'h1')!;
    const h2 = findPlayer(m.world, 'h2')!;
    const bz = m.world.arena.blastZone;

    // Clear enemies to isolate Star-KO + revive ring without external hits, keep one pending spawn so wave stays active
    for (let i = m.world.players.length - 1; i >= 0; i--) {
      if (m.world.players[i]?.team === 'enemies') {
        m.world.players.splice(i, 1);
      }
    }
    const minionArchetype =
      getCampaignMission('ch1_crownhold_keep').waves[0]!.spawns[0]!.archetypeId;
    m.world.pve!.pendingSpawns.push({
      archetypeId: minionArchetype,
      role: 'minion',
      side: 1,
      delayRemainingSec: 30,
    });

    h1.stocks = 1;
    h1.invulnTicks = 0;
    h1.x = 0;
    h1.y = bz.top - 10;
    h1.vy = -800;

    // Position alive teammate h2 right inside REVIVE_RING_RADIUS near the top blast zone
    // to verify zero mid-air downedTicks / downedReviveProgress during Star-KO!
    h2.invulnTicks = 120;
    h2.x = 0;
    h2.y = bz.top + 30;
    h2.vx = 0;
    h2.vy = 0;

    let sawFallingTicks = 0;
    for (let t = 0; t < 25; t++) {
      if (h1.lifecycle === 'FALLING') {
        h2.x = h1.x;
        h2.y = Math.max(bz.top + 25, h1.y);
        h2.vx = 0;
        h2.vy = 0;
      }
      m.tick();
      expect(m.getPhase()).toBe('ROUND_ACTIVE');
      if (h1.lifecycle === 'FALLING') {
        sawFallingTicks += 1;
        expect(h1.stocks).toBe(1);
        expect(h1.downedTicks).toBe(0);
        expect(h1.downedReviveProgress).toBe(0);
      } else if (h1.lifecycle === 'ELIMINATED') {
        break;
      }
    }

    expect(sawFallingTicks).toBeGreaterThanOrEqual(15);
    expect(h1.lifecycle).toBe('ELIMINATED');
    expect(h1.stocks).toBe(0);
    expect(h1.y).toBeGreaterThan(bz.top + 100);
    expect(m.world.telemetry.byPlayer.get(h1.id)?.falls ?? 0).toBeGreaterThanOrEqual(1);

    // Now that h1 is genuinely downed on-stage, standing in the Revive Ring rescues h1!
    for (let t = 0; t < 150 && h1.lifecycle === 'ELIMINATED'; t++) {
      h2.x = h1.x;
      h2.y = h1.y;
      h2.vx = 0;
      h2.vy = 0;
      h2.grounded = true;
      m.tick();
    }
    expect(h1.lifecycle).toBe('ALIVE');
    expect(h1.stocks).toBe(1);
    expect(m.world.telemetry.byPlayer.get(h2.id)?.teammateRevives ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('preserves ALIVE guard when delegating hero ultimate charge on delayed enemy KO attribution (F24)', () => {
    const m = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      playerCount: 2,
      seed: 9503,
    });
    enterWaveActive(m);
    triggerCurrentBeltZone(m);

    const h1 = findPlayer(m.world, 'h1')!;
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    expect(enemy).toBeDefined();

    // Down h1 with 95% ultimate meter, then attribute a delayed enemy KO to h1
    h1.lifecycle = 'ELIMINATED';
    h1.stocks = 0;
    h1.ultimateCharge = 95;
    m.world.events.length = 0;

    finalizePveEnemyDefeat(m.world, enemy, h1, 'ringout');
    expect(h1.ultimateCharge).toBe(95);
    expect(m.world.events.some((ev) => ev.k === 'sfx' && ev.id === 'ultimate_ready')).toBe(false);
    expect(m.world.events.some((ev) => ev.k === 'float' && ev.text === 'ULTIMATE READY!')).toBe(
      false,
    );
  });

  it('guards CHAPTER_COMPLETE BUY_SHOP_ITEM against queued spectators and lets a grace-expired migrated SPECTATOR_QUEUED host navigate PVE_TOWN and launch missions', () => {
    const m = createPveMachine({
      missionId: 'ch1_crownhold_keep',
      playerCount: 1,
      seed: 9504,
    });
    enterWaveActive(m);
    clearAllBeltZones(m);
    expect(m.getPhase()).toBe('CHAPTER_COMPLETE');
    m.world.pve!.partyGold = 250;

    // Mid-run joiner in CHAPTER_COMPLETE enters as SPECTATOR_QUEUED and cannot drain partyGold
    expect(m.addPlayer({ id: 'spec', name: 'LateSpec', fighterId: 'peachy' }).ok).toBe(true);
    expect(findPlayer(m.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');
    expect(m.buyShopItem('spec', 'spirit_companion', 'pippin_jay')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.buyShopItem('spec', 'potion_heal')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.world.pve!.partyGold).toBe(250);

    // Host enters town then disconnects and expires reconnect grace -> spec becomes migrated host
    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_TOWN');
    expect(m.disconnectPlayer('h1')).toBe(true);
    // During grace window (h1 still hostPlayerId), spec remains blocked from shop and town exit
    expect(m.buyShopItem('spec', 'potion_heal')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.leaveTown('spec')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });

    // Expire grace window -> removePlayer('h1', 'disconnect_grace_expired') migrates host to spec
    expect(m.removePlayer('h1', 'disconnect_grace_expired')).toBe(true);
    expect(m.getHostPlayerId()).toBe('spec');
    expect(findPlayer(m.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');
    expect(m.leaveTown('spec').ok).toBe(true);
    expect(m.getPhase()).toBe('WORLD_MAP');
    // Launching next chapter promotes migrated host spec from SPECTATOR_QUEUED to ALIVE
    expect(m.enterMapNode('spec', 'node_ch1_keep').ok).toBe(true);
    expect(m.getPhase()).toBe('STORY_BRIEFING');
    expect(findPlayer(m.world, 'spec')?.lifecycle).toBe('ALIVE');
  });
});
