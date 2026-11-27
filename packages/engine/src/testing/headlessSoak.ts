import {
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_ENTITIES_PER_ROOM,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  MAX_ZONES_PER_ROOM,
  MOD_RADIUS_FLOOR,
  TERMINAL_SPEED,
} from '@monkeys-law/shared';
import type {
  GamePhase,
  MapId,
  MatchAward,
  ModRuntimePort,
  RuleDeckSnapshot,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { assertWorldFinite, type WorldState } from '../sim/world.js';
import {
  MatchMachine,
  type CompiledRuleInput,
  type MatchSideEffect,
} from '../state/matchMachine.js';

export interface HeadlessSoakOptions {
  readonly matchSeed?: number;
  readonly totalRounds?: number;
  readonly botCount?: number;
  readonly mapId?: MapId;
  readonly stocks?: number;
  readonly pureDeckReplay?: boolean;
  readonly deck?: RuleDeckSnapshot;
  readonly modRuntime?: ModRuntimePort;
  readonly wishRuleProvider?: (
    round: number,
    slotIndex: number,
    playerId: string,
  ) => CompiledRuleInput | null;
  readonly maxTicks?: number;
  readonly sampleEveryTicks?: number;
}

export interface HeadlessSoakResult {
  readonly completed: boolean;
  readonly totalTicks: number;
  readonly roundsCompleted: number;
  readonly finalPhase: GamePhase;
  readonly finalScores: Record<string, number>;
  readonly finalSnapshot: ServerSnapshot;
  readonly awards: readonly MatchAward[];
  readonly sampledSnapshotsJson: readonly string[];
  readonly phaseTransitions: readonly {
    tick: number;
    from: GamePhase;
    to: GamePhase;
    round: number;
  }[];
  readonly sideEffects: readonly MatchSideEffect[];
  readonly maxEntitiesSeen: number;
  readonly maxZonesSeen: number;
  readonly minArenaRadiusSeen: number;
  readonly replayDigest: string;
}

function assertSoakInvariants(world: WorldState): void {
  assertWorldFinite(world);

  if (world.entities.length > MAX_ENTITIES_PER_ROOM) {
    throw new Error(`Entity room cap exceeded: ${world.entities.length}`);
  }
  if (world.arena.platforms.length > MAX_STAGE_PLATFORMS) {
    throw new Error(`Stage platform cap exceeded: ${world.arena.platforms.length}`);
  }
  if (world.arena.props.length > MAX_STAGE_PROPS) {
    throw new Error(`Stage prop cap exceeded: ${world.arena.props.length}`);
  }
  if (world.zones.length > MAX_ZONES_PER_ROOM) {
    throw new Error(`Zone room cap exceeded: ${world.zones.length}`);
  }
  if (world.arena.radius < MOD_RADIUS_FLOOR - 1e-6) {
    throw new Error(`Arena radius dropped below floor: ${world.arena.radius}`);
  }
  for (const p of world.players) {
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > TERMINAL_SPEED + 1e-4) {
      throw new Error(`Player ${p.id} exceeded terminal speed: ${speed}`);
    }
    if (p.damagePct < DAMAGE_PCT_MIN || p.damagePct > DAMAGE_PCT_MAX) {
      throw new Error(`Player ${p.id} damagePct out of bounds: ${p.damagePct}`);
    }
    if (p.stocks < 0) {
      throw new Error(`Player ${p.id} negative stocks: ${p.stocks}`);
    }
  }
}

