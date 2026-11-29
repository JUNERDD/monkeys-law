import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps the moving parts of combat event rails on solid paint and compositor transitions', () => {
  const css = readFileSync(new URL('../src/ui/banners/combatNotices.css', import.meta.url), 'utf8');
  const baseFill = css.match(/\.va-event-track i\s*\{([^}]+)\}/)?.[1];
  expect(baseFill).toMatch(/border-bottom:\s*1px solid|box-shadow:\s*inset 0 -1px/);
  const fills = [...css.matchAll(/\.va-event-(?:rail|track)[^{}]*?\s+i\s*\{([^}]+)\}/g)];
  expect(fills.length).toBeGreaterThan(0);
  for (const [, declarations] of fills) {
    expect(declarations).not.toMatch(/gradient\(|transition\s*:\s*(?:width|all)\b/);
  }
});
