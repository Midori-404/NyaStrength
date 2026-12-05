/**
 * Training preferences: simultaneous changes are merged in the database, never lost
 * (regression: each screen used to write the whole object it had loaded).
 */
import { createTestRepos } from '../helpers/testRepos';

it('keeps every one of several simultaneous changes', async () => {
  const t = await createTestRepos();
  await Promise.all([
    t.repos.profile.updateTrainingPrefs({ showRir: true }),
    t.repos.profile.updateTrainingPrefs({ targetRir: 3 }),
    t.repos.profile.updateTrainingPrefs({ defaultRepRange: { min: 6, max: 10 } }),
  ]);
  const prefs = (await t.repos.profile.get()).trainingPrefs;
  expect(prefs).toMatchObject({
    showRir: true,
    targetRir: 3,
    defaultRepRange: { min: 6, max: 10 },
  });
});

it('rejects an invalid change and leaves the stored preferences alone', async () => {
  const t = await createTestRepos();
  await expect(
    t.repos.profile.updateTrainingPrefs({ defaultRepRange: { min: 12, max: 8 } }),
  ).rejects.toThrow();
  expect((await t.repos.profile.get()).trainingPrefs.defaultRepRange).toEqual({ min: 8, max: 12 });
});
