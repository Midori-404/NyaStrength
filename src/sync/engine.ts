/**
 * Sync engine (device side). One run:
 *
 *  1. Adopt: the first sync of this device's data claims it for the signed-in account.
 *     Data belonging to a different account is never uploaded (OwnerMismatchError).
 *  2. Push: dirty rows, parent before child, in batches. After a batch is accepted a row is
 *     marked clean ONLY if it hasn't changed since it was read, so an edit made while the
 *     upload was in flight is never lost.
 *  3. Pull: every page since the saved cursor, applied in ONE transaction with deferred
 *     foreign keys (a parent may arrive in a later page than its child). A local row that is
 *     still dirty and newer than the server's copy wins; otherwise the server row replaces it.
 *  4. Rebuild derived data (workout totals, personal records, badges) for what changed, in
 *     the same transaction, then advance the cursor.
 */
import { and, eq, getTableColumns, inArray, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

import type { ChangeBus, TableName } from '@/data/events';
import { refreshDerived } from '@/data/repositories/recordsEngine';
import { recomputeSessionTotals } from '@/data/repositories/sessionRepository';
import type { DatabaseGate } from '@/db/gate';
import {
  appKv,
  personalRecords,
  profile,
  syncMetadata,
  workoutSessionExercises,
  workoutSessions,
} from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';
import type { Clock, Queryable } from '@/db/types';
import {
  SPEC_BY_REMOTE,
  SYNC_TABLES,
  fromWire,
  toWire,
  type SyncTableSpec,
  type WireRow,
} from './tables';

export type PullPage = {
  rows: { table: string; row: WireRow }[];
  cursor: number;
  hasMore: boolean;
};

/** The server, as seen by the engine (Supabase RPCs in the app; real Postgres in tests). */
export type SyncRemote = {
  push(changes: Record<string, WireRow[]>): Promise<void>;
  pull(since: number, limit: number): Promise<PullPage>;
};

export type SyncResult = { pushed: number; pulled: number; applied: number };

export class OwnerMismatchError extends Error {
  constructor(readonly ownerId: string) {
    super('The data on this device belongs to another account');
    this.name = 'OwnerMismatchError';
  }
}

export const SYNC_SCOPE = 'cloud';
export const OWNER_KEY = 'sync.owner';
const UPSERT_CHUNK = 100;

type Row = Record<string, unknown>;
const columnsOf = (spec: SyncTableSpec) =>
  getTableColumns(spec.table) as unknown as Record<string, SQLiteColumn>;
const col = (spec: SyncTableSpec, prop: string) => columnsOf(spec)[prop]!;

export type SyncEngineOptions = {
  gate: DatabaseGate;
  bus: ChangeBus;
  now: Clock;
  /** Rows per push request (the server accepts up to 1000 per table). */
  batchSize?: number;
  /** Rows per pull page. */
  pageSize?: number;
};

export function createSyncEngine({
  gate,
  bus,
  now,
  batchSize = 500,
  pageSize = 1000,
}: SyncEngineOptions) {
  async function readOwner(db: Queryable): Promise<string | null> {
    const row = await db.select().from(appKv).where(eq(appKv.key, OWNER_KEY)).get();
    return typeof row?.value === 'string' ? row.value : null;
  }

  async function readCursor(db: Queryable): Promise<number> {
    const row = await db
      .select()
      .from(syncMetadata)
      .where(eq(syncMetadata.scope, SYNC_SCOPE))
      .get();
    return row?.lastPulledRev ?? 0;
  }

  /** Claims unowned local data for `userId`; refuses data owned by someone else. */
  async function adopt(userId: string) {
    await gate.write(async (tx) => {
      const owner = await readOwner(tx);
      if (owner === userId) return;
      if (owner) throw new OwnerMismatchError(owner);
      const t = now();
      await tx
        .insert(appKv)
        .values({ key: OWNER_KEY, value: userId, updatedAt: t })
        .onConflictDoUpdate({ target: appKv.key, set: { value: userId, updatedAt: t } })
        .run();
      // A profile never edited on this device holds install-time defaults: it must not
      // override settings the account already has, so it loses every last-write-wins.
      await tx
        .update(profile)
        .set({ updatedAt: 0 })
        .where(and(eq(profile.id, PROFILE_ID), sql`${profile.updatedAt} = ${profile.createdAt}`))
        .run();
      await tx
        .insert(syncMetadata)
        .values({ scope: SYNC_SCOPE, lastPulledRev: 0 })
        .onConflictDoUpdate({ target: syncMetadata.scope, set: { lastPulledRev: 0 } })
        .run();
    });
  }

  /** Reads the next batch of dirty rows, parent tables first. */
  async function readDirtyBatch(): Promise<{ spec: SyncTableSpec; rows: Row[] }[]> {
    return gate.read(async (db) => {
      const out: { spec: SyncTableSpec; rows: Row[] }[] = [];
      let room = batchSize;
      for (const spec of SYNC_TABLES) {
        if (room <= 0) break;
        const dirty = col(spec, 'dirty');
        const where: SQL | undefined = spec.pushable
          ? and(eq(dirty, true), spec.pushable)
          : eq(dirty, true);
        const rows = (await db.select().from(spec.table).where(where).limit(room).all()) as Row[];
        if (rows.length) {
          out.push({ spec, rows });
          room -= rows.length;
        }
      }
      return out;
    });
  }

  async function push(remote: SyncRemote, userId: string): Promise<number> {
    let pushed = 0;
    let previous = '';
    // Bounded so a row that keeps changing can't keep one run going forever.
    for (let round = 0; round < 1000; round++) {
      const batch = await readDirtyBatch();
      if (batch.length === 0) break;
      // Same rows at the same versions as last round: nothing can progress, stop.
      const signature = batch
        .map(
          ({ spec, rows }) =>
            `${spec.local}:${rows.map((r) => `${String(r.id)}@${String(r.updatedAt)}`).join(',')}`,
        )
        .join('|');
      if (signature === previous) break;
      previous = signature;
      const changes: Record<string, WireRow[]> = {};
      for (const { spec, rows } of batch) {
        changes[spec.remote] = rows.map((r) => toWire(spec, r, userId));
      }
      await remote.push(changes);
      await gate.write(async (tx) => {
        for (const { spec, rows } of batch) {
          const id = col(spec, 'id');
          const updatedAt = col(spec, 'updatedAt');
          for (const r of rows) {
            // Clean only if unchanged since it was read (an edit during upload stays dirty).
            await tx
              .update(spec.table)
              .set({ dirty: false } as never)
              .where(and(eq(id, r.id), eq(updatedAt, r.updatedAt)))
              .run();
          }
        }
      });
      pushed += batch.reduce((n, b) => n + b.rows.length, 0);
    }
    return pushed;
  }

  async function pullAll(remote: SyncRemote, since: number) {
    // Later pages win (higher revision) when a row appears twice.
    const latest = new Map<string, { spec: SyncTableSpec; row: WireRow }>();
    let cursor = since;
    let pulled = 0;
    for (;;) {
      const page = await remote.pull(cursor, pageSize);
      for (const { table, row } of page.rows) {
        const spec = SPEC_BY_REMOTE.get(table);
        if (!spec) continue; // a table this app version doesn't know
        latest.set(`${table}:${String(row.id)}`, { spec, row });
      }
      pulled += page.rows.length;
      if (page.cursor < cursor) throw new Error('Server cursor moved backwards');
      cursor = page.cursor;
      if (!page.hasMore || page.rows.length === 0) break;
    }
    return { rows: [...latest.values()], cursor, pulled };
  }

  async function apply(
    tx: Queryable,
    rows: { spec: SyncTableSpec; row: WireRow }[],
  ): Promise<{
    applied: number;
    touched: Set<TableName>;
    sessions: Set<string>;
    exercises: Set<string>;
    rebuildAll: boolean;
  }> {
    const touched = new Set<TableName>();
    const sessions = new Set<string>();
    const exercisesChanged = new Set<string>();
    const setParents = new Set<string>();
    let rebuildAll = false;
    let applied = 0;

    const before = await tx
      .select({ formula: profile.e1rmFormula, week: profile.weekStartsOn })
      .from(profile)
      .where(eq(profile.id, PROFILE_ID))
      .get();

    for (const spec of SYNC_TABLES) {
      const forTable = rows.filter((r) => r.spec === spec).map((r) => fromWire(spec, r.row));
      if (forTable.length === 0) continue;
      const columns = columnsOf(spec);
      const set: Record<string, SQL> = {};
      for (const [prop, c] of Object.entries(columns)) {
        if (prop !== 'id') set[prop] = sql.raw(`excluded."${c.name}"`);
      }
      const dirty = columns.dirty!;
      const updatedAt = columns.updatedAt!;
      for (let i = 0; i < forTable.length; i += UPSERT_CHUNK) {
        const chunk = forTable.slice(i, i + UPSERT_CHUNK);
        await tx
          .insert(spec.table)
          .values(chunk as never)
          .onConflictDoUpdate({
            target: columns.id!,
            set: set as never,
            // A local edit that is newer than the server's copy (made during this sync) wins.
            setWhere: sql`NOT (${dirty} = 1 AND ${updatedAt} > excluded.updated_at)`,
          })
          .run();
      }
      applied += forTable.length;
      touched.add(spec.local);

      for (const r of forTable) {
        if (spec.local === 'workout_sessions') sessions.add(String(r.id));
        if (spec.local === 'workout_session_exercises') {
          sessions.add(String(r.sessionId));
          exercisesChanged.add(String(r.exerciseId));
        }
        if (spec.local === 'workout_sets') setParents.add(String(r.sessionExerciseId));
        if (spec.local === 'exercises') exercisesChanged.add(String(r.id));
      }
    }

    if (setParents.size) {
      const parents = await tx
        .select({
          sessionId: workoutSessionExercises.sessionId,
          exerciseId: workoutSessionExercises.exerciseId,
        })
        .from(workoutSessionExercises)
        .where(inArray(workoutSessionExercises.id, [...setParents]))
        .all();
      for (const p of parents) {
        sessions.add(p.sessionId);
        exercisesChanged.add(p.exerciseId);
      }
    }
    if (sessions.size) {
      const inSessions = await tx
        .selectDistinct({ exerciseId: workoutSessionExercises.exerciseId })
        .from(workoutSessionExercises)
        .where(inArray(workoutSessionExercises.sessionId, [...sessions]))
        .all();
      for (const e of inSessions) exercisesChanged.add(e.exerciseId);
    }

    const after = await tx
      .select({ formula: profile.e1rmFormula, week: profile.weekStartsOn })
      .from(profile)
      .where(eq(profile.id, PROFILE_ID))
      .get();
    if (before?.formula !== after?.formula || before?.week !== after?.week) rebuildAll = true;

    return { applied, touched, sessions, exercises: exercisesChanged, rebuildAll };
  }

  async function rebuildDerived(
    tx: Queryable,
    changes: { sessions: Set<string>; exercises: Set<string>; rebuildAll: boolean },
  ) {
    const t = now();
    for (const id of changes.sessions) await recomputeSessionTotals(tx, id, t);
    let exerciseIds = [...changes.exercises];
    if (changes.rebuildAll) {
      const all = await tx
        .selectDistinct({ id: workoutSessionExercises.exerciseId })
        .from(workoutSessionExercises)
        .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
        .all();
      const withRecords = await tx
        .selectDistinct({ id: personalRecords.exerciseId })
        .from(personalRecords)
        .all();
      exerciseIds = [
        ...new Set([...exerciseIds, ...all.map((r) => r.id), ...withRecords.map((r) => r.id)]),
      ];
    }
    if (exerciseIds.length || changes.sessions.size || changes.rebuildAll) {
      await refreshDerived(tx, exerciseIds, t);
    }
  }

  async function recordOutcome(error: unknown | null) {
    const t = now();
    const message = error ? (error instanceof Error ? error.message : String(error)) : null;
    await gate.write((tx) =>
      tx
        .insert(syncMetadata)
        .values({
          scope: SYNC_SCOPE,
          lastPulledRev: 0,
          lastSyncAt: error ? null : t,
          lastError: message,
          state: error ? 'failed' : 'idle',
        })
        .onConflictDoUpdate({
          target: syncMetadata.scope,
          set: error
            ? { lastError: message, state: 'failed' }
            : { lastSyncAt: t, lastError: null, state: 'idle' },
        })
        .run(),
    );
  }

  return {
    /** Runs one full sync for `userId`. Throws on failure (after recording it). */
    async sync(remote: SyncRemote, userId: string): Promise<SyncResult> {
      try {
        await adopt(userId);
        const pushed = await push(remote, userId);
        const since = await gate.read(readCursor);
        const { rows, cursor, pulled } = await pullAll(remote, since);
        let touched = new Set<TableName>();
        let applied = 0;
        await gate.write(async (tx) => {
          await tx.run(sql`PRAGMA defer_foreign_keys = ON`);
          if (rows.length) {
            const result = await apply(tx, rows);
            applied = result.applied;
            touched = result.touched;
            await rebuildDerived(tx, result);
          }
          await tx
            .insert(syncMetadata)
            .values({ scope: SYNC_SCOPE, lastPulledRev: cursor })
            .onConflictDoUpdate({ target: syncMetadata.scope, set: { lastPulledRev: cursor } })
            .run();
        });
        await recordOutcome(null);
        if (touched.size) {
          bus.emit([...touched, 'personal_records', 'user_achievements']);
        }
        bus.emit(['sync_metadata']);
        return { pushed, pulled, applied };
      } catch (error) {
        await recordOutcome(error).catch(() => undefined);
        bus.emit(['sync_metadata']);
        throw error;
      }
    },

    /** Rows waiting to be uploaded. */
    pendingCount(): Promise<number> {
      return gate.read(async (db) => {
        let n = 0;
        for (const spec of SYNC_TABLES) {
          const dirty = col(spec, 'dirty');
          const where = spec.pushable ? and(eq(dirty, true), spec.pushable) : eq(dirty, true);
          const r = await db
            .select({ n: sql<number>`count(*)` })
            .from(spec.table)
            .where(where)
            .get();
          n += Number(r?.n ?? 0);
        }
        return n;
      });
    },

    /** The account this device's data belongs to (null before the first sync). */
    owner: () => gate.read(readOwner),

    /**
     * Forgets the cloud link (cursor and owner) but keeps every row. Used after signing out
     * when the user chooses to keep their data on the device as local-only data, and before
     * a full re-download.
     */
    async unlink() {
      await gate.write(async (tx) => {
        await tx.delete(appKv).where(eq(appKv.key, OWNER_KEY)).run();
        await tx.delete(syncMetadata).where(eq(syncMetadata.scope, SYNC_SCOPE)).run();
        // Everything becomes local data again: upload it all if an account adopts it later.
        for (const spec of SYNC_TABLES) {
          await tx
            .update(spec.table)
            .set({ dirty: true, serverRev: null } as never)
            .where(spec.pushable)
            .run();
        }
      });
      bus.emit(['app_kv', 'sync_metadata']);
    },
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
