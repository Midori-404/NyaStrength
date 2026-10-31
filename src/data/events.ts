/**
 * Table-change event bus. Every repository write emits the tables it touched; the query
 * layer invalidates any cached query whose `meta.tables` overlaps. This keeps the UI in
 * sync with SQLite without polling and without coupling repositories to React.
 */
export const TABLE_NAMES = [
  'profile',
  'exercises',
  'exercise_favorites',
  'workout_programs',
  'workout_templates',
  'workout_template_exercises',
  'workout_template_sets',
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'workout_notes',
  'personal_records',
  'user_achievements',
  'body_metric_types',
  'body_metrics',
  'sync_metadata',
  'app_kv',
  'reminders',
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

export type ChangeListener = (tables: ReadonlySet<TableName>) => void;

export class ChangeBus {
  private listeners = new Set<ChangeListener>();

  subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(tables: readonly TableName[]): void {
    if (tables.length === 0) return;
    const set = new Set(tables);
    for (const listener of [...this.listeners]) {
      try {
        listener(set);
      } catch (error) {
        // A failing listener must never break a database write.
        console.error('ChangeBus listener failed', error);
      }
    }
  }
}

/** True when a query depending on `dependsOn` must refetch after `changed`. */
export function overlaps(
  dependsOn: readonly TableName[] | undefined,
  changed: ReadonlySet<TableName>,
): boolean {
  if (!dependsOn) return false;
  return dependsOn.some((t) => changed.has(t));
}
