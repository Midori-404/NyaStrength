/**
 * Quick successive alarm-setting changes, even from two screens at once, never overwrite each
 * other (regression: each save used to write the whole settings object it started from).
 */
import { waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { z } from 'zod';

import { ALARM_SETTINGS_KEY, type AlarmSettings } from '@/core/alarm/alarmSettings';
import { useAlarmSettingsUpdate } from './useAlarmSettingsUpdate';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.setTimeout(60_000);

function Changer({ patch, go }: { patch: Partial<AlarmSettings>; go: boolean }) {
  const { update } = useAlarmSettingsUpdate();
  useEffect(() => {
    if (go) update(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once when told to
  }, [go]);
  return null;
}

it('keeps every change when two screens change settings at the same moment', async () => {
  const t = await createTestServices();
  // Three screens each change one setting at the same moment, before any save has landed.
  const r = await renderWithApp(
    <>
      <Changer patch={{ vibrationStrength: 'gentle' }} go />
      <Changer patch={{ ringMinutes: 10 }} go />
      <Changer patch={{ vibrate: false }} go />
    </>,
    t.services,
  );
  await waitFor(async () =>
    expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
      vibrationStrength: 'gentle',
      ringMinutes: 10,
      vibrate: false,
    }),
  );
  await r.cleanup();
});
