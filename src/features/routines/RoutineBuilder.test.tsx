import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import RoutineBuilderScreen from '@/app/routines/[id]';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { useRoutineDraft } from './draftStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'new' }),
  usePreventRemove: jest.fn(),
}));
jest.setTimeout(30_000);

describe('routine builder screen', () => {
  it('builds and saves a routine with a superset', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<RoutineBuilderScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('routine-name'), 'Arms');
    // Simulate the exercise picker returning two exercises.
    useRoutineDraft.getState().addExercises([
      {
        id: builtinIds.exercise('barbell-curl'),
        name: 'Barbell Curl',
        equipment: 'barbell',
        loadType: 'weight_reps',
      },
      {
        id: builtinIds.exercise('triceps-pushdown'),
        name: 'Triceps Pushdown',
        equipment: 'cable',
        loadType: 'weight_reps',
      },
    ]);
    expect(await screen.findByText('Barbell Curl')).toBeTruthy();
    const first = useRoutineDraft.getState().draft!.exercises[0]!;
    useRoutineDraft.getState().linkWithNext(first.key);
    expect(await screen.findByText('Superset A1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('routine-save'));
    await waitFor(async () => {
      const list = await t.services.repositories.routines.listTemplates();
      expect(list.map((x) => x.name)).toEqual(['Arms']);
    });
    const saved = (await t.services.repositories.routines.listTemplates())[0]!;
    const detail = (await t.services.repositories.routines.getTemplate(saved.id))!;
    expect(detail.exercises.map((e) => e.name)).toEqual(['Barbell Curl', 'Triceps Pushdown']);
    expect(detail.exercises[0]!.supersetGroupId).toBe(detail.exercises[1]!.supersetGroupId);
    expect(detail.exercises[0]!.sets).toHaveLength(3);
    await r.cleanup();
  });

  it('shows validation errors instead of saving', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<RoutineBuilderScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('routine-save'));
    expect(await screen.findByText('Give the routine a name')).toBeTruthy();
    expect(await t.services.repositories.routines.listTemplates()).toEqual([]);
    await r.cleanup();
  });
});
