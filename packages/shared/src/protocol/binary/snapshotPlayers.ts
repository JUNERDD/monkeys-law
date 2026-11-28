import { PVE_MOUNT_KINDS } from '../../campaign/lootDrops.js';
import { COMBATANT_ROLES, COMBATANT_TEAMS, ENEMY_ARCHETYPE_IDS } from '../../campaign/types.js';
import {
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_PVE_HERO_STOCKS,
  PLAYER_NAME_MAX_LEN,
  SHIELD_MAX_HP,
  ULTIMATE_CHARGE_MAX,
} from '../../constants/combat.js';
import { FIGHTER_IDS } from '../../fighters.js';
import { MAP_PICKUP_KINDS } from '../../maps/types.js';
import { ATTACK_DIRS, KO_TYPES, PLAYER_ACTION_STATES, PLAYER_LIFECYCLES } from '../common.js';
import type { PackedPlayer } from '../snapshot.js';
import { bitMask, optMask, type BinaryReader, type BinaryWriter } from './io.js';
import {
  PLAYER_BF_HAS_EXT_OPT_MASK,
  PLAYER_BF_RESERVED_MASK,
  PLAYER_OPT_EXT_RESERVED_MASK,
  computePlayerOptExt,
  readPlayerOptExtFields,
  writePlayerOptExtFields,
} from './snapshotPlayerOptExt.js';

export function writePackedPlayer(w: BinaryWriter, p: PackedPlayer): void {
  const optExt = computePlayerOptExt(p);
  w.str(p.id);
  w.str(p.name);
  w.str(p.color);
  w.u16(
    bitMask(
      p.isBot,
      p.isHost,
      p.connected,
      p.dashing,
      p.invertControls,
      p.slippery,
      p.impulseImmune,
      p.facing === 1,
      p.grounded,
      p.badgeEmoji !== null,
      optExt !== 0,
    ),
  );
  w.u32(
    optMask(
      p.upSpecialCooldownRatio,
      p.downSpecialCooldownRatio,
      p.ultimateCharge,
      p.ultimateActiveTicks,
      p.comboCount,
      p.comboDamage,
      p.activeWeaponKind,
      p.heldItemMaxUses,
      p.team,
      p.role,
      p.enemyKind,
      p.hp,
      p.maxHp,
      p.bossPhase,
      p.bossEnraged,
      p.downedReviveProgress,
      p.z,
      p.mana,
      p.maxMana,
      p.pveWeaponId,
      p.companionId,
      p.mountKind,
      p.titanTicks,
      p.potions,
      p.tonics,
      p.level,
      p.lastAckSeq,
      p.speedMult,
      p.jumpMult,
      p.gravityMult,
      p.chalk,
      p.heldSketchId,
    ),
  );
  if (optExt !== 0) w.u16(optExt);

  w.en(p.lifecycle, PLAYER_LIFECYCLES);
  w.en(p.fighterId, FIGHTER_IDS);
  w.en(p.actionState, PLAYER_ACTION_STATES);
  w.nullEn(p.attackDir, ATTACK_DIRS);
  w.nullEn(p.heldItem, MAP_PICKUP_KINDS);
  w.nullEn(p.koType, KO_TYPES);
  w.u8(p.stocks);
  w.u8(p.jumpsLeft);

  w.nums(p.x, p.y, p.vx, p.vy, p.aimX, p.aimY, p.radius, p.scale);
  w.ratio(p.dashCooldownRatio);
  w.ratio(p.abilityCooldownRatio);
  w.ratio(p.fallProgress);
  w.ratio(p.chargeRatio);
  w.nums(p.damagePct, p.shieldHp);
  w.vu(p.score);
  w.vu(p.actionTick);
  w.vu(p.hitstunTicks);
  w.vu(p.invulnTicks);
  w.vu(p.heldItemUses);
  if (p.badgeEmoji !== null) w.str(p.badgeEmoji);

  if (p.upSpecialCooldownRatio !== undefined) w.ratio(p.upSpecialCooldownRatio);
  if (p.downSpecialCooldownRatio !== undefined) w.ratio(p.downSpecialCooldownRatio);
  if (p.ultimateCharge !== undefined) w.num(p.ultimateCharge);
  if (p.ultimateActiveTicks !== undefined) w.vu(p.ultimateActiveTicks);
  if (p.comboCount !== undefined) w.vu(p.comboCount);
  if (p.comboDamage !== undefined) w.num(p.comboDamage);
  if (p.activeWeaponKind !== undefined) w.nullEn(p.activeWeaponKind, MAP_PICKUP_KINDS);
  if (p.heldItemMaxUses !== undefined) w.vu(p.heldItemMaxUses);
  if (p.team !== undefined) w.en(p.team, COMBATANT_TEAMS);
  if (p.role !== undefined) w.en(p.role, COMBATANT_ROLES);
  if (p.enemyKind !== undefined) w.en(p.enemyKind, ENEMY_ARCHETYPE_IDS);
  if (p.hp !== undefined) w.num(p.hp);
  if (p.maxHp !== undefined) w.num(p.maxHp);
  if (p.bossPhase !== undefined) w.u8(p.bossPhase);
  if (p.bossEnraged !== undefined) w.u8(p.bossEnraged ? 1 : 0);
  if (p.downedReviveProgress !== undefined) w.ratio(p.downedReviveProgress);
  if (p.z !== undefined) w.num(p.z);
  if (p.mana !== undefined) w.num(p.mana);
  if (p.maxMana !== undefined) w.num(p.maxMana);
  if (p.pveWeaponId !== undefined) w.str(p.pveWeaponId);
  if (p.companionId !== undefined) w.str(p.companionId);
  if (p.mountKind !== undefined) w.en(p.mountKind, PVE_MOUNT_KINDS);
  if (p.titanTicks !== undefined) w.vu(p.titanTicks);
  if (p.potions !== undefined) w.u8(p.potions);
  if (p.tonics !== undefined) w.u8(p.tonics);
  if (p.level !== undefined) w.u8(p.level);
  if (p.lastAckSeq !== undefined) w.vu(p.lastAckSeq);
  if (p.speedMult !== undefined) w.num(p.speedMult);
  if (p.jumpMult !== undefined) w.num(p.jumpMult);
  if (p.gravityMult !== undefined) w.num(p.gravityMult);
  if (p.chalk !== undefined) w.num(p.chalk);
  if (p.heldSketchId !== undefined) w.str(p.heldSketchId);
  writePlayerOptExtFields(w, p, optExt);
}

