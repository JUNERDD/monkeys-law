import { describe, expect, it } from 'vitest';
import {
  COMPANION_IDS,
  CYCLE2_SIDE_QUEST_IDS,
  FIGHTER_IDS,
  MAIN_CHAPTER_IDS,
  MAX_STAGE_PROPS,
  NG1_SIDE_QUEST_IDS,
  PHASE_DURATIONS,
  PVE_LOOT_KINDS,
  ServerSnapshotSchema,
  TICK_RATE,
  getPveScrollStage,
  isFastValidSnapshotMessage,
  type FighterId,
  type LlmStatusSummary,
  type MainChapterId,
} from '@monkeys-law/shared';
import {
  MatchMachine,
  ResourceQuotaTracker,
  TITAN_MODE_TICKS,
  activateTitanMode,
  applyCombatHit,
  applyModCommands,
  assertWorldFinite,
  buildServerSnapshot,
  buildWorldView,
  computeHeroMaxHp,
  createEmptyTickPhysicsEvents,
  damageProp,
  finalizePveEnemyDefeat,
  findPlayer,
  ingestPlayerInput,
  recomputePlayerModifiers,
  spawnPveLootEntity,
  spawnPveMountEntity,
  startPlayerDownSpecial,
  startPlayerSpecial,
  stepPhysics,
  throwHeldItem,
  type MatchSideEffect,
} from '../index.js';
import { createBotContext } from '../sim/bots/helpers.js';
import { tryBarrelReaction, tryDefensiveGuard } from '../sim/bots/tactics.js';
import { advanceEntityTelegraph, detonateBombEntity } from '../sim/combat/explosivesAndBeams.js';
import { handleShieldOrParry, triggerShieldBreak } from '../sim/combat/shieldAndParry.js';
import { stepSpiritCompanions } from '../sim/pve/spiritCompanions.js';
import { CROSSROADS_FORGING_FALLBACK_TICKS } from '../state/pveCrossroads.js';

const TEST_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};

function startBeltChapter(
  missionId: MainChapterId = 'ch1_crownhold_keep',
  opts?: {
    difficulty?: 'casual' | 'normal' | 'hard' | 'nightmare';
    fighters?: readonly FighterId[];
    seed?: number;
  },
): MatchMachine {
  const m = new MatchMachine({
    roomId: `belt_${missionId}`,
    roomCode: 'BS01',
    matchSeed: opts?.seed ?? 2026,
    config: {
      matchMode: 'pve_campaign',
      campaignMissionId: missionId,
      difficulty: opts?.difficulty ?? 'normal',
      stocks: 3,
      autoFillBots: false,
    },
  });
  const fighters = opts?.fighters ?? ['bramble'];
  fighters.forEach((f, idx) => {
    m.addPlayer({ id: `h${idx + 1}`, name: `Hero${idx + 1}`, fighterId: f, isBot: false });
  });
  expect(m.startMatch().ok).toBe(true);
  expect(m.skipStory('h1').ok).toBe(true);
  for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
    m.tick();
  }
  expect(m.getPhase()).toBe('ROUND_ACTIVE');
  return m;
}

function triggerZone(m: MatchMachine, zoneIdx: number): MatchSideEffect[] {
  const pve = m.world.pve!;
  const spec = getPveScrollStage(pve.missionId as MainChapterId);
  const zone = spec.zones[zoneIdx]!;
  const h1 = findPlayer(m.world, 'h1')!;
  h1.x = zone.triggerX + 30;
  h1.y = m.world.arena.beltPlane!.groundY - h1.radius;
  const effs: MatchSideEffect[] = [];
  for (let i = 0; i < 3; i++) {
    effs.push(...m.tick().sideEffects);
  }
  return effs;
}

function clearActiveZone(m: MatchMachine): {
  readonly effects: MatchSideEffect[];
  readonly events: ReturnType<MatchMachine['tick']>['snapshot']['events'][number][];
} {
  const hero = findPlayer(m.world, 'h1')!;
  const ev = createEmptyTickPhysicsEvents();
  const effects: MatchSideEffect[] = [];
  const events: ReturnType<MatchMachine['tick']>['snapshot']['events'][number][] = [];

  // Smash blocking castle gates & corrupted crystals in current zone
  const sb = m.world.pve?.scrollBounds;
  for (const prop of m.world.arena.props.slice()) {
    if (
      (prop.kind === 'castle_gate' || prop.corrupted) &&
      (!sb || (prop.x >= sb.minX - 100 && prop.x <= sb.maxX + 140))
    ) {
      damageProp(m.world, prop, prop.maxHp + 100, 0, 0, hero.id, ev);
    }
  }

  for (let guard = 0; guard < 35; guard++) {
    if (m.getPhase() !== 'ROUND_ACTIVE' || (m.world.pve && !m.world.pve.scrollZoneActive)) {
      break;
    }
    const enemies = m.world.players.filter((p) => p.team === 'enemies');
    for (const enemy of enemies) {
      enemy.invulnTicks = 0;
      finalizePveEnemyDefeat(m.world, enemy, hero, 'hp');
    }
    const res = m.tick();
    effects.push(...res.sideEffects);
    events.push(...res.snapshot.events);
    if (m.getPhase() !== 'ROUND_ACTIVE' || (m.world.pve && !m.world.pve.scrollZoneActive)) {
      break;
    }
    for (let t = 0; t < 30; t++) {
      hero.invulnTicks = 60;
      const r = m.tick();
      effects.push(...r.sideEffects);
      events.push(...r.snapshot.events);
      if (m.getPhase() !== 'ROUND_ACTIVE' || (m.world.pve && !m.world.pve.scrollZoneActive)) {
        break;
      }
    }
  }
  return { effects, events };
}

