# NyaStrength: Architecture and Development Plan

Status: **approved** (2026-10-31). App name: **NyaStrength**.

> **Changes made during Phase 2** (details in DEVELOPMENT.md → Architectural decisions):
>
> - Routes live in `src/app/` (the Expo SDK 58 default), not `app/`.
> - Repositories are **asynchronous**: drizzle's `sqlite-proxy` driver over expo-sqlite's async API, with every database call serialised through a `DatabaseGate`. This replaces the synchronous driver in §2.
> - The exercise seed is 684 exercises, not ~250.
>
> **Changes made during Phases 3–4:**
>
> - **Charts (D5):** custom single-series charts drawn with `react-native-svg`, replacing victory-native + Skia. Every chart here is one series (line or column), so a charting library added weight without benefit. Skia also needs a WebAssembly bootstrap on web, which would have broken the browser test harness. The custom charts follow the dataviz mark specs (2 px lines, ≤24 px columns with 4 px rounded tops, hairline grid, crosshair and tooltip, table view) and their geometry is unit-tested.
> - **Bottom sheets** are built on React Native's `Modal`; `@gorhom/bottom-sheet` was removed.

---

## 0. Decisions that need your approval

| #   | Decision      | Recommendation                                                                                                                                                                        | Why                                                                                                                                                                                                                                                                        |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Phase order   | Build the **SQLite layer in Phase 2**, not Phase 5. Phase 5 adds auth, sync, and export on top of it.                                                                                 | Your rules say workout data must never live only in temporary state. If Phases 3–4 were built on in-memory state, Phase 5 would have to rewrite them.                                                                                                                      |
| D2  | Sync engine   | **A custom push/pull sync** on Supabase (Postgres RPCs and revision counters), not PowerSync or WatermelonDB.                                                                         | Each user owns their own data, so conflicts are rare and simple. A custom engine adds no paid service and no extra native module, and every part of it can be tested here against real Postgres 16. PowerSync is the fallback if requirements grow (shared or coach data). |
| D3  | Accounts      | **Accounts are optional.** The app works fully with no account. Signing in turns on sync and backup, and local data is adopted into the account.                                      | Offline-first means the first workout must work before a signup screen loads.                                                                                                                                                                                              |
| D4  | SQLite access | Add **Drizzle ORM** on top of `expo-sqlite`.                                                                                                                                          | You asked for type-safe models and migrations. Drizzle generates both, and the same schema runs under `better-sqlite3` in Node, so repository tests use a real SQLite engine.                                                                                              |
| D5  | Charts        | Use **victory-native (Skia)**.                                                                                                                                                        | It is GPU-rendered, has press and scrub gestures, handles long histories, and runs in Expo Go.                                                                                                                                                                             |
| D6  | Exercise data | Write a curated seed of about 250 exercises, mapped to your 13 muscle groups. Images come from the public-domain _free-exercise-db_ dataset, downloaded on demand and cached on disk. | Bundling every image would add about 100 MB. Text data is always offline; an image is offline once it has been viewed. The licence will be re-checked in Phase 2 before use.                                                                                               |
| D7  | Weight entry  | Use a **custom in-app keypad** with +/− increment buttons, not the OS keyboard.                                                                                                       | The OS keyboard covers half the set list and has no "+2.5" key. This is the biggest speed win for logging.                                                                                                                                                                 |
| D8  | Accent colour | Lime `#C8F04A` on near-black.                                                                                                                                                         | High contrast and easy to read in a dim gym. Easy to change, since it is a single token.                                                                                                                                                                                   |
| D9  | Expo SDK      | **SDK 58** (current `latest` on npm). Every native dependency is pinned with `npx expo install`.                                                                                      | —                                                                                                                                                                                                                                                                          |

---

## 1. Requirements analysis: what drives the design

