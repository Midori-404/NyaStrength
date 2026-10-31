# NyaStrength – Development Log

## Current phase

**Phase 3 (core workout features) is complete.** It is waiting for your approval before Phase 4 (analytics) starts.

| Phase                    | Status                         |
| ------------------------ | ------------------------------ |
| 1 Planning               | ✅ Approved                    |
| 2 Setup and foundation   | ✅ Complete                    |
| 3 Core workout features  | ✅ Complete, awaiting approval |
| 4 Analytics              | ⏳ Not started                 |
| 5 Accounts, sync, export | ⏳ Not started                 |
| 6 Polish and testing     | ⏳ Not started                 |

---

## Setup instructions

Requirements: Node 20+ (developed on Node 22) and npm. You also need the **Expo Go** app on your phone (SDK 58), or an iOS simulator or Android emulator.

```bash
git clone https://github.com/Midori-404/NyaStrength.git
cd NyaStrength
npm install
npm start            # scan the QR code with Expo Go (Android) or the Camera app (iOS)
```

If your phone can't reach your computer on the same Wi-Fi, use `npx expo start --tunnel`.

| Command                                                               | Purpose                                                                                    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run verify`                                                      | Typecheck, lint (0 warnings allowed), format check, and the full test suite                |
| `npm test`                                                            | Jest: `logic` (Node with real SQLite) and `ui` (React Native components over real SQLite)  |
| `npm run db:generate`                                                 | Regenerate the SQL migration after editing `src/db/schema/*`                               |
| `npm run seed:exercises -- <path/to/free-exercise-db/exercises.json>` | Rebuild the built-in exercise seed                                                         |
| `npm run smoke:web`                                                   | Web export plus a Playwright smoke test of a full workout (needs Playwright with Chromium) |
| `node scripts/generate-rest-sound.mjs`                                | Regenerate the rest-complete chime (`assets/sounds/rest-complete.wav`)                     |

No accounts, API keys or `.env` are needed until Phase 5 (Supabase).

### Device checklist (Phase 3)

I can't run these in the cloud environment. Please try them on your phone.

1. **Library:** Workout tab → the library icon. Search "bench", filter Chest + Barbell, and star an exercise. Open an exercise: its image loads (needs internet the first time) and the instructions show.
2. **Custom exercise:** in the library, tap **+**, create one, then edit it and remove it.
3. **Routine:**
   - Workout tab → **New** → **New program** (e.g. PPL).
   - Then **New** → **New routine**: name it, **Add exercises** (pick 3), set reps, weight and rest, and use an exercise's menu → **Superset with next exercise**. Save.
   - Leaving with unsaved changes asks for confirmation.
4. **Workout:**
   - **Start workout** on the routine. Tap a weight cell, type with the keypad, tap **Next** for reps, then **Done**.
   - Tap ✓. The set row turns lime, you feel a vibration, and the rest timer starts.
   - Inside a superset, completing the first exercise moves "up next" to the second **without** starting rest.
5. **Undo:** tap a lime ✓ again to un-complete it.
6. **Background rest:**
   - Start a 30 s rest and lock the phone. A **"Rest is over"** notification arrives (allow notifications when asked).
   - With the app open, a chime plays instead.
7. **Crash safety:** log a set, then force-quit the app. On reopening, the **Resume** bar is above the tabs, and the set and the running rest timer are still there.
8. **Pause / Finish:** pause the workout, then log a set (it resumes automatically). Tap **Finish**, and the summary shows the duration, volume, sets and reps.
9. **Plate calculator:**
   - Enter 100 kg: the result is **25 + 15** per side.
   - In **Edit**, set 25 kg to 0 pairs: the result becomes **20 + 20**.
   - Enter 100.3: the nearest loadable weights are offered.
10. **Second workout:** the same exercise shows **Previous** values (e.g. `100×5`). Tapping ✓ on an empty set logs exactly those values.

---

## Completed features

### Phase 3: core workout features

- **Exercise library:**
  - Search on every word (case-insensitive), with muscle filters that match the primary or a secondary muscle (primary matches listed first), equipment filters and a favourites filter. The list is virtualised (FlashList).
  - **Favourites** use deterministic ids, so favouriting is idempotent and safe to sync.
  - **Custom exercises:** create, edit and remove, with validation and a case-insensitive unique name. A custom exercise used in a routine or workout is **archived** rather than deleted, so history stays intact, and can be restored.
  - **Detail screen:** illustration downloaded on demand and **cached on disk** (works offline after the first view), muscles, equipment, movement pattern, numbered instructions, and the exercise's workout history.
- **Programs and routine builder:**
  - **Programs:** the five split types (PPL, Upper/Lower, Full Body, Bro Split, Custom); rename, change type, delete (the routines are kept).
  - **Routines:**
    - Contents: name, day label and notes; exercises with per-set targets (reps min–max, weight, RIR) and set types (warm-up, working, drop, failure); rest per exercise; cues.
    - Editing: reorder exercises; **supersets, tri-sets and giant sets**, labelled A1/A2; add and remove sets.
    - Management: duplicate, move between programs, delete.
  - Saving is **one atomic transaction**. The builder confirms before discarding unsaved changes, and superset groups are kept valid after every reorder or removal.
- **Live workout logging:**
  - **Set table:** Set · Previous · kg/lb · Reps · RIR (· RPE optional). The load column adapts to bodyweight, weighted, assisted and timed exercises.
  - **Custom keypad:**
    - Typing: digits, decimals, ± step (2.5 kg / 5 lb, 2 kg for dumbbells), **Next** field, **Done**.
    - A shortcut opens the plate calculator from a barbell weight.
    - The first keypress replaces the old value.
  - **Saving:** every keystroke is saved to SQLite after 400 ms. Focus changes are synchronous, so fast typing can never land in the wrong field (see the bug fixes below).
  - **One-tap completion:** an empty set is filled from the **previous workout's** values or the routine targets. Tapping ✓ again **undoes** it.
  - **Missing values:** completing a set without one shows "Enter the reps first" and opens the keypad on that field.
  - **"Up next":** a highlighted marker moves through sets, and through supersets round by round.
  - **Exercise menu:** add a note, set rest time, move up/down, superset with next or remove from superset, **skip/unskip**, remove (with confirmation if sets are logged).
  - **Set menu:** change the set type, delete the set.
  - **Notes:** categorised (performance, fatigue, technique, injury, general), for an exercise or the whole workout; edit and delete.
  - **Header:** rename, elapsed time (pauses excluded), pause/resume (logging a set while paused resumes the workout), live volume, sets and reps.
  - **Finish:**
    - Confirms first, discards unfinished sets, and keeps skipped exercises as a record.
    - Computes the totals and opens the **summary**.
    - Refuses to save an empty workout and offers **Cancel** instead.
  - **Cancel** deletes the workout after confirmation.
  - **Single active workout:** a second Start offers to resume the current workout instead of creating a duplicate.
  - **Resume bar** above the tabs, with elapsed time and rest countdown.
  - **Keep screen awake** during workouts (a setting).
- **Rest timer:**
  - **Start:** automatically after a set, or after the **last exercise of a superset round**. Manual presets of 30 s / 1 min / 1:30 / 2 min / 3 min.
  - **Controls:** +15 s, +30 s, pause/resume, skip, and a progress bar.
  - **Survives backgrounding, kills and reboots:** it is stored as an absolute end time and persisted in SQLite.
  - **Background alert:** a **local notification** is scheduled for the end time and cancelled or rescheduled on every change. Permission is requested on first use, not at launch.
  - **Foreground alert:** a **chime** (plays in silent mode and ducks music) plus **haptics**; the duplicate banner is suppressed.
- **Plate calculator:**
  - **Solver:** an exact bounded-knapsack solver. It uses the fewest plates, prefers heavier plates, respects how many pairs you own, and offers the nearest loadable weights below and above when a target is impossible.
  - **Inputs:** kg and lb; bar presets (20/15/10/7 kg, 45/35/25/15 lb) or a custom bar; optional 2.5 kg / 5 lb collars.
  - **Display:** a drawn barbell with competition plate colours.
  - **Inventory:** editable (pairs per plate, add or remove sizes) and saved to your profile.
- **Home:** resume or start a workout; "Up next" routines (least recently done first); the last 3 workouts, opening their summaries; shortcuts to tools.
- **Profile → Training:** default rest time; auto-start rest; rest sound; vibration; keep screen on; show RIR and RPE columns. **Profile → Equipment** opens the plate inventory.
- **UI components added:** Sheet, cross-platform dialogs (action sheet, confirm, prompt), toasts, TextField, NumberInput, Stepper, SwitchRow, Tag, and a back-button header on `Screen`.

### Phase 2: foundation (summary)

- **Project:** Expo SDK 58 with strict TypeScript, Expo Router, ESLint, Prettier and Jest.
- **Database:**
  - **Schema:** all 18 tables, with foreign keys, CHECK constraints and sync columns, plus a migration that runs atomically.
  - **Access:** the async drizzle driver behind a serialising `DatabaseGate`.
  - **Seed:** 684 built-in exercises from the public domain.
- **Units:** exact kg/lb maths.
- **Data layer:** repositories, a change bus and query invalidation.
- **App:** the design system and the boot gate.

## Tests

`npm run verify`: **25 suites, 218 tests, all passing.** Typecheck, lint and formatting are clean.

| Area                       | File                                                                                            | What it covers                                                                                                                                                                                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plate calculation          | `src/core/plates/plates.test.ts`                                                                | Spec example (100 kg = 25 + 15 per side); heavier-first; fractional plates; **beats greedy** with limited plates; pair limits; nearest weights; collars; pounds; property check over every 0.5 kg from 20 to 300 kg; speed                                                                |
| Training volume            | `src/core/volume/volume.test.ts`                                                                | Σ (weight × reps) per set (not average weight × total reps); warm-ups and incomplete sets excluded; drop and failure sets; bodyweight, weighted and assisted loads; duration; missing values                                                                                              |
| Rest timer behaviour       | `src/core/timer/restTimer.test.ts`, `src/features/workout/restTimerStore.test.ts`               | Absolute end time; time passes while suspended; add, pause, resume, skip; clamping; restore after restart; one notification scheduled, rescheduled and cancelled; single foreground alert; no double alert after backgrounding; ordered rapid taps; works without notification permission |
| Session rules              | `src/core/session/session.test.ts`                                                              | Paused time excluded; superset / tri-set / giant-set flow (no rest within a round, rest after it); skipped exercises; suggestion fallback order; superset group normalisation                                                                                                             |
| Workout creation           | `tests/data/sessions.test.ts`                                                                   | Empty or from a routine (targets, rest and supersets copied); time-of-day name; **double-tap start creates one workout**; set count mirrors the last session                                                                                                                              |
| Set completion and editing | `tests/data/sessions.test.ts`                                                                   | Values and timestamps; **idempotent completion** (concurrent double tap); required values per exercise type; editing completed sets with validation; undo; add and remove with contiguous positions; previous performance only from finished workouts                                     |
| Lifecycle and history      | `tests/data/sessions.test.ts`                                                                   | Pause, resume, auto-resume; finish totals (warm-ups excluded, bodyweight handled), unfinished sets discarded, skipped exercises kept; empty finish refused; cancel; recent workouts; exercise history                                                                                     |
| Offline persistence        | `tests/data/sessions.test.ts`                                                                   | In-progress workout recovered **identically** by brand-new repositories (simulated restart); every write durable immediately                                                                                                                                                              |
| Exercise library           | `tests/data/exercises.test.ts`                                                                  | Multi-word search; muscle and equipment filters; idempotent favourites; custom create, edit and validation; built-ins protected; delete vs archive vs restore                                                                                                                             |
| Routines and programs      | `tests/data/routines.test.ts`, `src/features/routines/draftStore.test.ts`                       | Full save; edit and reorder without orphans; superset normalisation; validation; duplicate, move, delete; last performed; builder draft operations                                                                                                                                        |
| Keypad and formatting      | `src/features/workout/keypad.test.ts`, `format.test.ts`                                         | Replace-on-first-key, decimals, limits, ± stepping, lb→kg on commit, field order; set and previous-value labels                                                                                                                                                                           |
| **UI, full stack**         | `src/features/workout/ActiveWorkout.test.tsx`                                                   | Real screen over real SQLite: keypad entry saved; one-tap completion starts rest and schedules the notification; undo; missing-value guidance; previous-workout pre-fill; finish → summary with correct totals                                                                            |
| UI regression              | `src/features/workout/keypadRace.test.tsx`                                                      | A digit typed immediately after "Next" goes to the new field                                                                                                                                                                                                                              |
| UI: plates and builder     | `src/features/plates/PlateCalculator.test.tsx`, `src/features/routines/RoutineBuilder.test.tsx` | Results, nearest weights, inventory and bar saved to the profile; building and saving a routine with a superset; validation errors                                                                                                                                                        |
| Phase 2 suites             | `tests/db`, `tests/data/{foundation,gate,boot}`, `src/lib`, `src/ui`                            | Schema, seeding, gate concurrency, repositories, boot, units, ids, errors, components (all still passing)                                                                                                                                                                                 |

Further verification:

- **Native bundles:** `expo export` for iOS and Android compiles (Hermes bytecode, 6.7 MB each).
- **Web smoke test** (`scripts/web-smoke/run.cjs`, real Chromium), **3 out of 3 runs passed**:
  1. The app boots, all tabs render, and the seeded database is read.
  2. The unit preference persists across reloads.
  3. **A full workout:** start, add an exercise from the picker, type 100 × 5 on the keypad, complete the set, and the rest timer starts.
  4. **After a reload** the workout, the completed set and the running rest timer are all still there.
  5. Finish → the summary shows 500 kg volume.
  6. The plate calculator gives 25 + 15 per side for 100 kg.
  7. No console errors.
- **Visual check:** screenshots of the workout, summary, plate calculator, library, builder, Workout tab and resume bar.

### Bugs found and fixed during Phase 3 testing

1. **`formatNumber(500, 0)` returned "5".** Zero-trimming also stripped the zeros of whole numbers. This affected volume figures, and the Phase 2 "maximum weight" message, which would have read "Maximum is 2 kg". The smoke test caught it; it is fixed, with regression tests.
2. **Keypad race.** Tapping **Next** and then a digit before the previous value had saved sent the digit to the old field, and it was lost. Focus changes are now synchronous and saves happen afterwards. A regression test covers it.
3. **Subqueries matched the wrong `id`.** In single-table queries, drizzle leaves outer columns unqualified, so the favourite flag was always false and the exercise count of recent workouts was 0. Subqueries now use qualified columns.
4. **`ORDER BY 0`** was rejected by SQLite when no muscle filter was set.
5. **Web layout:** the plate-calculator input overflowed its card; tab labels were clipped (fixed in Phase 2); set-table header alignment; "1 sets" grammar.

---

## Known issues and limitations

1. **Not yet run on a real phone.** The checklist above (notifications, chime, haptics, keep-awake, gestures) needs your device. Everything else is covered by automated tests and the browser run.
2. **Expo Go and notifications.** Local notifications work in Expo Go. A custom notification sound would need a development build, so the background alert uses the system sound; the in-app chime is custom.
3. **Web is a development preview.** It needs COOP/COEP headers for expo-sqlite and works in one tab at a time. Notifications and haptics are disabled on web.
4. **Placeholder branding.** The app icon and splash image are still Expo's placeholders.
5. **Exercise images** need internet the first time each is viewed; after that they work offline from the cache. Exercises created by hand have no images.
6. **Routine drafts live in memory until saved.** Leaving asks for confirmation, but force-quitting the app loses an unsaved routine. Logged workouts are always saved immediately.
7. **Reordering** uses move up/down actions, not drag and drop. Drag-to-reorder is planned for Phase 6.
8. **Phase 4 features are not there yet:** history editing, calendar, personal records, charts and progression suggestions. The History and Progress tabs say so.

## Remaining tasks

- **Phase 4:**
  - History list and calendar, search and filters, **editing past workouts** (which recalculates totals).
  - **PR engine** and badges.
  - Exercise statistics and estimated 1RM.
  - Progress charts with date ranges.
  - Progressive-overload suggestions.
  - Body metrics and their charts.
- **Phase 5:**
  - Supabase: migrations, row-level security and sync RPCs.
  - Authentication flows.
  - Sync engine and status.
  - CSV and JSON export, and JSON restore.
  - Workout reminders.
- **Phase 6:** performance with large histories, drag-to-reorder, accessibility pass, branding assets, and the full device checklist.

---

## Architectural decisions

| Date       | Decision                                                                                                             | Why                                                                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-31 | D1–D9 from `docs/PLAN.md` approved; Expo SDK 58, routes in `src/app`                                                 | Approved by the user                                                                                                                                                    |
| 2026-10-31 | **Async repositories** (drizzle `sqlite-proxy` over expo-sqlite's async API) behind a serialising **`DatabaseGate`** | Queries run off the UI thread on device; the web worker's sync API timed out; tests run the same driver. The gate keeps transactions isolated on the single connection. |
| 2026-10-31 | `user_id` server-only; one exercises table for built-in and custom; epoch-ms timestamps; REAL kg weights             | Simpler schema, single foreign keys, lossless kg/lb                                                                                                                     |
| 2026-10-31 | 684-exercise public-domain seed                                                                                      | Better coverage at no licensing cost                                                                                                                                    |
| 2026-10-31 | Accessibility via `role` / `aria-*`                                                                                  | Works on iOS, Android and web (react-native-web 0.21)                                                                                                                   |
| 2026-10-31 | **Live workout writes every change straight to SQLite**; the UI updates optimistically via TanStack Query            | Instant feedback without ever holding workout data only in memory. Crash safety is tested.                                                                              |
| 2026-10-31 | **Empty sets show previous/target values; ✓ fills them in**                                                          | Logging a set the same as last time is one tap. Requested in the spec as "copy previous" and "minimal interactions".                                                    |
| 2026-10-31 | **Finishing discards unfinished sets, keeps skipped exercises, refuses empty workouts**                              | History contains only what was actually done; skipped exercises remain visible as a record                                                                              |
| 2026-10-31 | **Volume, sets and reps exclude warm-ups**; bodyweight volume uses the body-weight snapshot when known               | Standard working-volume definition (documented in `src/core/volume/volume.ts`)                                                                                          |
| 2026-10-31 | **Rest timer = absolute end time + persisted state + scheduled notification**                                        | The only approach that survives iOS/Android suspending JavaScript, app kills and reboots                                                                                |
| 2026-10-31 | **Supersets:** contiguous exercises sharing a group id; rest only after the round                                    | Matches how supersets are trained; groups self-heal after reorder or removal                                                                                            |
| 2026-10-31 | **Routine builder edits an in-memory draft and saves atomically**                                                    | Routines are plans, not logged data. Atomic save avoids half-edited routines; unsaved changes are guarded.                                                              |
| 2026-10-31 | **Cross-platform dialogs and sheets built on RN `Modal`**; removed `@gorhom/bottom-sheet`                            | `Alert` is limited on Android (3 buttons) and a no-op on web; one fewer native dependency                                                                               |
| 2026-10-31 | **Plate solver = bounded knapsack (suffix DP) in integer units**                                                     | Correct with limited inventories, where greedy fails; exact with fractional and pound plates; fast enough to run on every keystroke                                     |
