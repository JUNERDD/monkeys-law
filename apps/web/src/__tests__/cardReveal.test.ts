import { CAMPAIGN_RELICS } from '@monkeys-law/shared';
import type { ActiveRuleSlot, RuleEvictedMessage } from '@monkeys-law/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider, getMessages, localizeEvictedRule } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import {
  CardReveal,
  buildCardRevealSignature,
  formatRuleOrigin,
  isLegendaryRevealFairness,
} from '../ui/CardReveal.js';
import type { CardRevealProps } from '../ui/CardReveal.js';
import { WishEvictionPanel } from '../ui/WishEvictionPanel.js';
import { RelicGlyph, VIBE_EMOJIS, VibeEmoteGlyph } from '../ui/icons/cardEmblems.js';
import { GuaranteedRelicTag, RelicIconTile } from '../ui/shared/RelicBadge.js';

function makeSlot(
  id: string,
  fairnessMode: ActiveRuleSlot['rule']['fairnessMode'],
  overrides: Partial<ActiveRuleSlot['rule']> = {},
  slotIndex = 0,
): ActiveRuleSlot {
  return {
    slotIndex,
    status: 'ACTIVE',
    activatedAtRound: 2,
    evictVotes: 0,
    rule: {
      id,
      title: 'Test Rule',
      monkeyPawNote: 'Chaos ensues for everyone equally!',
      category: 'chaos',
      iconEmoji: '🍌',
      fairnessMode,
      ...overrides,
    },
  };
}

function renderCardReveal(locale: Locale, props: CardRevealProps): string {
  return renderToStaticMarkup(
    createElement(I18nProvider, { initialLocale: locale }, createElement(CardReveal, props)),
  )
    .replaceAll('&#x27;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"');
}

describe('CardReveal helpers', () => {
  it('produces a stable primitive signature across cloned arrays so parent snapshot ticks do not reset reveal timers', () => {
    const cardsA = [makeSlot('r1', 'symmetric'), makeSlot('r2', 'monkey_paw_twist')];
    const cardsB = cardsA.map((slot) => ({ ...slot, rule: { ...slot.rule } }));

    expect(buildCardRevealSignature(cardsA)).toBe(buildCardRevealSignature(cardsB));
    expect(buildCardRevealSignature(cardsA)).toBe('r1:symmetric|r2:monkey_paw_twist');
  });

  it('caps the reveal signature to the first two revealed cards', () => {
    const cards = [
      makeSlot('r1', 'symmetric'),
      makeSlot('r2', 'monkey_paw_twist'),
      makeSlot('r3', 'karma_reversal'),
    ];
    expect(buildCardRevealSignature(cards)).toBe('r1:symmetric|r2:monkey_paw_twist');
  });

  it('classifies monkey_paw_twist and karma_reversal as legendary reveals', () => {
    expect(isLegendaryRevealFairness('symmetric')).toBe(false);
    expect(isLegendaryRevealFairness('monkey_paw_twist')).toBe(true);
    expect(isLegendaryRevealFairness('karma_reversal')).toBe(true);
  });

  it('formats compile origins into sentence-case colophon labels', () => {
    expect(formatRuleOrigin('compiled')).toBe('AI compiled');
    expect(formatRuleOrigin('healed')).toBe('AI repaired');
    expect(formatRuleOrigin('fallback')).toBe('Referee vault');
    expect(formatRuleOrigin('deck')).toBe('Saved deck');
    expect(formatRuleOrigin(undefined)).toBe('New rule');
  });

  it('localizes evicted rules preferring titleZh when present in zh-CN', () => {
    expect(
      localizeEvictedRule({ title: 'Gravity Storm', titleZh: '重力风暴' }, 'zh-CN').title,
    ).toBe('重力风暴');
    expect(localizeEvictedRule({ title: 'Moon-Jump Chaos' }, 'zh-CN').title).toBe('月球弹跳狂潮');
    expect(
      localizeEvictedRule({ title: 'Moon-Jump Chaos', titleZh: '月球弹跳狂潮' }, 'en').title,
    ).toBe('Moon-Jump Chaos');
  });
});