1. **Logging speed.** One tap completes a set. A set row is never more than one tap from an editable value. The rest timer starts by itself. The session is a single scrolling screen.
2. **Data accuracy.** Weights are stored in canonical kilograms as full-precision doubles and rounded only for display. Totals, PRs, and estimated 1RM come from pure, unit-tested functions.
3. **Offline-first.** SQLite on the device is the source of truth. The network is only for sync, and no screen waits on it.
4. **Crash safety.** Every change to a set is written to SQLite. Inputs are debounced by 300 ms; completing a set writes immediately. The active session and the rest timer are rebuilt from the database and from absolute timestamps after the app is killed or the device restarts.
5. **Sync.** Every record has an id generated on the device (UUIDv7). Writes are idempotent upserts, deletes are soft (tombstones), and each user's server writes are serialised. This prevents duplicate workouts by design.

---

## 2. Architecture

```
┌──────────────────────── React Native (Expo SDK 58, TypeScript strict) ───────────────────────┐
│  app/ (Expo Router routes: thin screens)                                                      │
│     │ uses                                                                                    │
│  src/features/*  (screen components + feature hooks)       src/ui/* (design system)           │
│     │                                                                                         │
│  src/data/queries  (TanStack Query hooks: read cache, invalidated by repository writes)       │
│  src/stores        (Zustand: active-workout UI focus, rest timer, settings snapshot)          │
│     │                                                                                         │
│  src/data/repositories  (all reads/writes; transactions; marks rows dirty for sync)           │
│     │                                                                                         │
│  src/db  (Drizzle schema + migrations) ──► expo-sqlite (on device)                            │
│                                                                                               │
│  src/core  (PURE TypeScript: units, plates, volume, e1RM, PRs, overload, timer, session       │
│             state machine) ← no React / no I/O → 100 % unit-testable                          │
│                                                                                               │
│  src/sync  (engine: push dirty rows → pull changes since last revision → apply in one txn)    │
│  src/services (supabase client, auth, notifications, audio, haptics, export/import, netinfo)  │
└───────────────────────────────────────────────┬───────────────────────────────────────────────┘
                                                │ HTTPS (only when online & signed in)
┌───────────────────────────────────────────────▼───────────────────────────────────────────────┐
│ Supabase: Auth (email/password, reset, delete) · Postgres 15+ with RLS · RPCs sync_push /     │
│ sync_pull · Edge Function delete-account (service role) · Storage (not required)              │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

### What each layer does

- **Repositories** are async and reach SQLite only through the `DatabaseGate`, which runs one call at a time and wraps each write in a transaction.
- **TanStack Query** caches reads from local repositories. Every repository write emits a change event naming the tables it touched, and the matching query keys are invalidated. Its `onlineManager` is connected to NetInfo for the sync status.
- **Zustand** holds only fast UI state: the focused set, keypad visibility, the timer's displayed remaining time, and cached settings. Anything that has to survive a restart goes to SQLite.
- **Re-renders.** Each set row subscribes to its own set id through Zustand selectors and `React.memo`, so a keystroke re-renders one row, not the whole workout. Long lists (history, the exercise library) use FlashList.

### Main libraries (pinned in Phase 2)

`expo-router`, `expo-sqlite`, `drizzle-orm`/`drizzle-kit`, `@supabase/supabase-js`, `@tanstack/react-query`, `zustand`, `zod`, `react-native-reanimated`, `react-native-gesture-handler`, `@shopify/flash-list`, `react-native-svg` (charts), `expo-notifications`, `expo-haptics`, `expo-audio`, `expo-keep-awake`, `@react-native-community/netinfo`, `expo-secure-store`, `expo-file-system`, `expo-sharing`, `expo-document-picker`, `expo-image`, `date-fns`, `uuid` (v7).
For tests: `jest-expo`, `@testing-library/react-native`, `better-sqlite3`, and PostgreSQL 16, which is available in the dev container, for SQL, RLS, and sync tests.

---

## 3. Domain rules (the definitions that drive the maths)

| Topic               | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage unit        | `weight_kg` is a double. Conversion uses 1 lb = 0.45359237 kg exactly. Display rounds to 0.01 kg or 0.1 lb, and trailing zeros are trimmed. Plate maths uses integer units (grams, or 1/100 lb) to avoid floating-point drift.                                                                                                                                                                                                                                                                                                                                                                                                      |
| Set types           | `warmup`, `working`, `dropset`, `failure`. **Volume, PRs, and suggestions count only completed non-warmup sets.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Volume              | Σ over completed working sets of `weight × reps`, computed per set, so different weights per set are handled correctly. Bodyweight exercises use (latest body weight + added load), or reps only if no body weight is recorded; the UI says which one was used.                                                                                                                                                                                                                                                                                                                                                                     |
| Estimated 1RM       | **Epley:** `w × (1 + r/30)`, and `w` when r = 1. Only sets with r ≤ 12 count; above 12 the estimate is unreliable. Always labelled "estimated". Brzycki is offered as a setting.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PR: max weight      | Heaviest completed working set with r ≥ 1, **strictly greater** than every earlier set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PR: reps at weight  | `reps >` the most reps ever done at a weight **≥ this weight**. It is not awarded when the same set already earned a max-weight PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| PR: estimated 1RM   | Best eligible estimated 1RM, strictly greater than before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| PR: session volume  | This exercise's volume in this session is greater than in any earlier session.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PR baseline         | The **first time** an exercise is logged sets a baseline and earns no PR. Within one session only the best set per PR type counts; a later set replaces an earlier one instead of stacking. Un-completing a set removes its PR. Editing history recalculates that exercise's PRs. PR ids are derived from (set or session-exercise, type), so two devices computing them never create duplicates.                                                                                                                                                                                                                                   |
| Overload suggestion | **Double progression** within the routine's rep range (default 8–12). If all working sets reached the top of the range at or above the target RIR, add the smallest step for the equipment (barbell 2.5 kg / 5 lb, dumbbell 2 kg / 5 lb, machine as configured) and reset to the bottom of the range. If reps improved but did not reach the top, aim for +1 rep at the same weight. If the bottom of the range was missed in 2 sessions in a row, suggest holding or a ~10 % deload. Every suggestion shows its reason and can be turned off. Your example (80×8, then 80×9, suggests 80×10 or 82.5×8) is produced by these rules. |
| Plate calculator    | A **bounded knapsack** solved with dynamic programming over integer units per side. It respects how many pairs of each plate you own and minimises the number of plates. If the exact weight is impossible, it returns the nearest weights below and above that can be loaded. Optional collar weight. Defaults: 20 kg bar with 25/20/15/10/5/2.5/1.25/0.5 kg plates, or 45 lb bar with 55/45/35/25/10/5/2.5/1.25 lb plates. Greedy loading is not used because it fails with limited plate counts (for example 20 per side using only 15s and 10s).                                                                                |
| Rest timer          | Stored as an absolute `ends_at` timestamp, so remaining = `ends_at − now`. This survives backgrounding, app kills, and restarts. A local notification (sound and vibration) is scheduled for `ends_at` and cancelled or rescheduled on skip, ±15/30 s, or pause. In the foreground it plays a sound and haptics.                                                                                                                                                                                                                                                                                                                    |
| Supersets           | Exercises that share a `superset_group_id` form a group, laid out contiguously. Completing a set moves focus to the same set number of the next exercise in the group. The rest timer starts **only after the last exercise in the round**. A group of 2 is a superset, 3 a tri-set, 4 or more a giant set.                                                                                                                                                                                                                                                                                                                         |
| Session states      | `active ⇄ paused → completed`. **Cancel** soft-deletes the session after a confirmation. Duration = `ended_at − started_at − total_paused_ms`. Each device allows one active session.                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## 4. Database schema

### Conventions (every synced table, in both SQLite and Postgres)

| Column                                 | Purpose                                                                                                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id uuid PK`                           | UUIDv7 generated on the device. Some tables use a deterministic UUIDv5 to prevent duplicates (noted below).                                                                |
| `user_id uuid NOT NULL`                | Owner. It is repeated on child tables so that RLS never needs joins, and composite foreign keys `(parent_id, user_id)` stop a row being attached to another user's parent. |
| `created_at`, `updated_at timestamptz` | `updated_at` is set by the client and decides last-write-wins.                                                                                                             |
| `deleted_at timestamptz NULL`          | Tombstone. Sync never hard-deletes; account deletion does.                                                                                                                 |
| `server_rev bigint`                    | Server only. Set by a trigger from a global sequence and used as the pull cursor.                                                                                          |
| `_dirty`, `_synced_rev`                | Local SQLite only, used by the sync engine.                                                                                                                                |

