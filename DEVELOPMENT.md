# NyaStrength – Development Log

## Current phase

**Phase 4 (analytics) is complete, plus your first round of feedback** (week overview, customizable Progress, Custom exercise category). It is waiting for your approval before Phase 5 (accounts, sync, export) starts.

| Phase                    | Status                         |
| ------------------------ | ------------------------------ |
| 1 Planning               | ✅ Approved                    |
| 2 Setup and foundation   | ✅ Complete                    |
| 3 Core workout features  | ✅ Complete                    |
| 4 Analytics              | ✅ Complete, awaiting approval |
| 5 Accounts, sync, export | ⏳ Not started                 |
| 6 Polish and testing     | ⏳ Not started                 |

---

## Setup instructions

Requirements: Node 20+ (developed on Node 22) and npm. You also need the **Expo Go** app on your phone (SDK 58), or an iOS simulator or Android emulator.

```bash
git clone https://github.com/Midori-404/NyaStrength.git
cd NyaStrength
npm ci               # installs exactly the locked versions (use this, not npm install)
npm start            # scan the QR code with Expo Go (Android) or the Camera app (iOS)
```

If your phone can't reach your computer on the same Wi-Fi, use `npx expo start --tunnel`.

**Updating an existing copy:** `git restore package-lock.json`, then `git pull`, then `npm ci`.

