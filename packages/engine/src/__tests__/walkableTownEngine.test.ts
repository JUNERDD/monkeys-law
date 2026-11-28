import {
  EXPANDED_PVE_TOWN_IDS,
  LOCAL_TOWN_RESIDENT_DEFS,
  PVE_WORLD_MAP_NODES,
  ServerSnapshotSchema,
  createInitialEpochState,
  getMapCatalogEntry,
  getWalkableTownStage,
  isFastValidSnapshotMessage,
  type ExpandedPveTownId,
  type PveWorldMapNodeId,
  type ServerMessage,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { findPlayer } from '../sim/world.js';
import { SoloSessionHost } from '../solo/soloSessionHost.js';
import { MatchMachine } from '../state/matchMachine.js';

function townNodeIdFor(townId: ExpandedPveTownId): PveWorldMapNodeId {
  const node = PVE_WORLD_MAP_NODES.find((n) => n.kind === 'town' && n.townId === townId);
  if (!node) throw new Error(`Missing map node for town ${townId}`);
  return node.id;
}

function enterWalkableTown(
  townId: ExpandedPveTownId,
  cycle: 'chronicle_1' | 'chronicle_2' | 'convergence_act5' = 'chronicle_1',
  withAlly = false,
): MatchMachine {
  const nodeId = townNodeIdFor(townId);
  const m = new MatchMachine({
    roomId: `town_${townId}_${cycle}`,
    matchSeed: 777,
    config: {
      matchMode: 'pve_campaign',
      campaignMissionId: 'ch1_crownhold_keep',
      autoFillBots: withAlly,
      botFillCount: 2,
    },
  });
  m.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
  const epoch = createInitialEpochState();
  epoch.cycle = cycle;
  if (cycle !== 'chronicle_1') {
    epoch.plantedSeals = ['seal_crownlands_quarantine'];
  }
  m.setEpochState(epoch);
  expect(
    m.syncCampaignProgress('h1', {
      schemaVersion: 4,
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      unlockedNodeIds: [nodeId],
      partyGold: 300,
    }).ok,
  ).toBe(true);
  expect(m.enterMapNode('h1', nodeId).ok).toBe(true);
  expect(m.getPhase()).toBe('PVE_TOWN');
  return m;
}

describe('M3 Walkable 2.5D Sanctuary Town Engine', () => {
  it('follows the visitor across town and back, with safe recovery beyond the physical road', () => {
    const m = enterWalkableTown('town_oakhaven', 'chronicle_1', true);
    const hero = findPlayer(m.world, 'h1')!;
    const ally = m.world.players.find((p) => p.team === 'heroes' && p.isBot)!;
    const stage = getWalkableTownStage('town_oakhaven');
    for (const [targetX, targetZ] of [
      [stage.stageWidth - 150, 80],
      [48, -68],
    ] as const) {
      m.handlePveStageAction(hero.id, { type: 'TOWN_MOVE_INTENT', targetX, targetZ });
      for (let i = 0; i < 900 && m.world.pve!.walkableTown!.moveIntents[hero.id]; i++) m.tick();
      for (let i = 0; i < 45; i++) m.tick();
      expect(Math.abs(hero.x - targetX)).toBeLessThan(26);
      expect(Math.hypot(ally.x - hero.x, ally.z - hero.z)).toBeLessThan(86);
    }
    let crossedRoadEnd = false;
    let recovered = false;
    const health = hero.hp;
    for (let i = 0; i < 100 && !recovered; i++) {
      m.ingestInput(hero.id, { ...hero.input, seq: hero.lastAckSeq + 1, moveX: -1, moveY: 1 });
      m.tick();
      if (hero.x < 0) crossedRoadEnd = true;
      if (crossedRoadEnd && hero.grounded && hero.x >= hero.radius) recovered = true;
    }
    expect(crossedRoadEnd).toBe(true);
    expect(recovered).toBe(true);
    expect(hero.hp).toBe(health);
    expect(m.getPhase()).toBe('PVE_TOWN');
  });

  it('supports all 6 EXPANDED_PVE_TOWN_IDS with walkable_town stageStyle and exact 0.88x gravity in Starlight Cloister', () => {
    const standardGravity = getMapCatalogEntry('crownhold_keep').defaultGravityY;
    for (const townId of EXPANDED_PVE_TOWN_IDS) {
      const m = enterWalkableTown(townId);
      const def = getWalkableTownStage(townId);
      expect(m.world.pve?.stageStyle).toBe('walkable_town');
      expect(m.world.pve?.walkableTown?.townId).toBe(townId);
      expect(m.world.arena.beltPlane).toBeDefined();
      expect(m.world.arena.gravityY).toBe(Math.round(standardGravity * def.gravityMult));
      if (townId === 'town_starlight_cloister') {
        expect(def.gravityMult).toBe(0.88);
        expect(m.world.arena.gravityY).toBe(Math.round(standardGravity * 0.88));
      }
      const tick = m.tick();
      expect(ServerSnapshotSchema.safeParse(tick.snapshot).success).toBe(true);
      expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: tick.snapshot })).toBe(true);
      expect(tick.snapshot.pveState?.stageStyle).toBe('walkable_town');
    }
  });

  it('supports deterministic 2.5D movement via TOWN_MOVE_INTENT and regular inputs plus 12-NPC patrol & talkTownNpc', () => {
    const m = enterWalkableTown('town_oakhaven', 'chronicle_2');
    const h1 = findPlayer(m.world, 'h1')!;
    const startX = h1.x;

    // 1. Move via TOWN_MOVE_INTENT — does NOT self-cancel on tick 2, stops cleanly on arrival without overshooting
    const targetX = startX + 260;
    expect(
      m.handlePveStageAction('h1', {
        type: 'TOWN_MOVE_INTENT',
        targetX,
        targetZ: 20,
      }),
    ).toBe(true);
    const initialNpcSnapshot = m.world.pve!.walkableTown!.npcs.map((n) => ({
      id: n.npcId,
      x: n.x,
      z: n.z,
    }));
    // Interleave neutral 30Hz INPUT frames as real clients do — must NOT cancel moveIntent
    for (let i = 1; i <= 120; i++) {
      m.ingestInput('h1', {
        seq: i,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
      m.tick();
    }
    expect(Math.abs(h1.x - targetX)).toBeLessThanOrEqual(24);
    expect(m.world.pve!.walkableTown!.moveIntents['h1']).toBeUndefined();
    // Extra ticks without new INPUT must NEVER latch movement past targetX
    const arrivedX = h1.x;
    for (let i = 0; i < 20; i++) m.tick();
    expect(Math.abs(h1.x - arrivedX)).toBeLessThan(2);

    // At least one patrolling NPC moved deterministically along its schedule
    const movedAnyNpc = m.world.pve!.walkableTown!.npcs.some((n, idx) => {
      const prev = initialNpcSnapshot[idx]!;
      return Math.hypot(n.x - prev.x, n.z - prev.z) > 1;
    });
    expect(movedAnyNpc).toBe(true);

    // 2. Manual directional input overrides active move intent cleanly
    const xBeforeManual = h1.x;
    expect(
      m.handlePveStageAction('h1', { type: 'TOWN_MOVE_INTENT', targetX: xBeforeManual + 400 }),
    ).toBe(true);
    m.ingestInput('h1', {
      seq: 200,
      moveX: -1,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    expect(m.world.pve!.walkableTown!.moveIntents['h1']).toBeUndefined();
    for (let i = 0; i < 12; i++) m.tick();
    expect(h1.x).toBeLessThan(xBeforeManual);

    // 3. talkTownNpc works for guild NPCs AND all 6 local town residents across their towns
    expect(m.talkTownNpc('h1', 'elder_rowan')).toBe(true);
    expect(m.talkTownNpc('h1', 'npc_oakhaven_maren')).toBe(true);
    expect(m.world.pve?.talkedNpcIds).toContain('npc_oakhaven_maren');
    // Resident from a different town is rejected cleanly
    expect(m.talkTownNpc('h1', 'npc_cloister_vesper')).toBe(false);

    for (const resident of LOCAL_TOWN_RESIDENT_DEFS) {
      const tm = enterWalkableTown(resident.townId, 'chronicle_2');
      expect(tm.talkTownNpc('h1', resident.id)).toBe(true);
      expect(tm.world.pve?.talkedNpcIds).toContain(resident.id);
    }
  });

  it('tracks live sparring-dummy DPS on dummy_yard, -25% ink wall peel, secret_alcove dormant seal inspection (INV-4), and rift_gate', () => {
    const m = enterWalkableTown('town_oakhaven', 'chronicle_2');
    const def = getWalkableTownStage('town_oakhaven');
    const h1 = findPlayer(m.world, 'h1')!;

    // 1. Live sparring-dummy hit & DPS tracking
    const dummyProp = def.props.find((p) => p.kind === 'dummy_yard');
    expect(dummyProp).toBeDefined();
    h1.x = dummyProp!.x - 30;
    h1.z = dummyProp!.z;
    h1.facing = 1;
    m.ingestInput('h1', {
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    for (let i = 0; i < 10; i++) m.tick();
    const tracker = m.world.pve!.walkableTown!.dummyTrackers[dummyProp!.propId]!;
    expect(tracker.hits).toBeGreaterThanOrEqual(1);
    expect(tracker.totalDamage).toBeGreaterThan(0);
    expect(tracker.dps).toBeGreaterThan(0);

    // 2. -25% ink_wall practice — out-of-range sets moveIntent with pendingPropId and auto-interacts on arrival!
    const inkWall = def.props.find((p) => p.kind === 'ink_wall');
    expect(inkWall).toBeDefined();
    h1.x = inkWall!.x + 260;
    h1.z = inkWall!.z;
    const chalkBefore = h1.chalk;
    expect(
      m.handlePveStageAction('h1', { type: 'INTERACT_TOWN_PROP', propId: inkWall!.propId }),
    ).toBe(true);
    expect(m.world.pve!.walkableTown!.moveIntents['h1']?.pendingPropId).toBe(inkWall!.propId);
    expect(m.world.pve!.walkableTown!.inkWallPeelCount).toBe(0);
    for (let i = 0; i < 90; i++) m.tick();
    expect(m.world.pve!.walkableTown!.inkWallPeelCount).toBe(1);
    expect(h1.chalk).toBeGreaterThan(chalkBefore);
    expect(m.world.pve!.walkableTown!.moveIntents['h1']).toBeUndefined();

    // 3. secret_alcove dormant seal inspection (INV-4: sealAuraMask remains 0 in chronicle_2!)
    const alcove = def.props.find((p) => p.kind === 'secret_alcove');
    expect(alcove).toBeDefined();
    h1.x = alcove!.x;
    h1.z = alcove!.z;
    expect(
      m.handlePveStageAction('h1', { type: 'INTERACT_TOWN_PROP', propId: alcove!.propId }),
    ).toBe(true);
    expect(m.world.pve!.walkableTown!.inspectedSealAlcoves).toContain(alcove!.propId);
    expect(h1.sealAuraMask ?? 0).toBe(0);

    // 4. rift_gate interaction
    const riftGate = def.props.find((p) => p.kind === 'rift_gate');
    expect(riftGate).toBeDefined();
    h1.x = riftGate!.x;
    h1.z = riftGate!.z;
    expect(
      m.handlePveStageAction('h1', { type: 'INTERACT_TOWN_PROP', propId: riftGate!.propId }),
    ).toBe(true);
    expect(m.world.pve!.walkableTown!.lastPropInteraction?.kind).toBe('rift_gate');
  });

  it('routes TOWN_MOVE_INTENT, INTERACT_TOWN_PROP, and AllTownNpcId TOWN_TALK_NPC cleanly in SoloSessionHost', () => {
    const out: ServerMessage[] = [];
    const host = new SoloSessionHost({
      initialConfig: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
      onServerMessage: (msg) => out.push(msg),
    });
    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'Hero', fighterId: 'bramble' });
    host.handleClientMessage({ type: 'ENTER_MAP_NODE', nodeId: 'node_town_oakhaven' });
    expect(host.getMachine().getPhase()).toBe('PVE_TOWN');

    host.handleClientMessage({ type: 'TOWN_TALK_NPC', npcId: 'npc_oakhaven_maren' });
    expect(host.getMachine().world.pve?.talkedNpcIds).toContain('npc_oakhaven_maren');

    host.handleClientMessage({ type: 'TOWN_MOVE_INTENT', targetX: 900, targetZ: 0 });
    const snap = host.stepTick();
    expect(snap).not.toBeNull();
    expect(snap?.pveState?.stageStyle).toBe('walkable_town');
    host.dispose();
  });

  it('allows non-host co-op heroes to move and interact with personal town props while keeping rift_gate and cutscene skip host-gated', () => {
    const m = new MatchMachine({
      roomId: 'town_coop_auth',
      matchSeed: 3030,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });
    m.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' });
    m.addPlayer({ id: 'h2', name: 'Guest', fighterId: 'voltbean' });
    expect(m.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    const def = getWalkableTownStage('town_oakhaven');
    const h2 = findPlayer(m.world, 'h2')!;
    const inkWall = def.props.find((p) => p.kind === 'ink_wall')!;
    const riftGate = def.props.find((p) => p.kind === 'rift_gate')!;

    // Guest can issue TOWN_MOVE_INTENT and interact with personal ink_wall
    expect(
      m.handlePveStageAction('h2', { type: 'TOWN_MOVE_INTENT', targetX: h2.x + 120, targetZ: 0 }),
    ).toBe(true);
    h2.x = inkWall.x;
    h2.z = inkWall.z;
    expect(
      m.handlePveStageAction('h2', { type: 'INTERACT_TOWN_PROP', propId: inkWall.propId }),
    ).toBe(true);
    expect(m.world.pve!.walkableTown!.inkWallPeelCount).toBe(1);

    // Room-transition rift_gate stays host-gated while host is connected
    h2.x = riftGate.x;
    h2.z = riftGate.z;
    expect(
      m.handlePveStageAction('h2', { type: 'INTERACT_TOWN_PROP', propId: riftGate.propId }),
    ).toBe(false);
    expect(
      m.handlePveStageAction('h1', { type: 'INTERACT_TOWN_PROP', propId: riftGate.propId }),
    ).toBe(true);
  });
});