### Entities

```
auth.users (Supabase)
  └─1:1─ profiles
  ├─1:n─ exercises (user_id NULL = built-in, read-only)  ◄─ exercise_favorites
  ├─1:n─ workout_programs ─1:n─ workout_templates ─1:n─ workout_template_exercises ─1:n─ workout_template_sets
  ├─1:n─ workout_sessions ─1:n─ workout_session_exercises ─1:n─ workout_sets
  │            └─1:n─ workout_notes (optionally → session_exercise)
  ├─1:n─ personal_records (→ exercise, session, set)
  ├─1:n─ user_achievements
  └─1:n─ body_metric_types (user_id NULL = built-in) ─1:n─ body_metrics
local only: sync_metadata, reminders, app_kv (timer state, UI prefs)
```

| Table                          | Key columns                                                                                                                                                                                                                                                                                                           | Constraints, indexes, deletes                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **profiles**                   | `id = auth.users.id`, display_name, unit_system (`kg`/`lb`), height_cm, default_rest_s, e1rm_formula, suggestions_enabled, week_start, `equipment jsonb` (bars, plate inventory, increments, equipment owned), `training_prefs jsonb`                                                                                 | Checks on the enums and on height between 50 and 300. `ON DELETE CASCADE` from auth.users. The JSON is validated with zod on both write paths.                                                                                                                                                                                                                                                                                  |
| **exercises**                  | name, slug, primary_muscle, secondary_muscles (`text[]`, values from the enum), equipment, category (`compound`/`isolation`), movement_pattern, load_type (`weight_reps`/`bodyweight_reps`/`weighted_bodyweight`/`assisted_bodyweight`/`duration`), instructions, image_key, is_unilateral, increment_kg, archived_at | Built-in rows have `user_id NULL` and deterministic UUIDv5 ids from their slug, seeded in both databases. Unique `(user_id, lower(name))` among live rows. Index `(primary_muscle)` and `(equipment)`. A custom exercise used in history is **archived**, not deleted, because the foreign key from history uses `RESTRICT`. _Replaces your separate `custom_exercises` table, since one table keeps every foreign key simple._ |
| **exercise_favorites**         | exercise_id                                                                                                                                                                                                                                                                                                           | Unique `(user_id, exercise_id)`. The id is UUIDv5(user, exercise), so favouriting on two devices produces the same row.                                                                                                                                                                                                                                                                                                         |
| **workout_programs**           | name, split_type (`ppl`/`upper_lower`/`full_body`/`bro_split`/`custom`), sort_order                                                                                                                                                                                                                                   | Holds your splits. Deleting a program leaves its routines without a program (`SET NULL`).                                                                                                                                                                                                                                                                                                                                       |
| **workout_templates**          | program_id?, name, notes, day_label, sort_order                                                                                                                                                                                                                                                                       | Index `(user_id, program_id, sort_order)`. Duplicating copies the whole tree with new ids.                                                                                                                                                                                                                                                                                                                                      |
| **workout_template_exercises** | template_id, exercise_id, position, superset_group_id?, rest_s, instructions                                                                                                                                                                                                                                          | `CASCADE` from template, `RESTRICT` to exercise. Unique `(template_id, position)` among live rows.                                                                                                                                                                                                                                                                                                                              |
| **workout_template_sets**      | template_exercise_id, position, set_type, target_reps_min, target_reps_max, target_weight_kg, target_rir, target_rpe                                                                                                                                                                                                  | Allows pyramids and different targets per set. Checks: reps 0–1000, rir 0–10, rpe 1–10 in steps of 0.5.                                                                                                                                                                                                                                                                                                                         |
| **workout_sessions**           | template_id?, name, status (`active`/`paused`/`completed`), started_at, ended_at, paused_at, total_paused_ms, bodyweight_kg snapshot, cached totals (volume_kg, sets, reps)                                                                                                                                           | Index `(user_id, started_at DESC)`. Check that `ended_at ≥ started_at`. The totals are a cache: they are recalculated on finish and on every edit to history, and a test checks them against the recalculation.                                                                                                                                                                                                                 |
| **workout_session_exercises**  | session_id, exercise_id, template_exercise_id?, position, superset_group_id?, rest_s, skipped, started_at, completed_at                                                                                                                                                                                               | `CASCADE` from session. Index `(user_id, exercise_id)`, used for exercise history.                                                                                                                                                                                                                                                                                                                                              |
| **workout_sets**               | session_exercise_id, position, set_type, weight_kg, reps, duration_s, rir, rpe, is_completed, completed_at, target_* copied from the template                                                                                                                                                                         | Checks: weight 0–2000, reps 0–1000. Index `(session_exercise_id, position)`. Completion is an idempotent state change on a known id, so double taps and retries cannot duplicate a set.                                                                                                                                                                                                                                         |
| **workout_notes**              | session_id, session_exercise_id?, category (`performance`/`fatigue`/`technique`/`injury`/`general`), body                                                                                                                                                                                                             | `CASCADE` from session. Index `(user_id, category)` so you can search injury notes.                                                                                                                                                                                                                                                                                                                                             |
| **personal_records**           | exercise_id, session_id, set_id?, record_type, value, weight_kg, reps, previous_value, achieved_at                                                                                                                                                                                                                    | The id is UUIDv5(source, type). Index `(user_id, exercise_id, record_type, achieved_at DESC)`. These rows are derived data that can always be rebuilt from sets.                                                                                                                                                                                                                                                                |
| **user_achievements**          | badge_key, achieved_at, source_id                                                                                                                                                                                                                                                                                     | Unique `(user_id, badge_key)`. Badges include the first PR, workout counts (10/50/100/250), streak weeks, and the 100 kg/140 kg/180 kg barbell clubs.                                                                                                                                                                                                                                                                           |
| **body_metric_types**          | name, kind (`mass`/`length`/`percent`/`other`)                                                                                                                                                                                                                                                                        | Built-ins (body weight, body fat %, waist, chest, arm, thigh) have `user_id NULL`. Custom measurements are user rows.                                                                                                                                                                                                                                                                                                           |
| **body_metrics**               | type_id, value (canonical kg, cm, or %), measured_at, note                                                                                                                                                                                                                                                            | Index `(user_id, type_id, measured_at)`.                                                                                                                                                                                                                                                                                                                                                                                        |
| **sync_metadata** _(local)_    | scope, last_pulled_rev, last_sync_at, last_error, state                                                                                                                                                                                                                                                               | —                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Supabase security

