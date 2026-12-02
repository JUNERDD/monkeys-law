import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { Locale } from '../i18n/index.js';
import { HeroFighterDock } from '../ui/banners/HeroFighterDock.js';
import { PvePartyHudCards } from '../ui/banners/PvePartyHudCards.js';
import { makePlayer } from './helpers/snapshotFixtures.js';
import {
  captureElementTree,
  extractNodeText,
  findElements,
  renderWithLocale,
} from './uiTestUtils.js';

function dock(overrides: Partial<PackedPlayer>, isPveActive = true, hasDownedAlly = false) {
  return createElement(HeroFighterDock, {
    heroDockPlayers: [makePlayer({ name: 'Volt', fighterId: 'voltbean', ...overrides })],
    resolvedLocalId: 'p1',
    isPveActive,
    isBeltScrollHud: false,
    isLobbyPhase: false,
    hasDownedAlly,
    topScore: 1,
    maxStocks: 3,
  });
}

it.each([false, true])(
  'paints the belt-scroll portrait without a subtree clip (compact %s)',
  (compact) => {
    const tree = captureElementTree('en', () =>
      createElement(PvePartyHudCards, {
        heroDockPlayers: [makePlayer({ fighterId: 'bramble' })],
        pveState: null,
        resolvedLocalId: 'p1',
        compact,
      }),
    );
    const frame = findElements(
      tree,
      (el) => el.props['data-testid'] === 'pve-hero-portrait-frame',
    )[0]!;
    const art = findElements(frame, (el) => el.type === 'img')[0]!;
    expect(art.props.src).toContain('fighter-bramble.webp');
    expect(art.props.className).toBe('va-party-art');
    expect(frame.props.className).not.toContain('overflow-hidden');
    expect(
      findElements(frame, (el) => String(el.props.className).includes('overflow-hidden')),
    ).toHaveLength(0);
  },
);

