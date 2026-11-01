import { contrastRatio } from './contrast';
import { colors } from './tokens';

/** Every text colour must be readable (WCAG AA, 4.5:1) on every background it is used on. */
describe('colour contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  const backgrounds = { bg: colors.bg, surface: colors.surface, surface2: colors.surface2 };
  const texts = {
    text: colors.text,
    textSecondary: colors.textSecondary,
    textTertiary: colors.textTertiary,
    accent: colors.accent,
    danger: colors.danger,
    prGold: colors.prGold,
    warning: colors.warning,
  };
  for (const [tn, tc] of Object.entries(texts)) {
    for (const [bn, bc] of Object.entries(backgrounds)) {
      it(`${tn} on ${bn} ≥ 4.5:1`, () => {
        expect(contrastRatio(tc, bc)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('text on the accent button ≥ 4.5:1', () => {
    expect(contrastRatio(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
  });
});
