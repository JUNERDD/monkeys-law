import { describe, expect, it } from 'vitest';
import {
  COMPANION_CATALOG,
  COMPANION_IDS,
  CROSSROADS_ENCOUNTER_IDS,
  CrossroadsChoiceDefSchema,
  CYCLE2_SIDE_QUEST_IDS,
  CYCLE2_SIDE_QUEST_SCROLL_STAGES,
  ClientMessageSchema,
  DEFAULT_PVE_WEAPON_ID,
  ForgedPveGearSchema,
  LOCAL_TOWN_RESIDENT_IDS,
  MAIN_CHAPTER_IDS,
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  NG1_MAIN_CHAPTER_IDS,
  PVE_ARMORY_WEAPONS,
  PVE_ARMORY_WEAPON_IDS,
  PVE_BOUNTY_CATALOG,
  PVE_BOUNTY_IDS,
  PVE_CROSSROADS_ENCOUNTERS,
  PVE_CURIO_CATALOG,
  PVE_CURIO_OFFER_IDS,
  PVE_KINGDOMS,
  PVE_LOOT_CATALOG,
  PVE_LOOT_KINDS,
  PVE_MOUNT_CATALOG,
  PVE_MOUNT_KINDS,
  PVE_NPC_CATALOG,
  PVE_NPC_IDS,
  PVE_SCROLL_MAX_STAGE_WIDTH,
  PVE_SCROLL_STAGES,
  PVE_TOWN_BUFF_CATALOG,
  PVE_TOWN_BUFF_IDS,
  PVE_TOWN_CATALOG,
  PVE_TOWN_IDS,
  PVE_WORLD_MAP_NODES,
  PVE_WORLD_MAP_NODE_IDS,
  SOVEREIGN_SEAL_IDS,
  SensoryEventSchema,
  SetTeamModCommandSchema,
  SpawnLootCommandSchema,
  StoryDialogueLineSchema,
  TOWN_INTERACTIVE_PROP_KINDS,
  WALKABLE_TOWN_STAGES,
  WORLD_COORD_MAX,
  WalkableTownStageDefSchema,
  getCompanionDef,
  getCrossroadsEncounter,
  getEnemyArchetype,
  getInitialUnlockedMapNodeIds,
  getPveArmoryWeapon,
  getPveBountyDef,
  getPveCurioOfferDef,
  getPveLootDef,
  getPveMountDef,
  getPveNpcDef,
  getPveScrollStage,
  getPveTownBuffDef,
  getPveTownDef,
  getWalkableTownStage,
  getWorldMapNode,
  isCampaignMissionId,
  isMainChapterId,
  type ModApi,
  type ModCommand,
  type WorldView,
} from '../index.js';

