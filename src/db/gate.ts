/**
 * DatabaseGate: the ONLY way application code touches the database.
 *
 * expo-sqlite gives one connection. With an async API, statements from two callers could
 * interleave — a read could land inside someone else's transaction, or worse, another
 * caller's write could be rolled back with it. The gate serialises all access through a FIFO
 * queue, and `write` runs its callback inside a transaction while holding the queue, so a
 * transaction is always atomic and isolated.
 *
 * Rule: inside a read/write callback use ONLY the handle it receives. Calling the gate again
 * from inside a callback would wait on itself (deadlock).
 */
import type { Queryable } from './types';

export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}

export type DatabaseGate = {
  /** Read-only work. Runs alone (no transaction needed for single statements). */
  read<T>(task: (db: Queryable) => Promise<T>): Promise<T>;
  /** Atomic write: commits if the task resolves, rolls back if it throws. */
  write<T>(task: (tx: Queryable) => Promise<T>): Promise<T>;
  /** Statements that must run outside a transaction (e.g. PRAGMA). */
  raw<T>(task: (db: Queryable) => Promise<T>): Promise<T>;
};

export function createGate(db: Queryable): DatabaseGate {
  const queue = new SerialQueue();
  return {
    read: (task) => queue.run(() => task(db)),
    write: (task) => queue.run(() => db.transaction((tx) => task(tx as unknown as Queryable))),
    raw: (task) => queue.run(() => task(db)),
  };
}