- **RLS is on for every table.** `select/insert/update/delete USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())`. Built-in exercises and metric types are readable with `user_id IS NULL OR user_id = auth.uid()` and cannot be written by clients.
- **`sync_push(changes jsonb)`** is `SECURITY INVOKER`, so RLS still applies. It runs in one transaction with deferred foreign keys and takes `pg_advisory_xact_lock(user)` so each user's writes are serialised. That makes `server_rev` order match commit order for that user, so a pull cannot skip a row. It upserts with **last-write-wins on `updated_at`**, using the server time of receipt as the tie-break.
- **`sync_pull(since bigint, limit int)`** returns rows from every table with `server_rev > since`, tombstones included, and the new cursor. It is paginated.
- **Edge Function `delete-account`** checks the user's JWT and then deletes the auth user with the service role. All data goes with it by `CASCADE`.

### Sync algorithm (device side)

1. Triggers: app start, return to the foreground, connection restored, a workout finished, every 5 minutes while active, or a manual tap.
2. **Push.** Collect `_dirty` rows in parent-to-child order and send them in batches of 500. On success, clear `_dirty` **only if `updated_at` has not changed** since the batch was read, so an edit made during the push is not lost.
3. **Pull.** Page `sync_pull(last_pulled_rev)` and apply each page in one SQLite transaction with `defer_foreign_keys`. A local row that is still dirty and has a newer `updated_at` wins; otherwise the server row overwrites it. Then advance the cursor.
4. Rebuild PRs and the cached totals for any exercises and sessions the pull changed.
5. The status (`synced`, `syncing`, `offline`, `failed` + reason + retry with exponential backoff) appears in a header badge and in Settings › Sync.

