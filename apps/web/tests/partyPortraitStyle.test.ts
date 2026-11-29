import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('repaints the party art without clipping the portrait subtree at either HUD size', () => {
  const css = readFileSync(new URL('../src/ui/banners/partyHud.css', import.meta.url), 'utf8');
  const rules = Array.from(css.matchAll(/\.va-party-portrait-frame\s*\{([^}]+)\}/g));
  expect(rules.length).toBeGreaterThan(0);
  for (const rule of rules) expect(rule[1]).not.toMatch(/overflow[^:]*:\s*(hidden|clip)/);
});
