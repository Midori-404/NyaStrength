/**
 * Routine builder draft. Edits happen in memory and are saved atomically with "Save"
 * (routines are plans, not logged training data; nothing is lost from history if a draft is
 * abandoned). Superset groups are kept valid after every structural change.
 */
import { create } from 'zustand';

import type { Equipment, LoadType } from '@/core/domain/enums';
import { emptyTemplateSet, type TemplateDraft, type TemplateSetDraft } from '@/core/domain/routine';
import { normaliseGroups } from '@/core/session/session';
import type { TemplateDetail } from '@/data/repositories/routineRepository';
import { newId } from '@/lib/ids';

export type DraftSet = TemplateSetDraft & { key: string };
export type DraftExercise = {
  key: string;
  id?: string;
  exerciseId: string;
  name: string;
  equipment: Equipment;
  loadType: LoadType;
  supersetGroupId: string | null;
  restSeconds: number | null;
  instructions: string | null;
  sets: DraftSet[];
};
export type Draft = {
  id?: string;
  name: string;
  programId: string | null;
  dayLabel: string | null;
  notes: string | null;
  exercises: DraftExercise[];
};

type PickedExercise = { id: string; name: string; equipment: Equipment; loadType: LoadType };

type State = {
  draft: Draft | null;
  dirty: boolean;
  /** Exercises the routine had when opened (shown folded; ones added since open unfolded). */
  savedKeys: ReadonlySet<string>;
  load(detail: TemplateDetail | null, programId?: string | null): void;
  reset(): void;
  setFields(patch: Partial<Pick<Draft, 'name' | 'programId' | 'dayLabel' | 'notes'>>): void;
  addExercises(
    items: PickedExercise[],
    defaults?: { repsMin: number; repsMax: number; sets?: number },
  ): void;
  removeExercise(key: string): void;
  moveExercise(key: string, direction: -1 | 1): void;
  linkWithNext(key: string): void;
  unlink(key: string): void;
  updateExercise(
    key: string,
    patch: Partial<Pick<DraftExercise, 'restSeconds' | 'instructions'>>,
  ): void;
  addSet(key: string): void;
  removeSet(key: string, setKey: string): void;
  updateSet(key: string, setKey: string, patch: Partial<TemplateSetDraft>): void;
};

const withKey = (s: TemplateSetDraft): DraftSet => ({ ...s, key: newId() });

function normalise(exercises: DraftExercise[]): DraftExercise[] {
  const groups = normaliseGroups(
    exercises.map((e) => ({ id: e.key, supersetGroupId: e.supersetGroupId })),
  );
  return exercises.map((e, i) =>
    e.supersetGroupId === groups[i] ? e : { ...e, supersetGroupId: groups[i] ?? null },
  );
}

