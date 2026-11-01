import { keyboardOverlap } from './keyboardInset';

describe('keyboardOverlap', () => {
  it('is the part of the view below the keyboard top', () => {
    // Full-height view (800), keyboard from y=500: 300 covered.
    expect(keyboardOverlap(800, 500)).toBe(300);
    // A screen that ends above the tab bar (bottom 720): only 220 covered.
    expect(keyboardOverlap(720, 500)).toBe(220);
    // The window already resized above the keyboard: nothing to add.
    expect(keyboardOverlap(500, 500)).toBe(0);
    expect(keyboardOverlap(480, 500)).toBe(0);
    expect(keyboardOverlap(800.4, 500)).toBe(300);
  });
});
