import { G, Line, Text as SvgText } from 'react-native-svg';

import { compactNumber } from '@/core/analytics/analytics';
import { colors, fonts } from '../theme/tokens';
import type { Box } from './geometry';

/** Horizontal gridlines with their values on the left, shared by the line and column charts. */
export function YAxisGrid({
  ticks,
  y,
  box,
}: {
  ticks: readonly number[];
  y: (value: number) => number;
  box: Box;
}) {
  return (
    <>
      {ticks.map((t) => (
        <G key={t}>
          <Line
            x1={box.left}
            x2={box.right}
            y1={y(t)}
            y2={y(t)}
            stroke={colors.border}
            strokeWidth={1}
          />
          <SvgText
            x={box.left - 6}
            y={y(t) + 3.5}
            fontSize={10}
            fontFamily={fonts.regular}
            fill={colors.textTertiary}
            textAnchor="end"
          >
            {compactNumber(t)}
          </SvgText>
        </G>
      ))}
    </>
  );
}