---

## 5. Navigation (Expo Router)

```
src/app/
  _layout.tsx                 providers, DB migration gate, sync bootstrap
  (tabs)/_layout.tsx          bottom tabs + persistent "active workout" mini-bar above tab bar
    index.tsx                 Home
    workout.tsx               Start empty · Programs & routines · Resume active
    progress.tsx              Analytics dashboard
    history.tsx               Calendar + searchable list
    profile.tsx               Profile, body metrics, settings entry points
  session/active.tsx          LIVE WORKOUT (full-screen modal, swipe down to minimise)
  session/[id]/summary.tsx    Post-workout summary + PRs
  history/[id].tsx            Session detail · history/[id]/edit.tsx
  routines/new.tsx · routines/[id].tsx (builder) · programs/[id].tsx
  exercises/index.tsx         Library (also picker mode: ?select=multi)
  exercises/[id].tsx          Exercise detail: stats, chart, history, instructions
  exercises/new.tsx · exercises/[id]/edit.tsx
  records/index.tsx           PR history + badges
  body/index.tsx · body/[typeId].tsx
  tools/plates.tsx            Plate calculator
  settings/{units,plates,timer,notifications,sync,data,account}.tsx
  auth/{sign-in,sign-up,forgot-password,reset-password}.tsx
```

