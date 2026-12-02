import { ENEMY_VISUAL_TIERS } from '../../campaign/enemyVisualRigTypes.js';
import { ARMOR_MAX_CAP_HP } from '../../constants/combat.js';
import type { PackedPlayer } from '../snapshot.js';
import { optMask, type BinaryReader, type BinaryWriter } from './io.js';

// ---------------------------------------------------------------------------
// Zero-Overhead Conditional `optExt: u16` Extension for PackedPlayer Wire Codec
// ---------------------------------------------------------------------------

export const PLAYER_BF_HAS_EXT_OPT_MASK = 1 << 10;
export const PLAYER_BF_RESERVED_MASK = 0xf800;
export const PLAYER_OPT_EXT_RESERVED_MASK = 0xfe00; // bits 0..8 used, bits 9..15 reserved

export function computePlayerOptExt(p: PackedPlayer): number {
  return optMask(
    p.awakenedTier,
    p.visualTier,
    p.rigPartMask,
    p.cutscenePose,
    p.veilGlitchPct,
    p.sealAuraMask,
    p.armorHp,
    p.maxArmorHp,
    p.armorBroken,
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
  if (p.armorHp !== undefined) w.num(p.armorHp);
  if (p.maxArmorHp !== undefined) w.num(p.maxArmorHp);
  if (p.armorBroken !== undefined) w.u8(p.armorBroken ? 1 : 0);
}

export function readPlayerOptExtFields(r: BinaryReader, p: PackedPlayer, optExt: number): void {
  if (optExt === 0) return;
  if (optExt & (1 << 0)) p.awakenedTier = r.u8(0, 2);
  if (optExt & (1 << 1)) p.visualTier = r.en(ENEMY_VISUAL_TIERS);
  if (optExt & (1 << 2)) p.rigPartMask = r.u16();
  if (optExt & (1 << 3)) p.cutscenePose = r.u8(0, 255);
  if (optExt & (1 << 4)) p.veilGlitchPct = r.ratio();
  if (optExt & (1 << 5)) p.sealAuraMask = r.u8(0, 0x3f);
  if (optExt & (1 << 6)) p.armorHp = r.numIn(0, ARMOR_MAX_CAP_HP);
  if (optExt & (1 << 7)) p.maxArmorHp = r.numIn(0, ARMOR_MAX_CAP_HP, true);
  if (optExt & (1 << 8)) p.armorBroken = r.u8(0, 1) === 1;
}
