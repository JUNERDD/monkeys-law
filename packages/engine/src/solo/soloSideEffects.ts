import type { ServerMessage } from '@monkeys-law/shared';
import type { MatchMachine } from '../state/matchMachine.js';
import type { CompiledRuleInput, MatchSideEffect } from '../state/types.js';
import { selectCuratedBossMutator, selectCuratedPvpRule } from './curatedModRuntime.js';
import {
  buildSoloBossBanter,
  buildSoloCrossroadsResolution,
  buildSoloOracleProphecy,
  pickSoloChaosBotWish,
} from './soloNarrative.js';
import { toCompiledSoloRule } from './types.js';

export interface SoloSideEffectOutcome {
  readonly roomStateChanged: boolean;
  readonly snapshotDirty: boolean;
}

const MAX_DISPATCH_PASSES = 16;

/**
 * Deterministic, synchronous side-effect coordinator for `SoloSessionHost`.
 * Resolves PvP wishes, Chaos Bot wishes, PvE Boss Mutators, Boss Banter, Crossroads
 * bargains, and Oracle prophecies using pure-TS curated rules and offline bilingual banks.
 */
export class SoloSideEffectCoordinator {
  private readonly roomId: string;
  private readonly machine: MatchMachine;
  private readonly emit: (msg: ServerMessage) => void;

  private readonly usedPvpRuleIds = new Set<string>();
  private readonly usedBossRuleIds = new Set<string>();
  private readonly usedBotWishes = new Set<string>();
  private modIdSeq = 0;

  constructor(roomId: string, machine: MatchMachine, emit: (msg: ServerMessage) => void) {
    this.roomId = roomId;
    this.machine = machine;
    this.emit = emit;
  }

  resetMatchState(): void {
    this.usedPvpRuleIds.clear();
    this.usedBossRuleIds.clear();
    this.usedBotWishes.clear();
  }

  nextRuleId(prefix: string): string {
    return `${prefix}_${++this.modIdSeq}`;
  }

  buildSyncFallbackRule(wishEpoch: string, playerId: string, index: number): CompiledRuleInput {
    const def = selectCuratedPvpRule(
      `${this.roomId}:${wishEpoch}:${playerId}:${index}`,
      undefined,
      this.usedPvpRuleIds,
    );
    this.usedPvpRuleIds.add(def.id);
    const slot = this.machine.getWishSlotStatuses().find((s) => s.playerId === playerId);
    return toCompiledSoloRule(def, {
      ruleId: this.nextRuleId('solo_fb'),
      authorId: playerId,
      authorName: slot?.playerName ?? 'Referee',
    });
  }