### Main screens

- **Home:** greeting, the next routine in your program with a Start button, this week's activity as 7 day dots with workout count and volume, recent PRs, the last 3 workouts, and shortcuts to the plate calculator and body weight.
- **Live workout:** a header with the name, elapsed time, pause, and finish. One continuous list of exercise cards, each with a sets table (`Set | Previous | kg | Reps | RIR | ✓`), suggestion chips, notes, and a menu (reorder, skip, superset, replace, remove). The rest timer is a **bar pinned to the bottom** with presets, ±15/30 s, pause, and skip; it never covers the list. A custom keypad sheet holds the steppers and a "copy previous" button. Swiping a set row left deletes it; tapping ✓ again undoes completion.
- **Progress:** a range selector (7 d / 30 d / 90 d / 6 m / 1 y / all / custom), KPI tiles, and charts for weekly volume, frequency, duration, and total reps, plus an exercise picker for weight and estimated-1RM progression.
- **History:** a month calendar with workout days marked and a colour scale for volume. Tapping a day lists its sessions. The list can be searched and filtered by date and exercise.
- **Profile:** personal information, body metrics, units, plates and equipment, rest timer, notifications, sync and account, export and restore.

---

## 6. UI design system

| Token                                      | Value                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| bg / surface / surface-2 / border          | `#0B0B0D` / `#151518` / `#1E1E23` / `#2A2A31`                                                                                |
| text / secondary / tertiary                | `#F4F4F5` / `#A1A1AA` / `#71717A`                                                                                            |
| **accent** (only brand colour) / on-accent | `#C8F04A` / `#0B0B0D`                                                                                                        |
| danger / warning                           | `#FF5A5F` / `#FFB020` (for errors and destructive actions only)                                                              |
| PR gold                                    | `#F2C14E` (used **only** on PR badges)                                                                                       |
| Type                                       | Inter 400/500/600/700 with **tabular numbers** for every figure. Scale 12/14/16/18/22/28/40, plus 56 for the timer.          |
| Spacing / radius                           | 4-pt grid (4, 8, 12, 16, 24, 32) · radius 8 (inputs), 12 (cards), 999 (chips)                                                |
| Touch                                      | At least 48×48 dp targets. Set rows are 52 dp tall. Primary actions sit in the bottom half of the screen for one-handed use. |
| Motion                                     | 150–200 ms ease-out, with haptics on set completion and when the timer ends. Respects the OS reduce-motion setting.          |
| States                                     | Completed set: accent at 12 % on the row, ✓ filled. Incomplete: surface. Warm-up: a "W" badge in tertiary.                   |
| Accessibility                              | Text contrast of at least 4.5:1, every control has an accessibility label, layouts tested at 130 % font size.                |

