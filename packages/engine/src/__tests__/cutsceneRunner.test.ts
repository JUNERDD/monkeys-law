import {
  PHASE_DURATIONS,
  SCREEN_SHAKE_MAX_MS,
  ServerSnapshotSchema,
  TICK_RATE,
  createInitialEpochState,
  getPveScrollStage,
  isFastValidSnapshotMessage,
  type CampaignCycle,
  type CampaignMissionId,
  type ServerMessage,
  type SpeechBubbleSensoryEvent,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { ResourceQuotaTracker, applyModCommands } from '../index.js';
import { applyCombatHit, createEmptyTickPhysicsEvents } from '../sim/combat.js';
import {
  activateScrollZone,
  emitStoryDialogueBubbles,
  startMissionCutsceneTrigger,
  triggerWayfarerCampEncounter,
} from '../sim/pve.js';
import { buildServerSnapshot } from '../sim/snapshot.js';
import { findPlayer } from '../sim/world.js';
import { SoloSessionHost } from '../solo/soloSessionHost.js';
import { MatchMachine } from '../state/matchMachine.js';

function startMissionActive(
  missionId: CampaignMissionId,
  cycle: CampaignCycle = 'chronicle_1',
): MatchMachine {
  const m = new MatchMachine({
    roomId: `cs_${missionId}_${cycle}`,
    matchSeed: 4242,
    config: { matchMode: 'pve_campaign', campaignMissionId: missionId, autoFillBots: false },
  });
  m.addPlayer({ id: 'h1', name: 'Bramble', fighterId: 'bramble' });
  const epoch = createInitialEpochState();
  epoch.cycle = cycle;
  m.setEpochState(epoch);
  expect(m.startMatch().ok).toBe(true);
  expect(m.skipStory('h1').ok).toBe(true);
  for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
    m.tick();
  }
  expect(m.getPhase()).toBe('ROUND_ACTIVE');
  return m;
}

