import type { MetricKind, UnitSystem } from '@/core/domain/enums';
import { formatNumber, fromCm, fromKg, lengthUnitFor, toCm, toKg } from '@/core/units/units';

/** Display unit label for a measurement kind. */
export function metricUnit(kind: MetricKind, system: UnitSystem): string {
  if (kind === 'mass') return system;
  if (kind === 'length') return lengthUnitFor(system);
  if (kind === 'percent') return '%';
  return '';
}

export function toDisplay(kind: MetricKind, canonical: number, system: UnitSystem): number {
  if (kind === 'mass') return fromKg(canonical, system);
  if (kind === 'length') return fromCm(canonical, lengthUnitFor(system));
  return canonical;
}

export function fromDisplay(kind: MetricKind, value: number, system: UnitSystem): number {
  if (kind === 'mass') return toKg(value, system);
  if (kind === 'length') return toCm(value, lengthUnitFor(system));
  return value;
}

export function formatMetric(kind: MetricKind, canonical: number, system: UnitSystem): string {
  const u = metricUnit(kind, system);
  const v = formatNumber(toDisplay(kind, canonical, system), 1);
  return u === '%' ? `${v}%` : u ? `${v} ${u}` : v;
}
