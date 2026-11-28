import { describe, expect, it } from 'vitest';
import type { PackedPlayer, ServerSnapshot, StageBeatScript } from '@monkeys-law/shared';
import { getStageBeatScriptById } from '@monkeys-law/shared';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { SpeechBubblePool, layoutWorldSpeechBubble } from '../render/arena/speechBubblePool.js';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE, CEL_INK } from '../render/arenaTheme.js';
import {
  fitTextWithEllipsis,
  layoutWrappedBubbleText,
  sliceWrappedTypewriterText,
} from '../render/canvasRenderUtils.js';
import {
  BALLOON_BADGE_PROTRUSION,
  drawSingleStageBalloon,
  getStageBalloonColors,
  layoutSpeakerBadge,
  type ActiveStageBalloon,
} from '../render/cutscene/stageBalloonDraw.js';
import {
  computeCutsceneBalloonSafeBounds,
  drawCutsceneSpeechBalloons,
  drawStageScriptBalloons,
  layoutCutsceneBalloonBox,
} from '../render/cutscene/stageSpeechBubbles.js';

interface RecordedCanvas {
  readonly ctx: CanvasRenderingContext2D;
  readonly fillStyles: string[];
  readonly strokeStyles: string[];
  readonly fillTexts: Array<{ readonly text: string; readonly x: number; readonly y: number }>;
  readonly translates: Array<readonly [number, number]>;
  readonly lineTos: Array<readonly [number, number]>;
  readonly saveCount: () => number;
  readonly restoreCount: () => number;
}

function measureDeterministic(text: string, font: string): number {
  const isBadge = font.includes('12px');
  const latinW = isBadge ? 7.4 : 7.8;
  const cjkW = isBadge ? 12.2 : 13.0;
  let width = 0;
  for (const ch of text) {
    width += ch.charCodeAt(0) > 0x2e80 ? cjkW : latinW;
  }
  return width;
}

function createRecordingCtx(): RecordedCanvas {
  let font = CANVAS_FONT_NAMEPLATE;
  let fillStyle = '#000000';
  let strokeStyle = '#000000';
  let saves = 0;
  let restores = 0;
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];
  const fillTexts: Array<{ readonly text: string; readonly x: number; readonly y: number }> = [];
  const translates: Array<readonly [number, number]> = [];
  const lineTos: Array<readonly [number, number]> = [];

  const ctx = {
    get font() {
      return font;
    },
    set font(v: string) {
      font = v;
    },
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(v: string) {
      fillStyle = v;
      fillStyles.push(v);
    },
    get strokeStyle() {
      return strokeStyle;
    },
    set strokeStyle(v: string) {
      strokeStyle = v;
      strokeStyles.push(v);
    },
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: () => {
      saves += 1;
    },
    restore: () => {
      restores += 1;
    },
    translate: (x: number, y: number) => {
      translates.push([x, y]);
    },
    scale: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: (x: number, y: number) => {
      lineTos.push([x, y]);
    },
    roundRect: () => {},
    rect: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: (text: string, x: number, y: number) => {
      fillTexts.push({ text, x, y });
    },
    measureText: (text: string) => ({ width: measureDeterministic(text, font) }),
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    fillStyles,
    strokeStyles,
    fillTexts,
    translates,
    lineTos,
    saveCount: () => saves,
    restoreCount: () => restores,
  };
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Bramble',
    fighterId: 'bramble',
    color: '#D43B18',
    isBot: false,
    isHost: true,
    connected: true,
    x: 400,
    y: 220,
    z: 0,
    vx: 0,
    vy: 0,
    radius: 22,
    facing: 1,
    grounded: true,
    stocks: 3,
    damagePct: 0,
    hp: 100,
    maxHp: 100,
    shieldHp: 100,
    shielding: false,
    ultCharge: 0,
    dashing: false,
    invulnTicks: 0,
    hitstunTicks: 0,
    actionState: 'idle',
    lifecycle: 'ALIVE',
    role: 'hero',
    ...overrides,
  } as unknown as PackedPlayer;
}

