import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  GamePhase,
  PackedArenaEvent,
  PackedPlayer,
  PackedPveState,
} from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { resolveBgmTrackForPhase } from '../audio/sfxEngine.js';
import type { Locale } from '../i18n/index.js';
import { resolveAimOriginPlayer } from '../ui/App.js';
import {
  CAMERA_MODES,
  CAMERA_MODE_STORAGE_KEY,
  DEFAULT_CAMERA_MODE,
  DEFAULT_PVE_CAMERA_MODE,
  getNextCameraMode,
  isCameraMode,
  normalizeCameraMode,
  readStoredCameraMode,
  readStoredCameraModePreference,
  resolveDefaultCameraMode,
  syncSfxListenerForCameraMode,
  writeStoredCameraMode,
} from '../ui/cameraMode.js';
import type {
  CameraMode,
  CameraWorldPositionReader,
  SpatialAudioListener,
} from '../ui/cameraMode.js';
import {
  PhaseBanners,
  filterHeroDockPlayers,
  findActiveBoss,
  hasActiveChapterBoss,
} from '../ui/PhaseBanners.js';
import type { AnnouncementToast } from '../ui/PhaseBanners.js';
import { TopRuleBar } from '../ui/TopRuleBar.js';
import { areHeroDockCardPropsEqual } from '../ui/banners/HeroDockCard.js';
import { CombatAlertCompactTicker } from '../ui/banners/CombatAlertCompactTicker.js';
import { PveEventNotice } from '../ui/banners/PveEventNotice.js';
import type { HeroDockCardProps } from '../ui/banners/HeroDockCard.js';
import { LobbyDesktopMapStrip } from '../ui/lobby/LobbyDesktopMapStrip.js';
import { computeFighterStatBars } from '../ui/shared/fighterStats.js';
import {
  MemoryStorage,
  captureElementTree,
  findElements,
  renderWithLocale,
} from './uiTestUtils.js';

function makePackedPlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Alice',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 120,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 2,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 48,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: 'katana',
    heldItemUses: 4,
    heldItemMaxUses: 6,
    koType: null,
    upSpecialCooldownRatio: 0.4,
    downSpecialCooldownRatio: 0,
    ultimateCharge: 100,
    ultimateActiveTicks: 0,
    comboCount: 4,
    comboDamage: 32,
    activeWeaponKind: null,
    ...overrides,
  };
}

function renderPhaseBanners(
  locale: Locale,
  options: {
    readonly phase?: GamePhase;
    readonly phaseTimeLeftSec?: number;
    readonly collapseProgress?: number;
    readonly packedPlayers: readonly PackedPlayer[];
    readonly arenaEvents?: readonly PackedArenaEvent[];
    readonly pveState?: PackedPveState | null;
    readonly localPlayerId?: string;
    readonly cameraMode?: CameraMode;
    readonly onChangeCameraMode?: (mode: CameraMode) => void;
  },
): string {
  const localId = options.localPlayerId ?? options.packedPlayers[0]?.id ?? null;
  const localPlayer = options.packedPlayers.find((p) => p.id === localId) ?? null;

  return renderWithLocale(
    locale,
    createElement(PhaseBanners, {
      phase: options.phase ?? 'ROUND_ACTIVE',
      phaseTimeLeftSec: options.phaseTimeLeftSec ?? 42,
      round: 2,
      totalRounds: 5,
      shrinkWarning: false,
      suddenDeath: false,
      ...(options.collapseProgress !== undefined
        ? { collapseProgress: options.collapseProgress }
        : {}),
      maxStocks: 3,
      activeMapId: 'astral_colosseum',
      localPlayer,
      localPlayerId: localId,
      // Pass unfiltered snapshot players exactly matching App.tsx production wiring
      players: options.packedPlayers,
      packedPlayers: options.packedPlayers,
      arenaEvents: options.arenaEvents ?? [],
      pveState: options.pveState ?? null,
      wishSlots: [],
      toasts: [],
      connectionState: 'connected',
      errorBanner: null,
      muted: false,
      musicMuted: false,
      ...(options.cameraMode !== undefined ? { cameraMode: options.cameraMode } : {}),
      ...(options.onChangeCameraMode !== undefined
        ? { onChangeCameraMode: options.onChangeCameraMode }
        : {}),
      onToggleMute: () => {},
      onToggleMusic: () => {},
      onDismissError: () => {},
      onOpenCodex: () => {},
    }),
  );
}

