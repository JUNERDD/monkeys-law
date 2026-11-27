import { describe, expect, it } from 'vitest';
import {
  COMPANION_CATALOG,
  COMPANION_IDS,
  CROSSROADS_ENCOUNTER_IDS,
  ClientMessageSchema,
  DEFAULT_PVE_WEAPON_ID,
  ForgedPveGearSchema,
  MAIN_CHAPTER_IDS,
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  PVE_ARMORY_WEAPONS,
  PVE_ARMORY_WEAPON_IDS,
  PVE_CROSSROADS_ENCOUNTERS,
  PVE_KINGDOMS,
  PVE_LOOT_CATALOG,
  PVE_LOOT_KINDS,
  PVE_MOUNT_CATALOG,
  PVE_MOUNT_KINDS,
  PVE_SCROLL_STAGES,
  PVE_WORLD_MAP_NODES,
  PVE_WORLD_MAP_NODE_IDS,
  SensoryEventSchema,
  SetTeamModCommandSchema,
  SpawnLootCommandSchema,
  WORLD_COORD_MAX,
  getCompanionDef,
  getCrossroadsEncounter,
  getEnemyArchetype,
  getInitialUnlockedMapNodeIds,
  getPveArmoryWeapon,
  getPveLootDef,
  getPveMountDef,
  getPveScrollStage,
  getWorldMapNode,
  isCampaignMissionId,
  isMainChapterId,
  type ModApi,
  type ModCommand,
  type WorldView,
} from '../index.js';

