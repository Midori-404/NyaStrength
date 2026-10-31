/**
 * Builds src/db/seed/exercises.json from the public-domain free-exercise-db dataset
 * (https://github.com/yuhonas/free-exercise-db, Unlicense).
 *
 * Usage: npm run seed:exercises -- /path/to/exercises.json
 *
 * The output is committed; this script only needs to run when the curation rules change.
 * Built-in ids are UUIDv5(slug) so they are identical on every device and on the server.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  type Equipment,
  type ExerciseCategory,
  type LoadType,
  type MovementPattern,
  type MuscleGroup,
} from '../src/core/domain/enums';
import type { SeedExercise } from '../src/core/domain/seedTypes';
import { builtinIds } from '../src/lib/deterministicIds';
import { CURATED_EXERCISES, RENAMES } from './exercise-curation';

type Source = {
  id: string;
  name: string;
  force: 'push' | 'pull' | 'static' | null;
  mechanic: 'compound' | 'isolation' | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
};

const INCLUDED_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
]);

const MUSCLE_MAP: Record<string, MuscleGroup | null> = {
  abdominals: 'abdominals',
  hamstrings: 'hamstrings',
  adductors: 'glutes',
  abductors: 'glutes',
  quadriceps: 'quadriceps',
  biceps: 'biceps',
  shoulders: 'shoulders',
  chest: 'chest',
  'middle back': 'back',
  lats: 'back',
  traps: 'back',
  calves: 'calves',
  glutes: 'glutes',
  'lower back': 'lower_back',
  triceps: 'triceps',
  forearms: 'forearms',
  neck: null,
};

const OBLIQUE_RE = /oblique|side bend|russian twist|woodchop|windmill|twist|side plank|saxon/i;

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapEquipment(src: Source): Equipment | null {
  if (/smith/i.test(src.name)) return 'smith_machine';
  switch (src.equipment) {
    case 'barbell':
    case 'e-z curl bar':
      return 'barbell';
    case 'dumbbell':
      return 'dumbbell';
    case 'machine':
      return 'machine';
    case 'cable':
      return 'cable';
    case 'body only':
      return 'bodyweight';
    case 'bands':
      return 'resistance_band';
    case 'kettlebells':
      return 'kettlebell';
    case 'foam roll':
      return null;
    default:
      return 'other';
  }
}

function mapLoadType(src: Source, equipment: Equipment): LoadType {
  if (/^weighted\b/i.test(src.name) && equipment !== 'other') return 'weighted_bodyweight';
  if (equipment !== 'bodyweight') return 'weight_reps';
  if (src.force === 'static' || /plank|hold|wall sit|l-sit/i.test(src.name)) return 'duration';
  return 'bodyweight_reps';
}

function mapMovement(
  src: Source,
  primary: MuscleGroup,
  category: ExerciseCategory,
  rawPrimary: string,
): MovementPattern {
  const n = src.name.toLowerCase();
  if (src.category === 'olympic weightlifting') return 'olympic';
  if (/farmer|carry|yoke|walk/.test(n) && !/lunge/.test(n)) return 'carry';
  if (/lunge|split squat|step-up|step up/.test(n)) return 'lunge';
  if (primary === 'abdominals' || primary === 'obliques') return 'core';
  if (category === 'isolation') return 'isolation';
  if (/pulldown|pull-up|pullup|chin-up|chinup|chin up/.test(n)) return 'vertical_pull';
  switch (primary) {
    case 'chest':
      return 'horizontal_push';
    case 'shoulders':
      return src.force === 'pull' ? 'horizontal_pull' : 'vertical_push';
    case 'triceps':
      return /dip/.test(n) ? 'vertical_push' : 'horizontal_push';
    case 'back':
      if (rawPrimary === 'traps') return 'isolation';
      return 'horizontal_pull';
    case 'biceps':
      return 'horizontal_pull';
    case 'quadriceps':
      return 'squat';
    case 'hamstrings':
    case 'glutes':
    case 'lower_back':
      return 'hinge';
    case 'calves':
    case 'forearms':
      return 'isolation';
    default:
      return src.force === 'pull' ? 'horizontal_pull' : 'horizontal_push';
  }
}

export function convert(src: Source): SeedExercise | null {
  if (!INCLUDED_CATEGORIES.has(src.category)) return null;
  const rawPrimary = src.primaryMuscles[0];
  if (!rawPrimary) return null;
  let primary = MUSCLE_MAP[rawPrimary];
  if (!primary) return null;
  const equipment = mapEquipment(src);
  if (!equipment) return null;

  const name = (RENAMES[src.name] ?? src.name).trim();
  if (primary === 'abdominals' && OBLIQUE_RE.test(name)) primary = 'obliques';

  const secondary = new Set<MuscleGroup>();
  for (const m of [...src.primaryMuscles.slice(1), ...src.secondaryMuscles]) {
    const mapped = MUSCLE_MAP[m];
    if (mapped && mapped !== primary) secondary.add(mapped);
  }

  const category: ExerciseCategory =
    src.mechanic ?? (src.category === 'strength' ? 'isolation' : 'compound');

  const slug = slugify(name);
  return {
    id: builtinIds.exercise(slug),
    slug,
    name,
    primaryMuscle: primary,
    secondaryMuscles: [...secondary],
    equipment,
    category,
    movementPattern: mapMovement(src, primary, category, rawPrimary),
    loadType: mapLoadType(src, equipment),
    isUnilateral: /one[- ]arm|single[- ]arm|one[- ]leg|single[- ]leg/i.test(name),
    instructions: src.instructions.map((s) => s.trim()).filter(Boolean),
    imageKey: src.images.length > 0 ? src.id : null,
  };
}

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: npm run seed:exercises -- /path/to/free-exercise-db/exercises.json');
    process.exit(1);
  }
  const source = JSON.parse(readFileSync(resolve(input), 'utf8')) as Source[];
  const out: SeedExercise[] = [];
  const seen = new Set<string>();

  for (const src of source) {
    const ex = convert(src);
    if (!ex || seen.has(ex.slug)) continue;
    seen.add(ex.slug);
    out.push(ex);
  }
  for (const c of CURATED_EXERCISES) {
    const slug = slugify(c.name);
    if (seen.has(slug)) throw new Error(`Curated exercise duplicates dataset entry: ${c.name}`);
    seen.add(slug);
    out.push({ ...c, slug, id: builtinIds.exercise(slug), imageKey: null });
  }

  out.sort((a, b) => a.name.localeCompare(b.name));
  const target = resolve(__dirname, '../src/db/seed/exercises.json');
  writeFileSync(target, JSON.stringify(out));
  console.warn(`Wrote ${out.length} exercises to ${target}`);
}

if (require.main === module) main();
