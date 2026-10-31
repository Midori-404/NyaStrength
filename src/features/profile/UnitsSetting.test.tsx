/**
 * End-to-end through every layer: UI → TanStack mutation → repository → SQLite →
 * change bus → query invalidation → UI. Uses a real (in-memory) SQLite database.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';

import { RepositoryProvider } from '@/data/RepositoryProvider';
import { createAppQueryClient } from '@/data/queries/queryClient';
import { profile } from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';
import { createTestRepos } from '../../../tests/helpers/testRepos';
import { UnitsSetting } from './UnitsSetting';

const UNIT_LABEL = { kg: 'Kilograms (kg)', lb: 'Pounds (lb)' } as const;

async function setup() {
  const t = await createTestRepos();
  const { client, dispose } = createAppQueryClient(t.bus, { gcTime: Infinity });
  const utils = await render(
    <QueryClientProvider client={client}>
      <RepositoryProvider repositories={t.repos}>
        <UnitsSetting />
      </RepositoryProvider>
    </QueryClientProvider>,
  );
  return { ...t, client, dispose, utils };
}

describe('UnitsSetting', () => {
  it('shows the stored unit and persists a change to SQLite', async () => {
    const t = await setup();
    await waitFor(() => expect(screen.getByRole('radio', { name: UNIT_LABEL.kg })).toBeChecked());

    await fireEvent.press(screen.getByTestId('units-control-lb'));

    await waitFor(() => expect(screen.getByRole('radio', { name: UNIT_LABEL.lb })).toBeChecked());
    const row = await t.db.select().from(profile).where(eq(profile.id, PROFILE_ID)).get();
    expect(row?.unitSystem).toBe('lb');
    expect(row?.dirty).toBe(true);
    await t.utils.unmount();
    t.dispose();
    t.client.clear();
  });

  it('reflects changes written elsewhere (e.g. by sync) via the change bus', async () => {
    const t = await setup();
    await waitFor(() => expect(screen.getByRole('radio', { name: UNIT_LABEL.kg })).toBeChecked());
    await t.repos.profile.update({ unitSystem: 'lb' });
    await waitFor(() => expect(screen.getByRole('radio', { name: UNIT_LABEL.lb })).toBeChecked());
    await t.utils.unmount();
    t.dispose();
    t.client.clear();
  });
});
