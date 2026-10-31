import { ChangeBus, type TableName } from '@/data/events';
import { createRepositories } from '@/data/repositories';
import { TEST_NOW, createTestDb } from './testDb';

/** Repositories over a fresh in-memory DB with a controllable clock and recorded events. */
export async function createTestRepos(start = TEST_NOW) {
  const handle = await createTestDb(start);
  let current = start;
  const bus = new ChangeBus();
  const events: TableName[][] = [];
  bus.subscribe((tables) => events.push([...tables]));
  const repos = createRepositories({ gate: handle.gate, now: () => current, bus });
  return {
    ...handle,
    bus,
    repos,
    events,
    advance(ms: number) {
      current += ms;
      return current;
    },
    now: () => current,
  };
}
