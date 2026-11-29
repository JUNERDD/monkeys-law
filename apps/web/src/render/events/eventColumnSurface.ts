import {
  getEventColumnSurfaceOffset,
  type PackedEntity,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

export type ColumnSurfaceScene = Pick<ServerSnapshot, 'arena' | 'arenaEvents' | 'zones'>;
export type ColumnSilhouetteDrawer = (
  ...args: [
    ...Parameters<EntitySilhouetteDrawer>,
    piercesPlatform?: boolean,
    scene?: ColumnSurfaceScene,
  ]
) => void;

export function getColumnSurfaceOffset(
  ent: PackedEntity,
  beltGroundY?: number,
  scene?: ColumnSurfaceScene,
): number | undefined {
  return getEventColumnSurfaceOffset(
    ent,
    beltGroundY,
    scene?.arena,
    scene?.arenaEvents,
    scene?.zones,
  );
}