**Components** (`src/ui`): Text, Button, IconButton, Card, ListRow, Chip, SegmentedControl, Sheet, NumericKeypad, Stepper, SetRow, ExerciseCard, SupersetBracket, RestTimerBar, StatTile, ChartCard, Calendar, EmptyState, Toast, ConfirmDialog, SyncBadge, PRBadge.

---

## 7. Folder structure

```
gym-app/
├─ src/
│  ├─ app/                     # Expo Router routes only (see §5)
│  ├─ core/                    # pure TS domain logic + *.test.ts beside each
│  │  ├─ units/  plates/  volume/  e1rm/  records/  overload/  timer/  session/  analytics/
│  ├─ db/
│  │  ├─ schema/               # drizzle table definitions (one file per aggregate)
│  │  ├─ migrations/           # generated by drizzle-kit, bundled
│  │  ├─ seed/                 # exercises.json, metric types
│  │  └─ client.ts
│  ├─ data/
│  │  ├─ repositories/         # exercises, templates, sessions, sets, history, analytics, records, body, settings
│  │  ├─ events.ts             # table-change bus → query invalidation
│  │  └─ queries/              # TanStack hooks + query keys
│  ├─ sync/                    # engine, push, pull, table registry, status store
│  ├─ services/                # supabase, auth, notifications, audio, haptics, keep-awake, export, import, net
│  ├─ stores/                  # zustand: activeWorkout, restTimer, settings
│  ├─ features/                # workout/, routines/, exercises/, progress/, history/, profile/, plates/, body/, auth/
│  ├─ ui/                      # theme/tokens.ts + components/
│  └─ lib/                     # ids, dates, validation (zod), result/error types
├─ supabase/
│  ├─ migrations/*.sql         # schema, RLS, triggers, RPCs, seed of built-ins
│  ├─ functions/delete-account/
│  └─ tests/*.sql              # run against local Postgres 16
├─ tests/                      # integration (repositories on better-sqlite3, sync vs Postgres)
├─ DEVELOPMENT.md
└─ docs/PLAN.md
```

---

## 8. Roadmap

