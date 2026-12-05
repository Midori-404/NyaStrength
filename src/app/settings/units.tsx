import { FormulaSettings } from '@/features/profile/TrainingSettings';
import { UnitsSetting } from '@/features/profile/UnitsSetting';
import { Screen, SectionHeader } from '@/ui';

/** Profile → Units & formulas. */
export default function UnitsSettingsScreen() {
  return (
    <Screen title="Units & formulas" back testID="settings-units">
      <UnitsSetting />
      <SectionHeader title="Formulas" />
      <FormulaSettings />
    </Screen>
  );
}