| Command                                                               | Purpose                                                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run verify`                                                      | Typecheck, lint (0 warnings allowed), format check, and the full test suite                      |
| `npm test`                                                            | Jest: `logic` (Node with real SQLite) and `ui` (React Native components over real SQLite)        |
| `npm run db:generate`                                                 | Regenerate the SQL migration after editing `src/db/schema/*`                                     |
| `npm run seed:exercises -- <path/to/free-exercise-db/exercises.json>` | Rebuild the built-in exercise seed                                                               |
| `npm run smoke:web`                                                   | Web export plus a Playwright smoke test of a full workout, History and Progress (needs Chromium) |
| `node scripts/generate-rest-sound.mjs`                                | Regenerate the rest-complete chime (`assets/sounds/rest-complete.wav`)                           |

No accounts, API keys or `.env` are needed until Phase 5 (Supabase).

### Device checklist (Phase 4)

Please try these on your phone. The Phase 3 checklist (keypad, rest timer, notifications, crash safety) still applies; it is in this file's git history.

1. **Records:** log Barbell Bench Press at, say, 60 kg × 8 and finish. Next workout, do 62.5 kg × 8. Completing that set shows **"🏆 New heaviest set"** straight away, and the summary says **"N new personal records"** with the previous value.
2. **Suggestions:** in that second workout the bench card shows a **NEXT** line (e.g. "60 kg × 9 or 62.5 kg × 8"). Tap it: you see why, and can fill your empty sets with one option. Turn it off in **Profile → Progression suggestions**.
3. **History:** the History tab lists your workouts (trophy count for PRs). Search "bench", filter by an exercise, and switch to **Calendar**: workout days are shaded and tapping a day lists them.
4. **Editing:** open a past workout → **Edit**. Change a weight, add or delete a set, then **Done**. Totals and records update. The **⋯** menu renames it, changes its date and time, adds a note, or deletes it.
5. **Progress:** change the date range (7D … All, Custom with two taps on the calendar). Touch a chart to see the value at that point; the list icon shows the same data as a table. Pick an exercise to see heaviest set and estimated-1RM trends.
6. **Exercise page:** open an exercise you have done: best weight, best reps, estimated 1RM, totals, charts and its record history.
7. **Body:** Profile → **Body measurements** → Body Weight → **Log body weight**. After two entries a trend chart appears. Bodyweight exercises (pull-ups) then count volume from your body weight.
8. **Badges:** Profile → **Records & badges**. "First workout" is earned; locked badges show what they need.
9. **Home:** shows this week's training days, your week streak and recent records.
10. **Week overview (feedback):** tap the **This week** card on Home. You see the week's totals (workouts, volume, sets, reps, time, records), a comparison with last week, working sets per muscle, and every day with its workouts. Tap a workout to open it; use the arrows to browse earlier weeks.
11. **Customize Progress (feedback):** on Progress tap the **sliders icon** (top right). Switch sections off, move them with the arrows, and close the sheet. Your choice is remembered after restarting the app; **Reset** brings everything back.
12. **Custom exercises (feedback):** in the exercise library or the "Add exercises" picker, tap the **Custom** chip to see only your own exercises. It combines with search, muscle and equipment filters.

---

## Completed features

### Feedback round after Phase 4

- **Week overview** (`src/app/week.tsx`, model in `src/core/analytics/week.ts`): opened from the Home "This week" card. Shows the week's dates (prev/next arrows, never into the future), totals with active days, a comparison with the previous week, **working sets per muscle** (completed non-warm-up sets by primary muscle, `analytics.muscleSets`), and all seven days with their workouts ("Rest day" for past empty days). Weeks follow the week-start setting and are DST-safe.
- **Customizable Progress tab** (`src/core/analytics/progressLayout.ts`, `CustomizeProgressSheet`): choose which of the 8 sections are shown (summary, volume per week, workouts per week, volume/reps/duration per workout, exercise progress, recent records) and their order. Stored device-locally in `app_kv` (`ui.progressLayout`), validated and normalised on read, so new sections in later versions appear automatically and bad values fall back to the default. If everything is hidden, the screen offers a way back.
- **Custom exercise category:** a **Custom** chip in the exercise library and picker (`customOnly` filter → `is_builtin = 0`), combinable with every other filter, with its own empty state.

### Phase 4: analytics

- **Personal records engine** (`src/core/records/records.ts`), with rules defined so not every heavier set counts:
  - Only completed, non-warm-up sets with at least 1 rep count. The **first time** an exercise is done is the baseline: no PRs.
  - Each workout is compared with **all earlier workouts**; within a workout only the best set per record type counts.
  - **Heaviest weight**: strictly heavier than ever. **Estimated 1RM**: strictly higher (sets ≤ 12 reps). **Most reps at weight**: more reps than ever at that weight or heavier (not awarded for the set that already earned "heaviest"). **Best workout volume** for the exercise.
  - Bodyweight and assisted exercises get rep records only; timed exercises none. Float noise never creates a PR.
- **Records are derived data, always in step with history.** They are recomputed when a workout is finished, edited or deleted, and when the e1RM formula or week start changes. Ids are deterministic, so recomputing never duplicates rows (and sync in Phase 5 stays clean).
- **Notifications of records:** a live toast when a set beats the all-time heaviest set or best e1RM; the summary lists every PR with its previous value and date.
- **Badges (15):** first workout; 10/50/100/250 workouts; 4/12/26-week streaks; first/25/100 records; 10,000 kg in one workout; 100 kg bench, 140 kg squat, 180 kg deadlift. Each is earned on the date its condition first held, and is re-evaluated if history changes.
- **Estimated 1RM:** Epley `w × (1 + r ÷ 30)` by default or Brzycki `w × 36 ÷ (37 − r)` (Profile setting); a single rep is the 1RM; only sets of ≤ 12 reps; always labelled as an estimate.
- **Progressive-overload suggestions** (`src/core/overload/overload.ts`), from recorded sets only:
  - Top of the rep range on every top set (and at or above the RIR target, when RIR was logged) → add one weight step.
  - Inside the range → one more rep, or one step more at the bottom of the range (your example: 80 × 9 → "80 × 10 or 82.5 × 8").
  - Top reached but below the RIR target → repeat. Below the range once → repeat; twice in a row → deload about 10 %.
  - Bodyweight exercises get rep targets; timed none. Can be turned off.
- **History:** list newest first with infinite scrolling; search by workout or exercise name (every word); filter by exercise and date range; trophy count per workout; **calendar** month view shaded by volume, with month totals and the selected day's workouts.
- **Editing past workouts:** change weight, reps and RIR inline; add and delete sets; add and remove exercises; rename; change date and time; add notes; delete the workout. Every edit recalculates totals, records and badges in the same transaction.
- **Progress dashboard:** date range presets (7D/30D/90D/6M/1Y/All) and a custom range picked on a calendar; workouts, volume, training time, average duration; charts for **volume per week** and **workouts per week** (switching to months beyond about a year), **volume, reps and duration per workout**; exercise progression (heaviest set, estimated 1RM, volume); recent records.
- **Exercise statistics:** best weight, best reps, estimated 1RM, total volume, times performed, last done, next-time suggestion, progression charts with their own range, and record history.
- **Body measurements:** body weight, body fat, waist, chest, arm, thigh, plus custom measurements; log, edit (value and date), delete; plausibility bounds; trend chart; kg/lb and cm/in follow the unit setting. A new body weight feeds bodyweight-exercise volume.
- **Home:** this week's training days, week streak, workouts this month, recent records.
- **Profile:** progression suggestions on/off, e1RM formula, week start day; links to body measurements and records.
- **Charts** (`src/ui/charts`): single-series line and column charts drawn with `react-native-svg`, following the dataviz specs: 2 px line with a 10 % area wash and a ringed end dot, columns ≤ 24 px with 4 px rounded tops and 2 px gaps, hairline grid, clean ticks (whole numbers for counts), a crosshair and tooltip that snap to the nearest point, a selective label on the highest column, a **table view** of every chart, and a screen-reader summary. Long series are downsampled (LTTB) to 200 points.

### Phases 2–3 (summary)

- **Foundation:** Expo SDK 58, strict TypeScript, all 18 tables with constraints, async SQLite behind a serialising gate, 684 public-domain exercises, exact kg/lb maths, repositories with change events, design system.
- **Workouts:** exercise library and custom exercises; programs and routines with supersets; live logging with the custom keypad, one-tap completion, undo, notes, RIR/RPE; rest timer with background notifications; plate calculator; summary; crash recovery.

## Tests

`npm run verify`: **43 suites, 340 tests, all passing.** Typecheck, lint and formatting are clean.

| Area                            | File                                                                                                       | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimated 1RM                   | `src/core/e1rm/e1rm.test.ts`                                                                               | Epley and Brzycki values; 1 rep = 1RM; no estimate above 12 reps, for 0 reps, zero weight or fractional reps                                                                                                                                                                                                                                                                                                                                        |
| **PR detection**                | `src/core/records/records.test.ts`                                                                         | Baseline; heavier weight with previous value and date; **equal weight is not a PR; only one weight PR per workout**; warm-ups/incomplete/0-rep sets ignored; e1RM from more reps; >12 reps ignored; reps at weight (and when it must NOT be awarded); volume; all-history comparison; order independence; float noise; bodyweight, weighted, timed                                                                                                  |
| Badges                          | `src/core/records/badges.test.ts`                                                                          | Count badges on the right session; weekly streaks with resets; record and volume badges; strength clubs                                                                                                                                                                                                                                                                                                                                             |
| Analytics helpers               | `src/core/analytics/analytics.test.ts`                                                                     | Date ranges; weekly and monthly buckets with empty periods; nice and integer ticks; compact labels; downsampling keeps endpoints and spikes; calendar grid; week streak                                                                                                                                                                                                                                                                             |
| Overload suggestions            | `src/core/overload/overload.test.ts`                                                                       | **Spec example 80×9 → 80×10 or 82.5×8**; increase at top of range; weakest set governs; warm-ups ignored; RIR target; repeat vs deload; pounds; bodyweight; no history → no suggestion                                                                                                                                                                                                                                                              |
| **History retrieval & editing** | `tests/data/history.test.ts`                                                                               | PRs stored on finish and shown in the summary; no duplicates after rebuilds; **editing a weight removes or restores a PR and fixes totals**; deleting a workout re-bases later records; formula change rebuilds e1RM; list order, names, record counts, paging; search, exercise and date filters; editing rules and validation; analytics points and stats; live-workout context (last two workouts, bests, no "future" comparisons); body metrics |
| Large history performance       | `tests/data/largeHistory.test.ts`                                                                          | ~470 workouts / 7,500 sets over 3 years: rebuild all records ≈ 250 ms; timeline, exercise series, stats, history page and search, starting a workout each < 25 ms (Node; budgets are generous for phones)                                                                                                                                                                                                                                           |
| Charts, formatting              | `src/ui/charts/geometry.test.ts`, `src/features/records/format.test.ts`, `src/features/body/units.test.ts` | Plot box, scales, zero-based vs tight axes, paths, column shape and width cap, hit-testing, tooltip clamping; record text per type and unit; body measurement units                                                                                                                                                                                                                                                                                 |
| **UI, full stack**              | `src/features/history/History.test.tsx`                                                                    | History list with PR markers, search, navigation; calendar totals; **editing a past weight in the UI recalculates totals and removes the PR**; deleting a workout; Progress totals, charts and records; Home week streak                                                                                                                                                                                                                            |
| UI: live records                | `src/features/workout/LiveRecords.test.tsx`                                                                | Suggestion shows "80 kg × 10 or 82.5 kg × 8", fills empty sets; new heaviest set toast                                                                                                                                                                                                                                                                                                                                                              |
| Feedback: week overview         | `src/core/analytics/week.test.ts`, `src/features/home/WeekOverview.test.tsx`                               | Week bounds for Mon/Sun/Sat starts; week shifting; route param parsing (invalid and future → this week); day grouping at midnight edges; totals and active days; change labels. UI: Home card opens the right week; totals, last-week comparison (+216 %), sets per muscle, days with workouts, today and future days; browsing back and forward with the forward arrow disabled on the current week                                                |
| Feedback: Progress layout       | `src/core/analytics/progressLayout.test.ts`, `src/features/progress/CustomizeProgress.test.tsx`            | Defaults; invalid stored values; unknown/duplicate ids dropped and new sections appended; toggle and move at both ends. UI: hiding and reordering sections, saved to the database, restored on the next visit, Reset, and the "everything hidden" state                                                                                                                                                                                             |
| Feedback: Custom exercises      | `tests/data/exercises.test.ts`, `src/features/exercises/ExerciseBrowser.test.tsx`                          | `customOnly` alone and with muscle and search filters; UI chip selection, combination with a muscle chip, empty state                                                                                                                                                                                                                                                                                                                               |
| Earlier phases                  | (all other suites)                                                                                         | Units, schema, gate, repositories, plates, volume, rest timer, sessions, keypad, live workout UI, routines — all still passing                                                                                                                                                                                                                                                                                                                      |

Further verification:

- **Native bundles** compile for iOS and Android (Hermes, 7.1 MB each).
- **Web smoke test** (real Chromium) passed 3 out of 3 runs: Phase 2–3 flow, then History list and detail, calendar, Progress totals and charts, the "First workout" badge, and logging body weight; no console errors.
- **Screens checked visually:** Progress, History calendar, Records & badges, history detail, week overview, Home.
- **Feedback round:** the web smoke test also hides a Progress chart, reloads (still hidden), resets it, opens the week overview from Home and browses back a week, and selects the Custom exercise category. Passed with no console errors.

### Fixed during the feedback round

- **Test helper leak:** the UI test services did not pass `gcTime: Infinity`, so a finished mutation's 5-minute clean-up timer kept Jest from exiting. Only tests (not the app) were affected.

### Bugs found and fixed during Phase 4

1. **Optimistic update flicker.** A refresh started by an earlier save could land after a set was ticked and briefly show it as not done. In-flight refreshes are now cancelled before an optimistic update (standard TanStack Query pattern). Found by the smoke test.
2. **Fractional ticks on count charts** ("0.5 workouts"). Count axes now use whole numbers.
3. Several wrong test expectations were corrected where the engine was right (each is documented in the test).

---

## Known issues and limitations

1. **Not yet run on a real phone.** Charts are touch-driven; please check that scrubbing a chart and scrolling the page don't fight each other.
2. **Live PR toasts** cover heaviest set and estimated 1RM. Rep and volume records are detected when the workout is finished (they appear in the summary).
3. **Date and time entry for past workouts and measurements** uses a typed `YYYY-MM-DD HH:mm` prompt, not a native date picker. A picker can come in Phase 6.
4. **Badges** use metric thresholds (100/140/180 kg); pounds users see the equivalent in the description.
5. **Web** is still a development preview (COOP/COEP headers, one tab).
6. Carried over: placeholder app icon; routine drafts held in memory until saved; up/down reorder instead of drag-and-drop.

## Remaining tasks

- **Phase 5:**
  - Supabase: SQL migrations, row-level security and sync RPCs (the schema is ready).
  - Authentication: sign up, sign in, sign out, password reset, account deletion.
  - Sync engine and status indicator; conflict handling.
  - CSV and JSON export; JSON restore.
  - Workout reminders.
- **Phase 6:** performance on real devices, drag-to-reorder, native date pickers, accessibility pass, branding assets, full device checklist.

---

## Architectural decisions

| Date       | Decision                                                                                                        | Why                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-10-31 | D1–D9 approved; Expo SDK 58; routes in `src/app`                                                                | Approved by the user                                                                                                                                         |
| 2026-10-31 | Async repositories behind a serialising `DatabaseGate`                                                          | Queries off the UI thread; atomic transactions on one connection; same driver in tests                                                                       |
| 2026-10-31 | Live workout writes straight to SQLite with optimistic UI; in-flight refetches cancelled before each patch      | Instant feedback, never data held only in memory, no flicker                                                                                                 |
| 2026-10-31 | Rest timer = absolute end time + persisted state + scheduled notification                                       | Survives backgrounding, kills and reboots                                                                                                                    |
| 2026-10-31 | **Personal records and badges are derived data, recomputed from history in the same transaction as any change** | History, totals and records can never disagree, edits and deletions are handled for free, and deterministic ids keep recomputation idempotent                |
| 2026-10-31 | **PR rules: baseline, strictly better, best set per type per workout, all-history comparison**                  | Avoids calling every heavier set a PR (spec requirement)                                                                                                     |
| 2026-10-31 | **Old workouts compare only with workouts before them** ("previous", bests, suggestions)                        | Viewing or editing history never uses the future                                                                                                             |
| 2026-10-31 | **Charts: custom single-series SVG (`react-native-svg`) instead of victory-native + Skia**                      | Every chart is one series; lighter, works on web without a WebAssembly bootstrap, geometry unit-tested, follows the dataviz specs. Changes plan decision D5. |
| 2026-10-31 | Weekly charts switch to monthly beyond ~60 weeks; series downsampled to 200 points                              | Readable columns and fast rendering with long histories                                                                                                      |
| 2026-10-31 | Overload suggestions use the weakest set at the top working weight                                              | The set that limits progress decides; avoids suggesting increases after one good set                                                                         |
| 2026-10-31 | Progress section choice stored device-locally in `app_kv`, not on the synced profile                            | It is a display preference that can differ between a phone and a tablet; can move to the profile later if you prefer it to follow the account                |
| 2026-10-31 | Week overview browses weeks inside the screen; the route param only picks the first week                        | Back always returns to Home in one step                                                                                                                      |
| 2026-10-31 | Body measurements stored canonically (kg, cm, %), shown in the user's unit                                      | Lossless switching between kg/cm and lb/in                                                                                                                   |