| Phase                        | Scope                                                                                                                                                                                                                                                                                                                                                                              | Must pass before the phase is done                                                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2 Setup and foundation**   | Expo SDK 58 project, strict TypeScript, ESLint/Prettier, Jest. Expo Router tabs. Theme tokens and base UI components. Drizzle schema for **all** tables and the first migration. Exercise seed. Repository skeleton and change-event bus. Unit conversion module.                                                                                                                  | `tsc` clean, lint clean. Migrations apply to an empty database and seed it, checked by tests on better-sqlite3. Unit-conversion tests. The app boots (web export smoke test).       |
| **3 Core workout**           | Exercise library (search, filters, custom, favourites). Programs and routine builder (sets, targets, rest, supersets, reorder, duplicate). Live workout (log, edit, undo, skip, reorder, notes, RIR/RPE, copy previous, pause/resume/finish/cancel, totals, summary). Rest timer with notifications, sound, and haptics. Plate calculator with visual bar. Recovery after a crash. | Tests for creating workouts, completing sets, editing weight and reps, timer behaviour, plate calculation, volume, persistence of an offline session, and duplicate-set prevention. |
| **4 Analytics**              | History and calendar, search and filters, editing history. PR engine and badges. Exercise statistics. Progress charts with date ranges. Overload suggestions. Body metrics and charts.                                                                                                                                                                                             | Tests for estimated 1RM, PR rules (including the negative cases), history queries, aggregation over a seeded 3-year history, and suggestion rules.                                  |
| **5 Accounts, sync, export** | Supabase SQL migrations, RLS, RPCs, Edge Function. Auth flows: sign up, sign in, sign out, reset password, delete account. Sync engine and status UI, conflict handling. CSV/JSON export, JSON restore. Reminders.                                                                                                                                                                 | Tests for RLS isolation between two users, idempotent push, pull cursor, last-write-wins conflicts, tombstones, and an export → restore round trip.                                 |
| **6 Polish**                 | Performance passes (large histories, re-renders), accessibility, empty and error states, edge cases, and a device test checklist for you to run.                                                                                                                                                                                                                                   | Full test suite green plus the manual device checklist.                                                                                                                             |

---

## 9. Technical risks and mitigations

| Risk                                                                                                                                                                | Mitigation                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **This cloud container cannot run iOS or Android simulators**, so I cannot see native behaviour myself (notifications in the background, haptics, audio, gestures). | All logic lives in pure, unit-tested `src/core`. Repositories are tested on real SQLite and the sync SQL on real Postgres. UI smoke tests run in an Expo web build with Playwright where `expo-sqlite`'s web support allows. Each phase ends with a **device checklist** for you to run in Expo Go or a dev build. Nothing on that checklist is reported as verified until you confirm it. |
| Docker is not available here, so the full local Supabase stack cannot run.                                                                                          | Supabase migrations are tested on plain Postgres 16 with a small `auth` schema shim (`auth.uid()` driven by a session setting). You apply the same migrations to your Supabase project.                                                                                                                                                                                                    |
| iOS suspends JavaScript in the background.                                                                                                                          | The timer is built on absolute timestamps and a scheduled local notification, never on a JavaScript interval.                                                                                                                                                                                                                                                                              |
| Clock differences between devices affect last-write-wins.                                                                                                           | Conflicts only matter when the same row is edited on two devices while offline, which is rare for personal data. Tie-break on server receipt time. A finished session is never overwritten by an older active copy (state precedence).                                                                                                                                                     |
| Foreign keys and ordering during sync.                                                                                                                              | Parent-to-child push order, deferred constraints on both sides, and soft-delete cascades applied in the app.                                                                                                                                                                                                                                                                               |
| Changes to local SQLite schemas on installed apps.                                                                                                                  | Forward-only Drizzle migrations, each tested from the previous schema version.                                                                                                                                                                                                                                                                                                             |
| Charts with large histories.                                                                                                                                        | Aggregate in SQL (by week or month) and downsample to at most about 200 points per series.                                                                                                                                                                                                                                                                                                 |
| Native library version mismatches (Skia, Reanimated).                                                                                                               | Install only through `npx expo install` for SDK 58. Check with `expo-doctor` in each phase.                                                                                                                                                                                                                                                                                                |
| Google and Apple sign-in need developer accounts and OAuth setup.                                                                                                   | Treated as optional. Email auth ships in Phase 5; the social providers follow if you supply credentials.                                                                                                                                                                                                                                                                                   |

---

## 10. Configuration you will need (not yet)

- **Phase 2–4:** none. You run the app with `npx expo start` in **Expo Go** on your phone.
- **Phase 5:** a Supabase project (free tier is fine), its URL and anon key in `.env`, the SQL migrations applied, the `delete-account` Edge Function deployed, and a redirect URL for password resets. I will give exact steps at that point.
- **Release (later):** an Expo/EAS account for development and store builds, and Apple and Google developer accounts.