  dispatch(initialEffects: readonly MatchSideEffect[]): SoloSideEffectOutcome {
    let batch: MatchSideEffect[] = [...initialEffects];
    let roomStateChanged = false;
    let snapshotDirty = false;
    let pass = 0;

    while (batch.length > 0 && pass < MAX_DISPATCH_PASSES) {
      pass += 1;
      const deferredWishLocks: Extract<MatchSideEffect, { type: 'WISH_LOCKED' }>[] = [];
      const deferredBotWishStarts: Extract<MatchSideEffect, { type: 'WISH_PHASE_STARTED' }>[] = [];

      for (const effect of batch) {
        switch (effect.type) {
          case 'PHASE_CHANGED': {
            roomStateChanged = true;
            snapshotDirty = true;
            if (effect.to === 'LOBBY_WARMUP') {
              this.resetMatchState();
            }
            break;
          }

          case 'WISH_PHASE_STARTED': {
            this.emit({
              type: 'WISH_PROGRESS',
              wishEpoch: effect.wishEpoch,
              slots: [...effect.slots],
            });
            deferredBotWishStarts.push(effect);
            break;
          }

          case 'WISH_LOCKED': {
            deferredWishLocks.push(effect);
            break;
          }

          case 'WISH_PROGRESS': {
            this.emit({
              type: 'WISH_PROGRESS',
              wishEpoch: effect.wishEpoch,
              slots: [...effect.slots],
            });
            break;
          }

          case 'RULE_REVEAL': {
            roomStateChanged = true;
            snapshotDirty = true;
            this.emit({
              type: 'RULE_REVEAL',
              round: effect.round,
              cards: [...effect.cards],
              evictedRuleIds: [...effect.evictedRuleIds],
            });
            break;
          }

          case 'RULE_EVICTED': {
            roomStateChanged = true;
            this.emit({
              type: 'RULE_EVICTED',
              ruleId: effect.ruleId,
              slotIndex: effect.slotIndex,
              reason: effect.reason,
              title: effect.title,
              ...(effect.titleZh !== undefined ? { titleZh: effect.titleZh } : {}),
              ...(effect.monkeyPawNote !== undefined
                ? { monkeyPawNote: effect.monkeyPawNote }
                : {}),
              ...(effect.monkeyPawNoteZh !== undefined
                ? { monkeyPawNoteZh: effect.monkeyPawNoteZh }
                : {}),
            });
            break;
          }

          case 'PVE_BOSS_MUTATOR_REQUESTED': {
            if (this.handleBossMutator(effect)) {
              roomStateChanged = true;
              snapshotDirty = true;
            }
            break;
          }

          case 'PVE_BOSS_BANTER_REQUESTED': {
            if (this.handleBossBanter(effect)) {
              snapshotDirty = true;
            }
            break;
          }

          case 'PVE_CROSSROADS_BARGAIN_REQUESTED': {
            if (this.handleCrossroadsBargain(effect)) {
              roomStateChanged = true;
              snapshotDirty = true;
            }
            break;
          }

          case 'PVE_ORACLE_TRIGGERED': {
            const prophecy = buildSoloOracleProphecy(effect.missionId, effect.epoch);
            if (this.machine.applyOracleProphecy(effect.epoch, prophecy)) {
              roomStateChanged = true;
              snapshotDirty = true;
            }
            break;
          }

          case 'SKETCH_DEFINED': {
            this.emit({
              type: 'SKETCH_DEFINED',
              sketch: effect.sketch,
              ...(effect.peelX !== undefined ? { peelX: effect.peelX } : {}),
              ...(effect.peelY !== undefined ? { peelY: effect.peelY } : {}),
            });
            break;
          }

          case 'COMPILE_BUDGET_EXPIRED':
          case 'HOST_MIGRATED':
          case 'PLAYER_REMOVED':
          case 'BREAKER_TRIPPED':
          case 'PVE_WAVE_ADVANCED':
          case 'PVE_STORY_BRIEFING_REQUESTED':
            break;
        }
      }

      for (const started of deferredBotWishStarts) {
        if (this.triggerBotWishes(started)) {
          roomStateChanged = true;
        }
      }

      for (const locked of deferredWishLocks) {
        if (this.deliverLockedWish(locked)) {
          roomStateChanged = true;
          snapshotDirty = true;
        }
      }

      batch = this.machine.drainPendingSideEffects();
    }

    return { roomStateChanged, snapshotDirty };
  }

  private triggerBotWishes(
    effect: Extract<MatchSideEffect, { type: 'WISH_PHASE_STARTED' }>,
  ): boolean {
    let submittedAny = false;
    for (let i = 0; i < effect.slots.length; i++) {
      const slot = effect.slots[i];
      if (!slot || !slot.isBot || slot.status !== 'pending') continue;
      const wishText = pickSoloChaosBotWish(
        this.machine.world.matchSeed,
        this.machine.world.round,
        i,
        this.usedBotWishes,
      );
      this.usedBotWishes.add(wishText);
      const res = this.machine.submitWish(slot.playerId, wishText, effect.wishEpoch);
      if (res.ok) {
        submittedAny = true;
      }
    }
    return submittedAny;
  }

