/**
 * The gate is what makes async SQLite safe on a single connection: transactions must be
 * atomic and isolated even when callers interleave.
 */
import { eq } from 'drizzle-orm';

import { SerialQueue } from '@/db/gate';
import { appKv } from '@/db/schema';
import { TEST_NOW, createTestDb } from '../helpers/testDb';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SerialQueue', () => {
  it('runs tasks one at a time in FIFO order, even when one fails', async () => {
    const queue = new SerialQueue();
    const order: string[] = [];
    const a = queue.run(async () => {
      order.push('a:start');
      await tick();
      order.push('a:end');
    });
    const b = queue.run(async () => {
      order.push('b');
      throw new Error('b failed');
    });
    const c = queue.run(async () => {
      order.push('c');
      return 42;
    });
    await a;
    await expect(b).rejects.toThrow('b failed');
    await expect(c).resolves.toBe(42);
    expect(order).toEqual(['a:start', 'a:end', 'b', 'c']);
  });
});

describe('DatabaseGate', () => {
  it('rolls back a failed write without affecting a concurrent one', async () => {
    const { gate } = await createTestDb();
    const failing = gate.write(async (tx) => {
      await tx.insert(appKv).values({ key: 'doomed', value: 1, updatedAt: TEST_NOW }).run();
      await tick(); // yield: a naive implementation would let the next write interleave here
      throw new Error('abort');
    });
    const succeeding = gate.write(async (tx) => {
      await tx.insert(appKv).values({ key: 'kept', value: 2, updatedAt: TEST_NOW }).run();
    });
    await expect(failing).rejects.toThrow('abort');
    await succeeding;
    const keys = await gate.read(async (db) =>
      (await db.select({ key: appKv.key }).from(appKv).all()).map((r) => r.key),
    );
    expect(keys).toContain('kept');
    expect(keys).not.toContain('doomed');
  });

  it('never lets a read observe uncommitted data from an in-flight transaction', async () => {
    const { gate } = await createTestDb();
    let release!: () => void;
    const paused = new Promise<void>((resolve) => (release = resolve));
    const write = gate.write(async (tx) => {
      await tx.insert(appKv).values({ key: 'pending', value: 1, updatedAt: TEST_NOW }).run();
      await paused;
      throw new Error('rolled back');
    });
    const read = gate.read((db) => db.select().from(appKv).where(eq(appKv.key, 'pending')).get());
    await tick();
    release();
    await expect(write).rejects.toThrow('rolled back');
    expect(await read).toBeUndefined();
  });
});
