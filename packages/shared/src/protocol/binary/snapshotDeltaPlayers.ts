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
import type { CachedPlayerStatic } from './snapshotDeltaTypes.js';
import {
  PLAYER_OPT_EXT_RESERVED_MASK,
  computePlayerOptExt,
  readPlayerOptExtFields,
  writePlayerOptExtFields,
} from './snapshotPlayerOptExt.js';

// ---------------------------------------------------------------------------
// Split Static / Dynamic Player Codec for `0x93` Roster Deduplication
// ---------------------------------------------------------------------------

const DELTA_HAS_EXT_OPT_MASK = 1 << 27;
const MAX_DYNAMIC_OPT_MASK = 0x0fffffff; // bits 0..26 dynamic + bit 27 HAS_EXT_OPT_MASK

export function writePlayerStatic(w: BinaryWriter, p: PackedPlayer): void {
  w.u8(
    bitMask(
      p.isBot,
      p.isHost,
      p.team !== undefined,
      p.role !== undefined,
      p.enemyKind !== undefined,
      p.pveWeaponId !== undefined,
      p.companionId !== undefined,
    ),
  );
  w.str(p.id);
  w.str(p.name);
  w.str(p.color);
  w.en(p.fighterId, FIGHTER_IDS);
  if (p.team !== undefined) w.en(p.team, COMBATANT_TEAMS);
  if (p.role !== undefined) w.en(p.role, COMBATANT_ROLES);
  if (p.enemyKind !== undefined) w.en(p.enemyKind, ENEMY_ARCHETYPE_IDS);
  if (p.pveWeaponId !== undefined) w.str(p.pveWeaponId);
  if (p.companionId !== undefined) w.str(p.companionId);
}

export function readPlayerStatic(r: BinaryReader): CachedPlayerStatic | null {
  const sf = r.mask8(7);
  const id = r.str(1, 64);
  const name = r.str(1, PLAYER_NAME_MAX_LEN);
  const color = r.str(4, 16);
  const fighterId = r.en(FIGHTER_IDS);
  const team = sf & 4 ? r.en(COMBATANT_TEAMS) : undefined;
  const role = sf & 8 ? r.en(COMBATANT_ROLES) : undefined;
  const enemyKind = sf & 16 ? r.en(ENEMY_ARCHETYPE_IDS) : undefined;
  const pveWeaponId = sf & 32 ? r.str(1, 64) : undefined;
  const companionId = sf & 64 ? r.str(1, 64) : undefined;
  if (r.failed) return null;
  return {
    id,
    name,
    color,
    fighterId,
    isBot: (sf & 1) !== 0,
    isHost: (sf & 2) !== 0,
    team,
    role,
    enemyKind,
    pveWeaponId,
    companionId,
  };
}

