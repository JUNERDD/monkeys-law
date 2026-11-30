import type { PackedPveState, PveObjectiveSnapshot } from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { drawBeltObjectiveMarker } from '../render/arena/beltObjectiveMarker.js';
import { CombatAlertOverlays } from '../ui/banners/CombatAlertOverlays.js';
import { PveObjectiveHud } from '../ui/banners/PveObjectiveHud.js';
import { makePlayer } from './helpers/snapshotFixtures.js';
import { renderWithLocale } from './uiTestUtils.js';

const gate: PveObjectiveSnapshot = {
  kind: 'elimination',
  label: 'Breach the Castle Gate & Clear Foes',
  labelZh: '轰碎城门并消灭守军',
  focusX: 3380,
  focusY: 44,
  focusZ: 0,
  roadAction: 'break_gate',
  progress: 0,
  target: 7,
};

function roadState(objective: PveObjectiveSnapshot): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    isSideQuest: false,
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠堡垒',
    difficulty: 'normal',
    waveIndex: 2,
    totalWaves: 5,
    enemiesRemaining: 0,
    enemiesDefeatedTotal: 6,
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 30,
    stageStyle: 'belt_scroll',
    scrollBounds: {
      minX: 2050,
      maxX: 3480,
      locked: false,
      goArrow: false,
      zoneIndex: 1,
      totalZones: 5,
    },
    objective,
  };
}

function alerts(pveState: PackedPveState, x: number, z: number) {
  return createElement(CombatAlertOverlays, {
    phase: 'ROUND_ACTIVE',
    isPveActive: true,
    isBeltScrollHud: true,
    isMatchActivePhase: true,
    hasActiveBoss: false,
    suddenDeath: false,
    pveState,
    localPlayer: makePlayer({ x, z }),
    arenaEvents: [],
    toasts: [],
    connectionState: 'connected',
    errorBanner: null,
    onDismissError: () => undefined,
  });
}

describe('belt road objective cues', () => {
  it('directs the player toward an intact gate even when the encounter still has enemies', () => {
    const state = { ...roadState(gate), enemiesRemaining: 4 };
    const right = renderWithLocale('en', alerts(state, 3000, 0));
    expect(right).toContain('data-testid="road-objective-banner"');
    expect(right).toContain('data-direction="right"');
    expect(right).toContain('Break the castle gate');

    const up = renderWithLocale('zh-CN', alerts(state, 3300, 125));
    expect(up).toContain('data-direction="up"');
    expect(up).toContain('击破城门');

    const left = renderWithLocale('en', alerts(state, 3500, 0));
    expect(left).toContain('data-direction="left"');
  });

  it('renders a reinforcement timer without rendering a travel cue', () => {
    const state = roadState({
      kind: 'elimination',
      label: 'Reinforcements arrive in',
      labelZh: '援军抵达倒计时',
      progress: 3,
      target: 5,
      timeLeftSec: 2.8,
    });
    const hud = renderWithLocale('en', createElement(PveObjectiveHud, { pveState: state }));
    expect(hud).toContain('Reinforcements arrive in');
    expect(hud).toContain('3s');
    expect(renderWithLocale('en', alerts(state, 3000, 0))).not.toContain('objective-banner');
  });

  it('pins a required prop above its own depth lane', () => {
    const canvas = {
      save: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      restore: vi.fn(),
      globalAlpha: 1,
    };
    const state = roadState({
      ...gate,
      roadAction: 'shatter_crystal',
      focusX: 2980,
      focusY: 156,
      focusZ: 60,
    });
    drawBeltObjectiveMarker(
      canvas as unknown as CanvasRenderingContext2D,
      state,
      makePlayer({ x: 3200, z: 0 }),
      { left: 2400, right: 3600, top: 0, bottom: 500 },
    );
    expect(canvas.translate).toHaveBeenCalledWith(2980, 216);
    expect(canvas.rotate).toHaveBeenCalledWith(Math.PI / 2);
    expect(canvas.restore).toHaveBeenCalledOnce();
  });
});