describe('PhaseBanners HUD SSR verification (en & zh-CN)', () => {
  it('renders Stadium Event Alert Banner, rarity Weapon Badge + ammo pips, 3-Skill cooldown pips, Combo Counter, and Ultimate Ready bar in English', () => {
    const local = makePackedPlayer({
      id: 'p1',
      name: 'Alice',
      fighterId: 'bramble',
      heldItem: 'katana',
      heldItemUses: 4,
      heldItemMaxUses: 6,
      comboCount: 4,
      ultimateCharge: 100,
    });
    const rival = makePackedPlayer({
      id: 'p2',
      name: 'Bob',
      fighterId: 'voltbean',
      isHost: false,
      heldItem: 'railgun',
      heldItemUses: 2,
      heldItemMaxUses: 2,
      comboCount: 1,
      ultimateCharge: 65,
    });

    const html = renderPhaseBanners('en', {
      packedPlayers: [local, rival],
      localPlayerId: 'p1',
      arenaEvents: [
        {
          id: 'ev_1',
          kind: 'meteor_shower',
          phase: 'telegraph',
          progress: 0.45,
          timeLeftSec: 2,
        },
        {
          id: 'ev_2',
          kind: 'overdrive_surge',
          phase: 'active',
          progress: 0.7,
          timeLeftSec: 5,
        },
      ],
    });

    expect(html).toContain('/art/events/meteor_shower.webp');
    expect(html).toContain('Meteor Shower');
    expect(html).toContain('INCOMING');
    expect(html).toContain('2s');
    expect(html).toContain('/art/events/overdrive_surge.webp');
    expect(html).toContain('Overdrive Surge');
    expect(html).toContain('ACTIVE');
    expect(html).toContain('style="transform:scaleX(0.45)"');
    expect(html).toContain('style="transform:scaleX(0.7)"');
    const eventPlaques =
      html.match(/<div role="group" aria-label="(?:Meteor Shower|Overdrive Surge)"[^>]*>/g) ?? [];
    expect(eventPlaques).toHaveLength(2);
    for (const plaque of eventPlaques) {
      expect(plaque).not.toContain('va-pop-in');
      expect(plaque).not.toContain('overflow-hidden');
    }

    expect(html).toContain('/art/weapons/katana.webp');
    expect(html).toContain('Storm Katana: 4 of 6 uses remaining');
    expect(html).toContain('/art/weapons/railgun.webp');
    expect(html).toContain('Plasma Railgun: 2 of 2 uses remaining');

    expect(html).toContain('Thornblade Dash Slash — Ready');
    expect(html).toContain('Rising Thorn Uppercut — 60%');
    expect(html).toContain('Thorn Parry Stance — Ready');

    expect(html).toContain('4 HIT');
    expect(html).not.toContain('1 HIT');

    expect(html).toContain('ULT READY [U/R]');
    expect(html).toContain('va-ult-ready-pulse');
    expect(html).toContain('ULT 65%');
  });

  it('renders all upgraded combat HUD surfaces in zh-CN with zero untranslated English leaks', () => {
    const local = makePackedPlayer({
      id: 'p1',
      name: '小明',
      fighterId: 'bramble',
      heldItem: 'katana',
      heldItemUses: 3,
      heldItemMaxUses: 6,
      comboCount: 5,
      ultimateCharge: 100,
    });
    const rival = makePackedPlayer({
      id: 'p2',
      name: '小红',
      fighterId: 'gilded',
      isHost: false,
      heldItem: 'frost_staff',
      heldItemUses: 2,
      heldItemMaxUses: 4,
      comboCount: 0,
      ultimateCharge: 40,
    });

    const html = renderPhaseBanners('zh-CN', {
      packedPlayers: [local, rival],
      localPlayerId: 'p1',
      arenaEvents: [
        {
          id: 'ev_zh_1',
          kind: 'meteor_shower',
          phase: 'telegraph',
          progress: 0.3,
          timeLeftSec: 2,
        },
        {
          id: 'ev_zh_2',
          kind: 'supply_airlift',
          phase: 'active',
          progress: 0.6,
          timeLeftSec: 4,
        },
      ],
    });

    expect(html).toContain('陨石天降');
    expect(html).toContain('即将降临');
    expect(html).toContain('2秒');
    expect(html).toContain('空投补给');
    expect(html).toContain('进行中');
    expect(html).toContain('4秒');

    expect(html).toContain('疾风太刀：剩余 3/6 次');
    expect(html).toContain('寒霜法杖：剩余 2/4 次');
    expect(html).toContain('荆刃突斩 — 就绪');
    expect(html).toContain('荆棘反击架势 — 就绪');
    expect(html).toContain('5 连击');
    expect(html).toContain('大招就绪 [U/R]');
    expect(html).toContain('大招 40%');

    expect(html).not.toContain('Meteor Shower');
    expect(html).not.toContain('Supply Airlift');
    expect(html).not.toContain('INCOMING');
    expect(html).not.toContain('ACTIVE');
    expect(html).not.toContain('ULT READY');
    expect(html).not.toContain('5 HIT');
    expect(html).not.toContain('Storm Katana');
    expect(html).not.toContain('Frostbite Staff');
    expect(html).not.toContain('Round 2/5');
    expect(html).not.toContain('2s<');
  });

  it('renders boss health, hero standings, and the PvE objective and prophecy in both locales', () => {
    const hero = makePackedPlayer({
      id: 'h1',
      name: 'HeroOne',
      team: 'heroes',
      role: 'hero',
      fighterId: 'bramble',
    });
    const downedAlly = makePackedPlayer({
      id: 'h2',
      name: 'AllyTwo',
      team: 'heroes',
      role: 'ally',
      isHost: false,
      lifecycle: 'ELIMINATED',
      stocks: 0,
      downedReviveProgress: 0.65,
      fighterId: 'peachy',
    });
    const minion = makePackedPlayer({
      id: 'e_minion',
      name: 'Ironpaw Mob',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      hp: 40,
      maxHp: 68,
    });
    const courier = makePackedPlayer({
      id: 'n_courier',
      name: 'Timid Courier',
      team: 'neutral',
      role: 'courier',
      enemyKind: 'peach_courier',
      hp: 95,
      maxHp: 95,
    });
    const boss = makePackedPlayer({
      id: 'e_boss',
      name: 'Archon Null',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'archon_null',
      hp: 420,
      maxHp: 780,
      bossPhase: 2,
      bossEnraged: true,
    });

    const allActors = [hero, downedAlly, minion, courier, boss];

    const dockHeroes = filterHeroDockPlayers(allActors);
    expect(dockHeroes.map((p) => p.id)).toEqual(['h1', 'h2']);
    expect(findActiveBoss(allActors)?.id).toBe('e_boss');

    const pveState: PackedPveState = {
      missionId: 'ch8_astral_colosseum',
      isSideQuest: false,
      chapterNumber: 8,
      chapterTitle: 'The Shattered Crown',
      chapterTitleZh: '碎冠终焉',
      difficulty: 'nightmare',
      waveIndex: 5,
      totalWaves: 5,
      enemiesRemaining: 2,
      enemiesDefeatedTotal: 27,
      objective: {
        kind: 'boss_battle',
        label: 'Defeat Archon Null',
        labelZh: '击败虚无执政官·努尔',
        progress: 1,
        target: 2,
      },
      sideObjective: {
        id: 'so_ch8',
        title: 'Unbroken Fellowship',
        titleZh: '不屈同盟',
        progress: 1,
        target: 1,
        status: 'completed',
      },
      activeRelicIds: ['relic_titan_heart', 'relic_astral_aegis'],
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: ['easter_oracle_prophecy'],
      trueEndingUnlocked: true,
      campaignElapsedSec: 3920,
      oracleProphecy: {
        title: 'Astral Prophecy',
        titleZh: '星穹神谕',
        text: 'HeroOne shall break the void crown!',
        textZh: 'HeroOne 将击碎虚无圣冠！',
        source: 'gemini',
      },
    };

    const enHtml = renderPhaseBanners('en', {
      packedPlayers: allActors,
      localPlayerId: 'h1',
      pveState,
    });

    expect(enHtml).toContain('/art/bosses/boss-archon-null.webp');
    expect(enHtml).toContain('Archon Null');
    expect(enHtml).toContain('ENRAGED');
    expect(enHtml).toContain('Phase 2/3');
    expect(enHtml).toContain('420 / 780');
    expect(enHtml).toContain('left:33.33%');
    expect(enHtml).toContain('left:66.66%');

    expect(enHtml).toContain('HeroOne');
    expect(enHtml).toContain('AllyTwo');
    expect(enHtml).toContain('ALLY');
    expect(enHtml).toContain('REVIVING 65%');
    expect(enHtml).toContain('Stand near downed ally to revive');
    expect(enHtml).not.toContain('Ironpaw Mob');
    expect(enHtml).not.toContain('Timid Courier');

    expect(enHtml).toContain('Wave 5/5');
    expect(enHtml).toContain('2 left');
    expect(enHtml).toContain('Defeat Archon Null');
    expect(enHtml).toContain('Unbroken Fellowship');
    expect(enHtml).toContain('Nightmare');
    expect(enHtml).toContain('Astral Prophecy');
    expect(enHtml).toContain('Gemini Oracle');

    const zhHtml = renderPhaseBanners('zh-CN', {
      packedPlayers: allActors,
      localPlayerId: 'h1',
      pveState,
    });
    expect(zhHtml).toContain('虚无执政官·努尔');
    expect(zhHtml).toContain('狂暴');
    expect(zhHtml).toContain('阶段 2/3');
    expect(zhHtml).toContain('第 5/5 波');
    expect(zhHtml).toContain('击败虚无执政官·努尔');
    expect(zhHtml).toContain('不屈同盟');
    expect(zhHtml).toContain('噩梦');
    expect(zhHtml).toContain('星穹神谕');
    expect(zhHtml).toContain('Gemini 神谕');
    expect(zhHtml).toContain('救援中 65%');
    expect(zhHtml).not.toContain('Ironpaw Mob');
    expect(zhHtml).not.toContain('Timid Courier');
  });

  it('distinguishes Chapter Bosses (bgm-boss) from Mini-Bosses (battle BGM) while keeping the Boss Health Bar for both', () => {
    const hero = makePackedPlayer({
      id: 'h1',
      name: 'HeroOne',
      team: 'heroes',
      role: 'hero',
      fighterId: 'bramble',
    });
    const miniboss = makePackedPlayer({
      id: 'e_mini',
      name: 'Frost Sentinel',
      team: 'enemies',
      role: 'miniboss',
      enemyKind: 'frost_sentinel',
      hp: 180,
      maxHp: 220,
    });
    const chapterBoss = makePackedPlayer({
      id: 'e_boss',
      name: 'Archon Null',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'archon_null',
      hp: 500,
      maxHp: 780,
      bossPhase: 1,
    });
    const defeatedBoss = makePackedPlayer({
      id: 'e_boss_dead',
      name: 'Defeated Boss',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'archon_null',
      lifecycle: 'ELIMINATED',
      hp: 0,
      maxHp: 780,
    });

    const miniWaveActors = [hero, miniboss];
    expect(findActiveBoss(miniWaveActors)?.id).toBe('e_mini');
    expect(hasActiveChapterBoss(miniWaveActors)).toBe(false);
    expect(resolveBgmTrackForPhase('ROUND_ACTIVE', hasActiveChapterBoss(miniWaveActors))).toBe(
      'battle',
    );
    const miniBarHtml = renderPhaseBanners('en', {
      packedPlayers: miniWaveActors,
      localPlayerId: 'h1',
    });
    expect(miniBarHtml).toContain('MINI-BOSS');
    expect(miniBarHtml).toContain('180 / 220');

    const deadBossWithMini = [hero, defeatedBoss, miniboss];
    expect(findActiveBoss(deadBossWithMini)?.id).toBe('e_mini');
    expect(hasActiveChapterBoss(deadBossWithMini)).toBe(false);

    const bossWaveActors = [hero, miniboss, chapterBoss];
    expect(findActiveBoss(bossWaveActors)?.id).toBe('e_boss');
    expect(hasActiveChapterBoss(bossWaveActors)).toBe(true);
    expect(resolveBgmTrackForPhase('ROUND_ACTIVE', hasActiveChapterBoss(bossWaveActors))).toBe(
      'boss',
    );
  });

  it('keeps the objective HUD through PvE waves and shows the opening and PvP countdowns', () => {
    const hero = makePackedPlayer({
      id: 'h1',
      name: 'HeroOne',
      team: 'heroes',
      role: 'hero',
      fighterId: 'bramble',
    });
    const pveState: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Siege of Crownhold Keep',
      chapterTitleZh: '王冠堡垒围攻战',
      difficulty: 'normal',
      waveIndex: 2,
      totalWaves: 4,
      enemiesRemaining: 5,
      enemiesDefeatedTotal: 7,
      objective: {
        kind: 'elimination',
        label: 'Defeat Ironpaw Raiders',
        labelZh: '消灭铁爪劫掠者',
        progress: 3,
        target: 8,
      },
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 95,
    };

    const pveActiveEn = renderPhaseBanners('en', {
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 600,
      packedPlayers: [hero],
      localPlayerId: 'h1',
      pveState,
    });
    expect(pveActiveEn).toContain('Wave 2/4');
    expect(pveActiveEn).toContain('5 left');
    expect(pveActiveEn).toContain('3/8');
    expect(pveActiveEn).toContain('Astral Colosseum');
    expect(pveActiveEn).not.toContain('600s');

    const pveActiveZh = renderPhaseBanners('zh-CN', {
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 600,
      packedPlayers: [hero],
      localPlayerId: 'h1',
      pveState,
    });
    expect(pveActiveZh).toContain('第 2/4 波');
    expect(pveActiveZh).toContain('3/8');
    expect(pveActiveZh).not.toContain('600秒');

    for (const phase of ['WAVE_CLEAR', 'ROUND_INTRO'] as const) {
      for (const locale of ['en', 'zh-CN'] as const) {
        const legacyHud = renderPhaseBanners(locale, {
          phase,
          phaseTimeLeftSec: 2,
          packedPlayers: [hero],
          localPlayerId: 'h1',
          pveState,
        });
        expect(legacyHud).toBe(locale === 'en' ? pveActiveEn : pveActiveZh);
      }
    }

    const pveIntroEn = renderPhaseBanners('en', {
      phase: 'ROUND_INTRO',
      phaseTimeLeftSec: 3,
      packedPlayers: [hero],
      localPlayerId: 'h1',
      pveState: { ...pveState, waveIndex: 1 },
    });
    expect(pveIntroEn).toContain('>3s<');
    expect(pveIntroEn).toContain('va-text-countdown');

    const pvpIntro = renderPhaseBanners('en', {
      phase: 'ROUND_INTRO',
      phaseTimeLeftSec: 2,
      packedPlayers: [hero],
    });
    expect(pvpIntro).toContain('va-text-countdown');
    expect(pvpIntro).toContain('data-testid="pvp-timer-shield"');
    expect(pvpIntro).toContain('>2s<');
    expect(pvpIntro).toContain('Round 2/5');

    const pvpActiveEn = renderPhaseBanners('en', {
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 42,
      packedPlayers: [hero],
      localPlayerId: 'h1',
      pveState: null,
    });
    expect(pvpActiveEn).toContain('Round 2/5');
    expect(pvpActiveEn).not.toContain('data-testid="pvp-timer-shield"');
    expect(pvpActiveEn).not.toContain('>42s<');

    const pvpRoundEndEn = renderPhaseBanners('en', {
      phase: 'ROUND_END',
      phaseTimeLeftSec: 5,
      packedPlayers: [hero],
      localPlayerId: 'h1',
      pveState: null,
    });
    expect(pvpRoundEndEn).toContain('data-testid="pvp-timer-shield"');
    expect(pvpRoundEndEn).toContain('>5s<');
  });

  it('renders compact single-button camera cycle pills in combat HUD and lobby rail and cycles personal -> global -> auto -> personal', () => {
    const hero = makePackedPlayer({ id: 'p1', name: 'Alice' });
    const combatEnHtml = renderPhaseBanners('en', {
      phase: 'ROUND_ACTIVE',
      packedPlayers: [hero],
      localPlayerId: 'p1',
      cameraMode: 'personal',
    });
    expect(combatEnHtml).not.toContain('role="radiogroup"');
    expect(combatEnHtml).toContain(
      'aria-label="Camera: Personal View (click to switch to Global View)"',
    );
    expect(combatEnHtml).toContain('>Self<');
    expect(combatEnHtml).not.toContain('>Full<');
    expect(combatEnHtml).not.toContain('>Auto<');

    const lobbyZhHtml = renderPhaseBanners('zh-CN', {
      phase: 'LOBBY_WARMUP',
      packedPlayers: [hero],
      localPlayerId: 'p1',
      cameraMode: 'global',
    });
    expect(lobbyZhHtml).not.toContain('role="radiogroup"');
    expect(lobbyZhHtml).toContain('aria-label="当前视角：固定全局视角（点击切换为自动视角）"');
    expect(lobbyZhHtml).toContain('>全局<');
    expect(lobbyZhHtml).not.toContain('>个人<');
    expect(lobbyZhHtml).not.toContain('>自动<');

    const fakeEvent = { currentTarget: { blur: () => {} } };
    const assertCycleSequence = (phase: GamePhase) => {
      const observed: CameraMode[] = [];
      let current: CameraMode = 'personal';
      for (let i = 0; i < 3; i += 1) {
        const onChangeCameraMode = vi.fn((next: CameraMode) => {
          observed.push(next);
          current = next;
        });
        const tree = captureElementTree('en', () =>
          createElement(PhaseBanners, {
            phase,
            phaseTimeLeftSec: 42,
            round: 1,
            totalRounds: 3,
            shrinkWarning: false,
            localPlayer: hero,
            localPlayerId: 'p1',
            players: [hero],
            packedPlayers: [hero],
            wishSlots: [],
            toasts: [],
            connectionState: 'connected',
            errorBanner: null,
            muted: false,
            musicMuted: false,
            cameraMode: current,
            onChangeCameraMode,
            onToggleMute: () => {},
            onToggleMusic: () => {},
            onDismissError: () => {},
            onOpenCodex: () => {},
          }),
        );

        const radiogroups = findElements(tree, (el) => el.props['role'] === 'radiogroup');
        expect(radiogroups).toHaveLength(0);

        const cycleButtons = findElements(
          tree,
          (el) =>
            el.type === 'button' &&
            typeof el.props['aria-label'] === 'string' &&
            el.props['aria-label'].startsWith('Camera: '),
        );
        expect(cycleButtons).toHaveLength(1);
        (cycleButtons[0]?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(
          fakeEvent,
        );
      }
      expect(observed).toEqual(['global', 'auto', 'personal']);
    };

    assertCycleSequence('ROUND_ACTIVE');
    assertCycleSequence('LOBBY_WARMUP');
  });
});

