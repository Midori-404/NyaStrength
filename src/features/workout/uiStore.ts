/**
 * Ephemeral UI state of the live workout screen (which cell the keypad edits, which set is
 * "up next"). Nothing here is workout data: values are committed to SQLite as they are typed.
 */
import { create } from 'zustand';

import type { SetField } from './keypad';

export type EditingCell = {
  setId: string;
  sessionExerciseId: string;
  field: SetField;
  buffer: string;
  /** First key press replaces the value. */
  fresh: boolean;
};

type WorkoutUi = {
  editing: EditingCell | null;
  upNextSetId: string | null;
  setEditing(cell: EditingCell | null): void;
  setBuffer(buffer: string): void;
  setUpNext(setId: string | null): void;
};

export const useWorkoutUi = create<WorkoutUi>((set) => ({
  editing: null,
  upNextSetId: null,
  setEditing: (editing) => set({ editing }),
  setBuffer: (buffer) =>
    set((s) => (s.editing ? { editing: { ...s.editing, buffer, fresh: false } } : s)),
  setUpNext: (upNextSetId) => set({ upNextSetId }),
}));
