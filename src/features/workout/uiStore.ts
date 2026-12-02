/**
 * Ephemeral UI state of the live workout screen (which cell the keypad edits, which set is
 * "up next"). Nothing here is workout data: values are committed to SQLite as they are typed.
 */
import { create } from 'zustand';

import type { WeightUnit } from '@/core/units/units';
import type { SetField } from './keypad';

export type EditingCell = {
  setId: string;
  sessionExerciseId: string;
  field: SetField;
  buffer: string;
  /** First key press replaces the value. */
  fresh: boolean;
  /** Unit this entry is typed in (weights); starts as the workout's unit. */
  unit: WeightUnit;
};

/** Best weight / e1RM already celebrated per session-exercise (avoids repeat PR toasts). */
export type Announced = { weightKg: number; e1rm: number };

type WorkoutUi = {
  editing: EditingCell | null;
  upNextSetId: string | null;
  announced: Record<string, Announced>;
  setAnnounced(sessionExerciseId: string, value: Announced): void;
  setEditing(cell: EditingCell | null): void;
  setBuffer(buffer: string): void;
  setUpNext(setId: string | null): void;
};

export const useWorkoutUi = create<WorkoutUi>((set) => ({
  editing: null,
  upNextSetId: null,
  announced: {},
  setAnnounced: (id, value) => set((s) => ({ announced: { ...s.announced, [id]: value } })),
  setEditing: (editing) => set({ editing }),
  setBuffer: (buffer) =>
    set((s) => (s.editing ? { editing: { ...s.editing, buffer, fresh: false } } : s)),
  setUpNext: (upNextSetId) => set({ upNextSetId }),
}));
