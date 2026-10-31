/**
 * Workout session rules: duration with pauses, superset flow and set pre-fill values.
 */

export type SessionClock = {
  startedAt: number;
  endedAt: number | null;
  pausedAt: number | null;
  totalPausedMs: number;
};

/** Active training time: wall time minus paused time (including an ongoing pause). */
export function elapsedMs(s: SessionClock, now: number): number {
  const end = s.endedAt ?? s.pausedAt ?? now;
  return Math.max(0, end - s.startedAt - s.totalPausedMs);
}

/** Patch applied when resuming: the current pause is folded into totalPausedMs. */
export function resumePatch(s: SessionClock, now: number) {
  const pausedFor = s.pausedAt === null ? 0 : Math.max(0, now - s.pausedAt);
  return { pausedAt: null, totalPausedMs: s.totalPausedMs + pausedFor };
}

/** "45:12" under an hour, "1:02:03" above. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s.toString().padStart(2, '0');
  return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Human duration for summaries: "1 h 05 min", "42 min", "< 1 min". */
export function formatDurationLong(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return '< 1 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
}

// ---------------------------------------------------------------------------------------------
// Supersets / flow

export type FlowSet = { id: string; isCompleted: boolean };
export type FlowExercise = {
  id: string;
  supersetGroupId: string | null;
  skipped: boolean;
  restSeconds: number | null;
  sets: readonly FlowSet[];
};

/** Contiguous runs of exercises sharing a superset group. Ungrouped exercises are blocks of 1. */
export function blocksOf<T extends Pick<FlowExercise, 'supersetGroupId'>>(
  exercises: readonly T[],
): T[][] {
  const blocks: T[][] = [];
  for (const exercise of exercises) {
    const last = blocks[blocks.length - 1];
    const lastGroup = last?.[0]?.supersetGroupId ?? null;
    if (last && exercise.supersetGroupId !== null && exercise.supersetGroupId === lastGroup) {
      last.push(exercise);
    } else {
      blocks.push([exercise]);
    }
  }
  return blocks;
}

export type BlockKind = 'straight' | 'superset' | 'triset' | 'giant';

export function blockKind(size: number): BlockKind {
  if (size <= 1) return 'straight';
  if (size === 2) return 'superset';
  if (size === 3) return 'triset';
  return 'giant';
}

export const BLOCK_KIND_LABELS: Record<BlockKind, string> = {
  straight: 'Straight sets',
  superset: 'Superset',
  triset: 'Tri-set',
  giant: 'Giant set',
};

/** Letter labels for grouped blocks only: first superset "A", second "B", ... */
export function supersetLabels(exercises: readonly Pick<FlowExercise, 'id' | 'supersetGroupId'>[]) {
  const labels = new Map<string, { letter: string; index: number; size: number }>();
  let letter = 0;
  for (const block of blocksOf(exercises)) {
    if (block.length < 2) continue;
    const l = String.fromCharCode(65 + (letter++ % 26));
    block.forEach((e, index) => labels.set(e.id, { letter: l, index, size: block.length }));
  }
  return labels;
}

export type FlowDecision = {
  /** Start the rest timer now? False between exercises of the same superset round. */
  startRest: boolean;
  restSeconds: number | null;
  /** The set to focus next, or null when every set is done. */
  nextSetId: string | null;
};

/**
 * What happens after `completedSetId` is completed.
 *
 * Straight sets: rest after every set, then the next incomplete set.
 * Supersets/tri-sets/giant sets: rounds go A1 → B1 → (rest) → A2 → B2 → (rest). No rest is
 * started while moving between exercises of the same round. The rest after a round uses the
 * rest time of the last exercise in the block (falling back to any member's rest time).
 * Skipped exercises are passed over.
 */
export function afterSetCompleted(
  exercises: readonly FlowExercise[],
  completedSetId: string,
): FlowDecision {
  const active = exercises.filter((e) => !e.skipped);
  const blocks = blocksOf(active);
  const blockIndex = blocks.findIndex((b) =>
    b.some((e) => e.sets.some((s) => s.id === completedSetId)),
  );
  if (blockIndex < 0) return { startRest: false, restSeconds: null, nextSetId: null };
  const block = blocks[blockIndex]!;

  // Round-major order of (round, set) for this block.
  const rounds = Math.max(...block.map((e) => e.sets.length));
  const order: { round: number; set: FlowSet }[] = [];
  for (let r = 0; r < rounds; r++) {
    for (const e of block) {
      const set = e.sets[r];
      if (set) order.push({ round: r, set });
    }
  }
  const position = order.findIndex((o) => o.set.id === completedSetId);
  const currentRound = order[position]!.round;
  const isDone = (s: FlowSet) => s.isCompleted || s.id === completedSetId;

  const lastMember = block[block.length - 1]!;
  const restSeconds =
    lastMember.restSeconds ?? block.find((e) => e.restSeconds !== null)?.restSeconds ?? null;

  const nextInBlock =
    order.slice(position + 1).find((o) => !isDone(o.set)) ??
    order.slice(0, position).find((o) => !isDone(o.set));
  if (nextInBlock) {
    return {
      startRest: block.length === 1 || nextInBlock.round !== currentRound,
      restSeconds,
      nextSetId: nextInBlock.set.id,
    };
  }

  // Block finished: move on to the first incomplete set of a later (then earlier) block.
  const laterBlocks = [...blocks.slice(blockIndex + 1), ...blocks.slice(0, blockIndex)];
  for (const b of laterBlocks) {
    for (let r = 0; r < Math.max(...b.map((e) => e.sets.length)); r++) {
      for (const e of b) {
        const s = e.sets[r];
        if (s && !isDone(s)) return { startRest: true, restSeconds, nextSetId: s.id };
      }
    }
  }
  return { startRest: false, restSeconds, nextSetId: null };
}

// ---------------------------------------------------------------------------------------------
// Pre-fill values

export type PreviousSet = {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
};
export type SetTargets = {
  targetWeightKg: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
};

/**
 * The value shown greyed-out in an empty set and used when the user completes the set
 * without typing: the same set from the previous session, else the routine's target.
 */
export function suggestedValues(
  setIndex: number,
  previous: readonly PreviousSet[],
  targets: SetTargets,
): { weightKg: number | null; reps: number | null; durationSeconds: number | null } {
  const prev = previous[setIndex] ?? null;
  return {
    weightKg:
      prev?.weightKg ?? targets.targetWeightKg ?? previous[previous.length - 1]?.weightKg ?? null,
    reps: prev?.reps ?? targets.targetRepsMin ?? targets.targetRepsMax ?? null,
    durationSeconds: prev?.durationSeconds ?? null,
  };
}

/**
 * Keeps superset groups valid after reorder/remove: a group must be one contiguous run of at
 * least two exercises. Members that ended up separated, and groups of one, are ungrouped.
 * Returns the new group id for every exercise, in order.
 */
export function normaliseGroups(
  exercises: readonly Pick<FlowExercise, 'id' | 'supersetGroupId'>[],
): (string | null)[] {
  const result: (string | null)[] = exercises.map((e) => e.supersetGroupId);
  const seenRuns = new Set<string>();
  let i = 0;
  while (i < exercises.length) {
    const group = exercises[i]!.supersetGroupId;
    let j = i + 1;
    if (group !== null) {
      while (j < exercises.length && exercises[j]!.supersetGroupId === group) j++;
      const runLength = j - i;
      if (seenRuns.has(group) || runLength < 2) {
        for (let k = i; k < j; k++) result[k] = null;
      } else {
        seenRuns.add(group); // the first valid run keeps the group
      }
    }
    i = j;
  }
  return result;
}