export function readPackedPlayer(r: BinaryReader): PackedPlayer | null {
  const id = r.str(1, 64);
  const name = r.str(1, PLAYER_NAME_MAX_LEN);
  const color = r.str(4, 16);
  const bf = r.u16();
  const opt = r.u32();
  if (!r.check((bf & PLAYER_BF_RESERVED_MASK) === 0)) return null;
  const hasOptExt = (bf & PLAYER_BF_HAS_EXT_OPT_MASK) !== 0;
  const optExt = hasOptExt ? r.u16() : 0;
  if (hasOptExt && !r.check(optExt !== 0 && (optExt & PLAYER_OPT_EXT_RESERVED_MASK) === 0)) {
    return null;
  }

  const lifecycle = r.en(PLAYER_LIFECYCLES);
  const fighterId = r.en(FIGHTER_IDS);
  const actionState = r.en(PLAYER_ACTION_STATES);
  const attackDir = r.nullEn(ATTACK_DIRS);
  const heldItem = r.nullEn(MAP_PICKUP_KINDS);
  const koType = r.nullEn(KO_TYPES);
  const stocks = r.u8(0, MAX_PVE_HERO_STOCKS);
  const jumpsLeft = r.u8(0, 4);

  const p: PackedPlayer = {
    id,
    name,
    color,
    isBot: (bf & 1) !== 0,
    isHost: (bf & 2) !== 0,
    connected: (bf & 4) !== 0,
    lifecycle,
    x: r.num(),
    y: r.num(),
    vx: r.num(),
    vy: r.num(),
    aimX: r.num(),
    aimY: r.num(),
    radius: r.numIn(0, Infinity, true),
    scale: r.numIn(0, Infinity, true),
    dashing: (bf & 8) !== 0,
    dashCooldownRatio: r.ratio(),
    abilityCooldownRatio: r.ratio(),
    fallProgress: r.ratio(),
    chargeRatio: r.ratio(),
    damagePct: r.numIn(DAMAGE_PCT_MIN, DAMAGE_PCT_MAX),
    shieldHp: r.numIn(0, SHIELD_MAX_HP),
    score: r.vu(),
    actionTick: r.vu(),
    hitstunTicks: r.vu(),
    invulnTicks: r.vu(),
    heldItemUses: r.vu(),
    badgeEmoji: (bf & 512) !== 0 ? r.safeEmoji() : null,
    invertControls: (bf & 16) !== 0,
    slippery: (bf & 32) !== 0,
    impulseImmune: (bf & 64) !== 0,
    fighterId,
    stocks,
    facing: (bf & 128) !== 0 ? 1 : -1,
    grounded: (bf & 256) !== 0,
    jumpsLeft,
    actionState,
    attackDir,
    heldItem,
    koType,
  };

  if (opt & (1 << 0)) p.upSpecialCooldownRatio = r.ratio();
  if (opt & (1 << 1)) p.downSpecialCooldownRatio = r.ratio();
  if (opt & (1 << 2)) p.ultimateCharge = r.numIn(0, ULTIMATE_CHARGE_MAX);
  if (opt & (1 << 3)) p.ultimateActiveTicks = r.vu();
  if (opt & (1 << 4)) p.comboCount = r.vu();
  if (opt & (1 << 5)) p.comboDamage = r.numIn(0);
  if (opt & (1 << 6)) p.activeWeaponKind = r.nullEn(MAP_PICKUP_KINDS);
  if (opt & (1 << 7)) p.heldItemMaxUses = r.vu();
  if (opt & (1 << 8)) p.team = r.en(COMBATANT_TEAMS);
  if (opt & (1 << 9)) p.role = r.en(COMBATANT_ROLES);
  if (opt & (1 << 10)) p.enemyKind = r.en(ENEMY_ARCHETYPE_IDS);
  if (opt & (1 << 11)) p.hp = r.numIn(0);
  if (opt & (1 << 12)) p.maxHp = r.numIn(0, Infinity, true);
  if (opt & (1 << 13)) p.bossPhase = r.u8(1, 3);
  if (opt & (1 << 14)) p.bossEnraged = r.u8(0, 1) === 1;
  if (opt & (1 << 15)) p.downedReviveProgress = r.ratio();
  if (opt & (1 << 16)) p.z = r.num();
  if (opt & (1 << 17)) p.mana = r.numIn(0, 200);
  if (opt & (1 << 18)) p.maxMana = r.numIn(0, 200, true);
  if (opt & (1 << 19)) p.pveWeaponId = r.str(1, 64);
  if (opt & (1 << 20)) p.companionId = r.str(1, 64);
  if (opt & (1 << 21)) p.mountKind = r.en(PVE_MOUNT_KINDS);
  if (opt & (1 << 22)) p.titanTicks = r.vu();
  if (opt & (1 << 23)) p.potions = r.u8(0, 9);
  if (opt & (1 << 24)) p.tonics = r.u8(0, 9);
  if (opt & (1 << 25)) p.level = r.u8(1, 99);
  if (opt & (1 << 26)) p.lastAckSeq = r.vu();
  if (opt & (1 << 27)) p.speedMult = r.numIn(0, 10, true);
  if (opt & (1 << 28)) p.jumpMult = r.numIn(0, 10, true);
  if (opt & (1 << 29)) p.gravityMult = r.numIn(0, 10);
  if (opt & (1 << 30)) p.chalk = r.numIn(0, 100);
  if (((opt >>> 31) & 1) !== 0) p.heldSketchId = r.str(1, 32);
  readPlayerOptExtFields(r, p, optExt);
  return r.failed ? null : p;
}
