/**
 * Domain enumerations shared by the database schema, validation and UI.
 * Single source of truth: never hard-code these strings elsewhere.
 */

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'abdominals',
  'obliques',
  'lower_back',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quadriceps: 'Quadriceps',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  abdominals: 'Abdominals',
  obliques: 'Obliques',
  lower_back: 'Lower Back',
};

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'smith_machine',
  'bodyweight',
  'resistance_band',
  'kettlebell',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  smith_machine: 'Smith Machine',
  bodyweight: 'Bodyweight',
  resistance_band: 'Resistance Bands',
  kettlebell: 'Kettlebell',
  other: 'Other',
};

export const EXERCISE_CATEGORIES = ['compound', 'isolation'] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export const MOVEMENT_PATTERNS = [
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'squat',
  'hinge',
  'lunge',
  'carry',
  'core',
  'isolation',
  'olympic',
] as const;
export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

export const MOVEMENT_PATTERN_LABELS: Record<MovementPattern, string> = {
  horizontal_push: 'Horizontal Push',
  vertical_push: 'Vertical Push',
  horizontal_pull: 'Horizontal Pull',
  vertical_pull: 'Vertical Pull',
  squat: 'Squat',
  hinge: 'Hinge',
  lunge: 'Lunge',
  carry: 'Carry',
  core: 'Core',
  isolation: 'Isolation',
  olympic: 'Olympic Lift',
};

/**
 * How a set's load is interpreted.
 *  - weight_reps:          external load × reps (barbell, dumbbell, machine...)
 *  - bodyweight_reps:      reps only (push-up); volume uses body weight when known
 *  - weighted_bodyweight:  body weight + added load (weighted pull-up)
 *  - assisted_bodyweight:  body weight − assistance (assisted pull-up machine)
 *  - duration:             time under tension / holds (plank)
 */
export const LOAD_TYPES = [
  'weight_reps',
  'bodyweight_reps',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'duration',
] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

export const SET_TYPES = ['warmup', 'working', 'dropset', 'failure'] as const;
export type SetType = (typeof SET_TYPES)[number];

export const SPLIT_TYPES = ['ppl', 'upper_lower', 'full_body', 'bro_split', 'custom'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export const SPLIT_TYPE_LABELS: Record<SplitType, string> = {
  ppl: 'Push / Pull / Legs',
  upper_lower: 'Upper / Lower',
  full_body: 'Full Body',
  bro_split: 'Bro Split',
  custom: 'Custom',
};

export const SESSION_STATUSES = ['active', 'paused', 'completed'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const NOTE_CATEGORIES = [
  'performance',
  'fatigue',
  'technique',
  'injury',
  'general',
] as const;
export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const RECORD_TYPES = ['max_weight', 'reps_at_weight', 'e1rm', 'session_volume'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export const METRIC_KINDS = ['mass', 'length', 'percent', 'other'] as const;
export type MetricKind = (typeof METRIC_KINDS)[number];

export const E1RM_FORMULAS = ['epley', 'brzycki'] as const;
export type E1rmFormula = (typeof E1RM_FORMULAS)[number];

export const UNIT_SYSTEMS = ['kg', 'lb'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const REMINDER_KINDS = ['scheduled_workout', 'consistency'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
