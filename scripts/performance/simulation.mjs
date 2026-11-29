import { performance } from 'node:perf_hooks';
import { SoloSessionHost } from '../../packages/engine/dist/index.js';
import {
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  isFastValidSnapshotMessage,
} from '../../packages/shared/dist/index.js';

// Run after pnpm build. Every run uses the same eight matches and sequence of inputs.
const seeds = Array.from({ length: 8 }, (_, index) => 147 + index);
const skillCue = /special|ultimate|counter|ability/;

function distribution(values) {
  values.sort((a, b) => a - b);
  const percentile = (p) => Number(values[Math.ceil(values.length * p) - 1].toFixed(3));
  return {
    samples: values.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: percentile(1),
  };
}

function matchInput(seq, campaign) {
  return {
    type: 'INPUT',
    seq,
    moveX: campaign || Math.floor(seq / 35) % 2 === 1 ? 1 : -1,
    moveY: seq % 61 === 0 ? -1 : 0,
    jump: seq % 43 === 0,
    attack: seq % 12 === 0,
    special: seq % 23 === 0,
    downSkill: seq % 49 === 0,
    ultimate: seq % 77 === 0,
    shield: seq % 89 === 0,
  };
}

function sampleMatch(matchMode, matchSeed, samples) {
  const campaign = matchMode === 'pve_campaign';
  const encoder = new BinarySnapshotEncoder();
  const decoder = new BinarySnapshotDecoder();
  let frame;
  let maxActors = 0;
  const host = new SoloSessionHost({
    matchSeed,
    initialConfig: {
      matchMode,
      campaignMissionId: 'ch1_crownhold_keep',
      difficulty: 'hard',
      stocks: 5,
      autoFillBots: true,
      botFillCount: 6,
    },
    onServerMessage(message) {
      if (message.type === 'SNAPSHOT') frame = message;
    },
  });
  try {
    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'Benchmark', fighterId: 'voltbean' });
    host.stopLoop();
    host.handleClientMessage({ type: 'START_MATCH' });
    if (campaign) host.handleClientMessage({ type: 'SKIP_STORY' });
    for (let seq = 0; seq < 1200; seq++) {
      host.handleClientMessage(matchInput(seq, campaign));
      const phase = host.getMachine().getPhase();
      frame = undefined;
      const start = performance.now();
      host.stepTick();
      const simulated = performance.now();
      if (phase !== 'ROUND_ACTIVE' || frame?.snapshot.phase !== 'ROUND_ACTIVE') continue;
      const valid = isFastValidSnapshotMessage(structuredClone(frame));
      const cloned = performance.now();
      const bytes = encoder.encode(frame);
      const decoded = decoder.decode(bytes);
      const finished = performance.now();
      if (!valid || decoded?.message.snapshot?.tick !== frame.snapshot.tick) {
        throw new Error('The snapshot did not survive transport.');
      }
      const simMs = simulated - start;
      samples.simulationMs.push(simMs);
      if (frame.snapshot.events.some((event) => skillCue.test(event.id ?? event.preset ?? ''))) {
        samples.skillCueSimulationMs.push(simMs);
      }
      samples.cloneAndValidateMs.push(cloned - simulated);
      samples.binaryRoundTripMs.push(finished - cloned);
      samples.packetBytes.push(bytes.byteLength);
      maxActors = Math.max(maxActors, frame.snapshot.players.length);
    }
  } finally {
    host.dispose();
  }
  return maxActors;
}

for (const mode of ['standard', 'pve_campaign']) {
  const samples = {
    simulationMs: [],
    skillCueSimulationMs: [],
    cloneAndValidateMs: [],
    binaryRoundTripMs: [],
    packetBytes: [],
  };
  const maxActors = Math.max(...seeds.map((seed) => sampleMatch(mode, seed, samples)));
  const results = Object.fromEntries(
    Object.entries(samples).map(([key, values]) => [key, distribution(values)]),
  );
  console.log(JSON.stringify({ mode, maxActors, ...results }));
}