export const useRoutineDraft = create<State>((set, get) => {
  const edit = (fn: (d: Draft) => Draft) => {
    const d = get().draft;
    if (d) set({ draft: fn(d), dirty: true });
  };
  const editExercises = (fn: (list: DraftExercise[]) => DraftExercise[]) =>
    edit((d) => ({ ...d, exercises: normalise(fn(d.exercises)) }));
  const editExercise = (key: string, fn: (e: DraftExercise) => DraftExercise) =>
    edit((d) => ({ ...d, exercises: d.exercises.map((e) => (e.key === key ? fn(e) : e)) }));

  return {
    draft: null,
    dirty: false,
    savedKeys: new Set(),
    load(detail, programId = null) {
      set({
        dirty: false,
        savedKeys: new Set(detail?.exercises.map((e) => e.id) ?? []),
        draft: detail
          ? {
              id: detail.id,
              name: detail.name,
              programId: detail.programId,
              dayLabel: detail.dayLabel,
              notes: detail.notes,
              exercises: detail.exercises.map((e) => ({
                key: e.id,
                id: e.id,
                exerciseId: e.exerciseId,
                name: e.name,
                equipment: e.equipment,
                loadType: e.loadType,
                supersetGroupId: e.supersetGroupId,
                restSeconds: e.restSeconds,
                instructions: e.instructions,
                sets: e.sets.map((s) => ({ ...s, key: s.id })),
              })),
            }
          : { name: '', programId, dayLabel: null, notes: null, exercises: [] },
      });
    },
    reset: () => set({ draft: null, dirty: false, savedKeys: new Set() }),
    setFields: (patch) => edit((d) => ({ ...d, ...patch })),
    addExercises: (items, defaults = { repsMin: 8, repsMax: 12, sets: 3 }) =>
      editExercises((list) => [
        ...list,
        ...items.map((item) => ({
          key: newId(),
          exerciseId: item.id,
          name: item.name,
          equipment: item.equipment,
          loadType: item.loadType,
          supersetGroupId: null,
          restSeconds: null,
          instructions: null,
          sets: Array.from({ length: defaults.sets ?? 3 }, () =>
            withKey({
              ...emptyTemplateSet(),
              targetRepsMin: item.loadType === 'duration' ? null : defaults.repsMin,
              targetRepsMax: item.loadType === 'duration' ? null : defaults.repsMax,
              targetDurationSeconds: item.loadType === 'duration' ? 60 : null,
            }),
          ),
        })),
      ]),
    removeExercise: (key) => editExercises((list) => list.filter((e) => e.key !== key)),
    moveExercise: (key, direction) =>
      editExercises((list) => {
        const i = list.findIndex((e) => e.key === key);
        const j = i + direction;
        if (i < 0 || j < 0 || j >= list.length) return list;
        const copy = [...list];
        [copy[i], copy[j]] = [copy[j]!, copy[i]!];
        return copy;
      }),
    linkWithNext: (key) =>
      editExercises((list) => {
        const i = list.findIndex((e) => e.key === key);
        const current = list[i];
        const next = list[i + 1];
        if (!current || !next) return list;
        const group = current.supersetGroupId ?? next.supersetGroupId ?? newId();
        const absorbed = next.supersetGroupId;
        return list.map((e) =>
          e.key === current.key ||
          e.key === next.key ||
          (absorbed !== null && e.supersetGroupId === absorbed)
            ? { ...e, supersetGroupId: group }
            : e,
        );
      }),
    unlink: (key) =>
      editExercises((list) =>
        list.map((e) => (e.key === key ? { ...e, supersetGroupId: null } : e)),
      ),
    updateExercise: (key, patch) => editExercise(key, (e) => ({ ...e, ...patch })),
    addSet: (key) =>
      editExercise(key, (e) => {
        const last = e.sets[e.sets.length - 1];
        return {
          ...e,
          sets: [
            ...e.sets,
            withKey(
              last
                ? {
                    ...last,
                    id: undefined,
                    setType: last.setType === 'warmup' ? 'working' : last.setType,
                  }
                : emptyTemplateSet(),
            ),
          ],
        };
      }),
    removeSet: (key, setKey) =>
      editExercise(key, (e) =>
        e.sets.length <= 1 ? e : { ...e, sets: e.sets.filter((s) => s.key !== setKey) },
      ),
    updateSet: (key, setKey, patch) =>
      editExercise(key, (e) => ({
        ...e,
        sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)),
      })),
  };
});

/** Draft → repository input. */
export function toTemplateDraft(d: Draft): TemplateDraft {
  return {
    id: d.id,
    name: d.name,
    programId: d.programId,
    dayLabel: d.dayLabel,
    notes: d.notes,
    exercises: d.exercises.map((e) => ({
      id: e.id,
      exerciseId: e.exerciseId,
      supersetGroupId: e.supersetGroupId,
      restSeconds: e.restSeconds,
      instructions: e.instructions,
      sets: e.sets.map(({ key: _key, ...s }) => s),
    })),
  };
}
