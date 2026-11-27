import {
  computeBumperContact,
  createMutablePlatformAabb,
  fillPlatformAabb,
  getPlatformAabb,
  isSpringContact,
  resolvePassThroughSurfaceY,
  type BumperContact,
  type MutablePlatformAabb,
  type PlatformAabb,
} from '@monkeys-law/shared';
import type { PlatformState } from '../world.js';

export {
  computeBumperContact,
  createMutablePlatformAabb,
  fillPlatformAabb,
  getPlatformAabb,
  isSpringContact,
  resolvePassThroughSurfaceY,
  type BumperContact,
  type MutablePlatformAabb,
  type PlatformAabb,
};

export function activateStageFixture(plat: PlatformState, flashSec: number): void {
  plat.state = 'active';
  plat.activeFlashTimer = flashSec;
}
