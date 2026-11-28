import type { CampaignCycle } from '../epochTypes.js';
import type { StageBeatScript } from '../stageBeatTypes.js';
import type { CampaignMissionId } from '../types.js';
import { ACT1_CUTSCENES } from './act1.js';
import { ACT2_CUTSCENES } from './act2.js';
import { ACT3_CUTSCENES } from './act3.js';
import { ACT4_CUTSCENES } from './act4.js';
import { ACT5_CUTSCENES } from './act5.js';

export { ACT1_CUTSCENES } from './act1.js';
export { ACT2_CUTSCENES } from './act2.js';
export { ACT3_CUTSCENES } from './act3.js';
export { ACT4_CUTSCENES } from './act4.js';
export { ACT5_CUTSCENES } from './act5.js';

// ---------------------------------------------------------------------------
// Unified Live 60fps StageBeatScript Registry (Chapters 1–20)
// ---------------------------------------------------------------------------

export const STAGE_BEAT_SCRIPTS_BY_MISSION: Readonly<
  Partial<Record<CampaignMissionId, readonly StageBeatScript[]>>
> = {
  ...ACT1_CUTSCENES,
  ...ACT2_CUTSCENES,
  ...ACT3_CUTSCENES,
  ...ACT4_CUTSCENES,
  ...ACT5_CUTSCENES,
};

export const ALL_STAGE_BEAT_SCRIPTS: readonly StageBeatScript[] = Object.values(
  STAGE_BEAT_SCRIPTS_BY_MISSION,
).flatMap((scripts) => scripts ?? []);

export const STAGE_BEAT_SCRIPT_BY_ID: Readonly<Record<string, StageBeatScript>> =
  Object.fromEntries(ALL_STAGE_BEAT_SCRIPTS.map((script) => [script.id, script]));

export function getStageBeatScriptById(id: string): StageBeatScript | undefined {
  return STAGE_BEAT_SCRIPT_BY_ID[id];
}

function matchesCycleCondition(
  condition: StageBeatScript['cycleCondition'],
  cycle: CampaignCycle,
): boolean {
  if (!condition || condition === 'both') {
    return true;
  }
  if (condition === 'cycle1_only') {
    return cycle === 'chronicle_1';
  }
  if (condition === 'cycle2_only') {
    return cycle === 'chronicle_2';
  }
  return cycle === 'convergence_act5';
}

export function getStageBeatScriptsForMission(
  missionId: CampaignMissionId,
  cycle: CampaignCycle = 'chronicle_1',
): readonly StageBeatScript[] {
  const scripts = STAGE_BEAT_SCRIPTS_BY_MISSION[missionId] ?? [];
  return scripts.filter((script) => matchesCycleCondition(script.cycleCondition, cycle));
}