describe('2.5D Belt-Scroll PvE Catalogs (Companions, Armory, Loot/Mounts, Scroll Stages, World Map, Towns/NPCs, Crossroads)', () => {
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

  it('validates all 20 Belt-Scroll Stages (8800..15200px, 5..8 zones) + 4 Cycle 2 Rift scroll stages with camp dialogues', () => {
    expect(PVE_SCROLL_STAGES).toHaveLength(20);
    expect(CYCLE2_SIDE_QUEST_SCROLL_STAGES).toHaveLength(4);
    const propKindSet = new Set<string>(MAP_PROP_KINDS);
    const mountKindSet = new Set<string>(PVE_MOUNT_KINDS);
    const npcIdSet = new Set<string>(PVE_NPC_IDS);
    const buffIdSet = new Set<string>(PVE_TOWN_BUFF_IDS);
    const ng1Set = new Set<string>(NG1_MAIN_CHAPTER_IDS);

    for (const chapterId of MAIN_CHAPTER_IDS) {
      const stage = getPveScrollStage(chapterId);
      expect(stage.missionId).toBe(chapterId);
      expect(stage.stageWidth).toBeGreaterThanOrEqual(8800);
      expect(stage.stageWidth).toBeLessThanOrEqual(PVE_SCROLL_MAX_STAGE_WIDTH);
      expect(stage.stageWidth).toBeLessThanOrEqual(WORLD_COORD_MAX);
      expect(stage.beltPlane.minZ).toBe(-140);
      expect(stage.beltPlane.maxZ).toBe(140);
      expect(stage.beltPlane.groundY).toBe(220);
      expect(stage.zones.length).toBeGreaterThanOrEqual(5);
      expect(stage.zones.length).toBeLessThanOrEqual(8);

      let hasWayfarerCamp = false;
      let hasElevatedPlatforms = false;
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
        if (z.reinforcementWaves) {
          for (const rw of z.reinforcementWaves) {
            expect(rw.delaySeconds).toBeGreaterThan(0);
            expect(rw.spawns.length).toBeGreaterThanOrEqual(1);
            for (const rs of rw.spawns) {
              expect(getEnemyArchetype(rs.archetypeId)).toBeDefined();
            }
          }
        }
        if (z.elevatedPlatforms && z.elevatedPlatforms.length > 0) {
          hasElevatedPlatforms = true;
          for (const ep of z.elevatedPlatforms) {
            expect(ep.x).toBeGreaterThanOrEqual(z.lockMinX);
            expect(ep.x).toBeLessThanOrEqual(z.lockMaxX);
            expect(ep.width).toBeGreaterThanOrEqual(120);
            expect(ep.y).toBeLessThan(stage.beltPlane.groundY);
          }
        }
        if (z.kind === 'wayfarer_camp') {
          hasWayfarerCamp = true;
          expect(z.campEncounter).toBeDefined();
          expect(npcIdSet.has(z.campEncounter!.npcId)).toBe(true);
          expect(z.campEncounter!.healPct).toBeGreaterThan(0);
          expect(z.campEncounter!.bonusGold).toBeGreaterThan(0);
          expect(z.campEncounter!.rescueDialogue?.length).toBeGreaterThanOrEqual(1);
          for (const line of z.campEncounter!.rescueDialogue ?? []) {
            expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
          }
          if (ng1Set.has(chapterId)) {
            expect(z.campEncounter!.cycle2Dialogue?.length).toBeGreaterThanOrEqual(1);
            const realHeroNameRe =
              /\b(Bramble|Volt Bean|Aubergoliath|Peachy|Zestlock|Gilded)\b|莓刃|电光豆|茄巨霸|蜜桃|青柠|镀金锁爵/;
            for (const line of z.campEncounter!.cycle2Dialogue ?? []) {
              expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
              expect(line.text).not.toMatch(realHeroNameRe);
              expect(line.textZh).not.toMatch(realHeroNameRe);
            }
          }
          if (z.campEncounter!.grantBuffId) {
            expect(buffIdSet.has(z.campEncounter!.grantBuffId)).toBe(true);
          }
        }
        if (z.kind === 'outpost_defense') {
          expect(z.holdoutSeconds).toBeGreaterThanOrEqual(15);
          expect((z.reinforcementWaves ?? []).length).toBeGreaterThanOrEqual(2);
        }
      }
      expect(hasWayfarerCamp).toBe(true);
      expect(hasElevatedPlatforms).toBe(true);
      expect(stage.zones[stage.zones.length - 1]?.kind).toBe('boss_arena');
    }

    const ch18Stage = getPveScrollStage('ch18_six_realm_bridge');
    expect(ch18Stage.biomeTheme).toBe('six_bridges');
    expect(ch18Stage.stageWidth).toBe(15200);

    // INV-2: Gorim Ch 16 camp carries the Backup Guild Chronometer Casing safeguard
    const ch16Camp = getPveScrollStage('ch8_astral_colosseum').zones.find(
      (z) => z.kind === 'wayfarer_camp',
    )?.campEncounter;
    expect(ch16Camp?.npcId).toBe('smith_gorim');
    expect(ch16Camp?.rescueDialogue?.some((l) => /chronometer/i.test(l.text))).toBe(true);
    expect(ch16Camp?.rescueDialogue?.some((l) => /时计/.test(l.textZh))).toBe(true);
    expect(ch16Camp?.cycle2Dialogue?.some((l) => /chronometer/i.test(l.text))).toBe(true);
    expect(ch16Camp?.cycle2Dialogue?.some((l) => /时计/.test(l.textZh))).toBe(true);

    for (const sq2Id of CYCLE2_SIDE_QUEST_IDS) {
      const stage = getPveScrollStage(sq2Id);
      expect(stage).toBeDefined();
      expect(stage!.zones.length).toBe(3);
    }
  });

  it('validates the 6-Kingdom Overworld Map DAG (42 nodes), 6 Walkable Sanctuary Towns, 6 Guild + 6 Local NPCs & 12 3-Choice Crossroads', () => {
    expect(PVE_KINGDOMS).toHaveLength(6);
    expect(PVE_WORLD_MAP_NODE_IDS).toHaveLength(42);
    expect(PVE_WORLD_MAP_NODES).toHaveLength(42);
    expect(getInitialUnlockedMapNodeIds()).toEqual(['node_ch1_keep', 'node_town_oakhaven']);

    const counts = { stage: 0, town: 0, shop: 0, crossroads: 0, shrine: 0 };
    const nodeIds = new Set<string>(PVE_WORLD_MAP_NODE_IDS);
    const townIdsSeen = new Set<string>();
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
      if (node.kind === 'town') {
        expect(node.townId).toBeDefined();
        expect(getPveTownDef(node.townId!)).toBeDefined();
        townIdsSeen.add(node.townId!);
      }
    }
    expect(counts).toEqual({ stage: 20, town: 6, shop: 3, crossroads: 3, shrine: 10 });
    expect(townIdsSeen.size).toBe(6);

    // 6 Sanctuary Towns + 6 Walkable Town Stage Defs (all 11 prop kinds & 6 local residents)
    expect(PVE_TOWN_IDS).toHaveLength(6);
    expect(PVE_TOWN_CATALOG).toHaveLength(6);
    expect(WALKABLE_TOWN_STAGES).toHaveLength(6);
    const seenPropKinds = new Set<string>();
    const seenResidents = new Set<string>();
    for (const town of PVE_TOWN_CATALOG) {
      expect(getPveTownDef(town.id)).toBe(town);
      expect(town.nameZh.trim().length).toBeGreaterThan(0);
      expect(town.descriptionZh.trim().length).toBeGreaterThan(0);
      expect(town.artPath).toMatch(/^\/art\/story\/town-[a-z-]+\.webp$/);
      expect(town.npcIds.length).toBeGreaterThanOrEqual(5);
      for (const npcId of town.npcIds) expect(getPveNpcDef(npcId)).toBeDefined();
      for (const buffId of town.availableBuffIds) expect(getPveTownBuffDef(buffId)).toBeDefined();
      for (const curioId of town.availableCurioIds)
        expect(getPveCurioOfferDef(curioId)).toBeDefined();
      for (const bountyId of town.availableBountyIds)
        expect(getPveBountyDef(bountyId)).toBeDefined();

      const walkable = getWalkableTownStage(town.id);
      expect(WalkableTownStageDefSchema.safeParse(walkable).success).toBe(true);
      const realHeroNameRe =
        /\b(Bramble|Volt Bean|Aubergoliath|Peachy|Zestlock|Gilded)\b|莓刃|电光豆|茄巨霸|蜜桃|青柠|镀金锁爵/;
      for (const p of walkable.props) seenPropKinds.add(p.kind);
      for (const sched of walkable.npcSchedules) {
        expect(sched.ambientBarkCycle2).not.toMatch(realHeroNameRe);
        expect(sched.ambientBarkCycle2Zh).not.toMatch(realHeroNameRe);
        if ((LOCAL_TOWN_RESIDENT_IDS as readonly string[]).includes(sched.npcId)) {
          seenResidents.add(sched.npcId);
        }
      }
    }
    expect(seenPropKinds).toEqual(new Set(TOWN_INTERACTIVE_PROP_KINDS));
    expect(seenResidents).toEqual(new Set(LOCAL_TOWN_RESIDENT_IDS));
    expect(getWalkableTownStage('town_starlight_cloister').gravityMult).toBe(0.88);

    expect(PVE_NPC_IDS).toHaveLength(6);
    expect(PVE_NPC_CATALOG).toHaveLength(6);
    for (const npc of PVE_NPC_CATALOG) {
      expect(getPveNpcDef(npc.id)).toBe(npc);
      expect(npc.nameZh.trim().length).toBeGreaterThan(0);
      expect(npc.portraitPath).toMatch(/^\/art\/story\/npc-[a-z-]+\.webp$/);
      expect(npc.firstTalkGift.amount).toBeGreaterThan(0);
      expect(npc.dialogue.greetingZh.trim().length).toBeGreaterThan(0);
      expect(npc.dialogue.rumorZh.trim().length).toBeGreaterThan(0);
      expect(npc.dialogue.loreZh.trim().length).toBeGreaterThan(0);
    }

    expect(PVE_TOWN_BUFF_IDS).toHaveLength(4);
    expect(PVE_TOWN_BUFF_CATALOG).toHaveLength(4);
    for (const buff of PVE_TOWN_BUFF_CATALOG) {
      expect(getPveTownBuffDef(buff.id)).toBe(buff);
      expect(buff.goldCost).toBeGreaterThan(0);
      expect(buff.descriptionZh.trim().length).toBeGreaterThan(0);
    }

    expect(PVE_CURIO_OFFER_IDS).toHaveLength(6);
    expect(PVE_CURIO_CATALOG).toHaveLength(6);
    for (const offer of PVE_CURIO_CATALOG) {
      expect(getPveCurioOfferDef(offer.id)).toBe(offer);
      expect(offer.goldCost).toBeGreaterThan(0);
      expect(offer.descriptionZh.trim().length).toBeGreaterThan(0);
    }

    expect(PVE_BOUNTY_IDS).toHaveLength(10);
    expect(PVE_BOUNTY_CATALOG).toHaveLength(10);
    for (const bounty of PVE_BOUNTY_CATALOG) {
      expect(getPveBountyDef(bounty.id)).toBe(bounty);
      expect(bounty.targetCount).toBeGreaterThan(0);
      expect(bounty.rewardGold).toBeGreaterThan(0);
      expect(bounty.rewardXp).toBeGreaterThan(0);
      expect(bounty.titleZh.trim().length).toBeGreaterThan(0);
      expect(getPveNpcDef(bounty.issuerNpcId)).toBeDefined();
    }

    expect(CROSSROADS_ENCOUNTER_IDS).toHaveLength(12);
    expect(PVE_CROSSROADS_ENCOUNTERS).toHaveLength(12);
    const crossroadsSeals = new Set<string>();
    for (const enc of PVE_CROSSROADS_ENCOUNTERS) {
      expect(getCrossroadsEncounter(enc.id)).toBe(enc);
      expect(enc.npcNameZh.trim().length).toBeGreaterThan(0);
      expect(enc.promptZh.trim().length).toBeGreaterThan(0);
      expect(enc.wishHintZh.trim().length).toBeGreaterThan(0);
      expect(enc.choices).toHaveLength(3);
      expect(enc.choices[2]?.tone).toBe('paradox_insight');
      if (enc.choices[2]?.grantsSealId) crossroadsSeals.add(enc.choices[2].grantsSealId);
      for (const ch of enc.choices) {
        const { fallbackOutcome, ...schemaInput } = ch;
        expect(CrossroadsChoiceDefSchema.safeParse(schemaInput).success).toBe(true);
        expect(ch.labelZh.trim().length).toBeGreaterThan(0);
        expect(fallbackOutcome.summaryZh.trim().length).toBeGreaterThan(0);
        if (fallbackOutcome.forgedGear) {
          expect(ForgedPveGearSchema.safeParse(fallbackOutcome.forgedGear).success).toBe(true);
        }
      }
      if (enc.defaultCustomFallbackOutcome.forgedGear) {
        expect(
          ForgedPveGearSchema.safeParse(enc.defaultCustomFallbackOutcome.forgedGear).success,
        ).toBe(true);
      }
    }
    expect(crossroadsSeals).toEqual(new Set(SOVEREIGN_SEAL_IDS));
  });

  it('validates all PvE & Town ClientMessages, v3 SYNC_CAMPAIGN_PROGRESS, SensoryEvents, and PvE Mod API contracts', () => {
    const validMessages = [
      { type: 'SELECT_MAP_NODE', nodeId: 'node_town_oakhaven' },
      { type: 'ENTER_MAP_NODE', nodeId: 'node_town_sunspire' },
      { type: 'ALLOCATE_STAT_POINT', stat: 'str' },
      { type: 'EQUIP_PVE_LOADOUT', weaponId: 'molten_greatsword', companionId: 'pippin_jay' },
      { type: 'EQUIP_PVE_LOADOUT', companionId: null },
      { type: 'BUY_SHOP_ITEM', itemKind: 'potion_heal' },
      { type: 'BUY_SHOP_ITEM', itemKind: 'armory_weapon', itemId: 'goblin_boomhammer' },
      { type: 'SUBMIT_CROSSROADS_BARGAIN', choiceId: 'buy_spicy_cleaver' },
      { type: 'SUBMIT_CROSSROADS_BARGAIN', customWishText: 'Make a blazing giant fork!' },
      { type: 'TOWN_TALK_NPC', npcId: 'elder_rowan' },
      { type: 'TOWN_ORDER_MEAL', buffId: 'hearth_stew' },
      { type: 'TOWN_ACCEPT_BOUNTY', bountyId: 'bounty_ironpaw_sweep' },
      { type: 'TOWN_CLAIM_BOUNTY', bountyId: 'bounty_ironpaw_sweep' },
      { type: 'TOWN_BUY_CURIO', offerId: 'curio_training_tome' },
      { type: 'LEAVE_TOWN' },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: ['ch1_crownhold_keep', 'ch_2c_sunspire_caravan'],
        completedSideQuests: ['sq_caravan_escort'],
        discoveredSecrets: ['easter_golden_paw'],
        schemaVersion: 3,
        partyGold: 420,
        unlockedNodeIds: ['node_ch1_keep', 'node_town_oakhaven', 'node_town_sunspire'],
        completedNodeIds: ['node_ch1_keep'],
        talkedNpcIds: ['elder_rowan', 'innkeeper_mira'],
        activeTownBuff: 'hearth_stew',
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 12, completed: false }],
        completedBountyIds: ['bounty_canopy_culling'],
        purchasedCurioIds: ['curio_training_tome'],
      },
    ] as const;

    for (const msg of validMessages) {
      expect(ClientMessageSchema.safeParse(msg).success).toBe(true);
    }

    // Strict rejection on invalid Town / Crossroads message payloads
    expect(
      ClientMessageSchema.safeParse({ type: 'TOWN_TALK_NPC', npcId: 'bogus_npc' }).success,
    ).toBe(false);
    expect(
      ClientMessageSchema.safeParse({ type: 'TOWN_ORDER_MEAL', buffId: 'mystery_soup' }).success,
    ).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'LEAVE_TOWN', extra: 1 }).success).toBe(false);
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
