/**
 * Manual curation applied on top of free-exercise-db:
 *  - RENAMES: give the most common lifts the names lifters actually search for.
 *  - CURATED_EXERCISES: common gym movements missing from the dataset.
 */
import type {
  Equipment,
  ExerciseCategory,
  LoadType,
  MovementPattern,
  MuscleGroup,
} from '../src/core/domain/enums';

export const RENAMES: Record<string, string> = {
  'Barbell Bench Press - Medium Grip': 'Barbell Bench Press',
  'Barbell Incline Bench Press - Medium Grip': 'Incline Barbell Bench Press',
  'Barbell Squat': 'Barbell Back Squat',
  'Standing Military Press': 'Overhead Press (Barbell)',
  'Bent Over Barbell Row': 'Barbell Row',
  Pullups: 'Pull-Up',
  Pushups: 'Push-Up',
  'Wide-Grip Lat Pulldown': 'Lat Pulldown (Wide Grip)',
  'Close-Grip Front Lat Pulldown': 'Lat Pulldown (Close Grip)',
  'Side Lateral Raise': 'Dumbbell Lateral Raise',
  'Leg Extensions': 'Leg Extension',
  'Lying Leg Curls': 'Lying Leg Curl',
  'Hammer Curls': 'Dumbbell Hammer Curl',
  Butterfly: 'Pec Deck (Machine Fly)',
  'Seated Cable Rows': 'Seated Cable Row',
  Crunches: 'Crunch',
  'EZ-Bar Skullcrusher': 'EZ-Bar Skull Crusher',
  'Standing Calf Raises': 'Standing Calf Raise (Machine)',
  'Dumbbell Lunges': 'Dumbbell Lunge',
  'Dumbbell Flyes': 'Dumbbell Fly',
  'Incline Dumbbell Flyes': 'Incline Dumbbell Fly',
  'Split Squat with Dumbbells': 'Dumbbell Split Squat',
  'Dumbbell Bench Press': 'Dumbbell Bench Press',
  'Incline Dumbbell Press': 'Incline Dumbbell Bench Press',
  'Bent Over Two-Dumbbell Row': 'Dumbbell Row (Two-Arm, Bent Over)',
  'One-Arm Dumbbell Row': 'Dumbbell Row (One-Arm)',
  'Concentration Curls': 'Concentration Curl',
  'Triceps Pushdown - Rope Attachment': 'Triceps Pushdown (Rope)',
  'Triceps Pushdown - V-Bar Attachment': 'Triceps Pushdown (V-Bar)',
  'Dips - Triceps Version': 'Dip (Triceps)',
  'Dips - Chest Version': 'Dip (Chest)',
};

export type CuratedExercise = {
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  category: ExerciseCategory;
  movementPattern: MovementPattern;
  loadType: LoadType;
  isUnilateral: boolean;
  instructions: string[];
};