describe('non-scrolling combat hero dock', () => {
  it.each([
    ['en', 'Stand near downed ally to revive'],
    ['zh-CN', '靠近倒地队友站立即可复活'],
  ] as const)('keeps the revive prompt and its shield steady in %s', (locale, label) => {
    const tree = captureElementTree(locale, () => dock({}, true, true));
    const prompt = findElements(
      tree,
      (el) =>
        el.type === 'div' &&
        extractNodeText(el) === label &&
        findElements(el, (child) => child.type === 'svg').length === 1,
    ).at(-1)!;
    const shield = findElements(prompt, (el) => el.type === 'svg')[0]!;
    expect(shield.props['aria-hidden']).toBe('true');
    for (const node of [prompt, shield]) {
      expect(node.props.className).not.toMatch(/va-pop-in|animate-|transition-opacity/);
    }
  });

  it('retains the combo badge across hits and replays only the small star', () => {
    const readCombo = (count: number, locale: Locale) => {
      const tree = captureElementTree(locale, () => dock({ comboCount: count, damagePct: 60 }));
      const badge = findElements(tree, (el) => el.props['data-testid'] === 'pvp-combo-tag-p1')[0]!;
      expect(badge.props.className).not.toContain('va-pop-in');
      const star = findElements(badge, (el) => el.type === 'svg')[0]!;
      expect(star.props.className).toContain('overflow-visible');
      const damage = findElements(tree, (el) => el.key === 'p1' && el.type === 'div')[0]!;
      expect(extractNodeText(damage)).toBe('60%');
      return { key: badge.key, starKey: star.key, label: extractNodeText(badge) };
    };
    const first = readCombo(2, 'en');
    const next = readCombo(3, 'en');
    expect(first).toEqual({ key: next.key, starKey: '2', label: '2 HIT' });
    expect(next.starKey).toBe('3');
    expect(readCombo(11, 'zh-CN').label).toBe('11 连击');
    expect(renderWithLocale('en', dock({ comboCount: 1 }))).not.toContain('pvp-combo-tag-p1');
  });

  it('uses fixed portrait geometry and toggles the downed face across the fighter catalog', () => {
    for (const fighter of FIGHTER_CATALOG) {
      const active = renderWithLocale('en', dock({ fighterId: fighter.id }));
      const downed = renderWithLocale(
        'en',
        dock({ fighterId: fighter.id, lifecycle: 'ELIMINATED' }),
      );
      for (const html of [active, downed]) {
        expect(html).toContain('<svg role="img" aria-label="Volt" viewBox="0 0 48 48"');
        expect(html).not.toMatch(/<img\b|gradient|grayscale|opacity-45|opacity-85/);
      }
      const portrait = /<svg role="img"[\s\S]*?<\/svg>/;
      expect(portrait.exec(downed)?.[0]).not.toBe(portrait.exec(active)?.[0]);
      expect(downed).toContain('data-downed=""');
      expect(downed).toContain('DOWNED');
      expect(active).not.toContain('data-downed=""');
    }
  });

  it('updates charge, revival and cooldown directly inside their tracks and retains the weapon readings', () => {
    const player = {
      ultimateCharge: 57,
      abilityCooldownRatio: 0.31,
      heldItem: 'katana',
      heldItemUses: 4,
    } as const;
    const active = renderWithLocale('en', dock(player));
    expect(active).toContain('aria-valuenow="57" aria-label="ULT 57%"');
    expect(active).toContain('style="width:57%;');
    expect(active).toContain('style="height:69%;');
    expect(active).toContain('Storm Katana: 4 of 6 uses remaining');
    expect(active).toMatch(/<img[^>]+alt="Storm Katana"[^>]*>/);
    expect(active).not.toMatch(/transition-\[opacity\]|will-change-transform|scale[XY]\(|gradient/);
    const ready = renderWithLocale('zh-CN', dock({ ...player, ultimateCharge: 100 }));
    expect(ready).toContain('aria-valuenow="100" aria-label="大招就绪 [U/R]"');
    expect(ready).toContain('va-hero-dock-ready-star');
    expect(ready).not.toContain('va-ult-ready-pulse');
    const downed = renderWithLocale(
      'zh-CN',
      dock({ ...player, lifecycle: 'ELIMINATED', downedReviveProgress: 0.43 }),
    );
    expect(downed).toContain('救援中 43%');
    expect(downed).toContain('aria-valuenow="43" aria-label="倒地"');
    expect(downed).toContain('style="width:43%"');
    expect(downed).not.toMatch(/<img\b|scaleX|grayscale/);
  });

  it('preserves the portrait, combo pop and ready plaque in the PvP dock', () => {
    const html = renderWithLocale('en', dock({ comboCount: 4, ultimateCharge: 100 }, false));
    expect(html).toMatch(/<img[^>]+alt="Volt"/);
    expect(html).toContain('va-brawler-plaque-local');
    expect(html).toContain('va-ult-ready-pulse');
    expect(html).toContain('va-pop-in');
    expect(html).toContain('4 HIT');
    expect(html).not.toContain('va-hero-dock-plaque');
  });

  it('renders sculpted cel-inked armor plate segments in PvP dock (intact vs shattered) and omits them in PvE', () => {
    const intactPvp = renderWithLocale(
      'en',
      dock({ armorHp: 48, maxArmorHp: 80, armorBroken: false }, false),
    );
    expect(intactPvp).toContain('data-testid="pvp-armor-bar-p1"');
    expect(intactPvp).toContain('data-armor-state="intact"');
    expect(intactPvp).toContain('ARMOR 48/80');

    const sliverIntactPvp = renderWithLocale(
      'en',
      dock({ armorHp: 0.1, maxArmorHp: 80, armorBroken: false }, false),
    );
    expect(sliverIntactPvp).toContain('data-armor-state="intact"');
    expect(sliverIntactPvp).toContain('aria-valuenow="1"');
    expect(sliverIntactPvp).toContain('ARMOR 1/80');
    expect(sliverIntactPvp).toContain('>1%<');
    expect(sliverIntactPvp).not.toContain('ARMOR 0/80');

    const brokenPvp = renderWithLocale(
      'zh-CN',
      dock({ armorHp: 0, maxArmorHp: 80, armorBroken: true }, false),
    );
    expect(brokenPvp).toContain('data-armor-state="broken"');
    expect(brokenPvp).toContain('破甲危局！一击击飞');

    const pve = renderWithLocale(
      'en',
      dock({ armorHp: 48, maxArmorHp: 80, armorBroken: false }, true),
    );
    expect(pve).not.toContain('data-testid="pvp-armor-bar-p1"');
  });
});
