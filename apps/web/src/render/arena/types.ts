import type { CameraMode, ParticlePreset, SensoryEvent, ServerSnapshot } from '@monkeys-law/shared';
import type { ResolvedGraphicsProfile } from '../graphicsSettings.js';

export type { ResolvedGraphicsProfile };

export type ExtendedParticlePreset =
  | ParticlePreset
  | 'enemy_death_burst'
  | 'boss_explosion_chain'
  | 'soul_ascend'
  | 'armor_shatter'
  | 'ko_blast_cannon'
  | 'loot_fountain'
  | 'magic_cast_burst'
  | 'level_up_pillar';

export interface BeltPlaneSpec {
  readonly minZ: number;
  readonly maxZ: number;
  readonly groundY: number;
}

export interface ViewportSafeInsets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface WorldBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export type LocalFeedbackKind = 'attack' | 'special' | 'ultimate';

export interface LocalActionPulse {
  readonly kind: LocalFeedbackKind;
  facing: 1 | -1;
  color: string;
  ageMs: number;
  readonly durationMs: number;
  springApplied: boolean;
}

export interface ArenaRenderer {
  resize(width: number, height: number, dpr?: number): void;
  setSafeInsets?(insets: ViewportSafeInsets): void;
  setLocale?(locale: 'en' | 'zh-CN'): void;
  setGraphicsProfile?(profile: ResolvedGraphicsProfile): void;
  getGraphicsProfile?(): ResolvedGraphicsProfile;
  setCurrentFps?(fps: number | null): void;
  setPacketLossPct?(lossPct: number | null): void;
  setCameraMode(mode: CameraMode): void;
  getCameraMode(): CameraMode;
  getCameraWorldPosition(): { x: number; y: number };
  ingestSensoryEvents(events: readonly SensoryEvent[], nowMs?: number): void;
  triggerLocalJumpFeedback(x: number, y: number, color: string): void;
  triggerLocalAttackFeedback(facing: 1 | -1, color: string): void;
  triggerLocalSpecialFeedback(facing: 1 | -1, color: string): void;
  triggerLocalUltimateFeedback?(facing: 1 | -1, color: string): void;
  screenToWorld(screenX: number, screenY: number): { x: number; y: number };
  worldToScreen(worldX: number, worldY: number): { x: number; y: number };
  render(
    frame: ServerSnapshot | null,
    nowMs: number,
    dtSec: number,
    localPlayerId: string | null,
  ): void;
  clearEffects(): void;
  dispose(): void;
}

export interface Particle {
  preset: ExtendedParticlePreset;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  emoji: string;
  age: number;
  life: number;
  rotation: number;
  spin: number;
  variant: number;
  endX: number;
  endY: number;
  hasEnd: boolean;
  exitU?: number;
  exitV?: number;
  exitHeld?: boolean;
  lavaWake?: 'entry' | 'steam';
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  life: number;
}

export interface ShakeState {
  intensity: number;
  remainingMs: number;
  totalMs: number;
  dirX: number;
  dirY: number;
}

export type ScreenFlashEdge = 'all' | 'left' | 'right' | 'top' | 'bottom';

export interface ScreenFlashState {
  remainingMs: number;
  totalMs: number;
  color: string;
  edge: ScreenFlashEdge;
  worldX: number;
  worldY: number;
  maxAlpha: number;
}
