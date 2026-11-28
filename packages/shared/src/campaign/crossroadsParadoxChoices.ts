import type { CrossroadsChoiceDef, CrossroadsEncounterId } from './crossroadsTypes.js';

// ---------------------------------------------------------------------------
// Cycle 2 Paradox-Insight 3rd Choices for All 12 Cursed Crossroads Encounters
// ---------------------------------------------------------------------------

export const CROSSROADS_PARADOX_CHOICES: Readonly<
  Record<CrossroadsEncounterId, CrossroadsChoiceDef>
> = {
  goblin_blacksmith: {
    id: 'paradox_return_dam_blueprint',
    label: 'Return Flooded Dam Blueprint (Paradox)',
    labelZh: '归还河谷筑坝原图（溯时洞察）',
    description:
      'Deliver the underground flood-channel map to Kraggor’s deputy so families evacuate while empty huts preserve history.',
    descriptionZh: '将地下泄洪暗渠图交给克拉戈副手，空屋照旧淹没以守脊柱，全村老幼安然转移。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'evacuated_flooded_valley',
    grantsSealId: 'seal_crownlands_quarantine',
    fallbackOutcome: {
      summary:
        'The goblin deputy hides the tunnel map and slips you a brass dam-bolt humming with quiet resolve.',
      summaryZh: '哥布林副手收好暗渠图，悄悄塞给你们一枚蕴含誓约共鸣的黄铜水闸螺母。',
      goldDelta: 25,
      potionsDelta: 1,
      waveTwist: 'none',
    },
  },
  tax_duck_knight: {
    id: 'paradox_expose_forged_seal',
    label: 'Expose Forged Chancellery Seal (Paradox)',
    labelZh: '拆穿伪造大宪章税印（溯时洞察）',
    description:
      'Present Referee verification proving Vellum forged the Karma Duck tariff badge, rallying Sir Quacks underground.',
    descriptionZh: '出示裁判验印揭露维勒姆盗用因果鸭警徽，促使嘎嘎爵士转入地下取证。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'unmasked_vellum_wax_seal',
    fallbackOutcome: {
      summary:
        'Sir Quacks salutes grimly—his Karma Duck squadron will dive-bomb the true usurper at Apex!',
      summaryZh: '嘎嘎爵士肃然敬礼——他的因果鸭空降中队将在顶点决战反扑真黑手！',
      goldDelta: 30,
      potionsDelta: 1,
      waveTwist: 'golden_chicken_stampede',
    },
  },
  cursed_wishing_well: {
    id: 'paradox_scrape_mirthful_footnote',
    label: 'Scrape Off Mirthful Footnote (Paradox)',
    labelZh: '刮除井壁欢宴附注（溯时洞察）',
    description:
      'Use Spirit Ink chalk to erase Vellum’s tampered clause from the rim and restore the original T_origin Counter-Balance text.',
    descriptionZh: '用灵墨粉笔擦除井壁篡改条款，还原三百年前原初因果反制律真文。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'spared_heart_beacon_sprites',
    fallbackOutcome: {
      summary:
        'Pure ink lifts cleanly off the stone—the well gifts a curse-free blueprint and a healing draft.',
      summaryZh: '伪墨自井石剥落——古井赠出无诅咒纯化蓝图与回血灵泉。',
      goldDelta: 10,
      potionsDelta: 2,
      waveTwist: 'none',
    },
  },
  bureaucratic_lich: {
    id: 'paradox_file_escrow_claim07',
    label: 'File Vault #07 Escrow Counter-Claim (Paradox)',
    labelZh: '提交第七秘库暂缓托收令（溯时洞察）',
    description:
      'Invoke Vault Key 07 to log the three-century royal pension default and prepare Malledger’s lawful transfer onto Vellum.',
    descriptionZh: '以第七秘库执钥人权限立案三百年欠薪申诉，为马尔莱杰定向转嫁债务铺路。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'guided_vb_refugee_armada',
    grantsSealId: 'seal_brassharbor_ark_manifest',
    fallbackOutcome: {
      summary:
        'Arch-Auditor Bonepaper stamps Form 07-Escrow with trembling reverence—the dead will march against Vellum!',
      summaryZh: '官僚巫妖颤抖着盖下第七秘库暂缓印——三百年欠薪将于顶点直追维勒姆！',
      goldDelta: 40,
      potionsDelta: 1,
      waveTwist: 'none',
    },
  },
  sentient_catapult: {
    id: 'paradox_swap_cork_shells',
    label: 'Swap to Hollow Cork Shells (Paradox)',
    labelZh: '暗换空心软木弹芯（溯时洞察）',
    description:
      'Refit Barnaby’s ammo rack with loud cork shells so the Ch. 5 barrage looks identical while sparing every civilian.',
    descriptionZh: '趁夜给巴纳比换装响亮却不伤人的软木弹托，既保全历史炮声又零伤平民。',
    tone: 'paradox_insight',
    requiresCycle2Insight: 'evacuated_flooded_valley',
    grantsSealId: 'seal_highpeaks_bridge_oath',
    fallbackOutcome: {
      summary:
        'Barnaby winks with a creaky gear—noisy fireworks for history, zero bruises for the refugees!',
      summaryZh: '巴纳比吱呀眨了眨木轮——史书照旧轰鸣，流民分毫不伤！',
      goldDelta: 20,
      tonicsDelta: 2,
      waveTwist: 'none',
    },
  },
  frog_apothecary: {
    id: 'paradox_archive_crucible_sample',
    label: 'Archive Pre-Crack Crucible Sample (Paradox)',
    labelZh: '封存裂锅前原浆样本（溯时洞察）',
    description:
      'Seal a stabilizer vial with Ribbit before the Great Crucible splits so V-B’s refugee boilers hold steady.',
    descriptionZh: '与炼金毒蛙旧友共同封存大坩埚原浆稳定剂，用于稳住双世方舟锅炉。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'guided_vb_refugee_armada',
    fallbackOutcome: {
      summary:
        'Ribbit hands over two stabilized elixirs—no neon side effects, just honest guild chemistry.',
      summaryZh: '毒蛙递出两瓶稳压炼金剂——没有霓虹副作用，唯有踏实的同窗情谊。',
      goldDelta: 0,
      potionsDelta: 2,
      tonicsDelta: 1,
      waveTwist: 'none',
    },
  },
  roast_chicken_court: {
    id: 'paradox_cite_original_charter',
    label: 'Cite Original Charter Hearing (Paradox)',
    labelZh: '援引原初宪章庭审法（溯时洞察）',
    description:
      'Pull the genuine Obsidian Tribunal hearing transcript buried beneath the absurd court robes to clear Solenne’s blindfold.',
    descriptionZh: '撕开荒诞法袍调出底层黑曜圣庭听证原件，夺得唤醒索蕾恩的真实口供抄件。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'copied_forged_chancellery_edict',
    grantsSealId: 'seal_astral_blindfold_shard',
    fallbackOutcome: {
      summary:
        'The gavel strikes true marble for one heartbeat—Solenne’s genuine hearing copy slips into your pack!',
      summaryZh: '法槌敲响黑曜石真音的一瞬，索蕾恩的真实听证抄件已悄然落入行囊！',
      goldDelta: 25,
      potionsDelta: 1,
      waveTwist: 'none',
    },
  },
  mimic_auctioneer: {
    id: 'paradox_unlock_vault_seal07',
    label: 'Unlock Vault Seal #07 Crate (Paradox)',
    labelZh: '启封第七秘库金漆残箱（溯时洞察）',
    description:
      'Press Gilded’s split-signet to the old gilded lockbox, uncovering Guardian Null’s T_split farewell letter.',
    descriptionZh: '用镀金锁爵的秘库裂纹印戒启封旧箱，取出努尔十二年前留下的亲笔遗信。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'archived_oracle_true_coords',
    fallbackOutcome: {
      summary:
        'Chesterton bows quietly and yields a star-touched vault blade alongside Null’s sealed letter.',
      summaryZh: '箱顿罕见地躬身致意，吐出努尔遗信与一把星辉秘库短剑。',
      goldDelta: 15,
      waveTwist: 'none',
    },
  },
  haunted_anvil: {
    id: 'paradox_temper_null_alloy_pin',
    label: 'Temper Invisible Null-Alloy Pin (Paradox)',
    labelZh: '淬炼隐形归零合金销（溯时洞察）',
    description:
      'Borrow the royal smith’s T_origin flame to forge an undetectable pin that jams Vellum’s Crown siphon at T_apex.',
    descriptionZh: '借初代皇家铸匠之火打造隐形归零合金暗销，于顶点瞬间卡死维勒姆吸灵口。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'warned_sky_relay_civilians',
    grantsSealId: 'seal_sunspire_true_ledger',
    fallbackOutcome: {
      summary:
        'The spectral hammer rings silently across six parallel realms—a microscopic lock-pin rests inside your palm.',
      summaryZh: '幽魂铁锤无声响彻六大平行界域——一枚免疫侦测的归零暗销已落入掌心。',
      goldDelta: 0,
      tonicsDelta: 1,
      waveTwist: 'none',
    },
  },
  bridge_troll_tollbooth: {
    id: 'paradox_confiscate_vellum_permit',
    label: "Rub Copy of Vellum's Signed Permit (Paradox)",
    labelZh: '拓印维勒姆亲签通行证（溯时洞察）',
    description:
      'Leave the tollbooth intact for history while lifting a Spirit-Ink rubbing of High Censor Vellum’s wet signature.',
    descriptionZh: '保留收费亭外观不变，以灵墨拓纸暗中拓下大宪章官维勒姆亲笔落款。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'copied_forged_chancellery_edict',
    fallbackOutcome: {
      summary:
        'Gruff never notices the ink rubbing—High Censor Vellum’s own handwriting now anchors your audit proof!',
      summaryZh: '格鲁夫毫无察觉——维勒姆的亲笔真迹已牢牢钉进你们的审计铁证！',
      goldDelta: 20,
      potionsDelta: 1,
      waveTwist: 'none',
    },
  },
  clockwork_oracle: {
    id: 'paradox_pin_memory_sector_09',
    label: 'Pin Read-Only Sector 0x09 (Paradox)',
    labelZh: '钉死 0x09 号只读扇区（溯时洞察）',
    description:
      'Hardwire the Neon Spire’s 20-tick dry-run log into the Arcade Ghost’s read-only memory so it survives three years.',
    descriptionZh: '将霓虹塔 20 帧废稿流硬连接至像素彩蛋幽灵只读扇区，确保审计铁证穿越三年不灭。',
    tone: 'paradox_insight',
    grantsBlindSpotFlag: 'preserved_20tick_test_souls',
    grantsSealId: 'seal_ironcrypt_20tick_audit',
    fallbackOutcome: {
      summary:
        'Madame Tick-Tock prints a golden checksum ticket: SECTOR 0x09 LOCKED READ-ONLY UNTIL T_APEX.',
      summaryZh: '滴答夫人吐出金色校验票：0x09 号只读扇区已永久锁定至顶点时刻。',
      goldDelta: 25,
      tonicsDelta: 1,
      waveTwist: 'none',
    },
  },
  chronicler_campfire: {
    id: 'paradox_shatter_ink_shackles',
    label: 'Carve Unshackling Rune on Quill (Paradox)',
    labelZh: '暗刻解镣星符于鹅毛笔（溯时洞察）',
    description:
      'Before the Clause of Mirthful Oblivion closes at T_shatter, etch a counter-sigil inside the Chronicler’s quill.',
    descriptionZh: '趁欢宴忘忧伪律尚未于碎冕日合拢，在编年史官鹅毛笔内壁暗刻解镣星符。',
    tone: 'paradox_insight',
    requiresCycle2Insight: 'unmasked_vellum_wax_seal',
    grantsBlindSpotFlag: 'unmasked_vellum_wax_seal',
    fallbackOutcome: {
      summary:
        'The Chronicler’s quill flares warm gold—when T_apex arrives, the Counter-Balance verdict will speak unbound!',
      summaryZh: '编年史官的鹅毛笔骤然泛起暖金——待顶点降临，因果反制终审必将挣脱一切枷锁！',
      goldDelta: 30,
      potionsDelta: 2,
      tonicsDelta: 2,
      waveTwist: 'none',
    },
  },
};