function makeSnapshot(overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  return {
    tick: 120,
    phase: 'ROUND_ACTIVE',
    phaseTimeLeftSec: 120,
    arena: {
      mapId: 'sky_citadel',
      platforms: [],
      hazards: [],
      lavaY: null,
      blastZone: { left: -200, right: 16000, top: -400, bottom: 800 },
      playableBounds: { left: 0, right: 15200, top: -200, bottom: 500 },
      beltPlane: { minZ: -120, maxZ: 120, groundY: 220, biomeTheme: 'six_bridges' },
    },
    players: [makePlayer()],
    entities: [],
    activeRules: [],
    events: [],
    pveState: {
      missionId: 'ch18_six_realm_bridge',
      waveIndex: 1,
      totalWaves: 4,
      waveLabel: 'Bridge',
      waveLabelZh: '星桥',
      objectiveProgress: 0,
      objectiveTarget: 7,
      score: 0,
      gold: 420,
      stageStyle: 'belt_scroll',
      epochState: {
        cycle: 'convergence_act5',
        realmVeilIntegrity: {},
        awakenedFighterIds: [],
        unlockedSealIds: [],
      },
      activeCutscene: {
        scriptId: 'beat_ch18_sovereigns_rally',
        elapsedTicks: 30,
        skippable: true,
        mode: 'non_blocking_overlay',
      },
    },
    ...overrides,
  } as unknown as ServerSnapshot;
}