describe('M1 Live 30Hz Cutscene Runner, Dialogue Triggers & Ch 20 Clash Lock', () => {
  it('drives StageBeatScript deterministically via 30Hz ticks and packs activeCutscene + cutscenePose + veilGlitchPct', () => {
    const m = startMissionActive('ch18_six_realm_bridge', 'convergence_act5');
    // Zone 0 triggers wave_intro -> beat_ch18_sovereigns_rally (non_blocking_overlay, worldline_seam_glitch)
    const active = m.world.pve?.activeCutscene;
    expect(active?.scriptId).toBe('beat_ch18_sovereigns_rally');
    expect(active?.mode).toBe('non_blocking_overlay');

    let sawLegacyCutsceneBubble = false;
    let sawGlitch = false;
    for (let t = 0; t < 25; t++) {
      const res = m.tick();
      expect(ServerSnapshotSchema.safeParse(res.snapshot).success).toBe(true);
      expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: res.snapshot })).toBe(true);
      if (res.snapshot.events.some((ev) => ev.k === 'speech_bubble')) {
        sawLegacyCutsceneBubble = true;
      }
      if (res.snapshot.players.some((p) => (p.veilGlitchPct ?? 0) > 0)) {
        sawGlitch = true;
      }
    }
    // StageBeatCue.balloon renders on Canvas via activeCutscene — must NOT emit duplicate legacy speech_bubbles
    expect(sawLegacyCutsceneBubble).toBe(false);
    expect(sawGlitch).toBe(true);
    expect(m.world.pve?.activeCutscene?.elapsedTicks).toBeGreaterThanOrEqual(25);
  });

  it('commits atomic end-state (awakenBurst & transforms) and clears queued speech bubbles on SKIP_STAGE_CUTSCENE', () => {
    const m = startMissionActive('ch_4b_obsidian_tribunal', 'chronicle_2');
    expect(startMissionCutsceneTrigger(m.world, 'clash_lock')).toBe(true);
    expect(m.world.pve?.activeCutscene?.scriptId).toBe('beat_ch15_c2_bramble_awakening');
    expect(m.world.pve?.epochState.awakenedFighterIds).not.toContain('bramble');
    m.world.events.push({
      k: 'speech_bubble',
      speakerId: 'h1',
      text: 'Stale line',
      textZh: '旧气泡',
      tone: 'chronicler',
      durationMs: 2000,
    });

    // Skip immediately via frozen MatchMachine.handlePveStageAction
    expect(
      m.handlePveStageAction('h1', {
        type: 'SKIP_STAGE_CUTSCENE',
        scriptId: 'beat_ch15_c2_bramble_awakening',
      }),
    ).toBe(true);
    expect(m.world.pve?.activeCutscene).toBeNull();
    expect(m.world.events.some((ev) => ev.k === 'speech_bubble')).toBe(false);
    // Atomic end-state: Bramble's awakening cue at tick 125 was committed on skip!
    expect(m.world.pve?.epochState.awakenedFighterIds).toContain('bramble');
    const h1 = findPlayer(m.world, 'h1')!;
    expect(h1.awakenedTier).toBe(2);
    expect(h1.cutscenePose).toBeUndefined();
    expect(h1.veilGlitchPct).toBeUndefined();
  });

  it('streams SoloSessionHost snapshots at full 30Hz during CAMPAIGN_VICTORY playable_setpiece cutscenes', () => {
    const out: ServerMessage[] = [];
    const host = new SoloSessionHost({
      initialConfig: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch8_astral_colosseum',
        autoFillBots: false,
      },
      onServerMessage: (msg) => out.push(msg),
    });
    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'Hero', fighterId: 'bramble' });
    const m = host.getMachine();
    const soloHero = m.world.players.find((p) => !p.isBot)!;
    host.handleClientMessage({ type: 'START_MATCH' });
    host.handleClientMessage({ type: 'SKIP_STORY' });
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) host.stepTick();

    const spec = getPveScrollStage('ch8_astral_colosseum');
    activateScrollZone(m.world, spec.zones.length - 1);
    const boss = m.world.players.find((p) => p.role === 'boss')!;
    boss.invulnTicks = 0;
    boss.hp = 1;
    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: soloHero,
      victim: boss,
      damage: 50,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    for (let i = 0; i < 3; i++) host.stepTick();
    expect(m.getPhase()).toBe('CAMPAIGN_VICTORY');
    expect(m.world.pve?.activeCutscene?.scriptId).toBe('beat_ch16_c1_epochal_rewind');

    out.length = 0;
    for (let i = 0; i < 12; i++) host.stepTick();
    const emittedSnapshots = out.filter((msg) => msg.type === 'SNAPSHOT');
    expect(emittedSnapshots).toHaveLength(12);
    host.dispose();
  });

  it('emits M0 F5 PveWaveDef.introDialogue and M0 F6 cycle-aware camp dialogue as non-blocking speech_bubbles', () => {
    // M0 F5: ch17_shattered_chancellery wave 2 has introDialogue
    const m17 = startMissionActive('ch17_shattered_chancellery', 'convergence_act5');
    m17.world.events.length = 0;
    activateScrollZone(m17.world, 1);
    const waveBubbles = m17.world.events.filter(
      (ev): ev is SpeechBubbleSensoryEvent => ev.k === 'speech_bubble',
    );
    expect(waveBubbles.length).toBeGreaterThanOrEqual(1);
    const snap = buildServerSnapshot(m17.world);
    expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);

    // M0 F6: Wayfarer camp rescueDialogue (Cycle 1) vs cycle2Dialogue (Cycle 2)
    const specCh1 = getPveScrollStage('ch1_crownhold_keep');
    const campZone = specCh1.zones.find((z) => z.campEncounter !== undefined)!;
    expect(campZone.campEncounter).toBeDefined();

    const mC1 = startMissionActive('ch1_crownhold_keep', 'chronicle_1');
    mC1.world.events.length = 0;
    mC1.world.pve!.scrollZoneCampCompleted = false;
    triggerWayfarerCampEncounter(mC1.world, campZone.campEncounter!);
    const c1Bubbles = mC1.world.events.filter(
      (ev): ev is SpeechBubbleSensoryEvent => ev.k === 'speech_bubble',
    );
    expect(c1Bubbles.length).toBeGreaterThanOrEqual(1);

    const mC2 = startMissionActive('ch1_crownhold_keep', 'chronicle_2');
    mC2.world.events.length = 0;
    mC2.world.pve!.scrollZoneCampCompleted = false;
    triggerWayfarerCampEncounter(mC2.world, campZone.campEncounter!);
    const c2Bubbles = mC2.world.events.filter(
      (ev): ev is SpeechBubbleSensoryEvent => ev.k === 'speech_bubble',
    );
    expect(c2Bubbles.length).toBeGreaterThanOrEqual(1);
    if (campZone.campEncounter!.cycle2Dialogue && campZone.campEncounter!.rescueDialogue) {
      expect(c2Bubbles[0]?.text).not.toBe(c1Bubbles[0]?.text);
    }

    // Deduplication & staggering: 3 simultaneous lines must never overwrite same speaker or emit 3 at once
    mC1.world.events.length = 0;
    emitStoryDialogueBubbles(
      mC1.world,
      [
        {
          speaker: 'Elder Rowan',
          speakerZh: '罗文长老',
          portraitId: 'elder_rowan',
          text: 'First camp warning.',
          textZh: '第一条营地提醒。',
        },
        {
          speaker: 'Elder Rowan',
          speakerZh: '罗文长老',
          portraitId: 'elder_rowan',
          text: 'Second line from same speaker should not overwrite the first.',
          textZh: '同一说话人的第二句不应直接覆盖第一句。',
        },
        {
          speaker: 'Warden Kael',
          speakerZh: '凯尔巡防官',
          portraitId: 'warden_kael',
          text: 'Distinct speaker staggered alongside.',
          textZh: '不同说话人错峰弹出。',
        },
        {
          speaker: 'Mystic Lyra',
          speakerZh: '莱拉灵语者',
          portraitId: 'mystic_lyra',
          text: 'Third simultaneous speaker capped to prevent screen pileup.',
          textZh: '第三个同时说话人被限流避免堆叠。',
        },
      ],
      'narrator',
      'chronicler',
    );
    const dedupBubbles = mC1.world.events.filter(
      (ev): ev is SpeechBubbleSensoryEvent => ev.k === 'speech_bubble',
    );
    expect(dedupBubbles).toHaveLength(2);
    expect(dedupBubbles[0]?.text).toBe('First camp warning.');
    expect(dedupBubbles[1]?.text).toBe('Distinct speaker staggered alongside.');
    expect(dedupBubbles[0]?.speakerId).not.toBe(dedupBubbles[1]?.speakerId);
    expect(dedupBubbles[1]!.durationMs).toBeGreaterThan(dedupBubbles[0]!.durationMs);

    // Multi-hero Co-op: 2nd off-roster camp/wave line binds to altHero.id instead of shadowing with portraitFallback
    const mCoop = new MatchMachine({
      roomId: 'cs_coop_alt_hero',
      matchSeed: 4242,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });
    mCoop.addPlayer({ id: 'h1', name: 'Bramble', fighterId: 'bramble' });
    mCoop.addPlayer({ id: 'h2', name: 'Peachy', fighterId: 'peachy' });
    expect(mCoop.startMatch().ok).toBe(true);
    expect(mCoop.skipStory('h1').ok).toBe(true);
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) mCoop.tick();
    mCoop.world.events.length = 0;
    emitStoryDialogueBubbles(
      mCoop.world,
      [
        {
          speaker: 'Elder Rowan',
          speakerZh: '罗文长老',
          portraitId: 'elder_rowan',
          text: 'Hold the gate together.',
          textZh: '合力守住城门。',
        },
        {
          speaker: 'Warden Kael',
          speakerZh: '凯尔巡防官',
          portraitId: 'warden_kael',
          text: 'Cover the upper lane!',
          textZh: '掩护上路防线！',
        },
      ],
      'narrator',
      'chronicler',
    );
    const coopBubbles = mCoop.world.events.filter(
      (ev): ev is SpeechBubbleSensoryEvent => ev.k === 'speech_bubble',
    );
    expect(coopBubbles).toHaveLength(2);
    expect(coopBubbles[0]?.speakerId).toBe('h1');
    expect(coopBubbles[1]?.speakerId).toBe('h2');
  });

  it('runs the 15s (450-tick) playable epochal_rewind_field setpiece on NG1 Ch 16 clear with time-ribbon catch', () => {
    const m = startMissionActive('ch8_astral_colosseum', 'chronicle_1');
    const spec = getPveScrollStage('ch8_astral_colosseum');
    const bossZoneIdx = spec.zones.length - 1;
    activateScrollZone(m.world, bossZoneIdx);
    const boss = m.world.players.find((p) => p.role === 'boss')!;
    boss.invulnTicks = 0;
    boss.hp = 1;
    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: findPlayer(m.world, 'h1')!,
      victim: boss,
      damage: 50,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    for (let i = 0; i < 3; i++) m.tick();

    expect(m.getPhase()).toBe('CAMPAIGN_VICTORY');
    expect(m.world.pve?.activeCutscene?.scriptId).toBe('beat_ch16_c1_epochal_rewind');
    expect(m.world.pve?.activeCutscene?.mode).toBe('playable_setpiece');
    expect(m.world.pve?.activeCutscene?.totalTicks).toBe(450);

    // Advance past tick 90 so epochal_rewind_field activates and test playable movement + fall catch
    const h1 = findPlayer(m.world, 'h1')!;
    const startX = h1.x;
    m.ingestInput('h1', {
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    let sawRewindShake = false;
    for (let i = 0; i < 100; i++) {
      const { snapshot } = m.tick();
      const shake = snapshot.events.find((event) => event.k === 'shake');
      if (shake?.intensity === 0.5) {
        expect(shake.ms).toBe(SCREEN_SHAKE_MAX_MS);
        expect(ServerSnapshotSchema.safeParse(snapshot).success).toBe(true);
        expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot })).toBe(true);
        sawRewindShake = true;
      }
    }
    expect(sawRewindShake).toBe(true);
    expect(h1.x).toBeGreaterThan(startX + 10);
    expect(m.world.pve?.committedStageTransforms).toContain('epochal_rewind_field');

    // Simulate hero falling below floor -> cyan time-ribbon safety net catches them
    h1.y = (m.world.arena.beltPlane?.groundY ?? 120) + 60;
    m.tick();
    expect(h1.y).toBeLessThanOrEqual(m.world.arena.beltPlane?.groundY ?? 120);

    // Advance remaining ticks until 450 completes cleanly
    for (let i = 0; i < 360; i++) m.tick();
    expect(m.world.pve?.activeCutscene).toBeNull();
  });

  it('holds Phase-3 censor_vellum at 1 HP in ch20_unwritten_dawn for Socratic clash_lock before allowing final defeat', () => {
    const m = startMissionActive('ch20_unwritten_dawn', 'convergence_act5');
    const spec = getPveScrollStage('ch20_unwritten_dawn');
    activateScrollZone(m.world, spec.zones.length - 1);
    const vellum = m.world.players.find(
      (p) => p.role === 'boss' && p.enemyKind === 'censor_vellum',
    )!;
    const h1 = findPlayer(m.world, 'h1')!;
    expect(vellum).toBeDefined();

    // Push through Phase 2 & Phase 3 into <= 1% HP
    vellum.invulnTicks = 0;
    vellum.hp = 5;
    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: h1,
      victim: vellum,
      damage: 120,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });

    // Held at 1 HP while clash_lock Socratic debate plays!
    expect(vellum.lifecycle).toBe('ALIVE');
    expect(vellum.hp).toBe(1);
    expect(vellum.bossPhase).toBe(3);
    expect(m.world.pve?.ch20ClashLockTriggered).toBe(true);
    expect(m.world.pve?.ch20ClashLockCompleted).toBe(false);
    expect(m.world.pve?.activeCutscene?.scriptId).toBe('beat_ch20_one_percent_socratic_clash');

    // Complete clash_lock via SKIP_STAGE_CUTSCENE -> Vellum's invuln clears & finishing blow defeats him
    expect(
      m.handlePveStageAction('h1', {
        type: 'SKIP_STAGE_CUTSCENE',
        scriptId: 'beat_ch20_one_percent_socratic_clash',
      }),
    ).toBe(true);
    expect(m.world.pve?.ch20ClashLockCompleted).toBe(true);
    expect(vellum.invulnTicks).toBe(0);

    applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
      attacker: h1,
      victim: vellum,
      damage: 50,
      baseKb: 80,
      kbScaling: 80,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    for (let i = 0; i < 3; i++) m.tick();
    expect(m.getPhase()).toBe('CAMPAIGN_VICTORY');
  });

  it('prevents QuickJS Mod applyAddDamage from bypassing Ch 20 Phase-3 censor_vellum 1%-HP clash_lock hold', () => {
    const m = startMissionActive('ch20_unwritten_dawn', 'convergence_act5');
    const spec = getPveScrollStage('ch20_unwritten_dawn');
    activateScrollZone(m.world, spec.zones.length - 1);
    const vellum = m.world.players.find(
      (p) => p.role === 'boss' && p.enemyKind === 'censor_vellum',
    )!;
    expect(vellum).toBeDefined();

    const quotas = new ResourceQuotaTracker();
    vellum.invulnTicks = 0;
    vellum.hp = Math.max(2, Math.ceil(vellum.maxHp * 0.015));

    // 1. Mod addDamage crossing <= 1% HP triggers clash_lock hold at 1 HP instead of defeating Vellum
    applyModCommands(
      m.world,
      'boss_mut_test',
      [{ type: 'addDamage', playerId: vellum.id, delta: 35 }],
      quotas,
    );
    expect(vellum.lifecycle).toBe('ALIVE');
    expect(vellum.hp).toBe(1);
    expect(vellum.bossPhase).toBe(3);
    expect(m.world.pve?.ch20ClashLockTriggered).toBe(true);
    expect(m.world.pve?.ch20ClashLockCompleted).toBe(false);
    expect(m.world.pve?.activeCutscene?.scriptId).toBe('beat_ch20_one_percent_socratic_clash');

    // 2. Repeated mod addDamage ticks during active clash_lock hold (even if invulnTicks ticks down) cannot kill Vellum
    for (let t = 0; t < 3; t++) {
      m.tick();
      vellum.invulnTicks = 0;
      const res = applyModCommands(
        m.world,
        'boss_mut_test',
        [{ type: 'addDamage', playerId: vellum.id, delta: 35 }],
        quotas,
      );
      expect(res.applied).toBe(1);
      expect(vellum.lifecycle).toBe('ALIVE');
      expect(vellum.hp).toBe(1);
    }

    // 3. Once clash_lock completes, subsequent mod addDamage defeats Vellum cleanly
    expect(
      m.handlePveStageAction('h1', {
        type: 'SKIP_STAGE_CUTSCENE',
        scriptId: 'beat_ch20_one_percent_socratic_clash',
      }),
    ).toBe(true);
    expect(m.world.pve?.ch20ClashLockCompleted).toBe(true);

    m.tick();
    const finishRes = applyModCommands(
      m.world,
      'boss_mut_finisher',
      [{ type: 'addDamage', playerId: vellum.id, delta: 25 }],
      quotas,
    );
    expect(finishRes.applied).toBe(1);
    for (let i = 0; i < 3; i++) m.tick();
    expect(m.getPhase()).toBe('CAMPAIGN_VICTORY');
  });
});
