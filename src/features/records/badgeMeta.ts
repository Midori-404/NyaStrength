import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { BADGES } from '@/core/records/badges';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, IconName> = {
  flag: 'flag',
  barbell: 'barbell',
  flame: 'flame',
  trophy: 'trophy',
  layers: 'layers',
  medal: 'medal',
};

export function badgeInfo(key: string) {
  const def = BADGES.find((b) => b.key === key);
  return def ? { ...def, iconName: ICONS[def.icon] ?? 'ribbon' } : null;
}