describe('Storybook Parchment Speech Balloons, Typewriter Slicing & AABB Repulsion', () => {
  it('uses warm parchment cel-vector palette (#F5EDE0 / #E6DAC4 / #181412) with zero neon cyan trim', () => {
    const heroCols = getStageBalloonColors('hero');
    expect(heroCols.fill).toBe('#F5EDE0');
    expect(heroCols.shade).toBe('#E6DAC4');
    expect(heroCols.border).toBe(CEL_INK);
    expect(heroCols.trim).not.toBe('#38BDF8');

    const rec = createRecordingCtx();
    const balloon: ActiveStageBalloon = {
      speakerActorId: 'p1',
      speakerName: 'Bramble',
      fullText: 'Hold the lantern line!',
      visibleText: 'Hold the lantern line!',
      revealedChars: 22,
      line1: 'Hold the lantern line!',
      line2: null,
      style: 'hero',
      anchorX: 500,
      anchorY: 220,
      boxW: 240,
      boxH: 44,
      alpha: 1,
      popScale: 1,
      hasVisibleSpeaker: true,
    };
    drawSingleStageBalloon(rec.ctx, balloon, 500, 220, 500);
    expect(rec.fillStyles).toContain('#F5EDE0');
    expect(rec.fillStyles).toContain('#E6DAC4');
    expect(rec.strokeStyles).toContain(CEL_INK);
    expect(rec.strokeStyles).not.toContain('#38BDF8');
    expect(rec.saveCount()).toBe(rec.restoreCount());
  });

  it('slices typewriter text accurately across wrapped spaces, CJK breaks, and ellipsized line2 without drops or overflow', () => {
    const rec = createRecordingCtx();

    // English with space between line1 and line2
    const enText = 'Six realms hold these bridges together! Kraggor, fire the valley cannons!';
    const enLayout = layoutWrappedBubbleText(rec.ctx, CANVAS_FONT_NAMEPLATE, enText, {
      horizontalPad: 36,
      minBoxW: 156,
      maxBoxW: 360,
    });
    expect(enLayout.line2).not.toBeNull();
    expect(enLayout.lineGapChars).toBe(1);
    expect(enLayout.boxW).toBeGreaterThanOrEqual(Math.ceil(enLayout.maxLineWidth) + 36);

    // At the exact boundary of line1 + 1 trimmed space, line2 must NOT reveal early
    const atSpace = sliceWrappedTypewriterText(
      enLayout.line1,
      enLayout.line2,
      enLayout.line1.length + 1,
      enText,
      enLayout.leadingTrimChars,
      enLayout.lineGapChars,
      enLayout.truncated,
    );
    expect(atSpace.line1).toBe(enLayout.line1);
    expect(atSpace.line2).toBeNull();

    // One character past the space reveals exact first character of line2 (zero dropped chars)
    const firstOfLine2 = sliceWrappedTypewriterText(
      enLayout.line1,
      enLayout.line2,
      enLayout.line1.length + 2,
      enText,
      enLayout.leadingTrimChars,
      enLayout.lineGapChars,
      enLayout.truncated,
    );
    expect(firstOfLine2.line2).toBe(enLayout.line2!.slice(0, 1));

    // Very long text that ellipsizes line2 on narrow 240px box
    const longEn =
      'Every oath across all six bridges still rings loud even when the archive censors try to erase every last syllable!';
    const narrowLayout = layoutWrappedBubbleText(rec.ctx, CANVAS_FONT_NAMEPLATE, longEn, {
      horizontalPad: 36,
      minBoxW: 156,
      maxBoxW: 240,
    });
    expect(narrowLayout.truncated).toBe(true);
    expect(narrowLayout.line2?.endsWith('…')).toBe(true);
    expect(narrowLayout.boxW).toBeLessThanOrEqual(240);
    expect(narrowLayout.boxW).toBeGreaterThanOrEqual(Math.ceil(narrowLayout.maxLineWidth) + 36);

    // Every intermediate reveal count must produce strictly bounded prefixes and never show trailing … prematurely
    const bodyCharsBeforeEllipsis =
      narrowLayout.line1.length + (narrowLayout.lineGapChars ?? 0) + narrowLayout.line2!.length - 1;
    const midReveal = sliceWrappedTypewriterText(
      narrowLayout.line1,
      narrowLayout.line2,
      bodyCharsBeforeEllipsis,
      longEn,
      narrowLayout.leadingTrimChars,
      narrowLayout.lineGapChars,
      narrowLayout.truncated,
    );
    expect(midReveal.line2?.endsWith('…')).toBe(false);
    expect(measureDeterministic(midReveal.line2 ?? '', CANVAS_FONT_NAMEPLATE)).toBeLessThanOrEqual(
      narrowLayout.boxW - 36,
    );

    const endReveal = sliceWrappedTypewriterText(
      narrowLayout.line1,
      narrowLayout.line2,
      bodyCharsBeforeEllipsis + 1,
      longEn,
      narrowLayout.leadingTrimChars,
      narrowLayout.lineGapChars,
      narrowLayout.truncated,
    );
    expect(endReveal.line2).toBe(narrowLayout.line2);

    // Chinese text without spaces (lineGapChars === 0)
    const zhText = '六大界域并肩守桥！克拉戈，把河谷礼炮全开火！';
    const zhLayout = layoutWrappedBubbleText(rec.ctx, CANVAS_FONT_NAMEPLATE, zhText, {
      horizontalPad: 36,
      minBoxW: 156,
      maxBoxW: 220,
    });
    expect(zhLayout.line2).not.toBeNull();
    expect(zhLayout.lineGapChars).toBe(0);
    const zhStep = sliceWrappedTypewriterText(
      zhLayout.line1,
      zhLayout.line2,
      zhLayout.line1.length + 1,
      zhText,
      zhLayout.leadingTrimChars,
      zhLayout.lineGapChars,
      zhLayout.truncated,
    );
    expect(zhStep.line2).toBe(zhLayout.line2!.slice(0, 1));
  });

  it('clamps and ellipsizes long speaker names cleanly inside speaker badge pill even on 390px viewports', () => {
    const rec = createRecordingCtx();
    const names = [
      'Warden Crag',
      'Justiciar Solenne',
      'Twin Ignis (IV-A & V-B)',
      '岩壁典狱长·克拉格',
      '无字僭主·维勒姆',
      'Grand Archivist Sovereign Commander of the Six Unbroken Bridges',
    ];

    for (const speaker of names) {
      const box = layoutCutsceneBalloonBox(rec.ctx, 'Hold the line!', speaker, 390, true);
      expect(box.boxW).toBeLessThanOrEqual(350);
      const badge = layoutSpeakerBadge(rec.ctx, speaker, box.boxW, true);
      expect(badge.tagW).toBeLessThanOrEqual(box.boxW - 20);
      expect(badge.textWidth).toBeLessThanOrEqual(badge.maxLabelW);
      expect(badge.label.length).toBeGreaterThan(0);
    }

    // Direct fitTextWithEllipsis safety on tight width
    const tiny = fitTextWithEllipsis(rec.ctx, CANVAS_FONT_BADGE, 'Justiciar Solenne', 48);
    expect(tiny.endsWith('…')).toBe(true);
    expect(measureDeterministic(tiny, CANVAS_FONT_BADGE)).toBeLessThanOrEqual(48);
  });

  it('enforces HUD-safe top clearance on desktop belt-scroll (>=96px) and mobile landscape (>=64px) and omits empty-pillar tails for offscreen speakers', () => {
    const desktopCam = new ArenaCamera();
    desktopCam.resize(1280, 720);
    desktopCam.setSafeInsets({ top: 108, bottom: 24, left: 16, right: 16 });
    const desktopSafe = computeCutsceneBalloonSafeBounds(desktopCam, true);
    expect(desktopSafe.topSafeY).toBeGreaterThanOrEqual(96);

    const mobileCam = new ArenaCamera();
    mobileCam.resize(844, 390);
    mobileCam.setSafeInsets({ top: 42, bottom: 12, left: 12, right: 12 });
    const mobileSafe = computeCutsceneBalloonSafeBounds(mobileCam, true);
    expect(mobileSafe.topSafeY).toBeGreaterThanOrEqual(64);

    // Ch18 Six-Realm Bridge intro: Warden Crag is NOT among live frame.players -> offscreen heraldic box, NO tail!
    const script = getStageBeatScriptById('beat_ch18_sovereigns_rally');
    expect(script).toBeDefined();

    for (const [cam, safe] of [
      [desktopCam, desktopSafe],
      [mobileCam, mobileSafe],
    ] as const) {
      const rec = createRecordingCtx();
      const snap = makeSnapshot({ players: [makePlayer({ id: 'h1', fighterId: 'peachy' })] });
      const count = drawCutsceneSpeechBalloons(rec.ctx, cam, snap, 45, 'en');
      expect(count).toBe(1);
      expect(rec.translates.length).toBe(1);

      const [, centerY] = rec.translates[0]!;
      const visualTop = centerY - 29 - BALLOON_BADGE_PROTRUSION;
      expect(visualTop).toBeGreaterThanOrEqual(safe.topSafeY);

      // No downward speech tail tip drawn at y = halfH + 12 (29 + 12 = 41)
      expect(rec.lineTos.some(([, ly]) => ly >= 38)).toBe(false);
      expect(rec.saveCount()).toBe(rec.restoreCount());
    }
  });

  it('uses 2-direction AABB repulsion in stageSpeechBubbles so stacked balloons near top HUD push downward with zero overlap', () => {
    const cam = new ArenaCamera();
    cam.resize(844, 390);
    cam.setSafeInsets({ top: 42, bottom: 12, left: 12, right: 12 });
    cam.camWorldX = 400;
    cam.camWorldY = 220;
    cam.activeScale = 1;
    const safe = computeCutsceneBalloonSafeBounds(cam, true);

    // Test 3 simultaneous offscreen/top-anchored balloons via drawCutsceneSpeechBalloons using a live script with 2+ lines?
    // Verify via a direct multi-balloon layout check on the camera by placing 3 balloons at the same top anchor
    const rec = createRecordingCtx();
    // Use act5 beat_ch18_sovereigns_rally + verify drawSingleStageBalloon + SpeechBubblePool, AND test 3 simultaneous active balloons
    const stackedScript: StageBeatScript = {
      id: 'beat_test_stack',
      trigger: 'wave_intro',
      mode: 'non_blocking_overlay',
      totalTicks: 180,
      skippable: true,
      cues: [
        {
          atTick: 0,
          balloon: {
            speakerActorId: 'missing_a',
            style: 'hero',
            holdTicks: 120,
            line: {
              speaker: 'Warden Crag',
              speakerZh: '克拉格',
              portraitId: 'warden_crag',
              text: 'Hold the western arch!',
              textZh: '守住西侧桥拱！',
            },
          },
        },
        {
          atTick: 0,
          balloon: {
            speakerActorId: 'missing_b',
            style: 'boss',
            holdTicks: 120,
            line: {
              speaker: 'Justiciar Solenne',
              speakerZh: '索蕾恩',
              portraitId: 'justiciar_vow',
              text: 'Flank the redaction banners!',
              textZh: '包抄涂黑战旗！',
            },
          },
        },
        {
          atTick: 0,
          balloon: {
            speakerActorId: 'missing_c',
            style: 'referee',
            holdTicks: 120,
            line: {
              speaker: 'Arena Referee',
              speakerZh: '竞技场裁判',
              portraitId: 'referee',
              text: 'Six seals synchronized!',
              textZh: '六枚印玺同步完成！',
            },
          },
        },
      ],
    };

    // 1) 3 simultaneous top-anchored balloons in stageSpeechBubbles push downward clear of HUD with zero overlap
    const snap = makeSnapshot({ players: [makePlayer({ id: 'h1', x: 400, y: 220 })] });
    const drawn = drawStageScriptBalloons(rec.ctx, cam, snap, stackedScript, 30, 'en');
    expect(drawn).toBe(3);
    expect(rec.translates).toHaveLength(3);
    const stageRects = rec.translates.map(([cx, cy], idx) => {
      const cue = stackedScript.cues[idx]!.balloon!;
      const l = layoutCutsceneBalloonBox(
        rec.ctx,
        cue.line.text,
        cue.line.speaker,
        cam.width,
        safe.isCompactViewport,
      );
      const halfW = l.boxW * 0.5;
      const halfH = (l.line2 ? 58 : 44) * 0.5;
      return {
        left: cx - halfW,
        right: cx + halfW,
        top: cy - halfH - BALLOON_BADGE_PROTRUSION,
        bottom: cy + halfH + 4,
      };
    });
    for (let i = 0; i < stageRects.length; i++) {
      const a = stageRects[i]!;
      expect(a.top).toBeGreaterThanOrEqual(safe.topSafeY);
      expect(a.bottom).toBeLessThanOrEqual(cam.height - safe.bottomSafeY);
      for (let j = i + 1; j < stageRects.length; j++) {
        const b = stageRects[j]!;
        const overlaps =
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        expect(overlaps).toBe(false);
      }
    }

    // 2) Live speakers low on desktop push upward when room exists
    const deskCam = new ArenaCamera();
    deskCam.resize(1280, 720);
    deskCam.camWorldX = 640;
    deskCam.camWorldY = 200;
    deskCam.activeScale = 1;
    const deskRec = createRecordingCtx();
    const lowActorsScript: StageBeatScript = {
      ...stackedScript,
      cues: [
        {
          ...stackedScript.cues[0]!,
          balloon: { ...stackedScript.cues[0]!.balloon!, speakerActorId: 'p_low1' },
        },
        {
          ...stackedScript.cues[1]!,
          balloon: { ...stackedScript.cues[1]!.balloon!, speakerActorId: 'p_low2' },
        },
      ],
    };
    const lowSnap = makeSnapshot({
      players: [
        makePlayer({ id: 'p_low1', x: 640, y: 420 }),
        makePlayer({ id: 'p_low2', x: 640, y: 420 }),
      ],
    });
    expect(drawStageScriptBalloons(deskRec.ctx, deskCam, lowSnap, lowActorsScript, 30, 'en')).toBe(
      2,
    );
    expect(deskRec.translates).toHaveLength(2);
    // Second balloon pushes UPWARD (smaller Y) since plenty of room exists below topSafeY
    expect(deskRec.translates[1]![1]).toBeLessThan(deskRec.translates[0]![1]);
    expect(deskRec.saveCount()).toBe(deskRec.restoreCount());
  });

  it('repulses and clamps all 8 simultaneous SpeechBubblePool slots inside viewport with zero overlap', () => {
    const rec = createRecordingCtx();
    const pool = new SpeechBubblePool();
    const viewport = { left: 100, right: 900, top: 50, bottom: 550 };

    for (let i = 0; i < 8; i++) {
      pool.push(
        {
          speakerId: `actor_${i}`,
          text: `Rally call #${i + 1} across the bridge!`,
          x: i < 4 ? 110 : 890,
          y: i < 4 ? 55 : 260,
          tone: i % 2 === 0 ? 'hero' : 'boss',
        },
        'en',
      );
    }

    pool.draw(rec.ctx, viewport);
    expect(pool.getActiveCount()).toBe(8);
    expect(rec.saveCount()).toBe(rec.restoreCount());
    expect(rec.fillStyles).toContain('#F5EDE0');
    expect(rec.fillStyles).toContain('#E6DAC4');

    const rects = pool.slots.map((s) => {
      const l = layoutWorldSpeechBubble(rec.ctx, s.text);
      const h = l.line2 ? 46 : 32;
      return {
        left: s.renderX - l.boxW * 0.5,
        right: s.renderX + l.boxW * 0.5,
        top: s.renderY - h * 0.5,
        bottom: s.renderY + h * 0.5,
      };
    });

    for (let i = 0; i < rects.length; i++) {
      const a = rects[i]!;
      expect(a.left).toBeGreaterThanOrEqual(viewport.left);
      expect(a.right).toBeLessThanOrEqual(viewport.right);
      expect(a.top).toBeGreaterThanOrEqual(viewport.top);
      expect(a.bottom).toBeLessThanOrEqual(viewport.bottom);
      for (let j = i + 1; j < rects.length; j++) {
        const b = rects[j]!;
        const overlaps =
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        expect(overlaps).toBe(false);
      }
    }
  });

  it('draws downward speech tail only when SpeechBubblePool slot matches a live ALIVE actor', () => {
    const viewport = { left: 0, right: 1200, top: 0, bottom: 600 };
    const liveHero = makePlayer({ id: 'h1', x: 400, y: 260, lifecycle: 'ALIVE' });

    const anchoredPool = new SpeechBubblePool();
    anchoredPool.push({ speakerId: 'h1', text: 'Stand firm!', tone: 'hero' }, 'en', 400, 180);
    anchoredPool.step(0.05, [liveHero], false);
    expect(anchoredPool.slots[0]?.hasAnchorActor).toBe(true);
    const anchoredRec = createRecordingCtx();
    anchoredPool.draw(anchoredRec.ctx, viewport);
    // Single-line bubble halfH = 16 -> tail tip sits at y = 16 + 9 = 25
    expect(anchoredRec.lineTos.some(([, ly]) => ly >= 24)).toBe(true);
    expect(anchoredRec.saveCount()).toBe(anchoredRec.restoreCount());

    const offscreenPool = new SpeechBubblePool();
    offscreenPool.push(
      { speakerId: 'warden_kael', text: 'Watch the flanks!', tone: 'chronicler' },
      'en',
      500,
      180,
    );
    offscreenPool.step(0.05, [liveHero], false);
    expect(offscreenPool.slots[0]?.hasAnchorActor).toBe(false);
    const offscreenRec = createRecordingCtx();
    offscreenPool.draw(offscreenRec.ctx, viewport);
    // Clean voice-box frame with zero downward tail tip
    expect(offscreenRec.lineTos).toHaveLength(0);
    expect(offscreenRec.saveCount()).toBe(offscreenRec.restoreCount());
  });
});