export const CURATED_EXERCISES: CuratedExercise[] = [
  {
    name: 'Bulgarian Split Squat (Dumbbell)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'dumbbell',
    category: 'compound',
    movementPattern: 'lunge',
    loadType: 'weight_reps',
    isUnilateral: true,
    instructions: [
      'Hold a dumbbell in each hand and stand about two feet in front of a bench, facing away from it.',
      'Place the top of your rear foot on the bench behind you.',
      'Lower your hips until your front thigh is roughly parallel to the floor, keeping your torso upright and front knee tracking over your toes.',
      'Drive through the front heel to return to the start. Complete all reps, then switch legs.',
    ],
  },
  {
    name: 'Cable Woodchopper',
    primaryMuscle: 'obliques',
    secondaryMuscles: ['abdominals', 'shoulders'],
    equipment: 'cable',
    category: 'compound',
    movementPattern: 'core',
    loadType: 'weight_reps',
    isUnilateral: true,
    instructions: [
      'Set a cable pulley at the highest position and attach a handle. Stand side-on to the stack.',
      'Grasp the handle with both hands, arms extended toward the pulley.',
      'Rotate your torso and pull the handle diagonally down and across your body to the opposite hip, pivoting the back foot.',
      'Return under control. Complete all reps, then switch sides.',
    ],
  },
  {
    name: 'Hip Adduction (Machine)',
    primaryMuscle: 'glutes',
    secondaryMuscles: [],
    equipment: 'machine',
    category: 'isolation',
    movementPattern: 'isolation',
    loadType: 'weight_reps',
    isUnilateral: false,
    instructions: [
      'Sit in the machine with your back against the pad and the leg pads against the inside of your knees.',
      'Squeeze your legs together until the pads meet.',
      'Pause briefly, then return slowly to the starting position.',
    ],
  },
  {
    name: 'Hip Abduction (Machine)',
    primaryMuscle: 'glutes',
    secondaryMuscles: [],
    equipment: 'machine',
    category: 'isolation',
    movementPattern: 'isolation',
    loadType: 'weight_reps',
    isUnilateral: false,
    instructions: [
      'Sit in the machine with your back against the pad and the leg pads against the outside of your knees.',
      'Push your knees outward as far as comfortable.',
      'Pause briefly, then return slowly to the starting position.',
    ],
  },
  {
    name: 'Assisted Pull-Up (Machine)',
    primaryMuscle: 'back',
    secondaryMuscles: ['biceps', 'forearms'],
    equipment: 'machine',
    category: 'compound',
    movementPattern: 'vertical_pull',
    loadType: 'assisted_bodyweight',
    isUnilateral: false,
    instructions: [
      'Select the assistance weight. Log the assistance as the weight: more assistance means less load.',
      'Kneel or stand on the platform and grip the handles slightly wider than shoulder width.',
      'Pull your chest toward the bar by driving your elbows down and back.',
      'Lower under control to full arm extension.',
    ],
  },
  {
    name: 'Weighted Pull-Up',
    primaryMuscle: 'back',
    secondaryMuscles: ['biceps', 'forearms'],
    equipment: 'bodyweight',
    category: 'compound',
    movementPattern: 'vertical_pull',
    loadType: 'weighted_bodyweight',
    isUnilateral: false,
    instructions: [
      'Attach weight using a dip belt or hold a dumbbell between your feet. Log only the added weight.',
      'Hang from the bar with an overhand grip slightly wider than shoulder width.',
      'Pull until your chin clears the bar, keeping your body still.',
      'Lower under control to a dead hang.',
    ],
  },
  {
    name: 'Weighted Dip',
    primaryMuscle: 'triceps',
    secondaryMuscles: ['chest', 'shoulders'],
    equipment: 'bodyweight',
    category: 'compound',
    movementPattern: 'vertical_push',
    loadType: 'weighted_bodyweight',
    isUnilateral: false,
    instructions: [
      'Attach weight with a dip belt. Log only the added weight.',
      'Support yourself on parallel bars with arms locked.',
      'Lower until your upper arms are about parallel to the floor.',
      'Press back up to full lockout.',
    ],
  },
  {
    name: 'Chest-Supported Dumbbell Row',
    primaryMuscle: 'back',
    secondaryMuscles: ['biceps', 'shoulders'],
    equipment: 'dumbbell',
    category: 'compound',
    movementPattern: 'horizontal_pull',
    loadType: 'weight_reps',
    isUnilateral: false,
    instructions: [
      'Set an incline bench to about 30–45° and lie face down with your chest on the pad.',
      'Let a dumbbell hang in each hand with arms extended.',
      'Row the dumbbells toward your hips, squeezing your shoulder blades together.',
      'Lower under control to full extension.',
    ],
  },
  {
    name: 'Machine Chest Press',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'machine',
    category: 'compound',
    movementPattern: 'horizontal_push',
    loadType: 'weight_reps',
    isUnilateral: false,
    instructions: [
      'Adjust the seat so the handles are level with your mid-chest.',
      'Grip the handles and press forward until your arms are extended without locking hard.',
      'Return slowly until you feel a stretch across the chest.',
    ],
  },
  {
    name: 'Cable Lateral Raise',
    primaryMuscle: 'shoulders',
    secondaryMuscles: [],
    equipment: 'cable',
    category: 'isolation',
    movementPattern: 'isolation',
    loadType: 'weight_reps',
    isUnilateral: true,
    instructions: [
      'Set the pulley at the lowest position and stand side-on, holding the handle with the far hand.',
      'With a slight bend in the elbow, raise your arm out to the side until it reaches shoulder height.',
      'Lower slowly. Complete all reps, then switch sides.',
    ],
  },
  {
    name: 'Pendulum Squat (Machine)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes'],
    equipment: 'machine',
    category: 'compound',
    movementPattern: 'squat',
    loadType: 'weight_reps',
    isUnilateral: false,
    instructions: [
      'Stand on the platform with your back against the pad and shoulders under the shoulder pads.',
      'Release the safety and squat down as deep as your mobility allows, keeping your back against the pad.',
      'Drive through your feet to return to the top.',
    ],
  },
];
