# NyaStrength – Development Log

## Current phase

**Phase 5 (accounts, sync, export, reminders) is complete.** It is waiting for your approval before Phase 6 (polish and testing) starts. To use accounts and sync you need to connect a Supabase project: see [Supabase setup](#supabase-setup-accounts-and-sync) below. Without it, the app works fully offline as before.

| Phase                    | Status                         |
| ------------------------ | ------------------------------ |
| 1 Planning               | ✅ Approved                    |
| 2 Setup and foundation   | ✅ Complete                    |
| 3 Core workout features  | ✅ Complete                    |
| 4 Analytics              | ✅ Complete                    |
| 5 Accounts, sync, export | ✅ Complete, awaiting approval |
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

`npm test` also runs the **sync tests against a real PostgreSQL server**. It starts a throwaway one automatically when PostgreSQL is installed (`pg_config` on the PATH or `/usr/lib/postgresql/<version>/bin`), or uses `TEST_DATABASE_URL` if you set it. Without PostgreSQL those suites are skipped with a notice; everything else still runs.

### Supabase setup (accounts and sync)

Accounts are optional; the app works fully without them. To turn on backup and sync:

1. **Create a project** at supabase.com (the free plan is enough).
2. **Create the database objects:** open the project's **SQL Editor**, paste the whole of `supabase/migrations/20261031000000_nyastrength_sync.sql`, and run it once. (With the Supabase CLI, `supabase link` then `supabase db push` does the same.)
3. **Allow the app's links:** in **Authentication → URL Configuration → Redirect URLs**, add `nyastrength://**` (installed builds) and `exp://**` (Expo Go). For the web build, add its address, for example `http://localhost:8081/**`.
4. **Email sign-in:** in **Authentication → Sign In / Providers → Email**, choose whether new accounts must confirm their email. Both work: with confirmation on, the app asks the user to open the link, which signs them in.
5. **Keys:** in **Project Settings → API**, copy the **Project URL** and the **anon / publishable key**. Copy `.env.example` to `.env` and fill them in:
   ```bash
   cp .env.example .env
   ```
   Use the **Project URL** exactly, `https://<project-ref>.supabase.co`, with nothing after `.co` (not the `/rest/v1/` API address and not the dashboard link). The app now trims such paths itself, but other tools won't.
   Then restart with a cleared cache so the new values are picked up: `npx expo start -c`. `.env` is git-ignored. The anon key is meant to be public: row-level security protects the data.
6. Open **Profile → Account & sync → Sign in or create account**.

Supabase occasionally renames dashboard menus; if a name above differs, the same setting is under Authentication or Project Settings.

### Device checklist (Phase 5)

Please try these on your phone. The Phase 3 and 4 checklists still apply; they are in this file's git history.

1. **Without an account:** everything works as before. Profile → **Account & sync** says sync is optional (or "not set up in this build" before step 5 above).
2. **Create an account** (Profile → Sign in or create account → Create account). If email confirmation is on, open the link from the email **on the phone**: the app opens and signs you in. Your existing workouts are uploaded. The Home screen shows a small **Synced** badge.
3. **Second device:** sign in with the same account on another phone (or the web build). Your workouts, routines, custom exercises, favourites, measurements and settings appear; records and badges are rebuilt there.
4. **Both ways:** log or edit a workout on one device. Within about 15 seconds (or with **Sync now**), it is uploaded; the other device picks it up when you open the app or tap Sync now.
5. **Offline:** turn on airplane mode, log a set. The badge says **Offline** with the number of waiting changes. Turn the network back on: it syncs by itself.
6. **Sign out:** choose **keep data** (it stays, still yours) or **remove data** (pending changes are uploaded first, then the device is cleared).
7. **Another account on the same phone:** signing in asks whether to erase this device and download that account, or add this device's workouts to it. Nothing is uploaded before you choose.
8. **Forgot password:** request the link, open it on the phone, choose a new password.
9. **Export:** Profile → **Export & backup**: workouts CSV and measurements CSV open in a spreadsheet; **Back up everything** saves a JSON file (share sheet → Files / Drive / email).
10. **Restore:** **Restore from backup**, pick the JSON file, confirm. The device's data is replaced by the backup.
11. **Reminders:** Profile → **Workout reminders** → Add reminder. Choose days, time and optionally a routine. Allow notifications when asked. The notification arrives at that time, with the app closed.
12. **Delete account:** type DELETE, then choose whether to keep the workouts on this phone. The account and its cloud data are gone; signing in again fails.

<details>
<summary>Phase 4 and feedback checklist (still valid)</summary>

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

</details>

---

## Completed features

### Phase 5: accounts, sync, export, reminders

- **Supabase schema** (`supabase/migrations/…_nyastrength_sync.sql`): the 13 synced tables keyed by `(user_id, id)`; composite, deferrable foreign keys, so a row can never point at another user's parent; the app's value checks repeated on the server; **row-level security** on every table; a revision trigger from one global sequence that takes a **per-user lock**, so each user's revisions follow commit order and a pull can never skip a row.
- **RPCs:** `sync_push` (batch upsert, **last write wins on `updated_at`**, ties go to the later arrival; a rejected stale copy bumps the winner's revision so the sender downloads it), `sync_pull` (paged, tombstones included, cursor), `delete_my_account` (deletes the user; all data cascades).
- **Sync engine** (`src/sync`): pushes dirty rows parent-first in batches; marks a row clean **only if it didn't change during the upload**; pulls every page and applies them in **one transaction** with deferred foreign keys (a parent may arrive after its child); a local edit newer than the server's wins; rebuilds workout totals, records and badges for what changed; table registry with ms ↔ ISO-8601 conversion. Built-in exercises/measurement types and derived data (records, badges) are never uploaded.
- **Data ownership:** the first account to sign in adopts the device's data. Another account's data is never uploaded without asking (erase and download, or add to this account). A never-edited profile can't overwrite an account's settings on a new device.
- **Accounts** (Supabase Auth, email + password, PKCE links): sign up (with or without email confirmation), sign in, sign out (keep or remove data; pending changes are uploaded first), forgot/reset password via a deep link, change password, delete account (keep or erase the device). Friendly error messages. The session is stored in the app's own SQLite key/value table; token refresh pauses in the background.
- **Sync scheduling:** at start, on return to the foreground, when the connection returns (`expo-network`), 15 s after local changes, every 5 minutes while open, and on **Sync now**. Overlapping requests coalesce; failures retry with exponential backoff (5 s doubling, max 5 min). Status: **Synced / Syncing / Changes waiting / Offline / Sync failed** with last-sync time, in a Home badge and on Profile.
- **Export:** workouts CSV (one row per completed set, in your unit), measurements CSV, and a **full JSON backup** (versioned; same row format as the cloud). CSV is RFC 4180 with spreadsheet-formula protection and UTF-8 BOM. Files go through the share sheet on phones and download in the browser.
- **Restore:** pick a JSON backup, see what it contains, confirm; the device's data is **replaced in one transaction** (any invalid row → nothing changes, with a clear message). Records and badges are rebuilt; restored rows are uploaded if you're signed in.
- **Workout reminders:** days of the week, time, optional routine ("Push A is on your plan today"); one weekly local notification per day; on/off switch; rescheduled at start; permission asked only when you save a reminder. On the web the screen explains they're phone notifications.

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

`npm run verify`: **55 suites, 423 tests, all passing** (including the PostgreSQL suites). Typecheck, lint and formatting are clean.

| Area                                   | File                                                                                                                | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimated 1RM                          | `src/core/e1rm/e1rm.test.ts`                                                                                        | Epley and Brzycki values; 1 rep = 1RM; no estimate above 12 reps, for 0 reps, zero weight or fractional reps                                                                                                                                                                                                                                                                                                                                                      |
| **PR detection**                       | `src/core/records/records.test.ts`                                                                                  | Baseline; heavier weight with previous value and date; **equal weight is not a PR; only one weight PR per workout**; warm-ups/incomplete/0-rep sets ignored; e1RM from more reps; >12 reps ignored; reps at weight (and when it must NOT be awarded); volume; all-history comparison; order independence; float noise; bodyweight, weighted, timed                                                                                                                |
| Badges                                 | `src/core/records/badges.test.ts`                                                                                   | Count badges on the right session; weekly streaks with resets; record and volume badges; strength clubs                                                                                                                                                                                                                                                                                                                                                           |
| Analytics helpers                      | `src/core/analytics/analytics.test.ts`                                                                              | Date ranges; weekly and monthly buckets with empty periods; nice and integer ticks; compact labels; downsampling keeps endpoints and spikes; calendar grid; week streak                                                                                                                                                                                                                                                                                           |
| Overload suggestions                   | `src/core/overload/overload.test.ts`                                                                                | **Spec example 80×9 → 80×10 or 82.5×8**; increase at top of range; weakest set governs; warm-ups ignored; RIR target; repeat vs deload; pounds; bodyweight; no history → no suggestion                                                                                                                                                                                                                                                                            |
| **History retrieval & editing**        | `tests/data/history.test.ts`                                                                                        | PRs stored on finish and shown in the summary; no duplicates after rebuilds; **editing a weight removes or restores a PR and fixes totals**; deleting a workout re-bases later records; formula change rebuilds e1RM; list order, names, record counts, paging; search, exercise and date filters; editing rules and validation; analytics points and stats; live-workout context (last two workouts, bests, no "future" comparisons); body metrics               |
| Large history performance              | `tests/data/largeHistory.test.ts`                                                                                   | ~470 workouts / 7,500 sets over 3 years: rebuild all records ≈ 250 ms; timeline, exercise series, stats, history page and search, starting a workout each < 25 ms (Node; budgets are generous for phones)                                                                                                                                                                                                                                                         |
| Charts, formatting                     | `src/ui/charts/geometry.test.ts`, `src/features/records/format.test.ts`, `src/features/body/units.test.ts`          | Plot box, scales, zero-based vs tight axes, paths, column shape and width cap, hit-testing, tooltip clamping; record text per type and unit; body measurement units                                                                                                                                                                                                                                                                                               |
| **UI, full stack**                     | `src/features/history/History.test.tsx`                                                                             | History list with PR markers, search, navigation; calendar totals; **editing a past weight in the UI recalculates totals and removes the PR**; deleting a workout; Progress totals, charts and records; Home week streak                                                                                                                                                                                                                                          |
| UI: live records                       | `src/features/workout/LiveRecords.test.tsx`                                                                         | Suggestion shows "80 kg × 10 or 82.5 kg × 8", fills empty sets; new heaviest set toast                                                                                                                                                                                                                                                                                                                                                                            |
| Feedback: week overview                | `src/core/analytics/week.test.ts`, `src/features/home/WeekOverview.test.tsx`                                        | Week bounds for Mon/Sun/Sat starts; week shifting; route param parsing (invalid and future → this week); day grouping at midnight edges; totals and active days; change labels. UI: Home card opens the right week; totals, last-week comparison (+216 %), sets per muscle, days with workouts, today and future days; browsing back and forward with the forward arrow disabled on the current week                                                              |
| Feedback: Progress layout              | `src/core/analytics/progressLayout.test.ts`, `src/features/progress/CustomizeProgress.test.tsx`                     | Defaults; invalid stored values; unknown/duplicate ids dropped and new sections appended; toggle and move at both ends. UI: hiding and reordering sections, saved to the database, restored on the next visit, Reset, and the "everything hidden" state                                                                                                                                                                                                           |
| Feedback: Custom exercises             | `tests/data/exercises.test.ts`, `src/features/exercises/ExerciseBrowser.test.tsx`                                   | `customOnly` alone and with muscle and search filters; UI chip selection, combination with a muscle chip, empty state                                                                                                                                                                                                                                                                                                                                             |
| **Supabase schema (real Postgres 16)** | `tests/sync/server.test.ts`                                                                                         | **RLS isolation between two users, even with the same row id**; anonymous callers rejected; **idempotent push**; children before parents in one batch; orphans and cross-user parents rejected; value checks; **last-write-wins** incl. ties and re-download of the winner; **tombstones**; **pull cursor and pagination** (no repeats, no gaps, interleaved users); **concurrent pushes serialised**; one profile per user; account deletion cascades; batch cap |
| **Sync engine, two devices**           | `tests/sync/engine.test.ts`                                                                                         | Local and server schemas match (columns and types); second device receives everything and rebuilds records/totals; edits and deletions both ways; **conflicting edits: later wins everywhere**; **edit during upload not lost**; **clock-skewed device converges**; untouched settings don't overwrite the account; another account's data refused, then adoptable; parent after child across pages; failure recorded and recovered; millisecond-exact timestamps |
| Account / sync controller              | `src/features/account/cloudController.test.ts`                                                                      | Adoption on sign-in; wrong password; ownership conflict (merge / erase); sign-out keep/remove (with final upload); offline then reconnect; **exponential backoff**; network errors as offline; coalescing; debounced upload of local changes; session expiry; account deletion keep/erase; no-cloud build                                                                                                                                                         |
| Account UI                             | `src/features/account/Account.test.tsx`, `format.test.ts`, `src/services/cloud/supabaseCloud.test.ts`               | Form validation, wrong password, sign in and sync; Profile card states and sign-out; Home badge; conflict dialog before any upload; sign-up with email confirmation; reset password via link and expired link; status wording; Supabase RPC arguments and error mapping                                                                                                                                                                                           |
| **Export → restore round trip**        | `tests/data/backup.test.ts`, `src/core/export/csv.test.ts`, `src/features/profile/DataCard.test.tsx`                | Full backup restored on another device equals the original (history, records, badges, routines, custom exercises, favourites, profile, measurements, deletions); **damaged backups change nothing**; built-ins can't be overwritten; non-backups and newer versions rejected; CSV content in kg and lb, quoting, formula protection; UI export and restore with confirmation                                                                                      |
| Reminders                              | `src/core/reminders/reminders.test.ts`, `tests/data/reminders.test.ts`, `src/features/reminders/Reminders.test.tsx` | Weekday masks and Expo weekday numbers; descriptions; next occurrence; one notification per day; edit replaces, off/delete cancel; notifications not allowed → saved and reported, picked up later without prompting; no duplicates; validation; deleted routine; UI create, list, toggle                                                                                                                                                                         |
| Earlier phases                         | (all other suites)                                                                                                  | Units, schema, gate, repositories, plates, volume, rest timer, sessions, keypad, live workout UI, routines — all still passing                                                                                                                                                                                                                                                                                                                                    |

Further verification:

- **Native bundles** compile for iOS and Android with Supabase configured (Hermes, 8 MB each).
- **Phase 5 web smoke:** Profile explains sync isn't configured; workouts CSV and JSON backup download correctly; after logging another workout, **restoring the backup through the browser's file picker** leaves exactly the backed-up workout; the reminders screen explains they're phone notifications. Full smoke test passed 3 out of 3 runs, no console errors.
- **Web smoke test** (real Chromium) passed 3 out of 3 runs: Phase 2–3 flow, then History list and detail, calendar, Progress totals and charts, the "First workout" badge, and logging body weight; no console errors.
- **Screens checked visually:** Progress, History calendar, Records & badges, history detail, week overview, Home.
- **Feedback round:** the web smoke test also hides a Progress chart, reloads (still hidden), resets it, opens the week overview from Home and browses back a week, and selects the Custom exercise category. Passed with no console errors.

### Fixed after Phase 5 (your report)

- **Text boxes hidden by the keyboard (Android).** Dialogs such as "Add workout note" were drawn in a separate native window, and on Android the keyboard is only reported to the app's main window, so they couldn't move up. App dialogs now draw inside the main window and sit directly on top of the keyboard (measured, so it also works when the system resizes the window). Screens with text fields shrink to the space above the keyboard (footer buttons such as "Save routine" stay visible) and scroll the focused field into view (`src/ui/hooks/keyboardInset.ts`).
- **Routine editor: rep-range boxes collided with the weight box** on narrower phones. The columns had fixed widths that added up to more than a 360 px screen. They now share the row proportionally, with the header using the same sizes, so every box lines up; checked at 360 px with 102.5 kg and 8–12 reps.

- **iOS: "Finish" and "Cancel workout" did nothing.** The live workout and the exercise picker opened as native iOS modal sheets. App dialogs and toasts are drawn at the app's root, and iOS can't show them above a native modal, so the confirmation ("Finish this workout?") opened but stayed invisible and the app waited for an answer. Those screens now slide up as normal screens (swipe down to close), so dialogs appear above them on iOS just as on Android and the web. A test guards against switching back to native modals (`src/lib/navigation/sheetScreen.ts`).

- **"Invalid path specified in request URL" when creating an account.** That message comes from Supabase's gateway when the request goes to an address that doesn't exist, which happens when `EXPO_PUBLIC_SUPABASE_URL` contains a path such as `/rest/v1/` (the client adds `/auth/v1/signup` itself). The app now keeps only the `https://<ref>.supabase.co` part (and turns a dashboard link into the project URL). If the address or key is still wrong, it says so in plain words instead of showing the gateway message.

### Bugs found and fixed during Phase 5

1. **Diverging devices after a rejected upload** (found by the two-device tests). When the server kept a newer copy, the sending device marked its row clean and never downloaded the winner. The server now gives the winning row a new revision so the device pulls it back.
2. **A new phone could overwrite your settings with defaults** (found while designing the tests): the default profile is "newer" than your real one. A profile never edited on the device now always loses.
3. **Needless uploads after every sync:** recalculating a workout's totals marked it changed even when nothing changed. It now writes only real changes.
4. **Extra database reads after every set** while not signed in (found by the web smoke test, which became flaky): the pending-changes count now runs only while signed in.
5. Several test expectations were wrong while the code was right (documented in the tests).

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
7. **Sync has not run against a real Supabase project from here** (this environment can't reach supabase.com). The SQL and the whole sync protocol are tested on real PostgreSQL 16 with a small stand-in for Supabase's `auth` schema; the Supabase client calls are tested for their arguments. Please run checklist items 2–8 and 12.
8. **Last write wins uses each device's clock.** A phone whose clock is far behind loses conflicts (the tests show it then converges to the server copy instead of diverging).
9. **Two workouts in progress at the same time on two devices** both stay active after sync; finish one of them.
10. Two devices that each create a custom exercise with the same name while offline end up with two exercises of that name.
11. **Reminders and the Progress layout are per device** (not synced): notifications are scheduled by each phone's system.
12. Restoring a backup on a signed-in device: changes already in the account that are newer than the backup are kept.
13. Google and Apple sign-in are not included (they need developer accounts and OAuth setup; can be added later).

## Remaining tasks

- **You:** connect a Supabase project (steps above) and run the device checklist.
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
| 2026-10-31 | **Server rows keyed `(user_id, id)`**; composite deferrable foreign keys                                        | Deterministic ids (favourites) can't collide between users; a row can't reference another user's parent; batches in any order                                |
| 2026-10-31 | **Built-in exercises/measurement types are app data, not stored on the server**                                 | Same deterministic ids on every device; no 684-row server seed to keep in step. References to them are not server foreign keys                               |
| 2026-10-31 | **Records and badges are not synced; each device rebuilds them** from synced history                            | Derived data can't ping-pong between devices; deterministic results make every device agree                                                                  |
| 2026-10-31 | Per-user advisory lock in the revision trigger                                                                  | Revisions follow commit order per user, so the pull cursor is gap-free (tested with concurrent connections)                                                  |
| 2026-10-31 | Pull applies all pages in one SQLite transaction with deferred foreign keys                                     | Updated parents can have higher revisions than their children; the cursor advances only after everything applied                                             |
| 2026-10-31 | **Account deletion is a `SECURITY DEFINER` SQL function instead of an Edge Function** (changes plan)            | One less thing to deploy; testable on Postgres; same effect (auth user deleted, data cascades)                                                               |
| 2026-10-31 | Auth session kept in the app's SQLite key/value table                                                           | No extra native storage module; same on iOS, Android and web                                                                                                 |
| 2026-10-31 | Data ownership: first account adopts; another account's data needs an explicit choice                           | Prevents uploading one person's training into another account                                                                                                |
| 2026-10-31 | Backups use the cloud's row format and include deletion markers; restore replaces everything atomically         | One format to test; a restored device that syncs propagates deletions; invalid files change nothing                                                          |
| 2026-10-31 | Reminders = weekly local notifications, device-only                                                             | Work offline and with the app closed; notifications are per device anyway                                                                                    |
| 2026-10-31 | Body measurements stored canonically (kg, cm, %), shown in the user's unit                                      | Lossless switching between kg/cm and lb/in                                                                                                                   |
