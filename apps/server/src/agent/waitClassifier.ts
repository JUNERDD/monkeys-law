import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MatchMachine } from '@monkeys-law/engine';
import {
  hash32,
  type AgentWakeReason,
  type GamePhase,
  type ParticipantRole,
} from '@monkeys-law/shared';

export const WAKE_PRIORITY: Readonly<Record<AgentWakeReason, number>> = {
  match_ended: 100,
  dm_curse_window: 95,
  wish_phase_open: 90,
  pve_intermission: 85,
  phase_changed: 80,
  stock_lost: 70,
  ultimate_ready: 65,
  dm_threat_ready: 60,
  high_tier_item_spawned: 55,
  tactical_checkpoint: 40,
  timeout: 10,
};

export function isTerminalMatchEnded(machine: MatchMachine, duelSingleChapter: boolean): boolean {
  const phase = machine.getPhase();
  if (phase === 'MATCH_AWARDS' || phase === 'CAMPAIGN_VICTORY') {
    return true;
  }
  const dmOutcome = machine.world.pve?.dmState?.matchOutcome;
  if (dmOutcome === 'heroes_victory' || dmOutcome === 'dm_victory') {
    return true;
  }
  if (phase === 'CAMPAIGN_DEFEAT' && duelSingleChapter) {
    return true;
  }
  if (phase === 'CHAPTER_COMPLETE' && duelSingleChapter) {
    return true;
  }
  return false;
}

export function computeCheckpointCadenceTicks(playerId: string): number {
  return 120 + ((hash32(0x9e3779b9, playerId) >>> 0) % 7) * 5;
}

export function classifyPhaseWakeReason(
  machine: MatchMachine,
  playerId: string,
  role: ParticipantRole,
  toPhase: GamePhase,
  duelSingleChapter: boolean,
): AgentWakeReason {
  if (isTerminalMatchEnded(machine, duelSingleChapter)) {
    return 'match_ended';
  }
  if (toPhase === 'WISH_PHASE' && machine.getPhase() === 'WISH_PHASE' && role === 'combatant') {
    const canWish = machine
      .getWishSlotStatuses()
      .some((s) => s.playerId === playerId && !s.submitted && s.status === 'pending');
    if (canWish || machine.getActiveRules().length > 0) {
      return 'wish_phase_open';
    }
  }
  if (
    toPhase === 'WORLD_MAP' ||
    toPhase === 'PVE_TOWN' ||
    toPhase === 'PVE_CROSSROADS' ||
    toPhase === 'WAVE_CLEAR' ||
    (toPhase === 'CHAPTER_COMPLETE' && !duelSingleChapter)
  ) {
    return role === 'pve_dm' ? 'phase_changed' : 'pve_intermission';
  }
  return 'phase_changed';
}

export function attachHttpAbortHook(
  req: IncomingMessage,
  res: ServerResponse,
  onAbort: () => void,
): { readonly alreadyAborted: boolean; readonly cleanup: () => void } {
  if (req.aborted || res.destroyed || res.writableEnded) {
    return { alreadyAborted: true, cleanup: () => {} };
  }
  let fired = false;
  const trigger = (): void => {
    if (fired || res.writableEnded) {
      return;
    }
    fired = true;
    cleanup();
    onAbort();
  };
  const cleanup = (): void => {
    req.removeListener('aborted', trigger);
    res.removeListener('close', trigger);
  };
  req.once('aborted', trigger);
  res.once('close', trigger);
  return { alreadyAborted: false, cleanup };
}
