import {
  getCampaignMission,
  isMainChapterId,
  isSideQuestId,
  normalizeCampaignMissionId,
} from '../campaign/missions.js';
import { DEFAULT_CAMPAIGN_MISSION_ID, DEFAULT_SIDE_QUEST_ID } from '../campaign/types.js';
import { DEFAULT_DIFFICULTY, normalizeDifficultyLevel } from '../difficulty.js';
import { normalizeMapId } from '../maps/types.js';
import { isPveMatchMode, type MatchMode } from '../rules.js';
import type { RoomConfig, RoomConfigPatchInput } from './common.js';

// ---------------------------------------------------------------------------
// Canonical PvE Room Configuration Normalization (Shared by Engine & Server)
// ---------------------------------------------------------------------------

/**
 * Pure, deterministic canonicalization for room configuration and lobby patches.
 */
export function canonicalizePveRoomConfig(
  config: RoomConfig,
  patch?: Partial<RoomConfig> | RoomConfigPatchInput,
): RoomConfig {
  const effectiveMatchMode: MatchMode = patch?.matchMode ?? config.matchMode;
  const rawDifficulty = patch?.difficulty ?? config.difficulty;
  const normalizedDifficulty =
    rawDifficulty !== undefined ? normalizeDifficultyLevel(rawDifficulty) : undefined;
  const sketchDisplayMode = patch?.sketchDisplayMode ?? config.sketchDisplayMode;

  if (!isPveMatchMode(effectiveMatchMode)) {
    const mapId = normalizeMapId(patch?.mapId ?? config.mapId);
    const rawMissionId = patch?.campaignMissionId ?? config.campaignMissionId;
    const campaignMissionId =
      rawMissionId !== undefined ? normalizeCampaignMissionId(rawMissionId) : undefined;
    return {
      ...config,
      matchMode: effectiveMatchMode,
      mapId,
      ...(normalizedDifficulty !== undefined ? { difficulty: normalizedDifficulty } : {}),
      ...(campaignMissionId !== undefined ? { campaignMissionId } : {}),
      ...(sketchDisplayMode !== undefined ? { sketchDisplayMode } : {}),
    };
  }

  let matchMode: MatchMode = effectiveMatchMode;
  let missionId = normalizeCampaignMissionId(
    patch?.campaignMissionId ?? config.campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
  );

  if (patch?.campaignMissionId !== undefined) {
    matchMode = isSideQuestId(missionId) ? 'pve_side_quest' : 'pve_campaign';
  } else if (matchMode === 'pve_side_quest') {
    if (!isSideQuestId(missionId)) {
      missionId = DEFAULT_SIDE_QUEST_ID;
    }
  } else if (matchMode === 'pve_campaign') {
    if (!isMainChapterId(missionId)) {
      if (patch?.matchMode === 'pve_campaign') {
        missionId = DEFAULT_CAMPAIGN_MISSION_ID;
      } else if (isSideQuestId(missionId)) {
        matchMode = 'pve_side_quest';
      } else {
        missionId = DEFAULT_CAMPAIGN_MISSION_ID;
      }
    }
  }

  const mission = getCampaignMission(missionId);
  return {
    ...config,
    matchMode,
    campaignMissionId: mission.id,
    mapId: mission.mapId,
    difficulty: normalizedDifficulty ?? DEFAULT_DIFFICULTY,
  };
}
