/**
 * Which sections the Progress tab shows, and in what order. The user chooses; the choice is
 * stored as JSON and always normalised on read so older / corrupted values never break the
 * screen and sections added in later versions appear automatically.
 */
import { z } from 'zod';

export const PROGRESS_SECTIONS = [
  'summary',
  'volumePerPeriod',
  'workoutsPerPeriod',
  'volumePerWorkout',
  'repsPerWorkout',
  'duration',
  'exercise',
  'records',
] as const;
export type ProgressSectionId = (typeof PROGRESS_SECTIONS)[number];

export const PROGRESS_SECTION_INFO: Record<
  ProgressSectionId,
  { title: string; description: string }
> = {
  summary: { title: 'Summary', description: 'Workouts, volume and training time' },
  volumePerPeriod: { title: 'Volume per week', description: 'Total weight lifted over time' },
  workoutsPerPeriod: { title: 'Workouts per week', description: 'How consistently you train' },
  volumePerWorkout: { title: 'Volume per workout', description: 'Weight lifted in each session' },
  repsPerWorkout: { title: 'Reps per workout', description: 'Reps completed in each session' },
  duration: { title: 'Workout duration', description: 'How long each session takes' },
  exercise: { title: 'Exercise progress', description: 'Strength trend for one exercise' },
  records: { title: 'Recent records', description: 'Your latest personal records' },
};

/** Sections that summarise the workouts in the selected range (vs. exercise / records). */
export const TRAINING_SECTIONS: readonly ProgressSectionId[] = [
  'summary',
  'volumePerPeriod',
  'workoutsPerPeriod',
  'volumePerWorkout',
  'repsPerWorkout',
  'duration',
];

export type ProgressLayoutItem = { id: ProgressSectionId; visible: boolean };
export type ProgressLayout = ProgressLayoutItem[];

/** Shown until the user customises: a short screen; the rest is one tap away. */
const SHOWN_BY_DEFAULT: ReadonlySet<ProgressSectionId> = new Set([
  'summary',
  'volumePerPeriod',
  'exercise',
]);

export const DEFAULT_PROGRESS_LAYOUT: ProgressLayout = PROGRESS_SECTIONS.map((id) => ({
  id,
  visible: SHOWN_BY_DEFAULT.has(id),
}));

/** Loose schema: unknown ids are tolerated here and dropped by normalizeProgressLayout. */
export const storedProgressLayoutSchema = z.array(
  z.object({ id: z.string(), visible: z.boolean() }),
);

/**
 * Keeps the stored order, drops unknown and duplicate ids, and appends sections the stored
 * value doesn't know about (visible, in their default position order).
 */
export function normalizeProgressLayout(stored: unknown): ProgressLayout {
  const parsed = storedProgressLayoutSchema.safeParse(stored);
  if (!parsed.success) return DEFAULT_PROGRESS_LAYOUT.map((i) => ({ ...i }));
  const known = new Set<string>(PROGRESS_SECTIONS);
  const seen = new Set<string>();
  const out: ProgressLayout = [];
  for (const item of parsed.data) {
    if (!known.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({ id: item.id as ProgressSectionId, visible: item.visible });
  }
  for (const id of PROGRESS_SECTIONS) if (!seen.has(id)) out.push({ id, visible: true });
  return out;
}

export function toggleSection(layout: ProgressLayout, id: ProgressSectionId): ProgressLayout {
  return layout.map((i) => (i.id === id ? { ...i, visible: !i.visible } : i));
}

/** Moves a section one place up (-1) or down (+1); a no-op at either end. */
export function moveSection(
  layout: ProgressLayout,
  id: ProgressSectionId,
  direction: -1 | 1,
): ProgressLayout {
  const from = layout.findIndex((i) => i.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= layout.length) return layout;
  const next = [...layout];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function visibleSections(layout: ProgressLayout): ProgressSectionId[] {
  return layout.filter((i) => i.visible).map((i) => i.id);
}

export function isDefaultLayout(layout: ProgressLayout): boolean {
  return (
    layout.length === DEFAULT_PROGRESS_LAYOUT.length &&
    layout.every(
      (i, n) =>
        i.id === DEFAULT_PROGRESS_LAYOUT[n]!.id &&
        i.visible === DEFAULT_PROGRESS_LAYOUT[n]!.visible,
    )
  );
}

/** "Volume per week" becomes "Volume per month" when the chart buckets by month. */
export function sectionTitle(id: ProgressSectionId, period: 'week' | 'month' = 'week'): string {
  const title = PROGRESS_SECTION_INFO[id].title;
  return period === 'month' ? title.replace('per week', 'per month') : title;
}
