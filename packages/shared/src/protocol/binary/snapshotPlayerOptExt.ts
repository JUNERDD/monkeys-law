import { ENEMY_VISUAL_TIERS } from '../../campaign/enemyVisualRigTypes.js';
import type { PackedPlayer } from '../snapshot.js';
import { optMask, type BinaryReader, type BinaryWriter } from './io.js';

// ---------------------------------------------------------------------------
// Zero-Overhead Conditional `optExt: u16` Extension for PackedPlayer Wire Codec
// ---------------------------------------------------------------------------

export const PLAYER_BF_HAS_EXT_OPT_MASK = 1 << 10;
export const PLAYER_BF_RESERVED_MASK = 0xf800;
export const PLAYER_OPT_EXT_RESERVED_MASK = 0xffc0; // bits 0..5 used, bits 6..15 reserved

export function computePlayerOptExt(p: PackedPlayer): number {
  return optMask(
    p.awakenedTier,
    p.visualTier,
    p.rigPartMask,
    p.cutscenePose,
    p.veilGlitchPct,
    p.sealAuraMask,
  );
}

export function writePlayerOptExtFields(w: BinaryWriter, p: PackedPlayer, optExt: number): void {
  if (optExt === 0) return;
  if (p.awakenedTier !== undefined) w.u8(p.awakenedTier);
  if (p.visualTier !== undefined) w.en(p.visualTier, ENEMY_VISUAL_TIERS);
  if (p.rigPartMask !== undefined) w.u16(p.rigPartMask);
  if (p.cutscenePose !== undefined) w.u8(p.cutscenePose);
  if (p.veilGlitchPct !== undefined) w.ratio(p.veilGlitchPct);
  if (p.sealAuraMask !== undefined) w.u8(p.sealAuraMask);
}

export function readPlayerOptExtFields(r: BinaryReader, p: PackedPlayer, optExt: number): void {
  if (optExt === 0) return;
  if (optExt & (1 << 0)) p.awakenedTier = r.u8(0, 2);
  if (optExt & (1 << 1)) p.visualTier = r.en(ENEMY_VISUAL_TIERS);
  if (optExt & (1 << 2)) p.rigPartMask = r.u16();
  if (optExt & (1 << 3)) p.cutscenePose = r.u8(0, 255);
  if (optExt & (1 << 4)) p.veilGlitchPct = r.ratio();
  if (optExt & (1 << 5)) p.sealAuraMask = r.u8(0, 0x3f);
}
