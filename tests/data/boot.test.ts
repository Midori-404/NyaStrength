import { createAppServices } from '@/features/boot/createAppServices';
import { TEST_NOW, bundle, createRawTestDb } from '../helpers/testDb';

describe('app boot', () => {
  it('initialises an empty database and wires repositories to the query client', async () => {
    const { gate } = createRawTestDb();
    const services = await createAppServices(gate, bundle, () => TEST_NOW);
    const info = await services.repositories.diagnostics.getDatabaseInfo();
    expect(info.builtinExercises).toBeGreaterThan(500);
    await services.queryClient.prefetchQuery({
      queryKey: ['profile'],
      queryFn: () => services.repositories.profile.get(),
      meta: { tables: ['profile'] },
    });
    await services.repositories.profile.update({ unitSystem: 'lb' });
    await Promise.resolve();
    expect(services.queryClient.getQueryState(['profile'])?.isInvalidated).toBe(true);
    services.dispose();
    services.queryClient.clear();
  });

  it('is safe to boot twice on the same database (app relaunch)', async () => {
    const { gate } = createRawTestDb();
    const first = await createAppServices(gate, bundle, () => TEST_NOW);
    await first.repositories.profile.update({ unitSystem: 'lb' });
    first.dispose();
    first.queryClient.clear();
    const second = await createAppServices(gate, bundle, () => TEST_NOW + 1);
    expect((await second.repositories.profile.get()).unitSystem).toBe('lb');
    second.dispose();
    second.queryClient.clear();
  });
});
