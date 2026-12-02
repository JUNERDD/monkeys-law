import type {
  MapId,
  MapPropKind,
  PlatformKind,
  PlatformMaterial,
  PlatformState as SharedPlatformState,
  PlatformStyleTag,
  PropState as SharedPropState,
} from '@monkeys-law/shared';

export interface PlatformBlueprint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly kind: PlatformKind;
  readonly passThrough: boolean;
  readonly conveyorSpeed?: number;
  readonly tilt?: number;
  readonly moveAmpX?: number;
  readonly moveAmpY?: number;
  readonly moveFreq?: number;
  readonly movePhase?: number;
  readonly isSeesaw?: boolean;
  readonly bounceSpeed?: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly destructible?: boolean;
  readonly material?: PlatformMaterial;
  readonly styleTag?: PlatformStyleTag;
}

export interface InstantiatedPlatform {
  readonly id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  passThrough: boolean;
  vx: number;
  vy: number;
  state: SharedPlatformState;
  conveyorSpeed?: number;
  tilt?: number;
  hp?: number;
  maxHp?: number;
  destructible?: boolean;
  material?: PlatformMaterial;
  styleTag?: PlatformStyleTag;
  readonly originX: number;
  readonly originY: number;
  readonly moveAmpX?: number;
  readonly moveAmpY?: number;
  readonly moveFreq?: number;
  readonly movePhase?: number;
  readonly isSeesaw?: boolean;
  readonly bounceSpeed?: number;
  crumbleTimer: number;
  respawnTimer: number;
  rebuildTicks: number;
  activeFlashTimer: number;
  collapsedByZone?: boolean;
  sketchOwnerId?: string;
  sketchId?: string;
  sketchTtlTicks?: number;
  sketchReflects?: boolean;
  sketchSpringUsesLeft?: number;
}

export interface PropAnchorBlueprint {
  readonly anchorId: string;
  readonly kind: MapPropKind;
  readonly x: number;
  readonly y: number;
  readonly z?: number;
}

export interface InstantiatedProp {
  readonly id: string;
  readonly anchorId: string | null;
  readonly kind: MapPropKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  state: SharedPropState;
  fuseTicks: number;
  grounded: boolean;
  standingPlatformId: string | null;
  lastHitBy: string | null;
  corrupted?: boolean;
  z?: number;
  catapultCooldownSec?: number;
}

export interface StageSecretAlcove {
  readonly id: 'referee_tearoom';
  readonly wallPlatformId: string;
  readonly minX?: number;
  readonly maxX?: number;
  readonly minY: number;
  readonly maxY: number;
  readonly stashX: number;
  readonly stashY: number;
}

export interface StageLayout {
  readonly mapId: MapId;
  readonly platforms: readonly PlatformBlueprint[];
  readonly propAnchors: readonly PropAnchorBlueprint[];
  readonly secretAlcoves?: readonly StageSecretAlcove[];
}
