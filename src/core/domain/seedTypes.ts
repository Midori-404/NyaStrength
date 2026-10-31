import type { Equipment, ExerciseCategory, LoadType, MovementPattern, MuscleGroup } from './enums';

/** Shape of one entry in src/db/seed/exercises.json. */
export type SeedExercise = {
  id: string;
  slug: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  category: ExerciseCategory;
  movementPattern: MovementPattern;
  loadType: LoadType;
  isUnilateral: boolean;
  instructions: string[];
  imageKey: string | null;
};
