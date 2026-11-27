import type { MatchMachine } from '@monkeys-law/engine';
import type { HostLlmConfigRequest, LlmStatusSummary, ServerMessage } from '@monkeys-law/shared';
import type { LlmQuotaManager, RoomLlmKeyVault } from '../../api/llmQuota.js';

export interface RoomLlmStatusDeps {
  readonly roomId: string;
  readonly machine: MatchMachine;
  readonly quotaManager: LlmQuotaManager;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly getHostIp: () => string | null;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
}

/**
 * Owns safe `LLM_STATUS` summary generation, host BYOK key rotation/revocation
 * notifications, and `platform_free -> fallback_only` quota-exhaustion transitions.
 */
export class RoomLlmStatusTracker {
  private readonly deps: RoomLlmStatusDeps;
  private lastBroadcastMode: LlmStatusSummary['llmMode'] | null = null;

  constructor(deps: RoomLlmStatusDeps) {
    this.deps = deps;
  }

  getSummary(): LlmStatusSummary {
    return this.deps.quotaManager.getSafeStatusSummary({
      roomId: this.deps.roomId,
      matchId: this.deps.machine.getMatchId(),
      hostIp: this.deps.getHostIp(),
      vault: this.deps.llmKeyVault,
    });
  }

  setLastBroadcastMode(mode: LlmStatusSummary['llmMode']): void {
    this.lastBroadcastMode = mode;
  }

  setHostLlmConfig(config: HostLlmConfigRequest): LlmStatusSummary {
    const { rotated } = this.deps.llmKeyVault.set(config);
    return this.publishStatusAndRoomState(
      rotated
        ? 'Host rotated BYOK API key in volatile room memory.'
        : 'Host enabled BYOK AI mode for this room.',
    );
  }

  deleteHostLlmConfig(): LlmStatusSummary {
    const hadKey = this.deps.llmKeyVault.wipe('host_deleted');
    return this.publishStatusAndRoomState(
      hadKey ? 'Host revoked BYOK key from room memory.' : 'No BYOK key was active in room memory.',
    );
  }

  publishStatusAndRoomState(notice?: string): LlmStatusSummary {
    const llmStatus = this.getSummary();
    this.lastBroadcastMode = llmStatus.llmMode;
    this.deps.broadcast({ type: 'LLM_STATUS', llmStatus, ...(notice ? { notice } : {}) });
    this.deps.broadcastRoomState();
    return llmStatus;
  }

  broadcastAfterCompile(): void {
    const llmStatus = this.getSummary();
    const prevMode = this.lastBroadcastMode;
    this.lastBroadcastMode = llmStatus.llmMode;
    const exhaustedNow = prevMode === 'platform_free' && llmStatus.llmMode === 'fallback_only';
    this.deps.broadcast({
      type: 'LLM_STATUS',
      llmStatus,
      ...(exhaustedNow
        ? {
            notice:
              'Platform free daily quota exhausted — switched to Comedy Fallback Demo Mode. Host can inject a BYOK key anytime.',
          }
        : {}),
    });
  }
}
