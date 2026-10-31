# NyaStrength – Development Log

## Current phase

**Phase 2 (project setup and foundation) is complete.** It is waiting for your approval before Phase 3 (core workout features) starts.

| Phase                    | Status                         |
| ------------------------ | ------------------------------ |
| 1 Planning               | ✅ Approved                    |
| 2 Setup and foundation   | ✅ Complete, awaiting approval |
| 3 Core workout features  | ⏳ Not started                 |
| 4 Analytics              | ⏳ Not started                 |
| 5 Accounts, sync, export | ⏳ Not started                 |
| 6 Polish and testing     | ⏳ Not started                 |

---

## Setup instructions

Requirements: Node 20+ (developed on Node 22) and npm. You also need either the **Expo Go** app on your phone (SDK 58) or an iOS simulator or Android emulator.

```bash
cd nyastrength
npm install
npm start            # starts Metro; scan the QR code with Expo Go (Android) or the Camera app (iOS)
```

Other commands:

| Command                                                               | Purpose                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run verify`                                                      | Typecheck, lint (0 warnings allowed), format check, and the full test suite           |
| `npm test`                                                            | Jest: the `logic` project (Node with real SQLite) and the `ui` project (React Native) |
| `npm run typecheck` / `npm run lint` / `npm run format`               | Individual checks                                                                     |
| `npm run db:generate`                                                 | Regenerate the SQL migration after editing `src/db/schema/*`                          |
| `npm run seed:exercises -- <path/to/free-exercise-db/exercises.json>` | Rebuild the built-in exercise seed                                                    |
| `npm run smoke:web`                                                   | Web export plus a Playwright smoke test (needs Playwright with Chromium installed)    |
| `npm run web`                                                         | Run in a browser. Development preview only; the product targets iOS and Android       |

No accounts, API keys or `.env` are needed until Phase 5 (Supabase).

### Manual check on a device (Phase 2)

1. Launch the app. The splash screen hides and the **Home** tab shows a greeting and today's date.
2. Open each tab: Home, Workout, Progress, History, Profile. All five should render on the dark theme with the lime accent on the active tab.
3. **Profile → Data** should show _Schema migrations: 1_ and _Built-in exercises: 684_.
4. **Profile → Units**: tap _Pounds (lb)_, then force-quit and relaunch the app. _Pounds_ should still be selected.

---

## Completed features

### Phase 2

- **Project:** Expo SDK 58 (React Native 0.88, React 19.3) with TypeScript 6 in strict mode (`noUncheckedIndexedAccess`), Expo Router (routes in `src/app`), the `@/` path alias, ESLint (expo flat config, zero warnings allowed), Prettier and Jest (jest-expo, two projects).
- **Database schema:** Drizzle definitions for all 18 local tables (15 synced and 3 device-only), with foreign keys, `ON DELETE` behaviour, indexes, CHECK constraints for every enum, range and invariant, sync columns (`created_at`, `updated_at`, `deleted_at`, `server_rev`, `_dirty`), and the generated migration `0000_init.sql`.
- **Database runtime:**
  - **Async drizzle driver.** The `sqlite-proxy` driver runs over expo-sqlite's async API on device and over better-sqlite3 in tests.
  - **`DatabaseGate`.** Every database call goes through a serial queue, so transactions are atomic and isolated on the single connection.
  - **Migrations.** All pending migrations apply in one transaction.
  - **PRAGMAs.** WAL mode, `foreign_keys=ON`, and `synchronous=NORMAL`.
- **Seed data:**
  - **684 built-in exercises** from the public-domain _free-exercise-db_ (Unlicense), mapped to our 13 muscle groups and 9 equipment types. Common lifts are renamed to the names people search for, and 11 missing movements were written by hand.
  - **Stable ids.** Each built-in exercise has a deterministic UUIDv5 id.
  - **6 body-metric types** and a default **profile** row.
  - **Versioning.** The seed is versioned and idempotent, and never touches user data.
- **Domain modules:** enums (single source of truth); validated settings JSON (plate inventories, defaulting to a 20 kg or 45 lb bar with the requested plates); profile-update validation.
- **Units module:** exact kg/lb (0.45359237) and cm/in conversion; rounding without float artefacts; snapping to a step; display formatting; validated parsing of weight and rep input (accepts a comma as decimal separator, enforces bounds); and weight stepping in the user's unit without drift.
- **IDs:** UUIDv7 for records created on the device, and deterministic UUIDv5 for built-ins, favourites, PRs and badges.
- **Data layer:**
  - **Repositories:** profile, key/value store, and diagnostics.
  - **Change bus:** events are emitted only after commit.
  - **TanStack Query:** set up for local data (`networkMode: 'always'`), with invalidation driven by each query's `meta.tables`.
  - **Errors:** `ValidationError` carries per-field messages, and `rootCause` unwraps drizzle's query errors.
- **Design system:**
  - **Tokens:** colour, spacing, radius, typography (Inter with tabular numerals), touch targets, motion.
  - **Components:** Text, Button, IconButton, Card, ListRow, Chip, SegmentedControl, Screen, SectionHeader, EmptyState, StatTile, ErrorState.
  - **Accessibility:** modern `role`/`aria-*` props, which work on iOS, Android and web.
- **App shell:**
  - **Boot gate:** the splash stays up while the database opens and migrates; a failure shows an error screen with a retry button.
  - **Tabs:** five tabs with safe-area-aware sizing.
  - **Working Profile features:** a **unit preference** saved to SQLite, and a **database health card**.

## Tests

`npm run verify`: **10 suites, 98 tests, all passing.**

| Area                         | File                                         | What it covers                                                                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit conversion              | `src/core/units/units.test.ts`               | Exact constants; lossless round-trip of every 0.25 lb from 0 to 1000 lb and every 0.25 kg from 0 to 500 kg; rounding; formatting; input parsing (valid and invalid); stepping without drift                                                             |
| Schema and migrations        | `tests/db/schema.test.ts`                    | Bundle matches the files on disk; every table created; idempotent re-run; failing migration fully rolled back; foreign keys enabled; orphan rows rejected; cascade, restrict and set-null deletes; 14 CHECK-constraint cases; double precision          |
| Seeding                      | `tests/db/schema.test.ts`                    | Deterministic ids; core lifts present; all 13 muscles and 9 equipment types covered; default profile; version skip; re-seed repairs built-ins without touching user data; a failure part-way leaves nothing behind and the next launch recovers         |
| Gate concurrency             | `tests/data/gate.test.ts`                    | FIFO order even when a task fails; a failed transaction never rolls back a concurrent write; a read never sees uncommitted data                                                                                                                         |
| Repositories and query layer | `tests/data/foundation.test.ts`              | Profile defaults, update, `updated_at` stamp, dirty flag, event emitted after commit; invalid input rejected with field errors and no write; corrupt JSON falls back to defaults; key/value store; diagnostics; change bus; targeted query invalidation |
| Boot                         | `tests/data/boot.test.ts`                    | Cold start from an empty database; a relaunch keeps data                                                                                                                                                                                                |
| UI integration               | `src/features/profile/UnitsSetting.test.tsx` | Tap → mutation → repository → SQLite → change bus → query refresh → UI; also picks up changes written elsewhere                                                                                                                                         |
| Components                   | `src/ui/components/components.test.tsx`      | Button press, disabled and loading states; SegmentedControl change semantics                                                                                                                                                                            |
| Helpers                      | `src/lib/*.test.ts`                          | UUIDv7 uniqueness, version and ordering; UUIDv5 stability; error unwrapping; greeting                                                                                                                                                                   |

Further verification:

- **Native bundles:** `expo export` for Android and iOS compiles to Hermes bytecode (about 6.1 MB each).
- **Web smoke test** (`scripts/web-smoke/run.cjs`, Playwright and Chromium):
  - The app boots to Home and every tab renders.
  - Profile reads the seeded database (684 exercises).
  - The unit preference persists across 5 reloads.
  - No console errors.
  - A separate 10-reload stress run passed 10 out of 10 times.
- **expo-doctor:** 18 of 20 checks pass. The 2 that fail need `exp.host` and React Native Directory, which this sandbox's network blocks; they are not project problems.

---

## Known issues and limitations

1. **No iOS or Android runtime test in this environment.** The cloud container has no simulator. Native bundles compile, and the same JavaScript runs in the web smoke test, but the device checklist above still needs to be run on your phone.
2. **Web is a development preview, not a target platform.**
   - **Security headers.** expo-sqlite on web needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
   - **One tab only.** Its OPFS storage allows only one open tab at a time.
3. **App icon and splash image** are still Expo's placeholders. Branding assets are needed before release.
4. **Exercise images** are not shown yet. `image_key` is stored per exercise; downloading and caching on demand comes with the exercise library in Phase 3.
5. **Some dataset quirks.** A few dataset exercises have odd names or secondary muscles (for example, calves listed as a secondary muscle for squats). Curation can continue through `scripts/exercise-curation.ts`.

## Remaining tasks

- **Phase 3:**
  - Exercise library: search, filters, favourites, custom exercises, image cache.
  - Programs and routine builder, including supersets.
  - Live workout logging: the set table, custom keypad, undo, notes, RIR and RPE.
  - Session lifecycle and summary; recovery after a crash.
  - Rest timer: notifications, sound, haptics, and running in the background.
  - Plate calculator: bounded-knapsack solver and a visual bar.
- **Phase 4:** history and calendar, PR engine and badges, exercise statistics, charts, overload suggestions, body metrics.
- **Phase 5:**
  - Supabase: SQL migrations, row-level security, sync RPCs, and the delete-account function.
  - Authentication flows.
  - Sync engine and status.
  - CSV and JSON export, and JSON restore.
  - Reminders.
- **Phase 6:** performance, accessibility and polish, and the full device checklist.

---

## Architectural decisions

| Date       | Decision                                                                                                                                            | Why                                                                                                                                                                                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-31 | D1–D9 from `docs/PLAN.md` approved                                                                                                                  | Approved by the user                                                                                                                                                                                                                                                                                       |
| 2026-10-31 | Expo SDK 58; routes in `src/app`                                                                                                                    | Current SDK and its default router root                                                                                                                                                                                                                                                                    |
| 2026-10-31 | **Repositories are asynchronous** (drizzle `sqlite-proxy`, with expo-sqlite's async API as transport). This replaces the plan's synchronous driver. | (1) On iOS and Android, queries run on a native background thread, so large analytics queries can't freeze the UI. (2) The synchronous web worker timed out on about 20 % of reads (measured). (3) The same drizzle driver runs in tests over better-sqlite3, so tests exercise the production query path. |
| 2026-10-31 | **`DatabaseGate`** serialises all database access                                                                                                   | An async API on one connection could otherwise interleave statements into another caller's transaction, and a rollback would then discard their writes. Tests cover this.                                                                                                                                  |
| 2026-10-31 | `user_id` is server-only; the device database has a single owner                                                                                    | Simpler local schema. Sync adds the owner, and server row-level security enforces it.                                                                                                                                                                                                                      |
| 2026-10-31 | Built-in and custom exercises share one table (`is_builtin`)                                                                                        | Every foreign key points at one table. Built-ins use deterministic ids, identical everywhere.                                                                                                                                                                                                              |
| 2026-10-31 | Timestamps stored as integer epoch milliseconds; weights as REAL kilograms                                                                          | Fast comparisons and ranges; lossless conversion between kg and lb                                                                                                                                                                                                                                         |
| 2026-10-31 | Exercise seed is 684 exercises from the public-domain free-exercise-db, more than the ~250 planned                                                  | Better coverage at no licensing cost; the text adds about 0.75 MB to the bundle                                                                                                                                                                                                                            |
| 2026-10-31 | Accessibility uses `role`/`aria-*` props                                                                                                            | react-native-web 0.21 no longer maps `accessibilityState`; the `aria-*` props work on every platform                                                                                                                                                                                                       |
