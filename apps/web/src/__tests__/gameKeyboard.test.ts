import { describe, expect, it } from 'vitest';
import { directionalIndex } from '../ui/shared/gameKeyboard.js';

const rect = (x: number, y: number, w: number, h: number) => ({
  left: x,
  top: y,
  right: x + w,
  bottom: y + h,
});

describe('game menu arrow navigation', () => {
  it('follows the visual row or column across unevenly sized controls', () => {
    const origin = rect(40, 30, 200, 50);
    const cards = [rect(300, 30, 100, 50), rect(40, 100, 200, 50), rect(260, 98, 90, 35), origin];
    expect(directionalIndex(origin, cards, 'right')).toBe(0);
    expect(directionalIndex(origin, cards, 'down')).toBe(1);
    expect(directionalIndex(cards[0]!, cards, 'left')).toBe(3);
    expect(directionalIndex(cards[1]!, cards, 'up')).toBe(3);
    expect(directionalIndex(origin, cards, 'up')).toBe(-1);
  });
});