describe('cameraMode storage persistence, spatial audio sync, and shared fighter stat bars', () => {
  it('normalizes, cycles, reads, and writes camera mode with safe fallbacks for missing or throwing storage', () => {
    expect(CAMERA_MODES).toEqual(['personal', 'global', 'auto']);
    expect(DEFAULT_CAMERA_MODE).toBe('personal');
    expect(DEFAULT_PVE_CAMERA_MODE).toBe('auto');
    expect(resolveDefaultCameraMode(false)).toBe('personal');
    expect(resolveDefaultCameraMode(true)).toBe('auto');
    expect(isCameraMode('personal')).toBe(true);
    expect(isCameraMode('invalid')).toBe(false);

    expect(normalizeCameraMode('personal')).toBe('personal');
    expect(normalizeCameraMode(' GLOBAL ')).toBe('global');
    expect(normalizeCameraMode('Auto')).toBe('auto');
    expect(normalizeCameraMode('invalid')).toBeNull();
    expect(normalizeCameraMode('')).toBeNull();
    expect(normalizeCameraMode(null)).toBeNull();

    expect(getNextCameraMode('personal')).toBe('global');
    expect(getNextCameraMode('global')).toBe('auto');
    expect(getNextCameraMode('auto')).toBe('personal');

    const memStorage = new MemoryStorage();
    expect(readStoredCameraModePreference(null)).toBeNull();
    expect(readStoredCameraModePreference(memStorage)).toBeNull();
    expect(readStoredCameraMode(null)).toBe('personal');
    expect(readStoredCameraMode(memStorage)).toBe('personal');

    const legacyStorage = new MemoryStorage();
    legacyStorage.setItem('vibe-arena:camera-mode', 'global');
    expect(readStoredCameraModePreference(legacyStorage)).toBe('global');
    expect(readStoredCameraMode(legacyStorage)).toBe('global');

    writeStoredCameraMode('auto', memStorage);
    expect(memStorage.getItem(CAMERA_MODE_STORAGE_KEY)).toBe('auto');
    expect(readStoredCameraModePreference(memStorage)).toBe('auto');
    expect(readStoredCameraMode(memStorage)).toBe('auto');

    writeStoredCameraMode('personal', memStorage);
    expect(memStorage.getItem(CAMERA_MODE_STORAGE_KEY)).toBe('personal');
    expect(readStoredCameraModePreference(memStorage)).toBe('personal');
    expect(readStoredCameraMode(memStorage)).toBe('personal');

    writeStoredCameraMode('global', memStorage);
    expect(readStoredCameraModePreference(memStorage)).toBe('global');
    expect(readStoredCameraMode(memStorage)).toBe('global');

    memStorage.setItem(CAMERA_MODE_STORAGE_KEY, 'corrupted_mode');
    expect(readStoredCameraModePreference(memStorage)).toBeNull();
    expect(readStoredCameraMode(memStorage)).toBe('personal');

    const brokenStorage: Storage = {
      length: 0,
      clear: () => {
        throw new Error('blocked');
      },
      getItem: () => {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => writeStoredCameraMode('personal', brokenStorage)).not.toThrow();
    expect(readStoredCameraModePreference(brokenStorage)).toBeNull();
    expect(readStoredCameraMode(brokenStorage)).toBe('personal');
  });

  it('clears spatial audio listener in global camera mode and tracks live player or camera center in personal/auto modes', () => {
    const setListenerPosition = vi.fn();
    const clearListenerPosition = vi.fn();
    const sfxStub: SpatialAudioListener = {
      setListenerPosition,
      clearListenerPosition,
    };
    const rendererStub: CameraWorldPositionReader = {
      getCameraWorldPosition: () => ({ x: 420, y: -60 }),
    };

    const alivePlayer = makePackedPlayer({ x: -1800, y: 120, lifecycle: 'ALIVE' });
    const deadPlayer = makePackedPlayer({ x: -1800, y: 120, lifecycle: 'ELIMINATED' });

    syncSfxListenerForCameraMode(sfxStub, 'global', alivePlayer, rendererStub);
    expect(clearListenerPosition).toHaveBeenCalledTimes(1);
    expect(setListenerPosition).not.toHaveBeenCalled();

    syncSfxListenerForCameraMode(sfxStub, 'personal', alivePlayer, rendererStub);
    syncSfxListenerForCameraMode(sfxStub, 'auto', alivePlayer, rendererStub);
    expect(setListenerPosition.mock.calls).toEqual([
      [-1800, 120],
      [-1800, 120],
    ]);

    syncSfxListenerForCameraMode(sfxStub, 'personal', deadPlayer, rendererStub);
    syncSfxListenerForCameraMode(sfxStub, 'auto', null, rendererStub);
    expect(setListenerPosition.mock.calls.slice(2)).toEqual([
      [420, -60],
      [420, -60],
    ]);
    expect(clearListenerPosition).toHaveBeenCalledTimes(1);
  });

  it('resolveAimOriginPlayer prefers interpolated sampled local player and falls back to latest snapshot only when null', () => {
    const sampled = makePackedPlayer({ id: 'p1', x: 100, y: 80 });
    const latest = makePackedPlayer({ id: 'p1', x: 148, y: 80 });

    expect(resolveAimOriginPlayer(sampled, latest)).toBe(sampled);
    expect(resolveAimOriginPlayer(null, latest)).toBe(latest);
    expect(resolveAimOriginPlayer(null, null)).toBeNull();
  });

  it('computeFighterStatBars normalizes all 6 fighters with one canonical [20, 100] clamp', () => {
    for (const fighter of FIGHTER_CATALOG) {
      const stats = computeFighterStatBars(fighter);
      expect(stats.weightPct).toBeGreaterThanOrEqual(20);
      expect(stats.weightPct).toBeLessThanOrEqual(100);
      expect(stats.speedPct).toBeGreaterThanOrEqual(20);
      expect(stats.speedPct).toBeLessThanOrEqual(100);
      expect(stats.totalJumps).toBe(1 + fighter.airJumps);
    }
    const voltbean = FIGHTER_CATALOG.find((f) => f.id === 'voltbean')!;
    const aubergoliath = FIGHTER_CATALOG.find((f) => f.id === 'aubergoliath')!;
    expect(computeFighterStatBars(voltbean).weightPct).toBe(20);
    expect(computeFighterStatBars(aubergoliath).speedPct).toBe(21);
  });

  it('HeroDockCard memo comparator skips pure kinematic updates and re-renders on HUD field changes', () => {
    const baseHero = makePackedPlayer({ id: 'p1', x: 0, y: 0, vx: 10, damagePct: 24, stocks: 3 });
    const cardBase: HeroDockCardProps = {
      player: baseHero,
      resolvedLocalId: 'p1',
      isPveActive: false,
      topScore: 10,
      maxStocks: 3,
    };
    expect(
      areHeroDockCardPropsEqual(cardBase, {
        ...cardBase,
        player: makePackedPlayer({ ...baseHero, x: 420, y: -90, vx: 380, actionTick: 9 }),
      }),
    ).toBe(true);
    expect(
      areHeroDockCardPropsEqual(cardBase, {
        ...cardBase,
        player: makePackedPlayer({ ...baseHero, damagePct: 38 }),
      }),
    ).toBe(false);
    expect(
      areHeroDockCardPropsEqual(cardBase, {
        ...cardBase,
        player: makePackedPlayer({ ...baseHero, abilityCooldownRatio: 0.5 }),
      }),
    ).toBe(false);
  });
});

describe('Unified Belt-Scroll PvE HUD, Single Toast Cap, Arcade Combo & Collapsible TopRuleBar', () => {
  it('renders unified Belt-Scroll HP/MP/ULT Hero Crest Cards in belt_scroll PvE without PvP % cards or duplicate PveHeroStatusStrip', () => {
    const hero1 = makePackedPlayer({
      id: 'h1',
      name: 'TurboGoliath',
      team: 'heroes',
      role: 'hero',
      fighterId: 'bramble',
      damagePct: 44,
      hp: 220,
      maxHp: 264,
      mana: 67,
      maxMana: 100,
      level: 3,
      potions: 2,
      tonics: 1,
      pveWeaponId: 'iron_broadsword',
      companionId: 'pippin_jay',
      ultimateCharge: 40,
      comboCount: 5,
    });
    const ally2 = makePackedPlayer({
      id: 'h2',
      name: 'VoltBot',
      team: 'heroes',
      role: 'ally',
      isHost: false,
      fighterId: 'voltbean',
      damagePct: 22,
      hp: 150,
      maxHp: 180,
      mana: 80,
      maxMana: 100,
      level: 2,
      ultimateCharge: 73,
      comboCount: 1,
    });
    const beltPveState: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Siege of Crownhold Keep',
      chapterTitleZh: '王冠堡垒围攻战',
      difficulty: 'normal',
      stageStyle: 'belt_scroll',
      waveIndex: 1,
      totalWaves: 3,
      enemiesRemaining: 3,
      enemiesDefeatedTotal: 2,
      partyGold: 185,
      heroProgress: {
        h1: {
          level: 3,
          xp: 45,
          xpToNext: 140,
          statPoints: 0,
          stats: { str: 4, mag: 2, def: 3, agi: 2 },
          equippedWeaponId: 'iron_broadsword',
          equippedCompanionId: 'pippin_jay',
          unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
          unlockedCompanionIds: ['pippin_jay'],
          potions: 2,
          tonics: 1,
        },
      },
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 40,
    };

    const enHtml = renderPhaseBanners('en', {
      packedPlayers: [hero1, ally2],
      localPlayerId: 'h1',
      pveState: beltPveState,
    });

    // The local fighter leads the roster and the shared purse appears once.
    expect(enHtml).toContain('data-testid="pve-party-top-hud"');
    expect(enHtml).toContain('top-2.5');
    expect(enHtml).toContain('data-testid="pve-party-hud-cards"');
    expect(enHtml.match(/aria-current="true"/g)).toHaveLength(1);
    expect(enHtml.match(/data-testid="pve-hero-gold-row"/g)).toHaveLength(1);
    expect(enHtml).toContain('data-testid="pve-hero-card-h1"');
    expect(enHtml).toContain('data-testid="pve-hero-card-h2"');
    expect(enHtml).toContain('data-testid="pve-hero-portrait-frame"');
    expect(enHtml).toContain('data-testid="pve-hero-level-badge"');
    expect(enHtml).toContain('data-testid="pve-hero-medallion"');
    expect(enHtml).toContain('data-testid="pve-hero-hp-bar"');
    expect(enHtml).toContain('data-testid="pve-hero-mp-bar"');
    expect(enHtml).toContain('data-testid="pve-hero-xp-bar"');
    expect(enHtml).toContain('aria-valuenow="220" aria-valuemax="264"');
    expect(enHtml).toContain(`style="width:${(220 / 264) * 100}%"`);
    expect(enHtml).toContain('aria-valuenow="67" aria-valuemax="100"');
    expect(enHtml).toContain('style="width:67%"');
    expect(enHtml).toContain('aria-valuenow="32" aria-valuemax="100"');
    expect(enHtml).toContain(`style="width:${(45 / 140) * 100}%"`);
    expect(enHtml).toContain('style="width:73%"');
    expect(enHtml).toContain('data-secondary="ultimate"');
    expect(enHtml).toContain('data-testid="pve-hero-gold-row"');
    expect(enHtml).toContain('TurboGoliath &lt;1&gt;');
    expect(enHtml).toContain('VoltBot &lt;2&gt;');
    expect(enHtml).not.toContain('va-pve-hero-card');
    expect(enHtml).not.toContain('data-testid="pve-hero-status-strip"');
    // Bulky top-left objective box & top-right wave pill are hidden in belt-scroll combat
    expect(enHtml).not.toContain('Siege of Crownhold Keep');
    expect(enHtml).not.toContain('Wave 1/3');
    // Bottom utility rail stays compact with clear resting contrast (opacity-85 + dark glass backing)
    expect(enHtml).toContain('data-testid="bottom-utility-rail"');
    expect(enHtml).toContain('opacity-85');
    expect(enHtml).toContain('HP 220/264');
    expect(enHtml).toContain('MP 67/100');
    expect(enHtml).toContain('HP 150/180');
    expect(enHtml).toContain('Lv.3');
    expect(enHtml).toContain('Lv.2');
    expect(enHtml).toContain('185G');
    expect(enHtml).toContain('Keep Guard Broadsword');
    expect(enHtml).toContain('Pippin Jay');
    expect(enHtml).toContain('ULT 40%');
    expect(enHtml).not.toContain('stocks remaining');

    // Upper-right Arcade Combo & XP Badge renders for combo >= 3
    expect(enHtml).toContain('data-testid="arcade-combo-badge"');
    expect(enHtml).toContain('5×');
    expect(enHtml).toContain('COMBO!');
    expect(enHtml).toContain('XP 45/140');
    const comboBadge = enHtml.split('data-testid="arcade-combo-badge"')[1]?.split('</aside>')[0];
    expect(comboBadge).toContain('va-combo-count');
    expect(comboBadge).toContain(`style="width:${(45 / 140) * 100}%"`);
    expect(comboBadge).not.toContain('va-pop-in');

    // Bilingual zh-CN verification
    const zhHtml = renderPhaseBanners('zh-CN', {
      packedPlayers: [hero1, ally2],
      localPlayerId: 'h1',
      pveState: beltPveState,
    });
    expect(zhHtml).toContain('连击风暴！');
    expect(zhHtml).toContain('生命 220/264');
    expect(zhHtml).toContain('魔力 67/100');
  });

  it('renders ornate bottom-center Belt-Scroll Boss Health Bar with Angry Boss Medallion during belt-scroll boss fights', () => {
    const hero = makePackedPlayer({
      id: 'h1',
      name: 'ZestySlammer',
      team: 'heroes',
      role: 'hero',
      fighterId: 'bramble',
      hp: 240,
      maxHp: 264,
      mana: 90,
      maxMana: 100,
    });
    const boss = makePackedPlayer({
      id: 'e_boss',
      name: 'Archon Null',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'archon_null',
      hp: 420,
      maxHp: 780,
      bossPhase: 2,
      bossEnraged: true,
    });
    const beltBossPveState: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Siege of Crownhold Keep',
      chapterTitleZh: '王冠堡垒围攻战',
      difficulty: 'normal',
      stageStyle: 'belt_scroll',
      waveIndex: 3,
      totalWaves: 3,
      enemiesRemaining: 1,
      enemiesDefeatedTotal: 12,
      partyGold: 270,
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 120,
    };

    const html = renderPhaseBanners('en', {
      packedPlayers: [hero, boss],
      localPlayerId: 'h1',
      pveState: beltBossPveState,
    });

    expect(html).toContain('data-testid="pve-party-top-hud"');
    expect(html).toContain('data-testid="boss-health-bar-belt"');
    expect(html).toContain('data-testid="pve-boss-medallion"');
    expect(html).toContain('bottom-3');
    expect(html).not.toContain('top-[56px]');
    expect(html).toContain('Archon Null');
    expect(html).toContain('ENRAGED');
    expect(html).toContain('Phase 2/3');
    expect(html).toContain('420 / 780');
    expect(html).toMatch(/role="progressbar"[^>]*aria-valuenow="420"[^>]*aria-valuemax="780"/);
    expect(html).toContain(`style="width:${(420 / 780) * 100}%"`);
  });

  it('composites the event fill inside the clipped field and compact rails', () => {
    const event: PackedArenaEvent = {
      id: 'keep-warning',
      kind: 'overdrive_surge',
      phase: 'telegraph',
      progress: 0.375,
      timeLeftSec: 1.8,
    };
    for (const locale of ['en', 'zh-CN'] as const) {
      const field = renderWithLocale(locale, createElement(PveEventNotice, { event }));
      const touch = renderWithLocale(
        locale,
        createElement(CombatAlertCompactTicker, {
          phase: 'ROUND_ACTIVE',
          isBeltScrollHud: true,
          hasActiveBoss: false,
          suddenDeath: false,
          hasOracleProphecy: false,
          pveState: null,
          arenaEvents: [event],
          latestToast: null,
          connectionState: 'connected',
          errorBanner: null,
          onDismissError: () => undefined,
        }),
      );
      for (const hud of [field, touch]) {
        expect(hud).toContain('/art/events/overdrive_surge.webp');
        expect(hud).toContain('style="transform:scaleX(0.375)"');
        expect(hud).not.toContain('style="width:37.5%"');
      }
    }
  });

  it('caps CombatAlertOverlays to a single latest combat toast banner even when 4 toasts are supplied', () => {
    const hero = makePackedPlayer({ id: 'h1', name: 'Hero', comboCount: 1 });
    const fourToasts: readonly AnnouncementToast[] = [
      { id: 1, text: 'GoliathBot unleashed Colossus Cataclysm!', tone: 'hype' },
      { id: 2, text: 'PeachyBot unleashed Grand Blossom Typhoon!', tone: 'hype' },
      { id: 3, text: 'Ironpaw Raider unleashed Crimson Blade Tempest!', tone: 'warning' },
      { id: 4, text: 'VoltBot unleashed Hyper-Volt Thunderstorm!', tone: 'hype' },
    ];
    const html = renderWithLocale(
      'en',
      createElement(PhaseBanners, {
        phase: 'ROUND_ACTIVE',
        phaseTimeLeftSec: 30,
        round: 1,
        totalRounds: 3,
        shrinkWarning: false,
        localPlayer: hero,
        localPlayerId: 'h1',
        players: [hero],
        packedPlayers: [hero],
        wishSlots: [],
        toasts: fourToasts,
        connectionState: 'connected',
        errorBanner: null,
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onDismissError: () => {},
      }),
    );

    const toastMatches = html.match(/data-testid="combat-toast-banner"/g) ?? [];
    expect(toastMatches).toHaveLength(1);
    expect(html).toContain('VoltBot unleashed Hyper-Volt Thunderstorm!');
    expect(html).not.toContain('GoliathBot unleashed Colossus Cataclysm!');
    expect(html).not.toContain('PeachyBot unleashed Grand Blossom Typhoon!');
    // Combo < 3 hides arcade combo badge
    expect(html).not.toContain('data-testid="arcade-combo-badge"');
  });

  it('TopRuleBar collapses 6 empty slots in PvE into a compact bilingual crest pill and expands only active rules while preserving 6 PvP slots', () => {
    const pveEmptyEn = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [], isPve: true }),
    );
    expect(pveEmptyEn).toContain('data-testid="top-rule-bar-pve-clear"');
    expect(pveEmptyEn).toContain("Monkey's Paw Laws: Clear");
    expect(pveEmptyEn).not.toContain('Slot 1');
    expect(pveEmptyEn).not.toContain('Slot 6');

    const pveEmptyZh = renderWithLocale(
      'zh-CN',
      createElement(TopRuleBar, { activeRules: [], isPve: true }),
    );
    expect(pveEmptyZh).toContain('猴爪法则：平静');
    expect(pveEmptyZh).not.toContain('槽位 1');

    const sampleRule: ActiveRuleSlot = {
      slotIndex: 0,
      activatedAtRound: 1,
      status: 'ACTIVE',
      evictVotes: 0,
      rule: {
        id: 'mod_boss_curse',
        title: 'Cursed Meteor Gale',
        titleZh: '诅咒陨石狂风',
        monkeyPawNote: 'Meteors rain while heroes gain speed.',
        monkeyPawNoteZh: '陨石坠落，但英雄移速提升。',
        category: 'chaos',
        iconEmoji: '☄️',
        fairnessMode: 'monkey_paw_twist',
        origin: 'compiled',
      },
    };
    const pveActiveHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [sampleRule], isPve: true }),
    );
    expect(pveActiveHtml).toContain('Cursed Meteor Gale');
    expect(pveActiveHtml).not.toContain('Slot 2');
    expect(pveActiveHtml).not.toContain('data-testid="top-rule-bar-pve-clear"');

    // Belt-scroll combat hides empty TopRuleBar completely & renders compact medallions below top HUD when rules are active
    const beltEmptyHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [], isPve: true, isBeltScrollCombat: true }),
    );
    expect(beltEmptyHtml).toBe('');

    const beltActiveHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, {
        activeRules: [sampleRule],
        isPve: true,
        isBeltScrollCombat: true,
      }),
    );
    expect(beltActiveHtml).toContain('data-testid="top-rule-bar-belt-medallions"');
    expect(beltActiveHtml).toContain('top-[88px]');
    expect(beltActiveHtml).toContain('Cursed Meteor Gale');

    const pvpEmptyHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [], isPve: false }),
    );
    expect(pvpEmptyHtml).toContain('data-testid="top-rule-bar-tarot-tray"');
    expect(pvpEmptyHtml).toContain('va-tarot-notch');
    expect(pvpEmptyHtml).toContain('Slot 1');
    expect(pvpEmptyHtml).toContain('Slot 6');
    expect(pvpEmptyHtml).not.toContain('data-testid="top-rule-bar-pve-clear"');
  });

  it('renders forged cel-storybook PvP HUD plaques, unclipped combo tags, carved timer shield, hardware switches, opaque PvE bar troughs, and lobby stage scroll chevrons', () => {
    const local = makePackedPlayer({ id: 'p1', name: 'GildedLock', damagePct: 55, comboCount: 5 });
    const rival = makePackedPlayer({ id: 'p2', name: 'VoltBot', damagePct: 35, comboCount: 0 });
    const pvpHtml = renderPhaseBanners('en', {
      packedPlayers: [local, rival],
      localPlayerId: 'p1',
      phaseTimeLeftSec: 73,
    });

    expect(pvpHtml).toContain('data-testid="pvp-standings-crest"');
    expect(pvpHtml).toContain('data-testid="pvp-match-banner"');
    expect(pvpHtml).not.toContain('data-testid="pvp-timer-shield"');
    expect(pvpHtml).not.toContain('>73s<');
    const pvpIntroTimerHtml = renderPhaseBanners('en', {
      phase: 'ROUND_INTRO',
      packedPlayers: [local, rival],
      localPlayerId: 'p1',
      phaseTimeLeftSec: 73,
    });
    expect(pvpIntroTimerHtml).toContain('data-testid="pvp-timer-shield"');
    expect(pvpIntroTimerHtml).toContain('>73s<');
    expect(pvpHtml).toContain('data-testid="pvp-fighter-dock"');
    expect(pvpHtml).toContain('pt-7');
    expect(pvpHtml).toContain('overflow-x-auto');
    expect(pvpHtml).not.toContain('md:overflow-visible');
    expect(pvpHtml).toContain('min-w-[164px] max-w-[194px]');
    expect(pvpHtml).toContain('data-testid="pvp-fighter-plaque-p1"');
    expect(pvpHtml).toContain('va-brawler-plaque-local');
    expect(pvpHtml).toContain('overflow-visible');
    expect(pvpHtml).toContain('data-testid="pvp-combo-tag-p1"');
    expect(pvpHtml).toContain('va-hardware-switch');
    expect(pvpHtml).not.toContain('backdrop-blur');

    const beltHero = makePackedPlayer({
      id: 'h1',
      name: 'NeonPeach',
      team: 'heroes',
      role: 'hero',
      hp: 160,
      maxHp: 200,
      mana: 70,
      maxMana: 100,
    });
    const beltPveHtml = renderPhaseBanners('en', {
      packedPlayers: [beltHero],
      localPlayerId: 'h1',
      pveState: {
        missionId: 'ch1_crownhold_keep',
        isSideQuest: false,
        chapterNumber: 1,
        chapterTitle: 'Siege of Crownhold Keep',
        chapterTitleZh: '王冠堡垒围攻战',
        difficulty: 'normal',
        stageStyle: 'belt_scroll',
        waveIndex: 1,
        totalWaves: 3,
        enemiesRemaining: 2,
        enemiesDefeatedTotal: 0,
        partyGold: 10,
        activeRelicIds: [],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 12,
      },
    });
    expect(beltPveHtml).toContain('data-testid="pve-party-hud-canopy"');
    expect(beltPveHtml).not.toContain('bg-[#1b1412]/82');
    expect(beltPveHtml).not.toContain('bg-[#14191e]/82');
    expect(beltPveHtml).not.toContain('bg-[#1a141c]/80');

    const mapStripEn = renderWithLocale(
      'en',
      createElement(LobbyDesktopMapStrip, {
        isHost: true,
        isPve: false,
        missionPickerOpen: false,
        activeMission: {
          id: 'ch1_crownhold_keep',
          isSideQuest: false,
          chapterNumber: 1,
          title: 'Siege of Crownhold Keep',
          titleZh: '王冠堡垒围攻战',
          subtitle: '',
          subtitleZh: '',
          mapId: 'crownhold_keep',
          bossId: 'warden_crag',
          waves: [],
          openingDialogue: [],
          clearDialogue: [],
          relicPool: [],
        } as unknown as Parameters<typeof LobbyDesktopMapStrip>[0]['activeMission'],
        activeMapId: 'crownhold_keep',
        discoveredSecretsCount: 0,
        onToggleMissionPicker: () => {},
        onSelectMap: () => {},
      }),
    );
    expect(mapStripEn).toContain('data-testid="lobby-map-scroll-left"');
    expect(mapStripEn).toContain('data-testid="lobby-map-scroll-right"');
    expect(mapStripEn).toContain('Scroll stages right');

    const mapStripZh = renderWithLocale(
      'zh-CN',
      createElement(LobbyDesktopMapStrip, {
        isHost: true,
        isPve: false,
        missionPickerOpen: false,
        activeMission: {
          id: 'ch1_crownhold_keep',
          isSideQuest: false,
          chapterNumber: 1,
          title: 'Siege of Crownhold Keep',
          titleZh: '王冠堡垒围攻战',
          subtitle: '',
          subtitleZh: '',
          mapId: 'crownhold_keep',
          bossId: 'warden_crag',
          waves: [],
          openingDialogue: [],
          clearDialogue: [],
          relicPool: [],
        } as unknown as Parameters<typeof LobbyDesktopMapStrip>[0]['activeMission'],
        activeMapId: 'crownhold_keep',
        discoveredSecretsCount: 0,
        onToggleMissionPicker: () => {},
        onSelectMap: () => {},
      }),
    );
    expect(mapStripZh).toContain('向右滚动舞台');
  });

  it('renders bilingual Stage Collapse hazard pill & danger plaque during PvP collapse and updates HeroDockArmorBar + heroHudSignature on armor changes', () => {
    const intact = makePackedPlayer({
      id: 'p1',
      name: 'Bramble',
      armorHp: 64,
      maxArmorHp: 80,
      armorBroken: false,
    });
    const broken = makePackedPlayer({
      id: 'p2',
      name: 'Volt',
      armorHp: 0,
      maxArmorHp: 80,
      armorBroken: true,
    });
    const eliminated = makePackedPlayer({
      id: 'p3',
      name: 'Fallen',
      lifecycle: 'ELIMINATED',
      armorHp: 40,
      maxArmorHp: 80,
      armorBroken: false,
    });

    const collapseEn = renderPhaseBanners('en', {
      phase: 'ROUND_ACTIVE',
      collapseProgress: 0.42,
      packedPlayers: [intact, broken, eliminated],
      localPlayerId: 'p1',
      pveState: null,
    });
    expect(collapseEn).toContain('data-testid="pvp-collapse-banner"');
    expect(collapseEn).toContain('STAGE COLLAPSE · 42%');
    expect(collapseEn).toContain('ABYSSAL MIASMA CLOSING IN');
    expect(collapseEn).toContain('va-crest-plaque-danger');
    expect(collapseEn).not.toContain('data-testid="pvp-timer-shield"');
    expect(collapseEn).toContain('data-testid="pvp-armor-bar-p1"');
    expect(collapseEn).toContain('data-armor-state="intact"');
    expect(collapseEn).toContain('ARMOR 64/80');
    expect(collapseEn).toContain('data-testid="pvp-armor-bar-p2"');
    expect(collapseEn).toContain('data-armor-state="broken"');
    expect(collapseEn).toContain('ARMOR BROKEN · KO DANGER');
    expect(collapseEn).not.toContain('data-testid="pvp-armor-bar-p3"');

    const collapseZh = renderPhaseBanners('zh-CN', {
      phase: 'ROUND_ACTIVE',
      collapseProgress: 0.42,
      packedPlayers: [intact, broken],
      localPlayerId: 'p1',
      pveState: null,
    });
    expect(collapseZh).toContain('地图塌陷 · 42%');
    expect(collapseZh).toContain('护甲 64/80');
    expect(collapseZh).toContain('破甲危局！一击击飞');

    // PvE never renders PvP collapse banner or PvP armor bar
    const pveHtml = renderPhaseBanners('en', {
      phase: 'ROUND_ACTIVE',
      collapseProgress: 0.65,
      packedPlayers: [intact],
      localPlayerId: 'p1',
      pveState: {
        missionId: 'ch1_crownhold_keep',
        isSideQuest: false,
        chapterNumber: 1,
        chapterTitle: 'Siege',
        chapterTitleZh: '围攻',
        difficulty: 'normal',
        waveIndex: 1,
        totalWaves: 3,
        enemiesRemaining: 2,
        enemiesDefeatedTotal: 0,
        partyGold: 0,
        activeRelicIds: [],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 10,
      },
    });
    expect(pveHtml).not.toContain('data-testid="pvp-collapse-banner"');
    expect(pveHtml).not.toContain('data-testid="pvp-armor-bar-p1"');

    // heroHudSignature memo invalidation on armorHp, maxArmorHp, and armorBroken changes
    const cardBase = {
      player: intact,
      resolvedLocalId: 'p1',
      isPveActive: false,
      topScore: 1,
      maxStocks: 3,
    };
    expect(areHeroDockCardPropsEqual(cardBase, { ...cardBase, player: { ...intact } })).toBe(true);
    expect(
      areHeroDockCardPropsEqual(cardBase, { ...cardBase, player: { ...intact, armorHp: 50 } }),
    ).toBe(false);
    expect(
      areHeroDockCardPropsEqual(cardBase, { ...cardBase, player: { ...intact, maxArmorHp: 100 } }),
    ).toBe(false);
    expect(
      areHeroDockCardPropsEqual(cardBase, {
        ...cardBase,
        player: { ...intact, armorBroken: true },
      }),
    ).toBe(false);
  });
});
