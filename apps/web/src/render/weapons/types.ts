export type WeaponDrawMode = 'icon' | 'held';

export interface WeaponDrawOptions {
  readonly mode: WeaponDrawMode;
  /** Base radius scale (`scaleR` for stage pedestals, fighter `radius` for held weapons). */
  readonly scale: number;
  /** Hand rotation angle in radians (used in `'held'` mode). */
  readonly angle: number;
  /** Active strike / fire frame flag (used in `'held'` mode). */
  readonly swinging: boolean;
  /** Active strike / muzzle fade `0..1` (used in `'held'` mode). */
  readonly swingFade: number;
  /** Animation clock in seconds. */
  readonly time: number;
  /** Optional graphics-tier upper cap for entity sprite cache raster scale. */
  readonly maxScale?: number;
}

export type WeaponVectorDrawer = (ctx: CanvasRenderingContext2D, opts: WeaponDrawOptions) => void;