export function writePlayerDynamic(w: BinaryWriter, p: PackedPlayer): void {
  const optExt = computePlayerOptExt(p);
  w.u8(
    bitMask(
      p.connected,
      p.dashing,
      p.invertControls,
      p.slippery,
      p.impulseImmune,
      p.facing === 1,
      p.grounded,
      p.badgeEmoji !== null,
    ),
  );
  const dynOpt =
    optMask(
      p.upSpecialCooldownRatio,
      p.downSpecialCooldownRatio,
      p.ultimateCharge,
      p.ultimateActiveTicks,
      p.comboCount,
      p.comboDamage,
      p.activeWeaponKind,
      p.heldItemMaxUses,
      p.hp,
      p.maxHp,
      p.bossPhase,
      p.bossEnraged,
      p.downedReviveProgress,
      p.z,
      p.mana,
      p.maxMana,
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
    ) | (optExt !== 0 ? DELTA_HAS_EXT_OPT_MASK : 0);
  w.vu(dynOpt);
  if (optExt !== 0) w.u16(optExt);

  w.en(p.lifecycle, PLAYER_LIFECYCLES);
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
  if (p.hp !== undefined) w.num(p.hp);
  if (p.maxHp !== undefined) w.num(p.maxHp);
  if (p.bossPhase !== undefined) w.u8(p.bossPhase);
  if (p.bossEnraged !== undefined) w.u8(p.bossEnraged ? 1 : 0);
  if (p.downedReviveProgress !== undefined) w.ratio(p.downedReviveProgress);
  if (p.z !== undefined) w.num(p.z);
  if (p.mana !== undefined) w.num(p.mana);
  if (p.maxMana !== undefined) w.num(p.maxMana);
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

export function readPlayerDynamic(r: BinaryReader, stat: CachedPlayerStatic): PackedPlayer | null {
  const bf = r.u8();
  const opt = r.vu();
  if (!r.check(opt <= MAX_DYNAMIC_OPT_MASK)) return null;
  const hasOptExt = (opt & DELTA_HAS_EXT_OPT_MASK) !== 0;
  const optExt = hasOptExt ? r.u16() : 0;
  if (hasOptExt && !r.check(optExt !== 0 && (optExt & PLAYER_OPT_EXT_RESERVED_MASK) === 0)) {
    return null;
  }

  const lifecycle = r.en(PLAYER_LIFECYCLES);
  const actionState = r.en(PLAYER_ACTION_STATES);
  const attackDir = r.nullEn(ATTACK_DIRS);
  const heldItem = r.nullEn(MAP_PICKUP_KINDS);
  const koType = r.nullEn(KO_TYPES);
  const stocks = r.u8(0, MAX_PVE_HERO_STOCKS);
  const jumpsLeft = r.u8(0, 4);

  const p: PackedPlayer = {
    id: stat.id,
    name: stat.name,
    color: stat.color,
    isBot: stat.isBot,
    isHost: stat.isHost,
    connected: (bf & 1) !== 0,
    lifecycle,
    x: r.num(),
    y: r.num(),
    vx: r.num(),
    vy: r.num(),
    aimX: r.num(),
    aimY: r.num(),
    radius: r.numIn(0, Infinity, true),
    scale: r.numIn(0, Infinity, true),
    dashing: (bf & 2) !== 0,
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
    badgeEmoji: (bf & 128) !== 0 ? r.safeEmoji() : null,
    invertControls: (bf & 4) !== 0,
    slippery: (bf & 8) !== 0,
    impulseImmune: (bf & 16) !== 0,
    fighterId: stat.fighterId,
    stocks,
    facing: (bf & 32) !== 0 ? 1 : -1,
    grounded: (bf & 64) !== 0,
    jumpsLeft,
    actionState,
    attackDir,
    heldItem,
    koType,
  };

  if (stat.team !== undefined) p.team = stat.team;
  if (stat.role !== undefined) p.role = stat.role;
  if (stat.enemyKind !== undefined) p.enemyKind = stat.enemyKind;
  if (stat.pveWeaponId !== undefined) p.pveWeaponId = stat.pveWeaponId;
  if (stat.companionId !== undefined) p.companionId = stat.companionId;

  if (opt & (1 << 0)) p.upSpecialCooldownRatio = r.ratio();
  if (opt & (1 << 1)) p.downSpecialCooldownRatio = r.ratio();
  if (opt & (1 << 2)) p.ultimateCharge = r.numIn(0, ULTIMATE_CHARGE_MAX);
  if (opt & (1 << 3)) p.ultimateActiveTicks = r.vu();
  if (opt & (1 << 4)) p.comboCount = r.vu();
  if (opt & (1 << 5)) p.comboDamage = r.numIn(0);
  if (opt & (1 << 6)) p.activeWeaponKind = r.nullEn(MAP_PICKUP_KINDS);
  if (opt & (1 << 7)) p.heldItemMaxUses = r.vu();
  if (opt & (1 << 8)) p.hp = r.numIn(0);
  if (opt & (1 << 9)) p.maxHp = r.numIn(0, Infinity, true);
  if (opt & (1 << 10)) p.bossPhase = r.u8(1, 3);
  if (opt & (1 << 11)) p.bossEnraged = r.u8(0, 1) === 1;
  if (opt & (1 << 12)) p.downedReviveProgress = r.ratio();
  if (opt & (1 << 13)) p.z = r.num();
  if (opt & (1 << 14)) p.mana = r.numIn(0, 200);
  if (opt & (1 << 15)) p.maxMana = r.numIn(0, 200, true);
  if (opt & (1 << 16)) p.mountKind = r.en(PVE_MOUNT_KINDS);
  if (opt & (1 << 17)) p.titanTicks = r.vu();
  if (opt & (1 << 18)) p.potions = r.u8(0, 9);
  if (opt & (1 << 19)) p.tonics = r.u8(0, 9);
  if (opt & (1 << 20)) p.level = r.u8(1, 99);
  if (opt & (1 << 21)) p.lastAckSeq = r.vu();
  if (opt & (1 << 22)) p.speedMult = r.numIn(0, 10, true);
  if (opt & (1 << 23)) p.jumpMult = r.numIn(0, 10, true);
  if (opt & (1 << 24)) p.gravityMult = r.numIn(0, 10);
  if (opt & (1 << 25)) p.chalk = r.numIn(0, 100);
  if (opt & (1 << 26)) p.heldSketchId = r.str(1, 32);
  readPlayerOptExtFields(r, p, optExt);

  return r.failed ? null : p;
}
