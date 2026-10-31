import { create } from 'zustand';

/**
 * The exercise most recently chosen in single-select picker mode, with a counter so screens
 * can react to every choice (History filter, Progress exercise selector).
 */
type Choice = { id: string; name: string };
type State = { choice: Choice | null; seq: number; choose: (c: Choice) => void };

export const useExerciseChoice = create<State>((set) => ({
  choice: null,
  seq: 0,
  choose: (choice) => set((s) => ({ choice, seq: s.seq + 1 })),
}));
