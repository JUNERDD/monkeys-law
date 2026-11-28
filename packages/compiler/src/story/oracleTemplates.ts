import type { CampaignCycle } from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Oracle Monolith Bilingual Fallback Prophecy Templates (Chronicle I / II / V)
// ---------------------------------------------------------------------------

export interface OracleTemplateContext {
  readonly leaderName: string;
  readonly squadLabel: string;
  readonly fighterName: string;
  readonly fighterNameZh: string;
  readonly difficultyName: string;
  readonly difficultyNameZh: string;
  readonly missionTitle: string;
  readonly missionTitleZh: string;
  readonly secretsCount: number;
  readonly cycle: CampaignCycle;
  readonly rewindCount: number;
  readonly plantedSealsCount: number;
  readonly rememberedNamesEn: string;
  readonly rememberedNamesZh: string;
}

export interface OracleProphecyTemplate {
  readonly id: string;
  readonly title: string;
  readonly titleZh: string;
  readonly formatEn: (ctx: OracleTemplateContext) => string;
  readonly formatZh: (ctx: OracleTemplateContext) => string;
}

export const FALLBACK_ORACLE_PROPHECIES: readonly OracleProphecyTemplate[] = [
  {
    id: 'oracle_crown_convergence',
    title: 'Prophecy of the Reforged Crown',
    titleZh: '重铸星冠之谕',
    formatEn: (ctx) =>
      `The monolith hums for ${ctx.leaderName} (${ctx.fighterName}) on ${ctx.difficultyName}: with ${ctx.secretsCount} secret(s) unveiled, Archon Null's shattered crown already trembles.`,
    formatZh: (ctx) =>
      `神谕石碑呼唤着${ctx.difficultyNameZh}模式中的 ${ctx.leaderName}（${ctx.fighterNameZh}）：已揭开 ${ctx.secretsCount} 处秘辛，虚无执政官的碎冠已然动摇。`,
  },
  {
    id: 'oracle_skyward_fellowship',
    title: 'Starlight of the Unbroken Squad',
    titleZh: '不屈小队的星辉预言',
    formatEn: (ctx) =>
      `Across ${ctx.missionTitle}, ${ctx.squadLabel} carry a spark no blast zone can snuff. Guard your jumps on ${ctx.difficultyName}—the true ending favors the curious.`,
    formatZh: (ctx) =>
      `穿行于${ctx.missionTitleZh}，${ctx.squadLabel} 怀揣着连深渊也无法熄灭的星火。在${ctx.difficultyNameZh}试炼中稳住回场——好奇之人终将见证真结局。`,
  },
  {
    id: 'oracle_monkey_echo',
    title: "Whisper of the Paw's First Oath",
    titleZh: '初代猴爪的远古低语',
    formatEn: (ctx) =>
      `Hear this, ${ctx.leaderName}: before the Referee hid the golden paw, a ${ctx.fighterName} struck the first shard free. Channel this +40% Ultimate surge wisely!`,
    formatZh: (ctx) =>
      `聆听吧，${ctx.leaderName}：在裁判藏起黄金猴爪之前，正是一位${ctx.fighterNameZh}击落了首枚碎片。善用这股 +40% 终极能量涌动！`,
  },
  {
    id: 'oracle_abyssal_balance',
    title: 'Chronicle of the Six Realms',
    titleZh: '六大界域编年密言',
    formatEn: (ctx) =>
      `${ctx.leaderName} and allies brave ${ctx.difficultyName} across the Six Realms with ${ctx.secretsCount} secret(s) claimed. Strike in rhythm—Archon Null remembers every act of mercy.`,
    formatZh: (ctx) =>
      `${ctx.leaderName} 一行在${ctx.difficultyNameZh}难度下纵横六大平行界域，已收集 ${ctx.secretsCount} 枚秘密印记。默契协攻吧——虚无执政官铭记每一次仁慈。`,
  },
  {
    id: 'oracle_crownhold_omen',
    title: 'Omen of the Grand Colosseum',
    titleZh: '星穹圣殿的天启之兆',
    formatEn: (ctx) =>
      `From Crownhold Keep to Astral Colosseum, ${ctx.leaderName}'s ${ctx.fighterName} blazes like a comet. Even ${ctx.difficultyName} enrage mutators bend before true co-op synergy!`,
    formatZh: (ctx) =>
      `从王冠堡垒直抵星穹圣殿，${ctx.leaderName} 的${ctx.fighterNameZh}如彗星般闪耀。纵使${ctx.difficultyNameZh}狂暴规则变异，也会在完美配合前折服！`,
  },
];

export const FALLBACK_EPOCH_ORACLE_PROPHECIES: readonly OracleProphecyTemplate[] = [
  {
    id: 'oracle_rewind_true_names',
    title: 'Stone Beyond the Temporal Veil',
    titleZh: '越纱铭名之神谕碑',
    formatEn: (ctx) =>
      `The Veil hides you from mortals, ${ctx.leaderName}, yet this stone still knows ${ctx.rememberedNamesEn}. Rewind #${ctx.rewindCount}: ${ctx.plantedSealsCount}/6 dormant seals await T_apex.`,
    formatZh: (ctx) =>
      `无名纱能遮蔽世人双眼，${ctx.leaderName}，但石碑依然记得 ${ctx.rememberedNamesZh} 的真名。第 ${ctx.rewindCount} 次溯时：${ctx.plantedSealsCount}/6 枚休眠封印正静候加冕顶点。`,
  },
  {
    id: 'oracle_six_realms_seals',
    title: 'Witness of Six Parallel Realms',
    titleZh: '六界真名见证之铭',
    formatEn: (ctx) =>
      `Welcome back, ${ctx.leaderName} (${ctx.rememberedNamesEn}). Across 6 realms and ${ctx.cycle === 'convergence_act5' ? 20 : 16} chapters, Vellum's forged ink cracks beneath ${ctx.plantedSealsCount}/6 Sovereign Seals.`,
    formatZh: (ctx) =>
      `欢迎归来，${ctx.leaderName}（${ctx.rememberedNamesZh}）。纵跨六大界域与${ctx.cycle === 'convergence_act5' ? '二十' : '十六'}篇章，维勒姆的伪墨正在 ${ctx.plantedSealsCount}/6 枚主权真印下龟裂。`,
  },
  {
    id: 'oracle_unwritten_dawn',
    title: 'Echo of the Snapped Mainspring',
    titleZh: '断弦黎明之神谕回响',
    formatEn: (ctx) =>
      `${ctx.leaderName}, the Oracle keeps ${ctx.rememberedNamesEn} carved in starlight on ${ctx.difficultyName}. No reset remains—shatter Vellum's blank throne and free the Eternal Crucible!`,
    formatZh: (ctx) =>
      `${ctx.leaderName}，神谕碑已在${ctx.difficultyNameZh}星辉中铭刻 ${ctx.rememberedNamesZh} 之名。时计主弦已断，再无退路——击碎无字伪座，解放永恒裂隙裁决场！`,
  },
];