  private deliverLockedWish(effect: Extract<MatchSideEffect, { type: 'WISH_LOCKED' }>): boolean {
    const def = selectCuratedPvpRule(
      `${this.roomId}:${this.machine.world.matchSeed}:${effect.wishEpoch}:${effect.playerId}`,
      effect.text,
      this.usedPvpRuleIds,
    );
    this.usedPvpRuleIds.add(def.id);
    const compiled = toCompiledSoloRule(def, {
      ruleId: this.nextRuleId(`solo_r${Math.max(1, this.machine.world.round)}`),
      authorId: effect.playerId,
      authorName: effect.playerName,
      wishText: effect.text,
    });
    const delivered = this.machine.deliverCompiledWish(effect.wishEpoch, effect.playerId, compiled);
    return delivered.accepted;
  }

  private handleBossMutator(
    effect: Extract<MatchSideEffect, { type: 'PVE_BOSS_MUTATOR_REQUESTED' }>,
  ): boolean {
    const def = selectCuratedBossMutator(
      effect.bossId,
      `${this.roomId}:${this.machine.world.matchSeed}:${effect.epoch}`,
      this.usedBossRuleIds,
    );
    this.usedBossRuleIds.add(def.id);
    const compiled = toCompiledSoloRule(def, {
      ruleId: this.nextRuleId(`solo_boss_r${Math.max(1, effect.round)}`),
      authorId: `boss_${effect.bossId}`,
      authorName: effect.bossName,
    });

    const installed = this.machine.installBossMutator(effect.epoch, compiled);
    if (!installed) return false;

    const drained = this.machine.drainPendingSideEffects();
    const evictedRuleIds: string[] = [];
    for (const ev of drained) {
      if (ev.type === 'RULE_EVICTED') {
        evictedRuleIds.push(ev.ruleId);
        this.emit({
          type: 'RULE_EVICTED',
          ruleId: ev.ruleId,
          slotIndex: ev.slotIndex,
          reason: ev.reason,
          title: ev.title,
          ...(ev.titleZh !== undefined ? { titleZh: ev.titleZh } : {}),
          ...(ev.monkeyPawNote !== undefined ? { monkeyPawNote: ev.monkeyPawNote } : {}),
          ...(ev.monkeyPawNoteZh !== undefined ? { monkeyPawNoteZh: ev.monkeyPawNoteZh } : {}),
        });
      }
    }

    this.emit({
      type: 'RULE_REVEAL',
      round: Math.max(1, effect.round),
      cards: this.machine.getActiveRules(),
      evictedRuleIds,
    });
    return true;
  }

  private handleBossBanter(
    effect: Extract<MatchSideEffect, { type: 'PVE_BOSS_BANTER_REQUESTED' }>,
  ): boolean {
    const banter = buildSoloBossBanter({
      bossId: effect.bossId,
      bossActorId: effect.bossActorId,
      trigger: effect.trigger,
      epoch: effect.epoch,
    });
    return this.machine.applyBossBanter(effect.epoch, banter);
  }

  private handleCrossroadsBargain(
    effect: Extract<MatchSideEffect, { type: 'PVE_CROSSROADS_BARGAIN_REQUESTED' }>,
  ): boolean {
    const built = buildSoloCrossroadsResolution({
      encounterId: effect.encounterId,
      ...(effect.choiceId !== undefined ? { choiceId: effect.choiceId } : {}),
      ...(effect.customWishText !== undefined ? { customWishText: effect.customWishText } : {}),
      epoch: effect.epoch,
      hostPlayerId: this.machine.getHostPlayerId() ?? 'solo_player',
      nextRuleId: (prefix) => this.nextRuleId(prefix),
      usedRuleIds: this.usedPvpRuleIds,
    });
    if (built.ruleIdUsed) {
      this.usedPvpRuleIds.add(built.ruleIdUsed);
    }
    return this.machine.applyCrossroadsResolution(effect.epoch, built.input);
  }
}