describe('CardReveal component rendering', () => {
  it('renders standard and legendary rule cards capped at 2 with evicted rule shred strip in EN', () => {
    const cards = [
      makeSlot(
        'r1',
        'symmetric',
        { title: 'Ice Floor', authorName: 'TurboKnight', origin: 'compiled', category: 'physics' },
        0,
      ),
      makeSlot(
        'r2',
        'monkey_paw_twist',
        { title: 'Meteor Rain', origin: 'healed', category: 'hazard' },
        1,
      ),
      makeSlot('r3', 'karma_reversal', { title: 'Hidden Third Card' }, 2),
    ];
    const evictedRules: RuleEvictedMessage[] = [
      {
        type: 'RULE_EVICTED',
        ruleId: 'old-1',
        title: 'Old Wind',
        slotIndex: 0,
        reason: 'slot_limit',
      },
    ];

    const html = renderCardReveal('en', { round: 3, cards, evictedRules });

    const enMessages = getMessages('en');
    expect(html).toContain(enMessages.cardReveal.heading);
    expect(html).toContain(enMessages.cardReveal.roundUpdate(3));
    expect(html).toContain('/art/card-back-sigil.webp');
    expect(html).toContain('/art/card-back-legendary.webp');
    expect(html).toContain('va-foil-sheen');
    expect(html).toContain('Ice Floor');
    expect(html).toContain('Meteor Rain');
    expect(html).not.toContain('Hidden Third Card');
    expect(html).toContain('Wished by TurboKnight');
    expect(html).toContain('Arena Referee');
    expect(html).toContain('AI compiled');
    expect(html).toContain('AI repaired');
    expect(html).toContain('Slot 1 shredded');
    expect(html).toContain('Old Wind');
    expect(html).not.toContain('va-card-flipped');
  });

  it('localizes headings, card origins, and evicted titles in zh-CN and omits shred strip when empty', () => {
    const cards = [
      makeSlot(
        'r1',
        'karma_reversal',
        {
          title: 'Gravity Storm',
          titleZh: '重力风暴',
          monkeyPawNote: 'Heavy falls for all.',
          monkeyPawNoteZh: '全员失重坠落。',
          origin: 'fallback',
        },
        1,
      ),
    ];

    const html = renderCardReveal('zh-CN', { round: 2, cards, evictedRules: [] });

    expect(html).toContain('重力风暴');
    expect(html).toContain('全员失重坠落。');
    expect(html).toContain('/art/card-back-legendary.webp');
    expect(html).toContain('va-edict-tablet-legendary');
    expect(html).not.toContain('va-shred-evict');
  });

  it('uses forged obsidian-lacquer edict tablet classes and renders cel-vector SVG glyphs without raw Unicode emojis in relics and vibe buttons', () => {
    const cards = [
      makeSlot('r1', 'symmetric', { title: 'Bouncy Floor', category: 'physics' }, 0),
      makeSlot('r2', 'monkey_paw_twist', { title: 'Anvil Rain', category: 'hazard' }, 1),
    ];
    const html = renderCardReveal('en', {
      round: 2,
      cards,
      evictedRules: [
        {
          type: 'RULE_EVICTED',
          ruleId: 'old',
          title: 'Old Law',
          slotIndex: 0,
          reason: 'slot_limit',
        },
      ],
    });
    expect(html).toContain('va-edict-tablet');
    expect(html).toContain('va-edict-tablet-legendary');
    expect(html).toContain('va-edict-shred-strip');
    expect(html).toContain('va-stamped-tag');

    for (const relic of CAMPAIGN_RELICS) {
      const glyphHtml = renderToStaticMarkup(createElement(RelicGlyph, { relicId: relic.id }));
      expect(glyphHtml, relic.id).toContain('<svg');
      expect(glyphHtml, relic.id).not.toContain(relic.iconEmoji);

      const tileHtml = renderToStaticMarkup(
        createElement(
          I18nProvider,
          { initialLocale: 'en' },
          createElement(RelicIconTile, { relicId: relic.id }),
          createElement(GuaranteedRelicTag, { relicId: relic.id }),
        ),
      );
      expect(tileHtml, relic.id).toContain('<svg');
      expect(tileHtml, relic.id).not.toContain(relic.iconEmoji);
    }

    for (const emoji of VIBE_EMOJIS) {
      const emoteHtml = renderToStaticMarkup(createElement(VibeEmoteGlyph, { emoji }));
      expect(emoteHtml, emoji).toContain('<svg');
      expect(emoteHtml, emoji).not.toContain(emoji);
    }

    const panelHtml = renderToStaticMarkup(
      createElement(
        I18nProvider,
        { initialLocale: 'en' },
        createElement(WishEvictionPanel, {
          showLockedNotice: true,
          activeRules: cards,
          votedRuleId: null,
          onVoteEvict: () => {},
          onVibeReact: () => {},
        }),
      ),
    );
    expect(panelHtml).toContain('<svg');
    for (const emoji of VIBE_EMOJIS) {
      expect(panelHtml).not.toContain(`>${emoji}<`);
    }
  });
});
