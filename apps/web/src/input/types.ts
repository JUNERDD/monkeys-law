import type { InputFrameMessage } from '@monkeys-law/shared';

export type InputFramePayload = Omit<InputFrameMessage, 'type'>;

export interface LocalAimSnapshot {
  readonly aimX: number;
  readonly aimY: number;
  readonly hasAim: boolean;
}

export interface LocalActionContext {
  readonly moveX: number;
  readonly moveY: number;
}

export interface InputControllerOptions {
  readonly onInputFrame: (frame: InputFramePayload) => void;
  readonly canEmitInput?: () => boolean;
  readonly getLocalPlayerScreenPos?: () => { x: number; y: number } | null;
  readonly onLocalJump?: (ctx?: LocalActionContext) => void;
  readonly onLocalAttack?: (ctx?: LocalActionContext) => void;
  readonly onLocalSpecial?: (ctx?: LocalActionContext) => void;
  readonly onLocalShield?: (ctx?: LocalActionContext) => void;
  readonly onLocalDownSkill?: (ctx?: LocalActionContext) => void;
  readonly onLocalUltimate?: (ctx?: LocalActionContext) => void;
  readonly onLocalThrowItem?: (ctx?: LocalActionContext) => void;
  readonly onUserGesture?: () => void;
  readonly tickMs?: number;
  readonly idleKeepaliveMs?: number;
}

export type RisingEdgeAction =
  | 'jump'
  | 'attack'
  | 'special'
  | 'shield'
  | 'downSkill'
  | 'ultimate'
  | 'throwItem';