export function runHeadlessSoak(options: HeadlessSoakOptions = {}): HeadlessSoakResult {
  const totalRounds = options.totalRounds ?? 5;
  const botCount = options.botCount ?? 4;
  const maxTicks = options.maxTicks ?? 22000;
  const sampleEveryTicks = options.sampleEveryTicks ?? 30;
  const pureDeckReplay = options.pureDeckReplay ?? options.wishRuleProvider === undefined;

  const machine = new MatchMachine({
    roomId: 'soak_room',
    roomCode: 'SOAK',
    matchSeed: options.matchSeed ?? 424242,
    ...(options.modRuntime ? { modRuntime: options.modRuntime } : {}),
    config: {
      totalRounds,
      ...(options.stocks !== undefined ? { stocks: options.stocks } : {}),
      ...(options.mapId !== undefined ? { mapId: options.mapId } : {}),
      autoFillBots: true,
      botFillCount: botCount,
      chaosBotEnabled: options.wishRuleProvider !== undefined,
      pureDeckReplay,
    },
  });

  if (options.deck) {
    machine.loadDeck(options.deck, { pureDeckReplay });
  }

  for (let i = 1; i <= botCount; i++) {
    machine.addPlayer({
      id: `soak_bot_${i}`,
      name: `SoakBot ${i}`,
      isBot: true,
    });
  }

  const startRes = machine.startMatch();
  if (!startRes.ok) {
    throw new Error(`Failed to start soak match: ${startRes.reason ?? 'unknown'}`);
  }

  const sampledSnapshotsJson: string[] = [];
  const phaseTransitions: Array<{ tick: number; from: GamePhase; to: GamePhase; round: number }> =
    [];
  const allSideEffects: MatchSideEffect[] = [];

  let totalTicks = 0;
  let maxEntitiesSeen = 0;
  let maxZonesSeen = 0;
  let minArenaRadiusSeen = Number.POSITIVE_INFINITY;
  let lastSnapshot: ServerSnapshot | null = null;
  let completed = false;

  for (let t = 0; t < maxTicks; t++) {
    const tickRes = machine.tick();
    totalTicks += 1;
    lastSnapshot = tickRes.snapshot;

    assertSoakInvariants(machine.world);

    if (machine.world.entities.length > maxEntitiesSeen) {
      maxEntitiesSeen = machine.world.entities.length;
    }
    if (machine.world.zones.length > maxZonesSeen) {
      maxZonesSeen = machine.world.zones.length;
    }
    if (machine.world.arena.radius < minArenaRadiusSeen) {
      minArenaRadiusSeen = machine.world.arena.radius;
    }

    for (const effect of tickRes.sideEffects) {
      allSideEffects.push(effect);
      if (effect.type === 'PHASE_CHANGED') {
        phaseTransitions.push({
          tick: totalTicks,
          from: effect.from,
          to: effect.to,
          round: effect.round,
        });
      }
      if (effect.type === 'WISH_PHASE_STARTED' && options.wishRuleProvider) {
        for (let sIdx = 0; sIdx < effect.slots.length; sIdx++) {
          const slot = effect.slots[sIdx];
          if (!slot) {
            continue;
          }
          const rule = options.wishRuleProvider(machine.world.round, sIdx, slot.playerId);
          if (rule) {
            machine.submitWish(
              slot.playerId,
              `Wish ${machine.world.round}-${sIdx}`,
              effect.wishEpoch,
            );
            machine.deliverCompiledWish(effect.wishEpoch, slot.playerId, rule);
          }
        }
      }
    }

    if (totalTicks % sampleEveryTicks === 0 || tickRes.phaseChanged) {
      sampledSnapshotsJson.push(JSON.stringify(tickRes.snapshot));
    }

    if (machine.getPhase() === 'MATCH_AWARDS') {
      completed = true;
      break;
    }
  }

  if (!lastSnapshot) {
    throw new Error('Soak harness ran zero ticks');
  }

  const finalScores: Record<string, number> = {};
  for (const p of machine.world.players) {
    finalScores[p.id] = p.score;
  }

  const awards = machine.getAwards() ?? [];
  const replayDigest = JSON.stringify({
    totalTicks,
    roundsCompleted: machine.world.round,
    finalPhase: machine.getPhase(),
    finalScores,
    finalSnapshot: lastSnapshot,
    awards,
    sampledSnapshotsJson,
  });

  return {
    completed,
    totalTicks,
    roundsCompleted: machine.world.round,
    finalPhase: machine.getPhase(),
    finalScores,
    finalSnapshot: lastSnapshot,
    awards,
    sampledSnapshotsJson,
    phaseTransitions,
    sideEffects: allSideEffects,
    maxEntitiesSeen,
    maxZonesSeen,
    minArenaRadiusSeen,
    replayDigest,
  };
}
