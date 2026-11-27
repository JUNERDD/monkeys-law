import type { ClientMessage, RoomConfigPatch } from '@monkeys-law/shared';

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

export type SoloWorkerInboundMessage =
  | SoloWorkerInitEnvelope
  | SoloWorkerDisposeEnvelope
  | ClientMessage;