describe('2.5D Belt-Scroll PvE Catalogs (Companions, Armory, Loot/Mounts, Scroll Stages, World Map, Crossroads)', () => {
  it('validates all 8 Spirit Companions, 18 Persistent Armory Weapons, 9 Loot Drops, and 4 Battle Mounts', () => {
    expect(COMPANION_IDS).toHaveLength(8);
    expect(COMPANION_CATALOG).toHaveLength(8);
    for (const companion of COMPANION_CATALOG) {
      expect(getCompanionDef(companion.id)).toBe(companion);
      expect(companion.name.trim().length).toBeGreaterThan(0);
      expect(companion.nameZh.trim().length).toBeGreaterThan(0);
      expect(companion.description.trim().length).toBeGreaterThan(0);
      expect(companion.descriptionZh.trim().length).toBeGreaterThan(0);
      expect(isMainChapterId(companion.unlockStageId)).toBe(true);
      expect(companion.shopCost).toBeGreaterThan(0);
    }

    expect(PVE_ARMORY_WEAPON_IDS).toHaveLength(18);
    expect(PVE_ARMORY_WEAPONS).toHaveLength(18);
    expect(DEFAULT_PVE_WEAPON_ID).toBe('rusty_cleaver');
    const pickupSet = new Set<string>(MAP_PICKUP_KINDS);
    for (const weapon of PVE_ARMORY_WEAPONS) {
      expect(getPveArmoryWeapon(weapon.id)).toBe(weapon);
      expect(weapon.name.trim().length).toBeGreaterThan(0);
      expect(weapon.nameZh.trim().length).toBeGreaterThan(0);
      expect(weapon.description.trim().length).toBeGreaterThan(0);
      expect(weapon.descriptionZh.trim().length).toBeGreaterThan(0);
      expect(pickupSet.has(weapon.renderWeaponKind)).toBe(true);
      expect(weapon.levelReq).toBeGreaterThanOrEqual(1);
      expect(weapon.levelReq).toBeLessThanOrEqual(12);
    }

    expect(PVE_LOOT_KINDS).toHaveLength(9);
    expect(PVE_LOOT_CATALOG).toHaveLength(9);
    for (const loot of PVE_LOOT_CATALOG) {
      expect(getPveLootDef(loot.id)).toBe(loot);
      expect(loot.nameZh.trim().length).toBeGreaterThan(0);
    }

    expect(PVE_MOUNT_KINDS).toHaveLength(4);
    expect(PVE_MOUNT_CATALOG).toHaveLength(4);
    for (const mount of PVE_MOUNT_CATALOG) {
      expect(getPveMountDef(mount.id)).toBe(mount);
      expect(mount.speedMult).toBeGreaterThan(1);
      expect(mount.nameZh.trim().length).toBeGreaterThan(0);
    }
  });

  it('validates all 12 Belt-Scroll Stages with monotonic zones, valid bounds, props, mounts, and spawns', () => {
    expect(PVE_SCROLL_STAGES).toHaveLength(12);
    const propKindSet = new Set<string>(MAP_PROP_KINDS);
    const mountKindSet = new Set<string>(PVE_MOUNT_KINDS);

    for (const chapterId of MAIN_CHAPTER_IDS) {
      const stage = getPveScrollStage(chapterId);
      expect(stage.missionId).toBe(chapterId);
      expect(stage.stageWidth).toBeGreaterThanOrEqual(5400);
      expect(stage.stageWidth).toBeLessThanOrEqual(7800);
      expect(stage.stageWidth).toBeLessThanOrEqual(WORLD_COORD_MAX);
      expect(stage.beltPlane.minZ).toBe(-140);
      expect(stage.beltPlane.maxZ).toBe(140);
      expect(stage.beltPlane.groundY).toBe(220);
      expect(stage.zones.length).toBeGreaterThanOrEqual(3);
      expect(stage.zones.length).toBeLessThanOrEqual(4);

      let prevTrigger = -1;
      for (let i = 0; i < stage.zones.length; i++) {
        const z = stage.zones[i]!;
        expect(z.zoneIndex).toBe(i);
        expect(z.triggerX).toBeGreaterThan(prevTrigger);
        prevTrigger = z.triggerX;
        expect(z.lockMinX).toBeLessThan(z.triggerX);
        expect(z.triggerX).toBeLessThan(z.lockMaxX);
        expect(z.lockMaxX).toBeLessThanOrEqual(stage.stageWidth);
        if (z.gateX !== undefined) {
          expect(z.gateX).toBeGreaterThanOrEqual(z.lockMinX);
          expect(z.gateX).toBeLessThanOrEqual(z.lockMaxX);
        }
        for (const p of z.props) {
          expect(propKindSet.has(p.kind)).toBe(true);
          expect(p.z).toBeGreaterThanOrEqual(stage.beltPlane.minZ);
          expect(p.z).toBeLessThanOrEqual(stage.beltPlane.maxZ);
        }
        for (const m of z.mounts) {
          expect(mountKindSet.has(m.kind)).toBe(true);
        }
        expect(z.spawns.length).toBeGreaterThanOrEqual(1);
        for (const s of z.spawns) {
          expect(getEnemyArchetype(s.archetypeId)).toBeDefined();
        }
      }
      expect(stage.zones[stage.zones.length - 1]?.kind).toBe('boss_arena');
    }
  });

  it('validates the Kingdom Overworld Map DAG (12 stages, 3 shops, 3 crossroads, 4 shrines) and 12 Crossroads Encounters', () => {
    expect(PVE_KINGDOMS).toHaveLength(4);
    expect(PVE_WORLD_MAP_NODE_IDS).toHaveLength(22);
    expect(PVE_WORLD_MAP_NODES).toHaveLength(22);
    expect(getInitialUnlockedMapNodeIds()).toEqual(['node_ch1_keep']);

    const counts = { stage: 0, shop: 0, crossroads: 0, shrine: 0 };
    const nodeIds = new Set<string>(PVE_WORLD_MAP_NODE_IDS);
    for (const node of PVE_WORLD_MAP_NODES) {
      expect(getWorldMapNode(node.id)).toBe(node);
      counts[node.kind]++;
      expect(node.x).toBeGreaterThan(0);
      expect(node.x).toBeLessThan(1);
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(1);
      expect(node.title.trim().length).toBeGreaterThan(0);
      expect(node.titleZh.trim().length).toBeGreaterThan(0);
      expect(node.subtitle.trim().length).toBeGreaterThan(0);
      expect(node.subtitleZh.trim().length).toBeGreaterThan(0);
      for (const parent of node.parentIds) {
        expect(nodeIds.has(parent)).toBe(true);
      }
      if (node.kind === 'stage' || node.kind === 'shrine') {
        expect(isCampaignMissionId(node.missionId)).toBe(true);
      }
    }
    expect(counts).toEqual({ stage: 12, shop: 3, crossroads: 3, shrine: 4 });

    expect(CROSSROADS_ENCOUNTER_IDS).toHaveLength(12);
    expect(PVE_CROSSROADS_ENCOUNTERS).toHaveLength(12);
    for (const enc of PVE_CROSSROADS_ENCOUNTERS) {
      expect(getCrossroadsEncounter(enc.id)).toBe(enc);
      expect(enc.npcNameZh.trim().length).toBeGreaterThan(0);
      expect(enc.promptZh.trim().length).toBeGreaterThan(0);
      expect(enc.wishHintZh.trim().length).toBeGreaterThan(0);
      expect(enc.choices).toHaveLength(2);
      for (const ch of enc.choices) {
        expect(ch.labelZh.trim().length).toBeGreaterThan(0);
        expect(ch.fallbackOutcome.summaryZh.trim().length).toBeGreaterThan(0);
        if (ch.fallbackOutcome.forgedGear) {
          expect(ForgedPveGearSchema.safeParse(ch.fallbackOutcome.forgedGear).success).toBe(true);
        }
      }
      if (enc.defaultCustomFallbackOutcome.forgedGear) {
        expect(
          ForgedPveGearSchema.safeParse(enc.defaultCustomFallbackOutcome.forgedGear).success,
        ).toBe(true);
      }
    }
  });

  it('validates new PvE ClientMessages, v2 SYNC_CAMPAIGN_PROGRESS, SensoryEvents, and PvE Mod API contracts', () => {
    const validMessages = [
      { type: 'SELECT_MAP_NODE', nodeId: 'node_ch1_keep' },
      { type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' },
      { type: 'ALLOCATE_STAT_POINT', stat: 'str' },
      { type: 'EQUIP_PVE_LOADOUT', weaponId: 'molten_greatsword', companionId: 'pippin_jay' },
      { type: 'EQUIP_PVE_LOADOUT', companionId: null },
      { type: 'BUY_SHOP_ITEM', itemKind: 'potion_heal' },
      { type: 'BUY_SHOP_ITEM', itemKind: 'armory_weapon', itemId: 'goblin_boomhammer' },
      { type: 'SUBMIT_CROSSROADS_BARGAIN', choiceId: 'buy_spicy_cleaver' },
      { type: 'SUBMIT_CROSSROADS_BARGAIN', customWishText: 'Make a blazing giant fork!' },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids'],
        completedSideQuests: [],
        discoveredSecrets: ['easter_golden_paw'],
        schemaVersion: 2,
        partyGold: 320,
        unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep', 'node_ch1b_rapids'],
        completedNodeIds: ['node_ch1_keep'],
      },
    ] as const;

    for (const msg of validMessages) {
      expect(ClientMessageSchema.safeParse(msg).success).toBe(true);
    }

    // Empty bargain without choiceId or customWishText is rejected
    expect(ClientMessageSchema.safeParse({ type: 'SUBMIT_CROSSROADS_BARGAIN' }).success).toBe(
      false,
    );
    expect(
      ClientMessageSchema.safeParse({ type: 'SUBMIT_CROSSROADS_BARGAIN', customWishText: '   ' })
        .success,
    ).toBe(false);

    // KO burst & speech bubble sensory events
    expect(
      SensoryEventSchema.safeParse({
        k: 'ko_burst',
        x: 100,
        y: 120,
        vx: 300,
        vy: -250,
        radius: 28,
        color: '#EF4444',
        role: 'boss',
        deathStyle: 'boss_cataclysm',
        enemyKind: 'warden_crag',
      }).success,
    ).toBe(true);
    expect(
      SensoryEventSchema.safeParse({
        k: 'speech_bubble',
        speakerId: 'boss_1',
        text: 'Stop hitting my catapult!',
        textZh: '别再砸我的投石车了！',
        tone: 'panic',
        durationMs: 2500,
      }).success,
    ).toBe(true);

    // New PvE Mod API commands & world.pve typing
    expect(
      SetTeamModCommandSchema.safeParse({
        type: 'setTeamMod',
        team: 'heroes',
        key: 'speedMult',
        value: 1.4,
        durationSec: 6,
      }).success,
    ).toBe(true);
    expect(
      SetTeamModCommandSchema.safeParse({
        type: 'setTeamMod',
        team: 'ffa',
        key: 'speedMult',
        value: 1.4,
      }).success,
    ).toBe(false);
    expect(
      SpawnLootCommandSchema.safeParse({
        type: 'spawnLoot',
        lootKind: 'titan_tonic',
        x: 1200,
        y: 220,
        z: 40,
      }).success,
    ).toBe(true);

    const modCmds: ModCommand[] = [
      { type: 'setTeamMod', team: 'enemies', key: 'scale', value: 1.5, durationSec: 8 },
      { type: 'spawnLoot', lootKind: 'food_drumstick', x: 800, y: 200, z: -20 },
    ];
    expect(modCmds).toHaveLength(2);

    const checkWorldAndApi = (w: WorldView, api: ModApi) => {
      if (w.pve && w.pve.bossHpPct !== null && w.pve.bossHpPct < 0.5) {
        api.setTeamMod('heroes', 'speedMult', 1.25, 5);
        api.spawnLoot('food_drumstick', 500, 220, 0);
      }
    };
    expect(typeof checkWorldAndApi).toBe('function');
  });
});