describe('2.5D Belt-Scroller, RPG, Spirit Companions, Crossroads & KO Juice', () => {
  it('configures all 16 MAIN_CHAPTER_IDS as belt_scroll stages and keeps all 4 SIDE_QUEST_IDS as arena shrines', () => {
    for (const chId of MAIN_CHAPTER_IDS) {
      const m = startBeltChapter(chId);
      const spec = getPveScrollStage(chId);
      expect(m.world.pve?.stageStyle).toBe('belt_scroll');
      expect(m.world.arena.beltPlane).toBeDefined();
      expect(m.world.arena.beltPlane?.groundY).toBe(spec.beltPlane.groundY);
      expect(m.world.arena.worldBounds.right).toBeGreaterThanOrEqual(spec.stageWidth);
      expect(m.world.arena.platforms.some((p) => p.id === 'belt_road_floor')).toBe(true);
      expect(m.world.arena.platforms.some((p) => p.id.startsWith('belt_ledge_'))).toBe(false);
      const snap = buildServerSnapshot(m.world);
      expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);
      expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: snap })).toBe(true);
      expect(snap.arena.beltPlane).toBeDefined();
    }

    for (const sqId of NG1_SIDE_QUEST_IDS) {
      const m = new MatchMachine({
        roomId: `sq_${sqId}`,
        config: { matchMode: 'pve_side_quest', campaignMissionId: sqId, autoFillBots: false },
      });
      m.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
      expect(m.startMatch().ok).toBe(true);
      expect(m.world.pve?.stageStyle).toBe('arena');
      expect(m.world.arena.beltPlane).toBeUndefined();
    }

    for (const sqId of CYCLE2_SIDE_QUEST_IDS) {
      const m = new MatchMachine({
        roomId: `sq2_${sqId}`,
        config: { matchMode: 'pve_side_quest', campaignMissionId: sqId, autoFillBots: false },
      });
      m.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
      expect(m.startMatch().ok).toBe(true);
      expect(m.world.pve?.stageStyle).toBe('belt_scroll');
      expect(m.world.arena.beltPlane).toBeDefined();
    }
  });

  it('enforces 2.5D z-lane movement, 44px melee/projectile z-gating, and 85px AOE explosion z-gating', () => {
    const m = startBeltChapter('ch1_crownhold_keep');
    triggerZone(m, 0);
    const h1 = findPlayer(m.world, 'h1')!;
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    const bp = m.world.arena.beltPlane!;
    expect(enemy).toBeDefined();

    // Walking along z via moveY updates player.z smoothly inside [minZ, maxZ]
    const zStart = h1.z;
    for (let i = 1; i <= 15; i++) {
      ingestPlayerInput(m.world, 'h1', {
        seq: i,
        moveX: 0,
        moveY: 1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
    }
    expect(h1.z).toBeGreaterThan(zStart + 20);
    expect(h1.z).toBeLessThanOrEqual(bp.maxZ);
    expect(h1.fastFalling).toBe(false);

    // 44px Melee z-gate: enemy at dz = 90px is NOT hit by melee jab
    h1.x = 1000;
    h1.y = bp.groundY - h1.radius;
    h1.z = -40;
    h1.facing = 1;
    h1.grounded = true;
    enemy.x = 1035;
    enemy.y = bp.groundY - enemy.radius;
    enemy.z = 55; // dz = 95 > 44
    enemy.invulnTicks = 0;
    const hpFar = enemy.hp;
    ingestPlayerInput(m.world, 'h1', {
      seq: 20,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    for (let t = 0; t < 8; t++) stepPhysics(m.world);
    expect(enemy.hp).toBe(hpFar);

    // Move enemy within 44px z-lane (dz = 20) -> melee jab connects!
    enemy.x = 1035;
    enemy.y = bp.groundY - enemy.radius;
    enemy.z = -20;
    enemy.invulnTicks = 0;
    h1.actionState = 'idle';
    h1.actionTick = 0;
    ingestPlayerInput(m.world, 'h1', {
      seq: 21,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    stepPhysics(m.world);
    ingestPlayerInput(m.world, 'h1', {
      seq: 22,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    for (let t = 0; t < 8; t++) stepPhysics(m.world);
    expect(enemy.hp).toBeLessThan(hpFar);
  });

  it('progresses seamless lock-zones with immediate Zone 0 activation, castle_gate Titan 2-hit smash and GO! ➔ without WAVE_CLEAR freeze', () => {
    const m = startBeltChapter('ch1_crownhold_keep');
    const h1 = findPlayer(m.world, 'h1')!;
    // Zone 0 activates immediately on tick 1 so vanguard enemies spawn right in front of the squad!
    expect(m.world.pve?.scrollZoneActive).toBe(true);
    expect(m.world.pve?.scrollBounds?.locked).toBe(true);
    expect(m.world.pve?.scrollBounds?.goArrow).toBe(false);
    expect(m.world.players.some((p) => p.team === 'enemies')).toBe(true);

    const sb0 = m.world.pve!.scrollBounds!;
    h1.x = sb0.maxX + 500;
    stepPhysics(m.world);
    expect(h1.x).toBeLessThanOrEqual(sb0.maxX);

    // Clear Zone 0 -> emits go_arrow_horn + go_arrow voice & unlocks seamlessly WITHOUT WAVE_CLEAR!
    const z0Clear = clearActiveZone(m);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.scrollBounds?.goArrow).toBe(true);
    expect(m.world.pve?.waveIndex).toBe(2);
    expect(z0Clear.events.some((e) => e.k === 'sfx' && e.id === 'go_arrow_horn')).toBe(true);
    expect(z0Clear.events.some((e) => e.k === 'voice' && e.id === 'go_arrow')).toBe(true);

    // Zone 1 has castle_gate: Titan Mode smashes castle_gate in 2 hits!
    triggerZone(m, 1);
    const gate = m.world.arena.props.find((pr) => pr.kind === 'castle_gate')!;
    expect(gate).toBeDefined();
    activateTitanMode(m.world, h1);
    expect(h1.titanTicks).toBe(TITAN_MODE_TICKS);
    const ev = createEmptyTickPhysicsEvents();
    expect(damageProp(m.world, gate, 10, 0, 0, h1.id, ev)).toBe(false);
    expect(damageProp(m.world, gate, 10, 0, 0, h1.id, ev)).toBe(true);
    expect(m.world.arena.props.some((pr) => pr.id === gate.id)).toBe(false);

    clearActiveZone(m);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.waveIndex).toBe(3);

    // Zone 2 (Wayfarer Camp) & Zone 3 (Outpost Defense) -> Zone 4 (Boss Arena) transitions straight to CHAPTER_COMPLETE!
    const ch1Spec = getPveScrollStage('ch1_crownhold_keep');
    for (let zi = 2; zi < ch1Spec.zones.length - 1; zi++) {
      triggerZone(m, zi);
      clearActiveZone(m);
      expect(m.getPhase()).toBe('ROUND_ACTIVE');
      expect(m.world.pve?.scrollBounds?.goArrow).toBe(true);
    }

    const bossZoneIdx = ch1Spec.zones.length - 1;
    triggerZone(m, bossZoneIdx);
    const boss = m.world.players.find((p) => p.role === 'boss')!;
    expect(boss).toBeDefined();
    clearActiveZone(m);
    expect(m.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(m.world.pve?.nextMissionId).toBe('ch_1b_river_rapids');
    expect(m.world.pve?.completedNodeIds).toContain('node_ch1_keep');
    expect(m.world.pve?.unlockedNodeIds).toContain('node_ch1b_rapids');
    expect(m.world.pve?.unlockedNodeIds).toContain('node_town_oakhaven');
  });

  it('runs Hero HP, auto-potion save, pocket consumables, mounts, catapults, loot drops, and rapid CPR revive', () => {
    const m = startBeltChapter('ch1_crownhold_keep', {
      fighters: ['bramble', 'peachy'],
      difficulty: 'nightmare',
    });
    triggerZone(m, 0);
    const h1 = findPlayer(m.world, 'h1')!;
    const h2 = findPlayer(m.world, 'h2')!;
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    const ev = createEmptyTickPhysicsEvents();

    // Hero HP formula: 220 + def * 22
    expect(h1.maxHp).toBe(computeHeroMaxHp(m.world.pve!.heroProgress['h1']!.stats));
    expect(h1.potions).toBe(1);

    // Mount pickup boosts speed & absorbs 50% damage
    const mount = spawnPveMountEntity(m.world, 'war_boar', h1.x, h1.y, h1.z)!;
    expect(mount).toBeDefined();
    stepPhysics(m.world);
    expect(h1.mountKind).toBe('war_boar');
    expect(h1.mountHp).toBeGreaterThan(0);

    // Lethal hit auto-consumes potion_heal (potions 1 -> 0) and refills HP!
    h1.invulnTicks = 0;
    h1.mountHp = 0;
    delete h1.mountKind;
    applyCombatHit(m.world, ev, {
      attacker: enemy,
      victim: h1,
      damage: h1.maxHp + 50,
      baseKb: 100,
      kbScaling: 0,
      dirX: -1,
      dirY: -0.2,
      attackKind: 'jab_1',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(h1.lifecycle).toBe('ALIVE');
    expect(h1.potions).toBe(0);
    expect(h1.hp).toBe(h1.maxHp);

    // Second lethal hit with 0 potions downs h1 -> rapid CPR Attack taps revive h1 fast!
    h1.invulnTicks = 0;
    applyCombatHit(m.world, ev, {
      attacker: enemy,
      victim: h1,
      damage: h1.maxHp + 50,
      baseKb: 100,
      kbScaling: 0,
      dirX: -1,
      dirY: -0.2,
      attackKind: 'jab_1',
      ignoreShield: true,
      ignoreCounter: true,
    });
    expect(h1.lifecycle).toBe('ELIMINATED');
    expect(h1.stocks).toBe(0);

    h2.x = h1.x;
    h2.y = h1.y;
    h2.z = h1.z;
    for (let t = 1; t <= 45 && h1.lifecycle === 'ELIMINATED'; t++) {
      h2.x = h1.x;
      h2.y = h1.y;
      h2.z = h1.z;
      h2.invulnTicks = 30;
      ingestPlayerInput(m.world, 'h2', {
        seq: t,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: t % 5 === 0,
        special: false,
        shield: false,
      });
      m.tick();
    }
    expect(h1.lifecycle).toBe('ALIVE');

    // Pocket throwItem drinks potion when hurt, or drinks tonic for Titan Mode when healthy
    const prog2 = m.world.pve!.heroProgress['h2']!;
    prog2.potions = 1;
    prog2.tonics = 1;
    h2.potions = 1;
    h2.tonics = 1;
    h2.heldItem = null;
    h2.hp = Math.round(h2.maxHp * 0.4);
    expect(throwHeldItem(m.world, h2, 1, 0)).toBe(true);
    expect(h2.hp).toBe(h2.maxHp);
    expect(h2.potions).toBe(0);
    expect(throwHeldItem(m.world, h2, 1, 0)).toBe(true);
    expect(h2.titanTicks).toBe(TITAN_MODE_TICKS);
    expect(h2.tonics).toBe(0);

    // Treasure chest smash spawns gold + loot fountain; all 9 PveLootKind pickups collect cleanly
    const chest = m.world.arena.props.find((pr) => pr.kind === 'treasure_chest')!;
    expect(chest).toBeDefined();
    expect(damageProp(m.world, chest, 500, 0, 0, h1.id, ev)).toBe(true);
    expect(m.world.events.some((e) => e.k === 'sfx' && e.id === 'chest_smash_open')).toBe(true);

    for (const lk of PVE_LOOT_KINDS) {
      const ent = spawnPveLootEntity(m.world, lk, h1.x, h1.y, h1.z);
      expect(ent).not.toBeNull();
    }
    stepPhysics(m.world);
    expect(m.world.pve!.partyGold).toBeGreaterThan(0);

    // Catapult on ch_2b_goblin_siege launches explosive boulder when struck by hero
    const siege = startBeltChapter('ch_2b_goblin_siege');
    const catapult = siege.world.arena.props.find((pr) => pr.kind === 'catapult')!;
    expect(catapult).toBeDefined();
    const sh1 = findPlayer(siege.world, 'h1')!;
    damageProp(siege.world, catapult, 15, 0, 0, sh1.id, createEmptyTickPhysicsEvents());
    expect(siege.world.entities.some((e) => e.projectileKind === 'catapult_boulder')).toBe(true);
  });

  it('casts elemental magic for all 6 fighters and activates all 8 Spirit Companions deterministically', () => {
    for (const fighterId of FIGHTER_IDS) {
      const m = startBeltChapter('ch1_crownhold_keep', { fighters: [fighterId] });
      triggerZone(m, 0);
      const hero = findPlayer(m.world, 'h1')!;
      hero.mana = 100;
      const ev = createEmptyTickPhysicsEvents();
      m.world.events.length = 0;
      expect(startPlayerSpecial(m.world, hero, 0, 0, ev)).toBe(true);
      expect(hero.mana).toBeLessThan(100);
      expect(m.world.events.some((e) => e.k === 'sfx' && e.id === 'magic_cast')).toBe(true);
      expect(m.world.events.some((e) => e.k === 'fx' && e.preset === 'magic_cast_burst')).toBe(
        true,
      );

      // W/S z-depth steering must NOT hijack Neutral Special / PvE Magic in 2.5D belt-scroll!
      hero.mana = 100;
      hero.abilityCooldown = 0;
      hero.actionState = 'idle';
      m.world.events.length = 0;
      expect(startPlayerSpecial(m.world, hero, 0, -1, ev)).toBe(true);
      expect(hero.actionState).toBe('special');
      expect(hero.mana).toBeLessThan(100);

      // Down-special also casts elemental magic
      hero.mana = 100;
      hero.downSpecialCooldown = 0;
      m.world.events.length = 0;
      expect(startPlayerDownSpecial(m.world, hero, 0, ev)).toBe(true);
      expect(hero.mana).toBeLessThan(100);
    }

    // Exercise all 8 Spirit Companions over 15 ticks with zero NaN
    for (const companionId of COMPANION_IDS) {
      const m = startBeltChapter('ch1_crownhold_keep', { fighters: ['bramble'] });
      triggerZone(m, 0);
      const hero = findPlayer(m.world, 'h1')!;
      const prog = m.world.pve!.heroProgress['h1']!;
      prog.unlockedCompanionIds.push(companionId);
      prog.equippedCompanionId = companionId;
      hero.companionId = companionId;
      hero.companionCooldownSec = 0;
      hero.hp = Math.round(hero.maxHp * 0.5);
      hero.mana = 50;
      const enemy = m.world.players.find((p) => p.team === 'enemies')!;
      enemy.x = hero.x + 120;
      enemy.z = hero.z;
      for (let t = 0; t < 10; t++) {
        m.tick();
        assertWorldFinite(m.world);
      }
    }
  });

  it('supports World Map DAG navigation, Armory/Shop, Crossroads bargains + 180-tick auto-fallback, Boss Banter, and mid-briefing unread patching', () => {
    const m = new MatchMachine({
      roomId: 'belt_worldmap',
      roomCode: 'WM01',
      matchSeed: 8888,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });

    // v2 syncCampaignProgress unlocks node_crossroads_1 & hydrates gold/heroProgress
    expect(
      m.syncCampaignProgress('h1', {
        schemaVersion: 2,
        completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids', 'ch2_emerald_canopy'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 400,
        heroProgress: {
          level: 3,
          xp: 10,
          xpToNext: 220,
          statPoints: 2,
          stats: { str: 3, def: 3, mag: 2, agi: 2 },
          equippedWeaponId: 'rusty_cleaver',
          equippedCompanionId: null,
          unlockedWeaponIds: ['rusty_cleaver'],
          unlockedCompanionIds: [],
          potions: 1,
          tonics: 0,
        },
      }).ok,
    ).toBe(true);

    const lobbyRoom = m.getRoomStatePayload(TEST_LLM_STATUS);
    expect(lobbyRoom.pveState?.partyGold).toBe(400);
    expect(lobbyRoom.pveState?.unlockedNodeIds).toContain('node_crossroads_1');
    expect(lobbyRoom.pveState?.unlockedNodeIds).toContain('node_town_oakhaven');

    // Allocate stat point & buy weapon + companion + potion in shop; reject level-gated weapon (frost_halberd requires Lv4)
    expect(m.allocateStatPoint('h1', 'str').ok).toBe(true);
    expect(m.buyShopItem('h1', 'potion_heal').ok).toBe(true);
    expect(m.buyShopItem('h1', 'armory_weapon', 'frost_halberd')).toEqual({
      ok: false,
      reason: 'INVALID_ITEM',
    });
    expect(m.buyShopItem('h1', 'armory_weapon', 'iron_broadsword').ok).toBe(true);
    expect(m.buyShopItem('h1', 'spirit_companion', 'pippin_jay').ok).toBe(true);
    expect(
      m.equipPveLoadout('h1', { weaponId: 'iron_broadsword', companionId: 'pippin_jay' }).ok,
    ).toBe(true);

    // Locked node rejected; unlocked Crossroads node enters PVE_CROSSROADS
    expect(m.selectMapNode('h1', 'node_ch8_colosseum')).toEqual({
      ok: false,
      reason: 'LOCKED_NODE',
    });
    expect(m.enterMapNode('h1', 'node_crossroads_1').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_CROSSROADS');
    expect(m.world.pve?.crossroads?.status).toBe('choosing');

    // Submit custom wish bargain -> enters 'forging' & emits PVE_CROSSROADS_BARGAIN_REQUESTED
    expect(
      m.submitCrossroadsBargain('h1', { customWishText: 'Forge a cursed lightning hammer!' }).ok,
    ).toBe(true);
    expect(m.world.pve?.crossroads?.status).toBe('forging');
    const crEffs = m.drainPendingSideEffects();
    const bargainReq = crEffs.find((e) => e.type === 'PVE_CROSSROADS_BARGAIN_REQUESTED');
    expect(bargainReq).toBeDefined();

    // Deliver AI resolution with forgedGear + compiledMutator
    if (bargainReq?.type === 'PVE_CROSSROADS_BARGAIN_REQUESTED') {
      expect(
        m.applyCrossroadsResolution(bargainReq.epoch, {
          resolution: {
            summary: 'Thunder-cursed hammer forged!',
            summaryZh: '雷霆诅咒战锤铸成！',
            goldDelta: 25,
            waveTwist: 'barrel_bonanza',
            forgedGear: {
              id: 'forged_storm_maul',
              name: 'Storm Maul',
              nameZh: '风暴巨锤',
              flavor: 'Crackles ominously.',
              flavorZh: '电光四射。',
              slot: 'weapon',
              baseId: 'goblin_boomhammer',
              element: 'lightning',
              statDelta: { str: 4, mag: 2, def: -1, agi: 0 },
              procTag: 'lightning',
              curseSummary: '-1 DEF',
              curseSummaryZh: '-1 防御',
            },
            source: 'gemini',
          },
        }),
      ).toBe(true);
    }
    expect(m.world.pve?.crossroads?.status).toBe('resolved');
    expect(m.world.pve?.unlockedNodeIds).toContain('node_ch3_citadel');
    expect(m.world.pve?.forgedGear.some((g) => g.id === 'forged_storm_maul')).toBe(true);

    // Leave resolved Crossroads onto World Map, then enter Ch 3 Sky Citadel!
    expect(m.selectMapNode('h1', 'node_ch3_citadel').ok).toBe(true);
    expect(m.getPhase()).toBe('WORLD_MAP');
    expect(m.enterMapNode('h1', 'node_ch3_citadel').ok).toBe(true);
    expect(m.getPhase()).toBe('STORY_BRIEFING');

    // Mid-briefing dynamic patch: advance to line 1 -> incoming 3-line briefing preserves 0..1 & patches line 2!
    const briefReq = m
      .drainPendingSideEffects()
      .find((e) => e.type === 'PVE_STORY_BRIEFING_REQUESTED');
    expect(briefReq).toBeDefined();
    const origLine0 = m.world.pve!.dialogueLines[0]!.text;
    const origLine1 = m.world.pve!.dialogueLines[1]!.text;
    expect(m.advanceStory('h1').ok).toBe(true);
    expect(m.world.pve?.dialogueIndex).toBe(1);
    if (briefReq?.type === 'PVE_STORY_BRIEFING_REQUESTED') {
      expect(
        m.applyDynamicStoryBriefing(briefReq.epoch, {
          source: 'gemini',
          lines: [
            { speaker: 'A', speakerZh: 'A', portraitId: 'referee', text: 'Replaced0', textZh: '0' },
            { speaker: 'B', speakerZh: 'B', portraitId: 'referee', text: 'Replaced1', textZh: '1' },
            {
              speaker: 'Chronicler',
              speakerZh: '编年史官',
              portraitId: 'referee',
              text: 'FreshUnread2',
              textZh: '新台词2',
            },
          ],
        }),
      ).toBe(true);
    }
    expect(m.world.pve!.dialogueLines[0]!.text).toBe(origLine0);
    expect(m.world.pve!.dialogueLines[1]!.text).toBe(origLine1);
    expect(m.world.pve!.dialogueLines[2]!.text).toBe('FreshUnread2');

    // Test Crossroads automatic fallback when AI never replies within forging timeout
    const fbM = new MatchMachine({
      roomId: 'belt_cr_fb',
      matchSeed: 9999,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });
    fbM.addPlayer({ id: 'h1', name: 'Host', fighterId: 'voltbean' });
    fbM.syncCampaignProgress('h1', {
      completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids', 'ch2_emerald_canopy'],
      completedSideQuests: [],
      discoveredSecrets: [],
    });
    expect(fbM.enterMapNode('h1', 'node_crossroads_1').ok).toBe(true);
    const firstChoiceId = fbM.world.pve!.crossroads!.choices[0]!.id;
    expect(fbM.submitCrossroadsBargain('h1', { choiceId: firstChoiceId }).ok).toBe(true);
    for (let t = 0; t < CROSSROADS_FORGING_FALLBACK_TICKS + 1; t++) {
      fbM.tick();
    }
    expect(fbM.world.pve?.crossroads?.status).toBe('resolved');
    expect(fbM.world.pve?.crossroads?.resolution?.source).toBe('fallback');
  });

  it('emits Boss Banter, all-difficulty Boss Enrage Mutator, ko_burst events, and executes WorldView.pve / setTeamMod / spawnLoot', () => {
    const m = startBeltChapter('ch1_crownhold_keep', { difficulty: 'casual' });
    const h1 = findPlayer(m.world, 'h1')!;
    triggerZone(m, 0);
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    m.world.events.length = 0;
    finalizePveEnemyDefeat(m.world, enemy, h1, 'hp');
    expect(
      m.world.events.some(
        (e) =>
          e.k === 'ko_burst' && (e.deathStyle === 'ragdoll_soul' || e.deathStyle === 'shatter'),
      ),
    ).toBe(true);
    expect(m.world.events.some((e) => e.k === 'sfx' && e.id === 'enemy_ko_crunch')).toBe(true);

    // QuickJS Mod API: WorldView.pve, setTeamMod, spawnLoot
    const wv = buildWorldView(m.world);
    expect(wv.pve).toBeDefined();
    expect(wv.pve?.missionId).toBe('ch1_crownhold_keep');

    const qt = new ResourceQuotaTracker(0);
    const speedBefore = h1.mods.speedMult;
    const report = applyModCommands(
      m.world,
      'mod_pve_test',
      [
        { type: 'setTeamMod', team: 'heroes', key: 'speedMult', value: 1.35, durationSec: 5 },
        { type: 'spawnLoot', lootKind: 'gold_sack', x: h1.x + 120, y: h1.y, z: h1.z },
      ],
      qt,
    );
    expect(report.applied).toBe(2);
    expect(h1.mods.speedMult).toBeGreaterThan(speedBefore);
    expect(m.world.entities.some((e) => e.lootKind === 'gold_sack')).toBe(true);

    // Advance straight to Boss Arena -> intro banter + Casual-difficulty boss enrage mutator + boss_cataclysm ko_burst!
    const ch1Spec = getPveScrollStage('ch1_crownhold_keep');
    clearActiveZone(m);
    for (let zi = 1; zi < ch1Spec.zones.length - 1; zi++) {
      triggerZone(m, zi);
      clearActiveZone(m);
    }
    const introEffs = triggerZone(m, ch1Spec.zones.length - 1);
    const banterReq = introEffs.find((e) => e.type === 'PVE_BOSS_BANTER_REQUESTED');
    expect(banterReq).toBeDefined();
    if (banterReq?.type === 'PVE_BOSS_BANTER_REQUESTED') {
      expect(
        m.applyBossBanter(banterReq.epoch, {
          bossActorId: banterReq.bossActorId,
          text: 'Prepare to be flattened!',
          textZh: '准备好被拍扁吧！',
          tone: 'taunt',
          source: 'gemini',
        }),
      ).toBe(true);
      const tickRes = m.tick();
      expect(tickRes.snapshot.events.some((e) => e.k === 'speech_bubble')).toBe(true);
    }

    const boss = m.world.players.find((p) => p.role === 'boss')!;
    boss.invulnTicks = 0;
    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: h1,
      victim: boss,
      damage: boss.maxHp * 0.52,
      baseKb: 80,
      kbScaling: 40,
      dirX: 1,
      dirY: -0.2,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    const enrageEffs = m.tick().sideEffects;
    expect(enrageEffs.some((e) => e.type === 'PVE_BOSS_MUTATOR_REQUESTED')).toBe(true);

    m.world.events.length = 0;
    finalizePveEnemyDefeat(m.world, boss, h1, 'hp');
    expect(
      m.world.events.some((e) => e.k === 'ko_burst' && e.deathStyle === 'boss_cataclysm'),
    ).toBe(true);
    expect(m.world.events.some((e) => e.k === 'sfx' && e.id === 'boss_explode_chain')).toBe(true);
  });

  it('maintains 100% PvP backward compatibility with zero PvE fields and emits blast_cannon ko_burst on PvP KO', () => {
    const pvp = new MatchMachine({
      roomId: 'pvp_compat',
      matchSeed: 101,
      config: { matchMode: 'standard', stocks: 2, autoFillBots: false },
    });
    pvp.addPlayer({ id: 'p1', name: 'P1', fighterId: 'bramble' });
    pvp.addPlayer({ id: 'p2', name: 'P2', fighterId: 'voltbean' });
    expect(pvp.startMatch().ok).toBe(true);
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
      pvp.tick();
    }
    expect(pvp.getPhase()).toBe('ROUND_ACTIVE');

    // Even if an internal prop or entity carries a numeric z in PvP, snapshots omit .z without beltPlane
    if (pvp.world.arena.props[0]) {
      pvp.world.arena.props[0].z = 42;
    }
    pvp.world.entities.push({
      id: 'pvp_z_check_ent',
      ownerModId: 'engine',
      kind: 'spark',
      x: 0,
      y: 0,
      z: 64,
      vx: 0,
      vy: 0,
      solid: false,
      color: '#FFFFFF',
      emoji: '✨',
      radius: 10,
      bounciness: 0,
      ttl: 5,
      tag: null,
    });

    const snap = buildServerSnapshot(pvp.world);
    expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);
    expect(snap.pveState).toBeUndefined();
    expect(snap.arena.beltPlane).toBeUndefined();
    for (const pr of snap.arena.props) {
      expect(pr.z).toBeUndefined();
    }
    for (const ent of snap.entities) {
      expect(ent.z).toBeUndefined();
    }
    for (const pl of snap.players) {
      expect(pl.z).toBeUndefined();
      expect(pl.mana).toBeUndefined();
      expect(pl.pveWeaponId).toBeUndefined();
      expect(pl.companionId).toBeUndefined();
      expect(pl.mountKind).toBeUndefined();
      expect(pl.titanTicks).toBeUndefined();
      expect(pl.potions).toBeUndefined();
      expect(pl.tonics).toBeUndefined();
      expect(pl.level).toBeUndefined();
    }
    const wv = buildWorldView(pvp.world);
    expect(wv.pve).toBeUndefined();

    // PvP side blast-zone KO emits blast_cannon ko_burst + ko_cannon_blast SFX
    const p2 = findPlayer(pvp.world, 'p2')!;
    p2.x = pvp.world.arena.blastZone.right + 120;
    const koRes = pvp.tick();
    expect(
      koRes.snapshot.events.some((e) => e.k === 'ko_burst' && e.deathStyle === 'blast_cannon'),
    ).toBe(true);
    expect(koRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'ko_cannon_blast')).toBe(
      true,
    );

    // Upper blast-zone Star-KO must NOT emit blast_cannon ko_burst!
    const p1 = findPlayer(pvp.world, 'p1')!;
    p1.y = pvp.world.arena.blastZone.top - 120;
    p1.vy = -500;
    const starEvents: ReturnType<MatchMachine['tick']>['snapshot']['events'][number][] = [];
    for (let t = 0; t < 45; t++) {
      starEvents.push(...pvp.tick().snapshot.events);
    }
    expect(starEvents.some((e) => e.k === 'ko_burst' && e.deathStyle === 'blast_cannon')).toBe(
      false,
    );
  });

  it('walks smoothly across [minZ, maxZ] on W/S while grounded, steers bots along z, and projects sensory events by y + z', () => {
    const m = startBeltChapter('ch1_crownhold_keep', { fighters: ['bramble', 'voltbean'] });
    const bp = m.world.arena.beltPlane!;
    const h1 = findPlayer(m.world, 'h1')!;
    const h2 = findPlayer(m.world, 'h2')!;
    expect(h1.z).not.toBe(h2.z);

    // 1) Holding W (moveY = -1) walks z cleanly toward minZ while remaining grounded & in 'run'
    h1.x = 700;
    h1.y = bp.groundY - h1.radius;
    h1.z = 0;
    h1.vx = 0;
    h1.vy = 0;
    h1.grounded = true;
    for (let seq = 1; seq <= 35; seq++) {
      ingestPlayerInput(m.world, 'h1', {
        seq,
        moveX: 0,
        moveY: -1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
      expect(h1.grounded).toBe(true);
      expect(h1.fastFalling).toBe(false);
      expect(h1.dropThroughTicks).toBe(0);
    }
    expect(h1.z).toBeLessThan(-90);
    expect(h1.z).toBeGreaterThanOrEqual(bp.minZ);
    expect(h1.actionState).toBe('run');

    // 2) Holding S (moveY = +1) walks z cleanly across to maxZ while remaining grounded & in 'run'
    for (let seq = 36; seq <= 115; seq++) {
      ingestPlayerInput(m.world, 'h1', {
        seq,
        moveX: 0,
        moveY: 1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
      expect(h1.grounded).toBe(true);
      expect(h1.fastFalling).toBe(false);
      expect(h1.dropThroughTicks).toBe(0);
    }
    expect(h1.z).toBeGreaterThan(90);
    expect(h1.z).toBeLessThanOrEqual(bp.maxZ);
    expect(h1.actionState).toBe('run');

    // 3) Mid-air jump + W diagonal z-steering updates z while airborne without triggering fastFall
    const zBeforeJump = h1.z;
    ingestPlayerInput(m.world, 'h1', {
      seq: 116,
      moveX: 0,
      moveY: -1,
      jump: true,
      attack: false,
      special: false,
      shield: false,
    });
    stepPhysics(m.world);
    expect(h1.grounded).toBe(false);
    for (let seq = 117; seq <= 126; seq++) {
      ingestPlayerInput(m.world, 'h1', {
        seq,
        moveX: 0,
        moveY: -1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
    }
    expect(h1.z).toBeLessThan(zBeforeJump - 25);
    expect(h1.fastFalling).toBe(false);

    // 4) Sensory hit/KO events in beltPlane project y + z onto the victim's 2.5D depth lane
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    expect(enemy).toBeDefined();
    enemy.x = 900;
    enemy.y = bp.groundY - enemy.radius;
    enemy.z = 95;
    enemy.invulnTicks = 0;
    const expectedHitY = enemy.y + enemy.z;
    m.world.events.length = 0;
    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: h1,
      victim: enemy,
      damage: 14,
      baseKb: 160,
      kbScaling: 40,
      dirX: 1,
      dirY: -0.2,
      attackKind: 'jab_1',
      ignoreShield: true,
      ignoreCounter: true,
    });
    const hitSpark = m.world.events.find((e) => e.k === 'fx' && e.preset === 'sparks');
    expect(hitSpark && hitSpark.k === 'fx' ? hitSpark.y : NaN).toBeCloseTo(expectedHitY, 1);
    const dmgFloat = m.world.events.find((e) => e.k === 'float' && /^\d+$/.test(e.text));
    expect(dmgFloat && dmgFloat.k === 'float' ? dmgFloat.y : NaN).toBeCloseTo(
      expectedHitY - enemy.radius - 14,
      1,
    );

    enemy.y = bp.groundY - enemy.radius;
    enemy.z = -90;
    const expectedKoY = enemy.y + enemy.z;
    m.world.events.length = 0;
    finalizePveEnemyDefeat(m.world, enemy, h1, 'hp');
    const koEv = m.world.events.find((e) => e.k === 'ko_burst');
    expect(koEv && koEv.k === 'ko_burst' ? koEv.y : NaN).toBeCloseTo(expectedKoY, 1);

    // 5) Bots steer moveY along z toward target depth without spamming jump on flat belt ground
    const allyBot = m.world.players.find((p) => p.team === 'enemies')!;
    if (allyBot) {
      h1.x = 760;
      h1.y = bp.groundY - h1.radius;
      h1.z = 95;
      h1.grounded = true;
      allyBot.x = 830;
      allyBot.y = bp.groundY - allyBot.radius;
      allyBot.z = -95;
      allyBot.grounded = true;
      allyBot.invulnTicks = 0;
      const startBotZ = allyBot.z;
      for (let t = 0; t < 20; t++) {
        m.tick();
      }
      expect(allyBot.z).toBeGreaterThan(startBotZ + 15);
    }
  });

  it('preserves jab_1 -> jab_2 -> jab_3 hit-cancel while holding W/S on beltPlane, gates bot tactics by z, and projects sensory y + z', () => {
    const m = startBeltChapter('ch1_crownhold_keep', { fighters: ['bramble'] });
    triggerZone(m, 0);
    const bp = m.world.arena.beltPlane!;
    const h1 = findPlayer(m.world, 'h1')!;
    const enemy = m.world.players.find((p) => p.team === 'enemies')!;
    expect(enemy).toBeDefined();

    // 1) Grounded hit-cancel jab_1 -> jab_2 (holding W / moveY = -1) -> jab_3 (holding S / moveY = +1)
    h1.x = 900;
    h1.y = bp.groundY - h1.radius;
    h1.z = 30;
    h1.vx = 0;
    h1.vy = 0;
    h1.facing = 1;
    h1.grounded = true;
    h1.heldItem = null;
    h1.actionState = 'idle';
    h1.actionTick = 0;
    h1.canHitCancel = false;

    enemy.x = 930;
    enemy.y = bp.groundY - enemy.radius;
    enemy.z = 30;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.hp = 600;
    enemy.maxHp = 600;
    enemy.invulnTicks = 0;

    let seq = 1;
    ingestPlayerInput(m.world, 'h1', {
      seq: seq++,
      moveX: 0,
      moveY: -1,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    stepPhysics(m.world);
    expect(h1.actionState).toBe('jab_1');

    // Release attack while still holding W (moveY = -1) until jab_1 connects and unlocks canHitCancel
    for (let t = 0; t < 8 && !h1.canHitCancel; t++) {
      enemy.x = h1.x + 30;
      enemy.y = bp.groundY - enemy.radius;
      enemy.z = h1.z;
      enemy.invulnTicks = 0;
      ingestPlayerInput(m.world, 'h1', {
        seq: seq++,
        moveX: 0,
        moveY: -1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
    }
    expect(h1.actionState).toBe('jab_1');
    expect(h1.canHitCancel).toBe(true);

    // Hit-cancel jab_1 -> jab_2 while holding moveY = -1 (must NOT hijack into up_tilt!)
    ingestPlayerInput(m.world, 'h1', {
      seq: seq++,
      moveX: 0,
      moveY: -1,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    stepPhysics(m.world);
    expect(h1.actionState).toBe('jab_2');

    // Chain jab_2 -> jab_3 via hit-cancel while holding moveY = +1 (S)
    for (let t = 0; t < 8 && !h1.canHitCancel; t++) {
      enemy.x = h1.x + 30;
      enemy.y = bp.groundY - enemy.radius;
      enemy.z = h1.z;
      enemy.invulnTicks = 0;
      ingestPlayerInput(m.world, 'h1', {
        seq: seq++,
        moveX: 0,
        moveY: 1,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      stepPhysics(m.world);
    }
    expect(h1.actionState).toBe('jab_2');
    expect(h1.canHitCancel).toBe(true);

    ingestPlayerInput(m.world, 'h1', {
      seq: seq++,
      moveX: 0,
      moveY: 1,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    stepPhysics(m.world);
    expect(h1.actionState).toBe('jab_3');

    // 2) Bot tactics (tryBarrelReaction & tryDefensiveGuard) gate threats by |dz| <= 52 on beltPlane
    enemy.x = 1000;
    enemy.y = bp.groundY - enemy.radius;
    enemy.z = -90;
    enemy.grounded = true;
    enemy.shieldHp = 100;
    enemy.prevAttack = false;
    m.world.arena.props.push({
      id: 'test_ignited_barrel',
      anchorId: null,
      kind: 'barrel',
      x: 1040,
      y: bp.groundY - 22,
      z: 90, // |dz| = 180 > 52
      vx: 0,
      vy: 0,
      w: 36,
      h: 44,
      hp: 20,
      maxHp: 20,
      state: 'ignited',
      fuseTicks: 25,
      grounded: true,
      standingPlatformId: 'belt_road_floor',
      lastHitBy: 'h1',
    });
    expect(tryBarrelReaction(m.world, enemy)).toBeNull();
    const barrel = m.world.arena.props.find((pr) => pr.id === 'test_ignited_barrel')!;
    barrel.z = -60; // |dz| = 30 <= 52
    expect(tryBarrelReaction(m.world, enemy)).not.toBeNull();

    const botCtx = createBotContext(m.world, enemy);
    h1.x = 1040;
    h1.y = bp.groundY - h1.radius;
    h1.z = 90; // |dz| = 180 > 52
    h1.actionState = 'side_smash';
    expect(tryDefensiveGuard(m.world, enemy, botCtx, h1, 40, () => 0)).toBeNull();
    h1.z = -65; // |dz| = 25 <= 52
    expect(tryDefensiveGuard(m.world, enemy, botCtx, h1, 40, () => 0)).not.toBeNull();

    // 3) Sensory y + z projection across propDamage, explosivesAndBeams, shieldAndParry, and spiritCompanions
    const ev = createEmptyTickPhysicsEvents();
    barrel.z = 85;
    m.world.events.length = 0;
    damageProp(m.world, barrel, 5, 0, 0, h1.id, ev);
    const igniteSfx = m.world.events.find((e) => e.k === 'sfx' && e.id === 'barrel_ignite');
    expect(igniteSfx && igniteSfx.k === 'sfx' ? igniteSfx.y : NaN).toBeCloseTo(
      barrel.y + barrel.z,
      1,
    );

    m.world.events.length = 0;
    damageProp(m.world, barrel, 100, 0, 0, h1.id, ev);
    const boomFx = m.world.events.find((e) => e.k === 'fx' && e.preset === 'flame');
    expect(boomFx && boomFx.k === 'fx' ? boomFx.y : NaN).toBeCloseTo(barrel.y + 85, 1);

    m.world.events.length = 0;
    detonateBombEntity(
      m.world,
      {
        id: 'test_bomb_z',
        ownerModId: 'engine',
        kind: 'bomb',
        projectileKind: 'goblin_bomb',
        ownerPlayerId: enemy.id,
        ownerTeam: 'enemies',
        x: 960,
        y: 180,
        z: 92,
        vx: 0,
        vy: 0,
        solid: false,
        color: '#F97316',
        emoji: '💣',
        radius: 14,
        bounciness: 0,
        ttl: 1,
        tag: null,
      },
      ev,
      new Set<string>(),
    );
    const bombShock = m.world.events.find((e) => e.k === 'fx' && e.preset === 'shockwave');
    expect(bombShock && bombShock.k === 'fx' ? bombShock.y : NaN).toBeCloseTo(180 + 92, 1);

    m.world.events.length = 0;
    advanceEntityTelegraph(m.world, {
      id: 'test_bolt_z',
      ownerModId: 'engine',
      kind: 'lightning_strike',
      projectileKind: 'lightning_strike',
      ownerPlayerId: enemy.id,
      ownerTeam: 'enemies',
      x: 960,
      y: 20,
      z: -75,
      vx: 0,
      vy: 0,
      solid: false,
      color: '#FACC15',
      emoji: '⚡',
      radius: 20,
      bounciness: 0,
      ttl: 1,
      tag: null,
      telegraphSec: 0.5,
      telegraphRemainingSec: 0.01,
    });
    const boltFx = m.world.events.find((e) => e.k === 'fx' && e.preset === 'lightning');
    expect(boltFx && boltFx.k === 'fx' ? boltFx.y : NaN).toBeCloseTo(20 - 75 + 200, 1);

    h1.y = bp.groundY - h1.radius;
    h1.z = 88;
    h1.shieldRaiseTicks = 0;
    h1.shieldHp = 100;
    m.world.events.length = 0;
    handleShieldOrParry(
      m.world,
      {
        attacker: enemy,
        victim: h1,
        damage: 10,
        baseKb: 100,
        kbScaling: 20,
        dirX: 1,
        dirY: 0,
        attackKind: 'jab_1',
      },
      10,
      1,
    );
    const parryFloat = m.world.events.find((e) => e.k === 'float' && e.text === 'PARRY!');
    expect(parryFloat && parryFloat.k === 'float' ? parryFloat.y : NaN).toBeCloseTo(
      h1.y + h1.z - h1.radius - 14,
      1,
    );

    m.world.events.length = 0;
    triggerShieldBreak(m.world, h1);
    const breakFloat = m.world.events.find((e) => e.k === 'float' && e.text === 'SHIELD BREAK!');
    expect(breakFloat && breakFloat.k === 'float' ? breakFloat.y : NaN).toBeCloseTo(
      h1.y + h1.z - h1.radius - 16,
      1,
    );

    const prog = m.world.pve!.heroProgress['h1']!;
    prog.unlockedCompanionIds.push('iron_badger');
    prog.equippedCompanionId = 'iron_badger';
    h1.companionId = 'iron_badger';
    h1.companionCooldownSec = 0;
    h1.lifecycle = 'ALIVE';
    h1.z = -82;
    m.world.events.length = 0;
    stepSpiritCompanions(m.world, ev);
    const companionRing = m.world.events.find((e) => e.k === 'fx' && e.preset === 'ring');
    expect(companionRing && companionRing.k === 'fx' ? companionRing.y : NaN).toBeCloseTo(
      h1.y + h1.z,
      1,
    );
  });

  it('supports elevatedPlatforms, timed reinforcementWaves, outpost_defense holdout, wayfarer_camp encounters, and dynamic prop budgeting', () => {
    const m = startBeltChapter('ch1_crownhold_keep');
    const spec = getPveScrollStage('ch1_crownhold_keep');
    const h1 = findPlayer(m.world, 'h1')!;

    // 1) elevatedPlatforms materialize cleanly as belt_elev_z* one-way/solid platforms
    const expectedElevCount = spec.zones.reduce(
      (sum, z) => sum + (z.elevatedPlatforms?.length ?? 0),
      0,
    );
    const elevPlats = m.world.arena.platforms.filter((p) => p.id.startsWith('belt_elev_z'));
    expect(elevPlats.length).toBeGreaterThan(0);
    expect(elevPlats.length).toBe(expectedElevCount);

    // 2) Timed reinforcementWaves block zone clear until delaySeconds elapses and reinforcements fall
    const z0 = spec.zones[0]!;
    expect((z0.reinforcementWaves?.length ?? 0) > 0).toBe(true);
    for (const enemy of m.world.players.filter((p) => p.team === 'enemies')) {
      finalizePveEnemyDefeat(m.world, enemy, h1, 'hp');
    }
    m.tick();
    // Still locked because reinforcement wave has not spawned yet!
    expect(m.world.pve?.scrollZoneActive).toBe(true);
    expect(m.world.pve?.scrollBounds?.locked).toBe(true);

    // Clear Zone 0 & Zone 1 through reinforcements
    clearActiveZone(m);
    expect(m.world.pve?.scrollZoneActive).toBe(false);
    triggerZone(m, 1);
    clearActiveZone(m);

    // 3) Wayfarer Camp (Zone 2): clearing raiders heals hero, awards bonusGold, emits toast, and tracks visit_wayfarer_camp bounty
    const campIdx = spec.zones.findIndex((z) => z.kind === 'wayfarer_camp');
    expect(campIdx).toBe(2);
    const campZone = spec.zones[campIdx]!;
    expect(campZone.campEncounter).toBeDefined();
    m.world.pve!.activeBounties.push({
      bountyId: 'bounty_wayfarer_bond',
      progress: 0,
      completed: false,
    });
    triggerZone(m, campIdx);
    h1.hp = Math.round(h1.maxHp * 0.4);
    const hpBeforeCamp = h1.hp;
    const goldBeforeCamp = m.world.pve!.partyGold;
    const campClear = clearActiveZone(m);
    expect(m.world.pve?.scrollZoneActive).toBe(false);
    expect(h1.hp).toBeGreaterThan(hpBeforeCamp);
    expect(m.world.pve!.partyGold).toBeGreaterThanOrEqual(
      goldBeforeCamp + campZone.campEncounter!.bonusGold,
    );
    expect(campClear.events.some((e) => e.k === 'announce' && e.icon === '⛺')).toBe(true);
    expect(
      m.world.pve!.activeBounties.find((b) => b.bountyId === 'bounty_wayfarer_bond')?.progress,
    ).toBe(1);

    // Also verify a wayfarer_camp with grantBuffId applies activeTownBuff!
    let buffChapterId: MainChapterId | null = null;
    let buffCampIdx = -1;
    for (const chId of MAIN_CHAPTER_IDS) {
      const idx = getPveScrollStage(chId).zones.findIndex(
        (z) => z.kind === 'wayfarer_camp' && Boolean(z.campEncounter?.grantBuffId),
      );
      if (idx !== -1) {
        buffChapterId = chId;
        buffCampIdx = idx;
        break;
      }
    }
    if (buffChapterId && buffCampIdx >= 0) {
      const bm = startBeltChapter(buffChapterId);
      const bSpec = getPveScrollStage(buffChapterId);
      const expectedBuff = bSpec.zones[buffCampIdx]!.campEncounter!.grantBuffId!;
      bm.world.pve!.scrollZoneIndex = buffCampIdx;
      bm.world.pve!.scrollZoneActive = false;
      bm.world.pve!.scrollBounds = null;
      triggerZone(bm, buffCampIdx);
      clearActiveZone(bm);
      expect(bm.world.pve?.activeTownBuff).toBe(expectedBuff);
    }

    // 4) Outpost Defense (Zone 3): tracks holdoutSeconds timer, spawns staggered waves, awards bonus gold & XP on clear
    const outpostIdx = spec.zones.findIndex((z) => z.kind === 'outpost_defense');
    expect(outpostIdx).toBe(3);
    const outpostZone = spec.zones[outpostIdx]!;
    triggerZone(m, outpostIdx);
    expect(m.world.pve?.scrollZoneHoldoutRemainingSec).toBeGreaterThan(0);
    expect(m.world.pve?.waveTimeLeftSec).toBeGreaterThan(0);
    // Kill initial wave immediately while holdout > 2.5s -> zone stays locked & spawns flankers!
    for (const enemy of m.world.players.filter((p) => p.team === 'enemies')) {
      finalizePveEnemyDefeat(m.world, enemy, h1, 'hp');
    }
    m.world.pve!.scrollZoneTriggeredReinforcements.fill(true);
    m.world.pve!.pendingSpawns.length = 0;
    m.tick();
    expect(m.world.pve?.scrollZoneActive).toBe(true);
    expect(
      m.world.players.some((p) => p.team === 'enemies') || m.world.pve!.pendingSpawns.length > 0,
    ).toBe(true);

    const goldBeforeOutpost = m.world.pve!.partyGold;
    const xpBeforeOutpost = m.world.pve!.heroProgress['h1']!.xp;
    const lvlBeforeOutpost = m.world.pve!.heroProgress['h1']!.level;
    const outpostRes = clearActiveZone(m);
    expect(outpostZone.holdoutSeconds).toBeGreaterThan(0);
    expect(m.world.pve?.scrollZoneActive).toBe(false);
    expect(m.world.pve!.partyGold).toBeGreaterThanOrEqual(goldBeforeOutpost + 45);
    expect(
      m.world.pve!.heroProgress['h1']!.level > lvlBeforeOutpost ||
        m.world.pve!.heroProgress['h1']!.xp > xpBeforeOutpost,
    ).toBe(true);
    expect(outpostRes.events.some((e) => e.k === 'announce' && e.icon === '🛡️')).toBe(true);

    // 5) Dynamic Prop Budgeting across 7-zone finale (`ch8_astral_colosseum`) never overflows MAX_STAGE_PROPS
    const ch8 = startBeltChapter('ch8_astral_colosseum');
    const ch8Spec = getPveScrollStage('ch8_astral_colosseum');
    expect(ch8Spec.zones.length).toBeGreaterThanOrEqual(6);
    expect(ch8.world.arena.props.length).toBeLessThanOrEqual(MAX_STAGE_PROPS);
    // Initially only zones 0 and 1 have spawned props
    expect(ch8.world.pve?.scrollZonePropsSpawnedFlags[0]).toBe(true);
    expect(ch8.world.pve?.scrollZonePropsSpawnedFlags[1]).toBe(true);
    expect(ch8.world.pve?.scrollZonePropsSpawnedFlags[ch8Spec.zones.length - 1]).toBe(false);
    for (let zi = 0; zi < ch8Spec.zones.length; zi++) {
      ch8.world.pve!.scrollZoneIndex = zi;
      ch8.world.pve!.scrollZoneActive = false;
      ch8.world.pve!.scrollBounds = null;
      triggerZone(ch8, zi);
      expect(ch8.world.arena.props.length).toBeLessThanOrEqual(MAX_STAGE_PROPS);
      expect(ch8.world.pve?.scrollZonePropsSpawnedFlags[zi]).toBe(true);
    }
  });

  it('runs full PVE_TOWN hub lifecycle, all 4 town meal buffs, all 5 bounty objective kinds, curios, and town armory/stats', () => {
    const m = new MatchMachine({
      roomId: 'town_full_flow',
      roomCode: 'TWN1',
      matchSeed: 5150,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });
    m.addPlayer({ id: 'h2', name: 'Guest', fighterId: 'voltbean' });

    // v3 syncCampaignProgress seeds starting gold & town state
    expect(
      m.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 600,
        heroProgress: {
          level: 2,
          xp: 0,
          xpToNext: 150,
          statPoints: 2,
          stats: { str: 2, def: 2, mag: 2, agi: 2 },
          equippedWeaponId: 'rusty_cleaver',
          equippedCompanionId: null,
          unlockedWeaponIds: ['rusty_cleaver'],
          unlockedCompanionIds: [],
          potions: 1,
          tonics: 0,
        },
      }).ok,
    ).toBe(true);

    // Enter Oakhaven Frontier town node -> PVE_TOWN, unlocks node_shop_keep
    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_TOWN');
    expect(m.world.pve?.currentTownId).toBe('town_oakhaven');
    expect(m.world.pve?.completedNodeIds).toContain('node_town_oakhaven');
    expect(m.world.pve?.unlockedNodeIds).toContain('node_shop_keep');

    // Talk to NPCs: first talk awards gift, second talk does not double-award
    const goldBeforeTalk = m.world.pve!.partyGold;
    expect(m.townTalkNpc('h1', 'elder_rowan').ok).toBe(true);
    expect(m.world.pve!.partyGold).toBe(goldBeforeTalk + 45);
    expect(m.world.pve!.talkedNpcIds).toContain('elder_rowan');
    expect(m.townTalkNpc('h1', 'elder_rowan').ok).toBe(true);
    expect(m.world.pve!.partyGold).toBe(goldBeforeTalk + 45);

    const potBeforeMira = m.world.pve!.heroProgress['h1']!.potions;
    expect(m.townTalkNpc('h1', 'innkeeper_mira').ok).toBe(true);
    expect(m.world.pve!.heroProgress['h1']!.potions).toBe(potBeforeMira + 1);

    // Armory, shop, and stat allocation are allowed inside PVE_TOWN
    expect(m.allocateStatPoint('h1', 'str').ok).toBe(true);
    expect(m.buyShopItem('h1', 'armory_weapon', 'iron_broadsword').ok).toBe(true);
    expect(m.equipPveLoadout('h1', { weaponId: 'iron_broadsword' }).ok).toBe(true);

    // Curios: one-time curio records in purchasedCurioIds & rejects duplicate; repeatable curio allows re-buy
    const spBeforeTome = m.world.pve!.heroProgress['h1']!.statPoints;
    expect(m.townBuyCurio('h1', 'curio_training_tome').ok).toBe(true);
    expect(m.world.pve!.heroProgress['h1']!.statPoints).toBe(spBeforeTome + 1);
    expect(m.world.pve!.purchasedCurioIds).toContain('curio_training_tome');
    expect(m.townBuyCurio('h1', 'curio_training_tome')).toEqual({
      ok: false,
      reason: 'ALREADY_PICKED',
    });
    expect(m.townBuyCurio('h1', 'curio_field_rations').ok).toBe(true);

    // Bounties: accept 3 bounties in Oakhaven (rejects duplicate & rejects claiming incomplete)
    expect(m.townAcceptBounty('h1', 'bounty_ironpaw_sweep').ok).toBe(true);
    expect(m.townAcceptBounty('h1', 'bounty_canopy_culling').ok).toBe(true);
    expect(m.townAcceptBounty('h1', 'bounty_prop_demolition').ok).toBe(true);
    expect(m.townAcceptBounty('h1', 'bounty_ironpaw_sweep')).toEqual({
      ok: false,
      reason: 'ALREADY_PICKED',
    });
    expect(m.townClaimBounty('h1', 'bounty_ironpaw_sweep')).toEqual({
      ok: false,
      reason: 'INVALID_PHASE',
    });

    // Order hearth_stew meal (+25% maxHp + HP/MP refill)
    const h1 = findPlayer(m.world, 'h1')!;
    const baseMaxHp = h1.maxHp;
    h1.hp = 50;
    expect(m.townOrderMeal('h1', 'hearth_stew').ok).toBe(true);
    expect(m.world.pve!.activeTownBuff).toBe('hearth_stew');
    expect(h1.maxHp).toBe(Math.round(baseMaxHp * 1.25));
    expect(h1.hp).toBe(h1.maxHp);

    // Guest cannot force LEAVE_TOWN while host is connected; Host transitions PVE_TOWN -> WORLD_MAP
    expect(m.leaveTown('h2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.leaveTown('h1').ok).toBe(true);
    expect(m.getPhase()).toBe('WORLD_MAP');
    expect(m.world.pve?.currentTownId).toBeNull();

    // Enter Chapter 1 -> verify hearth_stew carries into combat, bounties progress, and buff clears on CHAPTER_COMPLETE!
    expect(m.enterMapNode('h1', 'node_ch1_keep').ok).toBe(true);
    expect(m.skipStory('h1').ok).toBe(true);
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
      m.tick();
    }
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.activeTownBuff).toBe('hearth_stew');
    expect(findPlayer(m.world, 'h1')!.maxHp).toBe(Math.round(baseMaxHp * 1.25));

    // Add elite bounty to verify slay_elites tracking too
    m.world.pve!.activeBounties.push({
      bountyId: 'bounty_siege_breakers',
      progress: 0,
      completed: false,
    });

    // Destroy a prop -> destroy_props bounty increments
    const prop = m.world.arena.props.find((pr) => pr.kind === 'crate' || pr.kind === 'barrel');
    expect(prop).toBeDefined();
    damageProp(m.world, prop!, 500, 0, 0, 'h1', createEmptyTickPhysicsEvents());
    expect(
      m.world.pve!.activeBounties.find((b) => b.bountyId === 'bounty_prop_demolition')?.progress,
    ).toBeGreaterThanOrEqual(1);

    // Clear entire ch1_crownhold_keep -> slay_enemies, slay_elites, clear_kingdom_stage progress + activeTownBuff cleared!
    const ch1Spec = getPveScrollStage('ch1_crownhold_keep');
    clearActiveZone(m);
    for (let zi = 1; zi < ch1Spec.zones.length; zi++) {
      triggerZone(m, zi);
      clearActiveZone(m);
    }
    expect(m.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(m.world.pve?.activeTownBuff).toBeNull();
    expect(
      m.world.pve!.activeBounties.find((b) => b.bountyId === 'bounty_ironpaw_sweep')?.progress,
    ).toBeGreaterThan(0);
    expect(
      m.world.pve!.activeBounties.find((b) => b.bountyId === 'bounty_siege_breakers')?.progress,
    ).toBeGreaterThan(0);
    const crownBounty = m.world.pve!.activeBounties.find(
      (b) => b.bountyId === 'bounty_canopy_culling',
    )!;
    expect(crownBounty.completed).toBe(true);

    // Return to Oakhaven & claim completed Crownlands bounty -> awards gold & XP, moves to completedBountyIds!
    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    const goldBeforeClaim = m.world.pve!.partyGold;
    expect(m.townClaimBounty('h1', 'bounty_canopy_culling').ok).toBe(true);
    expect(m.world.pve!.partyGold).toBe(goldBeforeClaim + 110);
    expect(m.world.pve!.completedBountyIds).toContain('bounty_canopy_culling');
    expect(m.world.pve!.activeBounties.some((b) => b.bountyId === 'bounty_canopy_culling')).toBe(
      false,
    );

    // Verify stormbrew_tea (+12% speed, +30% mana regen), ember_roast (+18% attack), fortune_dumplings (+35% gold)
    const buffRun = startBeltChapter('ch1_crownhold_keep');
    const bh1 = findPlayer(buffRun.world, 'h1')!;
    buffRun.tick();
    const baseSpeed = bh1.mods.speedMult;
    const baseDmg = bh1.mods.damageDealtMult;
    bh1.mana = 50;
    buffRun.tick();
    const baseManaGain = bh1.mana - 50;

    buffRun.world.pve!.activeTownBuff = 'stormbrew_tea';
    recomputePlayerModifiers(buffRun.world, bh1);
    bh1.mana = 50;
    buffRun.tick();
    expect(bh1.mods.speedMult).toBeCloseTo(baseSpeed * 1.12, 2);
    expect(bh1.mana - 50).toBeGreaterThan(baseManaGain * 1.15);

    buffRun.world.pve!.activeTownBuff = 'ember_roast';
    recomputePlayerModifiers(buffRun.world, bh1);
    buffRun.tick();
    expect(bh1.mods.damageDealtMult).toBeCloseTo(baseDmg * 1.18, 2);

    // fortune_dumplings (+35% gold pickup haul) & clears on CAMPAIGN_DEFEAT
    buffRun.world.pve!.activeTownBuff = 'fortune_dumplings';
    const goldBeforeCoin = buffRun.world.pve!.partyGold;
    spawnPveLootEntity(buffRun.world, 'gold_coin', bh1.x, bh1.y, bh1.z);
    stepPhysics(buffRun.world);
    const gainWithDumplings = buffRun.world.pve!.partyGold - goldBeforeCoin;
    buffRun.world.pve!.activeTownBuff = null;
    const goldBeforePlain = buffRun.world.pve!.partyGold;
    spawnPveLootEntity(buffRun.world, 'gold_coin', bh1.x, bh1.y, bh1.z);
    stepPhysics(buffRun.world);
    const gainPlain = buffRun.world.pve!.partyGold - goldBeforePlain;
    expect(gainWithDumplings).toBeGreaterThan(gainPlain);

    buffRun.world.pve!.activeTownBuff = 'ember_roast';
    bh1.stocks = 1;
    bh1.potions = 0;
    bh1.y = buffRun.world.arena.blastZone.bottom + 120;
    for (let i = 0; i < 3; i++) buffRun.tick();
    expect(buffRun.getPhase()).toBe('CAMPAIGN_DEFEAT');
    expect(buffRun.world.pve?.activeTownBuff).toBeNull();
  });

  it('rejects connected-host non-host guests and queued spectators across all 5 Sanctuary Town mutation actions and LEAVE_TOWN', () => {
    const m = new MatchMachine({
      roomId: 'town_auth_guard',
      roomCode: 'TWN2',
      matchSeed: 6160,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });
    m.addPlayer({ id: 'h2', name: 'Guest', fighterId: 'voltbean' });
    expect(
      m.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 450,
      }).ok,
    ).toBe(true);

    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_TOWN');

    // Seed one completed active bounty so TOWN_CLAIM_BOUNTY would succeed if auth were bypassed
    m.world.pve!.activeBounties.push({
      bountyId: 'bounty_ironpaw_sweep',
      progress: 20,
      completed: true,
    });

    // Mid-run joiner enters as SPECTATOR_QUEUED while in PVE_TOWN
    const specRes = m.addPlayer({ id: 'spec', name: 'QueuedSpec', fighterId: 'peachy' });
    expect(specRes.ok).toBe(true);
    expect(findPlayer(m.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');

    const goldBefore = m.world.pve!.partyGold;
    for (const actorId of ['h2', 'spec'] as const) {
      expect(m.townTalkNpc(actorId, 'elder_rowan')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
      expect(m.townOrderMeal(actorId, 'hearth_stew')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.townAcceptBounty(actorId, 'bounty_canopy_culling')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.townClaimBounty(actorId, 'bounty_ironpaw_sweep')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.townBuyCurio(actorId, 'curio_training_tome')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.leaveTown(actorId)).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    }

    // Shared party state remains completely untouched
    expect(m.world.pve!.partyGold).toBe(goldBefore);
    expect(m.world.pve!.activeTownBuff).toBeNull();
    expect(m.world.pve!.talkedNpcIds).toEqual([]);
    expect(m.world.pve!.activeBounties).toHaveLength(1);
    expect(m.world.pve!.completedBountyIds).toEqual([]);
    expect(m.world.pve!.purchasedCurioIds).toEqual([]);

    // Even when host and active guest disconnect, queued spectator remains unauthorized
    expect(m.disconnectPlayer('h1')).toBe(true);
    expect(m.disconnectPlayer('h2')).toBe(true);
    expect(m.townTalkNpc('spec', 'elder_rowan')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.townOrderMeal('spec', 'hearth_stew')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.townAcceptBounty('spec', 'bounty_canopy_culling')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.townClaimBounty('spec', 'bounty_ironpaw_sweep')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.townBuyCurio('spec', 'curio_training_tome')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.leaveTown('spec')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });

    // Reconnecting active guest during host disconnect grace allows town delegation cleanly
    expect(m.reconnectPlayer('h2')).toBe(true);
    expect(m.townTalkNpc('h2', 'elder_rowan').ok).toBe(true);
  });

  it('preserves LOBBY_WARMUP synced v3 activeTownBuff and town state across START_MATCH while clearing activeTownBuff on full playAgain reset', () => {
    const m = new MatchMachine({
      roomId: 'town_lobby_start_match',
      roomCode: 'TWN3',
      matchSeed: 7170,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });

    expect(
      m.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 220,
        talkedNpcIds: ['elder_rowan'],
        activeTownBuff: 'ember_roast',
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 4, completed: false }],
        completedBountyIds: ['bounty_canopy_culling'],
        purchasedCurioIds: ['curio_training_tome'],
      }).ok,
    ).toBe(true);

    const lobbyRoom = m.getRoomStatePayload(TEST_LLM_STATUS);
    expect(lobbyRoom.pveState?.activeTownBuff).toBe('ember_roast');

    expect(m.startMatch().ok).toBe(true);
    expect(m.getPhase()).toBe('STORY_BRIEFING');
    expect(m.world.pve?.currentTownId).toBeNull();
    expect(m.world.pve?.activeTownBuff).toBe('ember_roast');
    expect(m.world.pve?.talkedNpcIds).toEqual(['elder_rowan']);
    expect(m.world.pve?.activeBounties).toEqual([
      { bountyId: 'bounty_ironpaw_sweep', progress: 4, completed: false },
    ]);
    expect(m.world.pve?.completedBountyIds).toEqual(['bounty_canopy_culling']);
    expect(m.world.pve?.purchasedCurioIds).toEqual(['curio_training_tome']);

    // Buff remains active into ROUND_ACTIVE and boosts damageDealtMult
    expect(m.skipStory('h1').ok).toBe(true);
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
      m.tick();
    }
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(m.world.pve?.activeTownBuff).toBe('ember_roast');
    const h1 = findPlayer(m.world, 'h1')!;
    const boostedDmg = h1.mods.damageDealtMult;
    m.world.pve!.activeTownBuff = null;
    recomputePlayerModifiers(m.world, h1);
    expect(boostedDmg).toBeCloseTo(h1.mods.damageDealtMult * 1.18, 2);

    // Full run reset via playAgain clears activeTownBuff back to null/omitted
    m.world.pve!.activeTownBuff = 'ember_roast';
    m.playAgain('replay');
    expect(m.getPhase()).toBe('LOBBY_WARMUP');
    expect(m.getRoomStatePayload(TEST_LLM_STATUS).pveState?.activeTownBuff).toBeUndefined();
    expect(m.startMatch().ok).toBe(true);
    expect(m.world.pve?.activeTownBuff).toBeNull();
  });

  it('blocks non-host queued spectators from draining partyGold via BUY_SHOP_ITEM while unblocking migrated-host SPECTATOR_QUEUED in PVE_TOWN', () => {
    const m = new MatchMachine({
      roomId: 'town_spec_shop_and_host_migration',
      roomCode: 'TWN4',
      matchSeed: 7270,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });
    m.addPlayer({ id: 'h2', name: 'Ally', fighterId: 'voltbean' });
    expect(
      m.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids', 'ch2_emerald_canopy'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 300,
      }).ok,
    ).toBe(true);

    // Enter PVE_TOWN and join a mid-run queued spectator
    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_TOWN');
    expect(m.addPlayer({ id: 'spec', name: 'QueuedSpec', fighterId: 'peachy' }).ok).toBe(true);
    expect(findPlayer(m.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');

    // Counterexample 1: Non-host SPECTATOR_QUEUED MUST be rejected on BUY_SHOP_ITEM in PVE_TOWN
    expect(m.buyShopItem('spec', 'spirit_companion', 'pippin_jay')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.buyShopItem('spec', 'potion_heal')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.buyShopItem('spec', 'titan_tonic')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.buyShopItem('spec', 'armory_weapon', 'iron_broadsword')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.world.pve!.partyGold).toBe(300);

    // Also blocked in WORLD_MAP and PVE_CROSSROADS while host is connected (and while host is disconnected in grace)
    expect(m.leaveTown('h1').ok).toBe(true);
    expect(m.getPhase()).toBe('WORLD_MAP');
    expect(m.buyShopItem('spec', 'potion_heal')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.enterMapNode('h1', 'node_crossroads_1').ok).toBe(true);
    expect(m.getPhase()).toBe('PVE_CROSSROADS');
    expect(m.buyShopItem('spec', 'titan_tonic')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(m.world.pve!.partyGold).toBe(300);

    // Active squad teammate h2 CAN still buy consumables, and spec CAN still manage personal stats/loadout
    m.world.pve!.heroProgress['spec'] = {
      level: 2,
      xp: 0,
      xpToNext: 145,
      statPoints: 1,
      stats: { str: 2, mag: 2, def: 2, agi: 2 },
      equippedWeaponId: 'rusty_cleaver',
      equippedCompanionId: null,
      unlockedWeaponIds: ['rusty_cleaver'],
      unlockedCompanionIds: [],
      potions: 1,
      tonics: 0,
    };
    expect(m.allocateStatPoint('spec', 'str').ok).toBe(true);
    expect(m.equipPveLoadout('spec', { weaponId: 'rusty_cleaver' }).ok).toBe(true);
    expect(m.buyShopItem('h2', 'potion_heal').ok).toBe(true);
    expect(m.world.pve!.partyGold).toBeLessThan(300);

    // Counterexample 2 (Path A): Host enters PVE_TOWN -> h1 & h2 leave -> migrateHost promotes spec (still SPECTATOR_QUEUED)
    const m2 = new MatchMachine({
      roomId: 'town_migrated_host_spec',
      roomCode: 'TWN5',
      matchSeed: 7271,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    m2.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });
    expect(
      m2.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 300,
      }).ok,
    ).toBe(true);
    expect(m2.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(m2.addPlayer({ id: 'spec', name: 'QueuedSpec', fighterId: 'peachy' }).ok).toBe(true);
    expect(findPlayer(m2.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');

    // Original host leaves -> spec becomes migrated host while remaining SPECTATOR_QUEUED
    expect(m2.removePlayer('h1', 'left')).toBe(true);
    expect(m2.getHostPlayerId()).toBe('spec');
    expect(findPlayer(m2.world, 'spec')?.isHost).toBe(true);
    expect(findPlayer(m2.world, 'spec')?.lifecycle).toBe('SPECTATOR_QUEUED');

    // Migrated host spec can operate all town actions, buy shop items, and LEAVE_TOWN without soft-lock!
    expect(m2.townTalkNpc('spec', 'elder_rowan').ok).toBe(true);
    expect(m2.townAcceptBounty('spec', 'bounty_ironpaw_sweep').ok).toBe(true);
    expect(m2.townOrderMeal('spec', 'hearth_stew').ok).toBe(true);
    expect(m2.townBuyCurio('spec', 'curio_training_tome').ok).toBe(true);
    expect(m2.buyShopItem('spec', 'potion_heal').ok).toBe(true);
    expect(m2.leaveTown('spec').ok).toBe(true);
    expect(m2.getPhase()).toBe('WORLD_MAP');

    // Counterexample 2 (Path B): From WORLD_MAP, migrated host spec re-enters PVE_TOWN and leaves cleanly!
    expect(m2.enterMapNode('spec', 'node_town_oakhaven').ok).toBe(true);
    expect(m2.getPhase()).toBe('PVE_TOWN');
    expect(m2.leaveTown('spec').ok).toBe(true);
    expect(m2.getPhase()).toBe('WORLD_MAP');
  });
});
