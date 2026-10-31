import { memo, useMemo, useState } from 'react';
import Svg, { G, Line, Path, Text as SvgText } from 'react-native-svg';

import { compactNumber } from '@/core/analytics/analytics';
import { colors, fonts } from '../theme/tokens';
import { ChartFrame } from './ChartFrame';
import { columnLayout, columnPath, plotBox, yAxis } from './geometry';

export type Column = { x: number; y: number };

export type ColumnChartProps = {
  data: readonly Column[];
  height?: number;
  formatValue: (v: number) => string;
  formatX: (x: number) => string;
  title: string;
  /** Whole-number axis (counts). */
  integer?: boolean;
  testID?: string;
};

/**
 * Single-series columns (≤24px, 4px rounded top, square base, ≥2px gaps) from a zero baseline.
 * Each column's whole slot is its hit target; the selected column lifts to full accent.
 */
export const ColumnChart = memo(function ColumnChart({
  data,
  height = 180,
  formatValue,
  formatX,
  title,
  integer = false,
  testID,
}: ColumnChartProps) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (width === 0 || data.length === 0) return null;
    const box = plotBox(width, height);
    const { ticks, y } = yAxis(
      data.map((d) => d.y),
      box,
      true,
      integer,
    );
    return { box, ticks, y, layout: columnLayout(data.length, box) };
  }, [width, height, data, integer]);

  const maxIndex = data.reduce((m, d, i) => (d.y > (data[m]?.y ?? -Infinity) ? i : m), 0);
  const total = data.reduce((s, d) => s + d.y, 0);
  const label = data.length
    ? `${title}. ${data.length} columns from ${formatX(data[0]!.x)} to ${formatX(data[data.length - 1]!.x)}. Highest ${formatValue(data[maxIndex]!.y)} (${formatX(data[maxIndex]!.x)}). Total ${formatValue(total)}.`
    : `${title}. No data.`;

  return (
    <ChartFrame
      height={height}
      onWidth={setWidth}
      onTouchX={(tx) => {
        if (tx === null || !geo) return setSelected(null);
        const i = Math.floor((tx - geo.box.left) / geo.layout.slot);
        setSelected(i >= 0 && i < data.length ? i : null);
      }}
      tooltip={
        selected !== null && geo
          ? {
              x: geo.layout.center(selected),
              value: formatValue(data[selected]!.y),
              label: formatX(data[selected]!.x),
            }
          : null
      }
      accessibilityLabel={label}
      testID={testID}
    >
      {geo ? (
        <Svg width={width} height={height}>
          {geo.ticks.map((t) => (
            <G key={t}>
              <Line
                x1={geo.box.left}
                x2={geo.box.right}
                y1={geo.y(t)}
                y2={geo.y(t)}
                stroke={colors.border}
                strokeWidth={1}
              />
              <SvgText
                x={geo.box.left - 6}
                y={geo.y(t) + 3.5}
                fontSize={10}
                fontFamily={fonts.regular}
                fill={colors.textTertiary}
                textAnchor="end"
              >
                {compactNumber(t)}
              </SvgText>
            </G>
          ))}
          {data.map((d, i) => (
            <Path
              key={d.x}
              d={columnPath(geo.layout.x(i), geo.layout.barWidth, geo.y(d.y), geo.box.bottom)}
              fill={colors.accent}
              fillOpacity={selected === null || selected === i ? 1 : 0.45}
            />
          ))}
          {/* Selective direct label: the highest column only. */}
          {data[maxIndex] && data[maxIndex]!.y > 0 && selected === null ? (
            <SvgText
              x={geo.layout.center(maxIndex)}
              y={geo.y(data[maxIndex]!.y) - 4}
              fontSize={10}
              fontFamily={fonts.medium}
              fill={colors.textSecondary}
              textAnchor="middle"
            >
              {compactNumber(data[maxIndex]!.y)}
            </SvgText>
          ) : null}
          <SvgText
            x={geo.box.left}
            y={height - 6}
            fontSize={10}
            fontFamily={fonts.regular}
            fill={colors.textTertiary}
          >
            {formatX(data[0]!.x)}
          </SvgText>
          {data.length > 1 ? (
            <SvgText
              x={geo.box.right}
              y={height - 6}
              fontSize={10}
              fontFamily={fonts.regular}
              fill={colors.textTertiary}
              textAnchor="end"
            >
              {formatX(data[data.length - 1]!.x)}
            </SvgText>
          ) : null}
        </Svg>
      ) : null}
    </ChartFrame>
  );
});
