import type { ClientMessage, RoomConfigPatch, ServerMessage } from '@monkeys-law/shared';

export interface SoloWorkerInitEnvelope {
  readonly kind: 'init';
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly matchSeed?: number;
  readonly initialConfig?: RoomConfigPatch;
  readonly tickMs?: number;
}

export interface SoloWorkerDisposeEnvelope {
  readonly kind: 'dispose';
}

export interface SoloWorkerReadyEnvelope {
  readonly type: 'ready';
}

export type SoloWorkerInboundMessage =
  | SoloWorkerInitEnvelope
  | SoloWorkerDisposeEnvelope
  | ClientMessage;

export type SoloWorkerOutboundMessage = SoloWorkerReadyEnvelope | ServerMessage;
