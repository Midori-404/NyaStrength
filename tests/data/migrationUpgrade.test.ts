/**
 * Upgrading a phone's existing database must never lose data: apply the first migration,
 * log real workouts, then apply the rest and check everything is still there.
 */
import Database from 'better-sqlite3';

import { CONNECTION_PRAGMAS, initializeDatabase } from '@/db/bootstrap';
import { createGate } from '@/db/gate';
import { runMigrations, type MigrationBundle } from '@/db/migrate';
import { createDrizzle } from '@/db/transport';
import { ChangeBus } from '@/data/events';
import { createRepositories } from '@/data/repositories';
import { builtinIds } from '@/lib/deterministicIds';
import { bundle, createBetterSqliteTransport, TEST_NOW } from '../helpers/testDb';

const BENCH = builtinIds.exercise('barbell-bench-press');

function firstOnly(b: MigrationBundle): MigrationBundle {
  return { journal: { entries: b.journal.entries.slice(0, 1) }, migrations: b.migrations };
}

describe('database upgrades', () => {
  it('adding the per-workout unit keeps every workout, exercise and set', async () => {
    const sqlite = new Database(':memory:');
    for (const pragma of CONNECTION_PRAGMAS) sqlite.exec(pragma);
    const gate = createGate(createDrizzle(createBetterSqliteTransport(sqlite)));

    // An "old" install: only the first migration, with data logged through raw SQL in the
    // old shape (the current repositories already expect the new column).
    await runMigrations(gate, firstOnly(bundle));
    expect(
      sqlite
        .prepare("select count(*) n from pragma_table_info('workout_sessions') where name = 'unit'")
        .get(),
    ).toEqual({ n: 0 });
    const now = TEST_NOW;
    sqlite.exec(`
      insert into exercises (id, is_builtin, slug, name, primary_muscle, equipment, category, movement_pattern, created_at, updated_at)
        values ('${BENCH}', 1, 'barbell-bench-press', 'Barbell Bench Press', 'chest', 'barbell', 'compound', 'horizontal_push', ${now}, ${now});
      insert into workout_sessions (id, name, status, started_at, ended_at, total_volume_kg, total_sets, total_reps, created_at, updated_at)
        values ('s1', 'Old workout', 'completed', ${now}, ${now + 3600000}, 500, 1, 5, ${now}, ${now});
      insert into workout_session_exercises (id, session_id, exercise_id, position, created_at, updated_at)
        values ('se1', 's1', '${BENCH}', 0, ${now}, ${now});
      insert into workout_sets (id, session_exercise_id, position, weight_kg, reps, is_completed, completed_at, created_at, updated_at)
        values ('set1', 'se1', 0, 100, 5, 1, ${now}, ${now}, ${now});
    `);

    // The upgrade (what the app runs at start-up).
    await initializeDatabase(gate, bundle, now);

    const counts = sqlite
      .prepare(
        `select (select count(*) from workout_sessions) s, (select count(*) from workout_session_exercises) se,
                (select count(*) from workout_sets) sets`,
      )
      .get();
    expect(counts).toEqual({ s: 1, se: 1, sets: 1 });
    expect(
      sqlite.prepare('select unit, weight_kg from workout_sessions, workout_sets').get(),
    ).toEqual({
      unit: null,
      weight_kg: 100,
    });
    // The new column enforces its values.
    expect(() => sqlite.exec("update workout_sessions set unit = 'stone'")).toThrow(/CHECK/);
    sqlite.exec("update workout_sessions set unit = 'lb'");
    // And the repositories read the upgraded data.
    const repos = createRepositories({ gate, now: () => now, bus: new ChangeBus() });
    expect((await repos.history.list()).map((h) => h.name)).toEqual(['Old workout']);
  });
});
