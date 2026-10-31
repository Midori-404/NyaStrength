import { memo, useMemo, useState } from 'react';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { compactNumber, downsample } from '@/core/analytics/analytics';
import { colors, fonts } from '../theme/tokens';
import { ChartFrame } from './ChartFrame';
import { areaPath, linePath, nearestIndex, plotBox, scale, yAxis, type Point } from './geometry';

export type LineChartProps = {
  data: readonly Point[];
  height?: number;
  formatValue: (v: number) => string;
  formatX: (x: number) => string;
  /** Zero-based y axis for magnitudes; tight axis for progression (weights, e1RM). */
  zeroBased?: boolean;
  title: string;
  testID?: string;
};

/**
 * Single-series line: 2px line, 10% area wash, end dot with a surface ring, hairline grid,
 * crosshair + tooltip that snaps to the nearest point.
 */
export const LineChart = memo(function LineChart({
  data,
  height = 180,
  formatValue,
  formatX,
  zeroBased = false,
  title,
  testID,
}: LineChartProps) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const points = useMemo(
    () =>
      downsample(
        [...data].sort((a, b) => a.x - b.x),
        200,
      ),
    [data],
  );

  const geo = useMemo(() => {
    if (width === 0 || points.length === 0) return null;
    const box = plotBox(width, height);
    const { ticks, y } = yAxis(
      points.map((p) => p.y),
      box,
      zeroBased,
    );
    const x0 = points[0]!.x;
    const x1 = points[points.length - 1]!.x;
    const x =
      points.length === 1 ? () => box.left + box.width / 2 : scale(x0, x1, box.left, box.right);
    const screen = points.map((p) => ({ x: x(p.x), y: y(p.y) }));
    return { box, ticks, y, screen };
  }, [width, height, points, zeroBased]);

  const latest = points[points.length - 1];
  const highest = points.reduce<Point | null>((m, p) => (!m || p.y > m.y ? p : m), null);
  const label = points.length
    ? `${title}. ${points.length} points from ${formatX(points[0]!.x)} to ${formatX(latest!.x)}. Latest ${formatValue(latest!.y)}. Highest ${formatValue(highest!.y)}.`
    : `${title}. No data.`;

  const sel = selected !== null && geo ? geo.screen[selected] : null;

  return (
    <ChartFrame
      height={height}
      onWidth={setWidth}
      onTouchX={(tx) =>
        setSelected(
          tx === null || !geo
            ? null
            : nearestIndex(
                geo.screen.map((p) => p.x),
                tx,
              ),
        )
      }
      tooltip={
        sel && selected !== null
          ? {
              x: sel.x,
              value: formatValue(points[selected]!.y),
              label: formatX(points[selected]!.x),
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
          <SvgText
            x={geo.box.left}
            y={height - 6}
            fontSize={10}
            fontFamily={fonts.regular}
            fill={colors.textTertiary}
          >
            {formatX(points[0]!.x)}
          </SvgText>
          {points.length > 1 ? (
            <SvgText
              x={geo.box.right}
              y={height - 6}
              fontSize={10}
              fontFamily={fonts.regular}
              fill={colors.textTertiary}
              textAnchor="end"
            >
              {formatX(latest!.x)}
            </SvgText>
          ) : null}
          {points.length > 1 ? (
            <>
              <Path
                d={areaPath(geo.screen, geo.box.bottom)}
                fill={colors.accent}
                fillOpacity={0.1}
              />
              <Path
                d={linePath(geo.screen)}
                stroke={colors.accent}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
              />
            </>
          ) : null}
          {sel ? (
            <Line
              x1={sel.x}
              x2={sel.x}
              y1={geo.box.top}
              y2={geo.box.bottom}
              stroke={colors.textTertiary}
              strokeWidth={1}
            />
          ) : null}
          {/* End dot (latest value) and the selected point, each with a 2px surface ring. */}
          {[geo.screen[geo.screen.length - 1]!, ...(sel ? [sel] : [])].map((p, i) => (
            <Circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={i === 0 ? 4 : 5}
              fill={colors.accent}
              stroke={colors.surface}
              strokeWidth={2}
            />
          ))}
        </Svg>
      ) : null}
    </ChartFrame>
  );
});
