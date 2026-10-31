/**
 * Real-Postgres helpers for the sync tests. Each call to createSyncServer() makes a fresh
 * database with the Supabase shim and the NyaStrength migration applied.
 *
 * `as(userId)` runs statements the way Supabase's API does: inside a transaction, as the
 * `authenticated` role, with the user's JWT claims set, so row-level security applies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

import { newId } from '@/lib/ids';

const ROOT = path.resolve(__dirname, '../..');
const SHIM = fs.readFileSync(path.join(ROOT, 'tests/pg/supabase-shim.sql'), 'utf8');
const MIGRATIONS = fs
  .readdirSync(path.join(ROOT, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8'));

export const pgUrl = process.env.TEST_DATABASE_URL;

/** `describe` when a Postgres server is available, otherwise `describe.skip` with a notice. */
export const describeWithPostgres: jest.Describe = pgUrl
  ? describe
  : (((name: string, fn: () => void) => {
      describe.skip(`${name} (skipped: ${process.env.PG_TESTS_SKIPPED ?? 'no Postgres'})`, fn);
    }) as jest.Describe);

function urlFor(database: string) {
  const u = new URL(pgUrl!);
  u.pathname = `/${database}`;
  return u.toString();
}

export type SyncServer = Awaited<ReturnType<typeof createSyncServer>>;

export async function createSyncServer() {
  const name = `nya_${newId().replace(/-/g, '').slice(-16)}`;
  const admin = new Client({ connectionString: pgUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();

  const db = new Client({ connectionString: urlFor(name) });
  await db.connect();
  await db.query(SHIM);
  for (const sql of MIGRATIONS) await db.query(sql);

  const clients: Client[] = [];

  /** A separate connection (for concurrency tests). */
  async function connect() {
    const c = new Client({ connectionString: urlFor(name) });
    await c.connect();
    clients.push(c);
    return c;
  }

  async function asUserOn<T>(
    client: Client,
    userId: string | null,
    fn: (q: Client['query']) => Promise<T>,
  ): Promise<T> {
    await client.query('begin');
    try {
      await client.query('set local role authenticated');
      if (userId) {
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify({ sub: userId, role: 'authenticated' }),
        ]);
      }
      const result = await fn(client.query.bind(client) as Client['query']);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
  }

  return {
    name,
    /** Superuser connection (bypasses RLS) for setup and assertions. */
    admin: db,
    connect,
    async createUser(email = `${newId()}@example.com`) {
      const id = newId();
      await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
      return id;
    },
    as<T>(userId: string | null, fn: (q: Client['query']) => Promise<T>) {
      return asUserOn(db, userId, fn);
    },
    asOn: asUserOn,
    async push(userId: string, changes: Record<string, unknown[]>) {
      return this.as(userId, async (q) => {
        const r = await q('select public.sync_push($1::jsonb) as result', [
          JSON.stringify(changes),
        ]);
        return r.rows[0].result as { received: number; applied: number };
      });
    },
    async pull(userId: string, since: number, maxRows = 1000) {
      return this.as(userId, async (q) => {
        const r = await q('select public.sync_pull($1, $2) as result', [since, maxRows]);
        return r.rows[0].result as {
          rows: { table: string; row: Record<string, unknown> }[];
          cursor: number;
          has_more: boolean;
        };
      });
    },
    async close() {
      for (const c of clients) await c.end().catch(() => undefined);
      await db.end();
      const a = new Client({ connectionString: pgUrl });
      await a.connect();
      await a.query(`drop database if exists ${name} with (force)`);
      await a.end();
    },
  };
}
