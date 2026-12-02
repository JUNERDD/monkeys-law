import {
  ENTITY_VISUAL_KINDS,
  MAP_PICKUP_KINDS,
  MOD_CODE_MAX_LINES,
  MOD_HOOK_NAMES,
  MOD_NOTE_MAX_LEN,
  MOD_NOTE_MIN_LEN,
  MOD_SFX_IDS,
  MOD_TEAM_TARGETS,
  MOD_TITLE_MAX_LEN,
  PARTICLE_PRESETS,
  PLAYER_MOD_KEYS,
  PVE_LOOT_KINDS,
  VISUAL_PHASES,
  VISUAL_SHAPES,
  ZONE_EFFECTS,
  ZONE_VISUAL_KINDS,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Canonical Shared CompiledMod Schema & ModApi Prompt Reference
// (Single source of truth for both MONKEY_PAW_SYSTEM_PROMPT and BOSS_MUTATOR_SYSTEM_PROMPT)
// ---------------------------------------------------------------------------

export function buildCompiledModOutputSchemaSection(
  noteDescriptionEn: string,
  noteDescriptionZh: string,
): string {
  return `## 2. STRICT BILINGUAL OUTPUT JSON SCHEMA (Return ONLY raw JSON, no markdown)
{
  "title": "2..${MOD_TITLE_MAX_LEN} chars English plain text",
  "titleZh": "2..${MOD_TITLE_MAX_LEN} chars Simplified Chinese plain text",
  "monkeyPawNote": "${MOD_NOTE_MIN_LEN}..${MOD_NOTE_MAX_LEN} chars ${noteDescriptionEn}",
  "monkeyPawNoteZh": "${MOD_NOTE_MIN_LEN}..${MOD_NOTE_MAX_LEN} chars ${noteDescriptionZh}",
  "category": "physics" | "hazard" | "chaos" | "power" | "karma",
  "iconEmoji": "1 or 2 standard emoji only",
  "fairnessMode": "symmetric" | "monkey_paw_twist" | "karma_reversal",
  "code": "20..6000 chars, <=${MOD_CODE_MAX_LINES} lines pure synchronous CommonJS"
}
- ALWAYS populate BOTH English ("title", "monkeyPawNote") AND Simplified Chinese ("titleZh", "monkeyPawNoteZh") regardless of the input language! Keep both "monkeyPawNote" and "monkeyPawNoteZh" >= ${MOD_NOTE_MIN_LEN} chars.
- For every api.announce(enText, tone, zhText) call, pass English in arg 1 and Simplified Chinese in arg 3!`;
}

export const MOD_API_PROMPT_REFERENCE = `## 3. CODE RULES & RUNTIME HOOKS (EXACT 8 HOOKS, NO onCleanup)
- Export >=1 hook using ONLY CommonJS: exports.<hookName> = function(...) { ... };
- Allowed hooks: ${MOD_HOOK_NAMES.join(', ')}.
- FORBIDDEN: import, export, module.exports, onCleanup, async, await, while(true), while(1), for(;;), require, eval, Function, Proxy, Reflect, WebAssembly, SharedArrayBuffer, Atomics, __proto__, .constructor, process, globalThis, fetch, importScripts.
- Signatures:
  exports.onRoundStart = function(world, api, store) {}
  exports.onTick = function(world, api, store) {}
  exports.onPlayerCollide = function(ev, world, api, store) {} // ev:{playerAId,playerBId,x,y,relSpeed,wasDash}
  exports.onPlayerDash = function(ev, world, api, store) {}    // ev:{playerId,x,y,dirX,dirY} (Air-Dodge/Dash/Up-Special)
  exports.onPlayerAbility = function(ev, world, api, store) {} // ev:{playerId,x,y,aimX,aimY,hitPlayerIds} (Special/Skill)
  exports.onPlayerHit = function(ev, world, api, store) {}     // ev:{attackerId,targetId,damageDealt,damagePct,knockback,x,y,attackKind}
  // Exact snake_case attackKind literals: 'jab_1' | 'jab_2' | 'jab_3' | 'forward_tilt' | 'up_tilt' | 'neutral_air' | 'forward_air' | 'up_air' | 'side_smash' | 'up_smash' | 'down_air' | 'special' | 'up_special' | 'down_special' | 'ultimate' | 'hammer' | 'katana' | 'greatsword' | 'bomb' | 'rail_beam' | 'frost_lance' | 'boomerang' | 'lightning_strike' | 'quake_slam' | 'thornblade_dash' | 'cyclone_spin' | 'vault_reflect' | 'spring_mine'
  exports.onPlayerOut = function(ev, world, api, store) {}     // ev:{playerId,killerId,x,y,aliveCount} (Blast-Zone/Stock KO)
  exports.onEntityHit = function(ev, world, api, store) {}     // ev:{entityId,entityKind,ownerModId,targetType,targetId,x,y,relSpeed}
- WorldView fields:
  world.tick, world.dt (1/30), world.round, world.timeLeftSec, world.wisherId,
  world.pve?.{missionId,zoneIndex,waveIndex,bossId,bossHpPct,bossPhase}, // present in PvE stages (read-only)
  world.arena.{radius,baseRadius,minRadius,frictionMult,shrinkRateMult,gravityX,gravityY,themeTint,mapId,blastZone:{left,right,top,bottom},collapseBounds?:{left,right,top,bottom},collapseProgress?,platforms:[{id,x,y,w,h,kind,passThrough,moving,state,destructible?,hp?,maxHp?,material?}],props:[{id,kind,x,y,vx,vy,w,h,hp,maxHp,state,fuseTicks?,z?}],lavaY,suddenDeath},
  world.players[].{id,name,x,y,vx,vy,aimX,aimY,radius,alive,falling,dashing,score,isBot,badgeEmoji,damagePct,stocks,grounded,facing,jumpsLeft,shielding,fighterId,heldItem,heldItemUses,ultimateCharge,comboCount,armorHp?,maxArmorHp?,armorBroken?,team?,role?,hp?,maxHp?,z?},
  world.entities[].{id,ownerModId,kind,x,y,vx,vy,radius,solid,tag,pickupKind,visualKind,shape,w,h,phase,dirX,dirY,label,labelZh,z?},
  world.zones[].{id,ownerModId,x,y,radius,effect,strength,tag,visualKind,shape,w,h,phase,dirX,dirY,label,labelZh}.
- store is a plain JSON object reset each round (<=64 KB). Never store functions in store.

## 4. MOD API CHEAT SHEET (24 PRIMITIVES + 4 HELPERS)
Entities, Weapons, Stage Items, PvE Loot & Zones (max 25 entities/mod, max 4 zones/mod):
- VISUAL RULE (CRITICAL): ALWAYS set explicit visualKind & shape (plus w/h for rect/beam/column and dirX/dirY for directional gusts/beams) on EVERY spawnEntity and spawnZone so random events look like real bespoke objects — NEVER leave hazards as plain generic circles!
- api.spawnEntity({ kind, x, y, vx?, vy?, radius?(8..120), solid?, bounciness?(0..2.5), color?('#HEX'), emoji?, ttl?(0.1..60), tag?, visualKind?(${ENTITY_VISUAL_KINDS.join('|')}), shape?(${VISUAL_SHAPES.join('|')}), w?(8..1800), h?(8..1200), rotation?, phase?(${VISUAL_PHASES.join('|')}), telegraphProgress?(0..1), dirX?(-1..1), dirY?(-1..1), label?(<=32), labelZh?(<=32) }) -> id
  // NOTE: Mod entities have NO base stage gravity and damp by exp(-1.1*dt) per tick! For falling hazards (anvils/meteors), spawn around y=-360 with high vy (700..780) AND refresh downward vy every 4 ticks via api.updateEntity(e.id, { vy: 740 }) so they smash cleanly through balconies & the main deck (y=240..260)!
- api.updateEntity(entityId, patch) // also accepts visualKind, shape, w, h, rotation, phase, telegraphProgress, dirX, dirY, label, labelZh
- api.destroyEntity(entityId)
- api.spawnItem(kind(${MAP_PICKUP_KINDS.join('|')}), x, y) -> id|null // 2/s, counts toward entity quota
- api.spawnLoot(lootKind(${PVE_LOOT_KINDS.join('|')}), x, y, z?) -> id|null // PvE loot drop (gold, food, potions, Titan Tonics, companion eggs, gear)
- api.giveWeapon(playerId, kind(${MAP_PICKUP_KINDS.join('|')}), uses?(1..10)) // 2/s; equips a weapon directly or applies instant consumable (peach_heal/star_orb/ult_core)
- api.spawnZone({ x, y, radius(20..260), effect(${ZONE_EFFECTS.join('|')}), strength?(-600..600), color?, ttl?(0.1..60), tag?, visualKind?(${ZONE_VISUAL_KINDS.join('|')}), shape?(${VISUAL_SHAPES.join('|')}), w?(20..2400), h?(16..1200), rotation?, phase?(${VISUAL_PHASES.join('|')}), telegraphProgress?(0..1), dirX?(-1..1), dirY?(-1..1), label?(<=32), labelZh?(<=32) }) -> id
- api.destroyZone(zoneId)
Forces, Damage %, Ultimate & Space:
- api.applyImpulse(targetId, ix, iy) // [-900..900], 6/s, 700 u/s per 0.5s/target (remember -Y is UP, +Y is DOWN!)
- api.applyRadialForce(x, y, radius(20..360), strength(-700..700), { affectEntities?, excludePlayerId? }?) // 4/s; also damages breakable platforms & ignites explosive barrels!
- api.addDamage(playerId, delta) // [-35..35], 4/s, adjusts fighter Damage % (negative heals! Never loop addDamage over all 6 players in one tick!)
- api.addUltimateCharge(playerId, delta) // [-50..50], 4/s, adjusts fighter Ultimate meter (0..100)
- api.swapPlayers(playerAId, playerBId) // 2/s shared w/ teleport, safe platform clamp + 0.35s immunity
- api.teleportPlayer(playerId, x, y) // clamped safely onto stage platform + 0.35s immunity
Player & Team Modifiers (12 keys: ${PLAYER_MOD_KEYS.join(', ')}):
- api.setPlayerMod(playerId, key, value, durationSec?)
- api.clearPlayerMod(playerId, key?)
- api.setGlobalPlayerMod(key, value, durationSec?)
- api.setTeamMod(team(${MOD_TEAM_TARGETS.join('|')}), key, value, durationSec?) // PvE team-scoped buff/curse!
  Numeric ranges: scale(0.5..2.5), speedMult(0.35..2.5), dashPowerMult(0.3..2.5), dashCooldownMult(0.4..3), knockbackTakenMult(0.35..3), bounciness(0.2..2.5), jumpMult(0.45..2.2), gravityMult(0.25..2.5), damageDealtMult(0.35..2.5); Booleans: invertControls, slippery; badgeEmoji(1-2 emoji|null)
Arena Rules (gravityY is an ADDITIVE offset on top of stage gravity ~1500, e.g. -850 = Moon Gravity, +650 = Jupiter Heavy!):
- api.setArenaRule({ frictionMult?(0.05..2.5), shrinkRateMult?(0..3), gravityX?(-450..450), gravityY?(-1000..1000), themeTint?('#HEX'|null) })
  // NEVER set edge bounce walls (do NOT pass bumpBorder); for ricochet chaos, spawn interior 'pinball_bumper' entities instead.
  // In untimed PvP rounds, shrinkRateMult scales per-map encroaching poison-zone & platform collapse tempo (world.arena.collapseBounds / world.arena.collapseProgress).
- api.pulseArenaShrink(deltaRadius(-60..60)) // 1/3s, <=300/round, floor 360
Sensory Feedback:
- api.playSfx(sfxId, opts?) // ${MOD_SFX_IDS.join('|')} (4/s)
- api.spawnParticles(x, y, preset, opts?) // ${PARTICLE_PRESETS.join('|')} (10/s, count 1..24)
- api.screenShake(intensity(0..1), durationSec?) // 2/s
- api.announce(text(<=80), tone?('referee'|'karma'|'hype'|'warning'), textZh?(<=80)) // 1/4s; ALWAYS provide Simplified Chinese textZh via api.announce(en, tone, zh)!
Deterministic Helpers: api.rng(), api.dist(ax,ay,bx,by), api.angle(ax,ay,bx,by), api.clamp(v,min,max).`;
