# NyaStrength – Development Log

## Current phase

**Screen clean-up is complete** (your request: less clutter on every screen, previewed and approved as before/after mock-ups). Every main screen now has one main action, settings live on their own pages, and long lists are grouped or folded. Please run [checklist sections K and L](#full-device-checklist) on your phone (L: the new **Finish idle workouts** setting). Alarm Phases A–C are complete and awaiting your test (sections H–J); Phase D (iPhone) is paused by your choice.

| Alarm phase                                                                        | Status                          |
| ---------------------------------------------------------------------------------- | ------------------------------- |
| A Android foundation: native module, test alarm, vibration, Stop                   | ✅ Complete                     |
| B Android scheduling, lock-screen alarm with Stop/Snooze, rest timer in alarm mode | ✅ Complete                     |
| C Tone picker, vibration strength, snooze length, reminders in alarm mode          | ✅ Complete, awaiting your test |
| D iOS (AlarmKit on iOS 26+, notification fallback)                                 | Paused (your choice)            |

| Phase                    | Status                                      |
| ------------------------ | ------------------------------------------- |
| 1 Planning               | ✅ Approved                                 |
| 2 Setup and foundation   | ✅ Complete                                 |
| 3 Core workout features  | ✅ Complete                                 |
| 4 Analytics              | ✅ Complete                                 |
| 5 Accounts, sync, export | ✅ Complete                                 |
| 6 Polish and testing     | ✅ Complete, awaiting your device checklist |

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

**Updating an existing copy:** `git restore package.json package-lock.json`, then `git pull`, then `npm ci`. If you use `npx expo start --tunnel`, install its helper once globally with `npm install -g @expo/ngrok`, so Expo doesn't add it to `package.json` (which would block the next `git pull`).

| Command                                                               | Purpose                                                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run verify`                                                      | Typecheck, lint (0 warnings allowed), format check, and the full test suite                      |
| `npm test`                                                            | Jest: `logic` (Node with real SQLite) and `ui` (React Native components over real SQLite)        |
| `npm run db:generate`                                                 | Regenerate the SQL migration after editing `src/db/schema/*`                                     |
| `npm run seed:exercises -- <path/to/free-exercise-db/exercises.json>` | Rebuild the built-in exercise seed                                                               |
| `npm run smoke:web`                                                   | Web export plus a Playwright smoke test of a full workout, History and Progress (needs Chromium) |
| `node scripts/generate-rest-sound.mjs`                                | Regenerate the rest-complete chime (`assets/sounds/rest-complete.wav`)                           |
| `npx knip`                                                            | Find unused files, exports and dependencies (not a project dependency; see note below)           |

`npm test` also runs the **sync tests against a real PostgreSQL server**. It starts a throwaway one automatically when PostgreSQL is installed (`pg_config` on the PATH or `/usr/lib/postgresql/<version>/bin`), or uses `TEST_DATABASE_URL` if you set it. Without PostgreSQL those suites are skipped with a notice; everything else still runs.

### Supabase setup (accounts and sync)

Accounts are optional; the app works fully without them. To turn on backup and sync:

1. **Create a project** at supabase.com (the free plan is enough).
2. **Create the database objects:** open the project's **SQL Editor** and run each file in `supabase/migrations/` **in name order**, once each: `20261031000000_nyastrength_sync.sql`, then `20261202000000_session_unit.sql`. (With the Supabase CLI, `supabase link` then `supabase db push` does the same.) **Already set up before December 2026?** Run just `20261202000000_session_unit.sql`: it adds the per-workout unit and is safe on a project with data.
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

### Android APK on GitHub

The workflow `.github/workflows/android-apk.yml` compiles a signed APK on GitHub's own servers (no Expo account, nothing to install) and can publish it as a GitHub Release. A build takes about 20–30 minutes.

**One-time setup: four repository secrets.** On GitHub: the repository → **Settings → Secrets and variables → Actions → New repository secret**. Add each name and value from the `github-secrets.txt` sheet that came with your signing key:

| Secret                      | What it is                                     |
| --------------------------- | ---------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | the signing key file, as one long line of text |
| `ANDROID_KEYSTORE_PASSWORD` | its password                                   |
| `ANDROID_KEY_ALIAS`         | `nyastrength`                                  |
| `ANDROID_KEY_PASSWORD`      | the same password                              |

Optional, so the APK has accounts and sync: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the values from your `.env`). Without them the APK works fully offline.

**Keep the key safe.** Every update must be signed with the same key, or Android refuses to install it over the previous version (people would have to uninstall and lose their on-device data). Store `nyastrength-upload.keystore` and the sheet in a password manager; GitHub never shows secret values again.

**Build and publish:**

- **Test build:** the repository → **Actions → Android APK → Run workflow**. The APK appears at the bottom of the run's page under **Artifacts** (a zip containing the APK).
- **Release:** the same, with **Publish the APK as a GitHub Release** ticked, or push a version tag:
  ```bash
  git tag v1.0.0
  ```
  ```bash
  git push origin v1.0.0
  ```
  The APK is attached to a new release on the repository's **Releases** page.

**Release text:** the workflow publishes `release-notes/<version>.md` (what's new, for people using the app) followed by install instructions; see `release-notes/README.md`. A test fails if the version in `app.json` has no notes file, so a new version can't be forgotten.

**Names:** the release is called `NyaStrength v1.1.0` and the file `NyaStrength-1.1.0.apk`, from `"version"` in `app.json`. Each version gets one release: to publish again, raise the version first (for example 1.1.0 → 1.1.1). If that version already has a release, the workflow stops with a message saying so (the APK is still downloadable from that run's **Artifacts**); it never deletes a release by itself.

**Installing:** open the release on the Android phone, download `NyaStrength-….apk`, open it, and allow your browser to install apps when asked. Google Play Protect may warn about an app from outside the Play Store; choose to install anyway. Each build has a higher build number inside the APK (not in its name), so it installs over the previous one and keeps the data.

**Who can download:** the repository is private, so its Releases are visible only to people with access to the repository. To share the APK with anyone, make the repository public (Settings → General → Danger Zone) or put the APK file somewhere public.

### Installable builds (Android and iOS)

Builds are compiled in Expo's cloud with **EAS Build** (configuration in `eas.json`); nothing needs installing besides Node. You need a free Expo account (expo.dev/signup). **iOS additionally needs an Apple Developer Program membership ($99/year)**: Apple allows no other way to install an app on iPhones.

**One-time setup** (in the project folder):

```bash
npx eas-cli@latest login
```

```bash
npx eas-cli@latest init
```

`init` creates the project on expo.dev and writes its id into `app.json`; commit that change.

The Supabase values in `.env` are not uploaded to the build servers (`.env` is git-ignored), so store them in EAS. Run each line once for `preview` and once more with `--environment production`:

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://your-ref.supabase.co --visibility plaintext
```

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value your-anon-key --visibility plaintext
```

**Android: an APK to install directly**

```bash
npx eas-cli@latest build --platform android --profile preview
```

Say **Yes** when asked to generate a keystore (EAS keeps it safe; every update must be signed with it). After about 10–20 minutes you get a link and QR code: open it on the Android phone, download, and install (allow "install unknown apps" for your browser when asked). Share the same link with anyone who should get the app.

**iOS: TestFlight (recommended)**

```bash
npx eas-cli@latest build --platform ios --profile production
```

```bash
npx eas-cli@latest submit --platform ios --latest
```

EAS asks you to sign in with your Apple ID and creates the certificates and the App Store Connect app for you. When processing finishes, add testers in App Store Connect → TestFlight; they install it with Apple's **TestFlight** app. (Alternative without TestFlight: register each iPhone with `npx eas-cli@latest device:create`, then build with `--profile preview`.)

**Store releases:** the `production` profile makes an App Store build and an Android App Bundle for Google Play (Play Console has a one-time $25 fee; the first upload is done by hand in the Play Console). Build numbers increase automatically; raise `version` in `app.json` for each public release.

**Before the first store upload:** the app ids `app.nyastrength` (iOS `bundleIdentifier`, Android `package` in `app.json`) must not be taken by someone else and can never change afterwards. If you prefer your own, e.g. `com.yourname.nyastrength`, change both before the first upload.

**Permissions the app asks for:** notifications (rest timer and reminders). It does not request microphone, storage, location or background audio, which keeps store reviews simple.

### Full device checklist

Run these in Expo Go (or a development build) on a phone, ideally on both iOS and Android. Each item says what you should see. Tick them off and send me anything that differs, with a screenshot if you can.

**A. First launch and basics**

1. The new **cat-and-barbell icon** shows on the home screen of a build (Expo Go shows its own icon); the splash shows the mark on near-black.
2. Home greets you, shows "No workouts yet" and a **Start empty workout** button. All five tabs open.
3. Profile → **Units & formulas**: switch to pounds and back; weights everywhere follow.

**B. Exercise library and routines**

4. Workout tab → library icon: search "bench", filter **Chest** + **Barbell**, star an exercise, tap **Custom** (only your own exercises). Open an exercise: image (needs internet the first time) and instructions.
5. Library **+**: create a custom exercise, edit it, delete it.
6. Workout tab → **New** → **New program** (e.g. PPL), then **New routine**: name, **Add exercises** (3), set reps / weight / RIR (on a narrow phone every box lines up under its heading), and use an exercise's menu → **Superset with next exercise**. Tap the exercise notes box: the screen scrolls so you can see what you type, and **Save routine** stays above the keyboard. Leaving with unsaved changes asks first.

**C. Logging a workout**

7. **Start workout** on the routine. Tap a weight cell, type with the keypad, **Next** for reps, **Done**. Tap ✓: the row turns lime, you feel a vibration, the rest timer starts. In a superset, "up next" moves to the partner exercise without starting rest.
8. Tap a lime ✓ again to undo it. **Add workout note**: the note box sits just above the keyboard.
9. Start a 30 s rest and lock the phone: a **"Rest is over"** notification arrives (allow notifications when asked). With the app open, a chime plays instead.
10. Force-quit the app mid-workout. On reopening, the **Resume** bar is above the tabs; sets and the running rest timer are still there.
11. Pause, then log a set (it resumes). **Finish** asks for confirmation (iOS and Android) and opens the summary with duration, volume, sets, reps and any new records. **Cancel workout** also asks first.
12. Plate calculator: 100 kg → **25 + 15** per side; with 25 kg plates set to 0 pairs → **20 + 20**.
13. Next time you do the same exercise it shows **Previous** values and a **NEXT** suggestion (e.g. "60 kg × 9 or 62.5 kg × 8"); tapping ✓ on an empty set logs the previous values.

**D. History, progress, records**

14. History: search, filter by exercise, **Calendar** view. Open a workout → **Edit**: change a weight, add or delete a set, **Done**; totals and records update. **⋯ → Change date and time** opens a calendar with hour and minute (future times can't be chosen), then the duration.
15. Progress: change the range, touch a chart, switch a chart to its table (long tables show "Show 30 more"). The **sliders icon** hides and reorders sections and remembers it.
16. Home → **This week** opens the week overview; the arrows browse earlier weeks.
17. Progress → body icon (**Body measurements**) → log body weight twice: a trend chart appears; an entry's menu → **Change date** uses the same calendar picker.
18. Progress → trophy icon (**Records & badges**): "First workout" is earned.

**E. Accounts and sync** (needs Supabase set up)

19. Create an account (confirm the email on the phone if asked): existing workouts upload; Home shows **Synced**.
20. Sign in on a second device or the web build: everything appears there; records and badges are rebuilt.
21. Edit on one device: within about 15 s (or with **Sync now**) the other device gets it.
22. Airplane mode, log a set: the badge says **Offline** with the waiting changes; reconnect and it syncs by itself.
23. Sign out keeping or removing data; sign in with a different account: you are asked before anything is uploaded.
24. Forgot password: the email link opens the app and lets you set a new password.
25. Delete account (type DELETE): the account is gone; signing in again fails.

**F. Export, restore, reminders**

26. Profile → **Data & backup**: the workouts CSV opens in a spreadsheet; **Back up everything** saves a JSON file; **Restore from backup** with that file replaces the device's data after confirmation.
27. Profile → **Alerts** → **Workout reminders** → add one for a few minutes ahead: the notification arrives with the app closed. Turning it off cancels it.

**G. Accessibility and resilience (Phase 6)**

28. Phone settings → largest text size: screens stay readable; set cells and the keypad shrink text to fit rather than cutting it off.
29. Turn on **VoiceOver** (iOS) or **TalkBack** (Android): swipe through Home, the live workout and Profile; every button is announced with a name.
30. Turn on **Reduce motion**: dialogs appear without sliding.
31. A long workout (10+ exercises): ticking sets and the running clock feel instant; scrolling is smooth.

**H. Alarm sound and vibration (alarm Phase A — Android APK from GitHub, not Expo Go)**

32. Profile → **Alerts** → **Alarm sound & vibration**: rows **Sound**, **Vibration** and **Snooze & duration** summarise the settings; **Sound** shows the current alarm volume ("now 7 of 15").
33. Put the phone on **silent / vibrate**, then tap **Test alarm**: the alarm tone plays at alarm volume and repeats; the phone vibrates in strong one-second pulses.
34. Tap **Stop**: sound and vibration stop at once; the phone's alarm volume is back where it was.
35. Volume **100%** with the phone's alarm volume turned low: the test plays loud; after Stop the alarm volume is low again. **Phone** leaves the volume alone.
36. Turn **Vibrate** off: the test only plays sound. On a tablet without a vibrator the screen says so.
37. Leave a test running: it stops by itself after 30 seconds. Leaving the screen also stops it.
38. In Expo Go (or on iOS) the screen explains that alarm sounds need the NyaStrength Android app, and nothing crashes.

**I. Rest timer as an alarm (alarm Phase B — Android APK)**

39. Profile → **Alerts** → **Alarm sound & vibration** → turn on **Rest timer** (allow notifications if asked). If a **Phone settings** list appears, tap **Allow** on each row, change the setting, come back: the row disappears.
40. Start a workout, complete a set with a **30 s** rest, **lock the phone** and wait: the screen turns on with the alarm screen (time, "Rest is over", **Snooze 30 s** and **Stop**), the tone rings on the alarm volume and the phone vibrates, also on silent.
41. Tap **Stop** on the lock screen: silence at once, the screen goes back to the lock screen without unlocking.
42. Repeat, tap **Snooze 30 s**: silence; it rings again 30 s later. Open the app: the rest timer shows the snoozed rest counting down.
43. Repeat with the app **open on the workout**: a heads-up notification and an in-app card **Rest is over** with **+30 s rest** / **Stop** appear; both work, and the card disappears when you stop it from the notification instead.
44. Let a rest alarm ring while you **complete the next set** in the app: the alarm stops and the next rest starts.
45. While a rest is running, tap **+15 s** and **Skip**: the alarm moves / is cancelled (no ring at the old time).
46. **Close the app** (swipe it away from recent apps) during a rest: the alarm still rings. Swiping away the alarm's notification stops it.
47. Leave an alarm ringing for **5 minutes**: it stops by itself and leaves a "Missed: Rest is over" notification.
48. Set a 3 min rest and **restart the phone** before it ends: after the restart it still rings on time (if the phone is unlocked once after restarting).
49. Turn **Rest timer** off: rests end with the notification and in-app chime, exactly as before.

**J. Alarm controls and reminders as alarms (alarm Phase C — Android APK)**

50. **Sound** → the tone list shows your phone's alarm sounds and ringtones. Tap one: it plays for 8 s at the alarm volume and gets a tick; tap it again to stop. Back on the alarm screen the row shows its name; **Test alarm** and the next rest alarm use it. **Phone default** goes back to the system alarm.
51. **Vibration** → strength Gentle / Medium / Strong: **Test alarm** vibrates noticeably weaker on Gentle. (Hidden on phones with one vibration strength, and while Vibrate is off.)
52. **Snooze & duration** → **Stop ringing after** 1 min, then leave a rest alarm ringing: it stops after a minute and leaves a "Missed" notification.
53. **Snooze & duration** → rest timer snooze 1 min: a rest alarm's Snooze button says **Snooze 1 min**, the in-app card **+1 min rest**, and the timer then shows a minute.
54. Turn on **Workout reminders** (here, or via Profile → Alerts → Workout reminders → **Ring like an alarm clock**), add a reminder 2 minutes ahead and lock the phone: it rings like an alarm clock with "Time to train" and **Snooze 10 min** / **Stop**.
55. **Snooze** it: it rings again 10 minutes later. The reminder is still set for its next day (Workout reminders shows "next …").
56. Turn the reminder **off** while a snooze is pending: nothing rings. Turn **Workout reminders** (alarm) off: reminders come back as ordinary notifications.

**K. Screen clean-up**

57. **Home**: one bright button, **Start (your next routine)**; **Empty workout** and **Other routines** below it; the week; the latest record. No Recent workouts or Tools.
58. **Workout tab**: routines are compact rows with a ▶ button and a **Next** tag on the one due; tap a row to edit, ⋯ or long-press for more.
59. **Live workout**: the suggestion sits next to the rest time (✨ 87.5 kg × 5, tap for options). Rename, pause, note and cancel are in ⋯ at the top; a **Paused · tap to resume** chip shows when paused. The bottom only has **Add exercises**. No RIR column unless you switch it on (Profile → Workout).
60. **Profile**: seven short rows; each opens its own page (Account & sync, Units & formulas, Workout, Alerts, Equipment, Data & backup, About with the version).
61. **Profile → Workout**: change the rep range for new exercises and the target reps in reserve; tap several switches quickly: all changes stick.
62. **History**: month headings with counts; two-line rows; 🔍 opens search, dates and exercise filter (rows then list their exercises); the calendar icon switches view.
63. **Progress**: summary, volume per week and exercise progress (one chart, switch Heaviest / Est. 1RM / Volume); "5 more charts hidden · Customize"; ranges 1M · 3M · 1Y · All · Custom; body and trophy icons open Body measurements and Records.
64. **Records & badges**: earned badges in one strip (**See all** for the full grid); one row per exercise with its best.
65. **Exercise detail**: tabs Overview / History / Records; a shorter photo; four stats.
66. **Routine editor**: saved exercises fold to one line ("1 warm-up + 3 sets × 5–8 @ 85 kg · rest 3 min"); tap to edit; **Add note** instead of empty note boxes.
67. **New exercise**: name, then three rows (muscle, equipment, how it's logged) that open a list; **More details (optional)** for the rest.
68. **Alarm sound & vibration** (Android): two switches, three rows (Sound, Vibration, Snooze & duration) and Test alarm.

**L. Finish idle workouts**

69. Profile → **Workout** → **Finish idle workouts** shows 30 min; choose **15 min**.
70. Start a workout, complete a set, note the clock (say 3:10), leave the app for 20 minutes, then open it: the workout was finished; the message says so; History shows it as **3 min**, not 23.
71. Pause a workout and wait longer than the idle time: it stays open. Start one without completing any set: it stays open too.

---

## Completed features

### Code cleanup (your request)

- **Removed:** code used nowhere (`plateInventoryFor`, the `useSession` hook, the `theme` and `motion` token objects, the `Plate` and `TemplateExerciseDraft` types, nine unused `*Repository` type aliases); redundant re-exports; the `export` keyword from about 95 names only used inside their own file; a copied chart y-axis block (now one `YAxisGrid`).
- **Checked and kept:** all dependencies are used; every screen is reachable; every asset is referenced; no unused repository or service methods; no commented-out code, TODOs or debug logging; every lint suppression is still needed and explains why.
- **`npx knip` false positives** (keep them): `babel.config.js`, `metro.config.js` and `plugins/withReleaseSigning.cjs` are loaded by Expo; `babel-preset-expo` and `babel-plugin-inline-import` are used by the Babel config; `scripts/generate-rest-sound.mjs` is a documented tool; `playwright` is installed globally for the smoke test and icon script; `expo-updates` is not referenced; the exported UI-kit prop types are the kit's public interface.
- **Left as is on purpose:** similar database queries in the repositories (different columns and filters; merging them would mean a query builder), and the loading/error screens (each has its own title and back action).

### Finish idle workouts (your request)

- **Profile → Workout → Finish idle workouts:** 15, 30, 45 min, 1 h, 1 h 30, 2 h or off (30 min by default).
- A workout with no activity for that long is finished and **ends at its last activity**, so the idle time is not part of its duration (1:50 at the last set + 30 min idle → saved as 1:50). Activity = any change to the workout: a set completed or edited, an exercise or note added, pause, resume, rename (the rows' `updated_at`; sync does not change it).
- Paused workouts are never finished (pausing means "I'm coming back"); a workout with no completed set stays open (there is nothing to save).
- Checked every minute while the app is open and whenever it returns to the foreground; the app can't run while closed, but the saved end time is the same. A message says what happened (with **View**); on the workout screen it opens the summary.
- Tests: the 1:50 example exactly, edits counting as activity, pauses excluded, off / empty workouts left open, end-time validation, the setting, the watcher.

### Screen clean-up (your request)

Previewed as before/after mock-ups first (published preview page), then built screen by screen:

- **One main action per screen.** Home offers your next routine; the Workout tab lists routines as compact rows with ▶; the live workout keeps only Finish in the header (the rest in ⋯) and Add exercises at the bottom.
- **Settings on their own pages.** Profile is a hub of seven rows, each with a summary of what is set. The Workout page also exposes two settings that were stored but never editable: the rep range for new exercises and the target reps in reserve. Body measurements and Records open from the Progress header.
- **Less on screen at once.** History: month headings, two-line rows, search and filters behind 🔍. Progress: three sections by default (the rest in Customize); one switchable exercise chart instead of three. Records: one row per exercise. Exercise detail: Overview / History / Records tabs. Routine editor: folded exercises, notes on request. New exercise: essentials first. Alarm settings: three summary rows with their own pages. Body measurements: 10 entries at a time.
- **RIR off by default** for new installs (existing profiles keep their choice).
- **Kept as they were:** plate calculator, workout detail, body measurements list, week overview, sign-in (already clear). Not done from the review: an exercise-library filter sheet and a time picker for reminders (both lower value; can follow).
- **Bug fixed on the way:** changing two settings quickly could undo the first change (each save wrote the whole settings object it started from). Alarm settings are now saved change by change; training preferences are merged in the database (regression tests).

### Alarm sound and vibration — Phase C (controls, reminders as alarms)

- **Alarm tone picker:** your phone's built-in alarm sounds and ringtones, each previewed at the alarm volume when tapped (tap again to stop). "Phone default" follows the system alarm tone. If a chosen sound disappears, the alarm falls back to the default alarm, ringtone or notification sound.
- **Vibration strength:** Gentle / Medium / Strong (about a third, two thirds and full strength) on phones that can vary it.
- **Stop ringing after:** 1, 3, 5 or 10 minutes, then a "Missed" notification.
- **Snooze lengths:** rest timer 15 s – 1:30 (shown as more rest), workout reminders 5 – 30 min. The in-app card and the lock-screen button show the length.
- **Workout reminders as alarms** (off by default): each reminder becomes one weekly alarm; after it rings the phone sets the next chosen day itself, so it keeps working even if the app isn't opened for weeks. Snoozing a reminder doesn't disturb its weekly schedule; turning a reminder off also cancels a pending snooze. Changing a setting re-sets the reminders with it.
- An alarm is only used when notifications are allowed (otherwise nobody could stop it from the lock screen): the rest timer and reminders then use their notification instead, and the alarm screen says what to allow.

### Alarm sound and vibration — Phase B (rest timer as an alarm, lock screen)

- **Profile → Alarm sound & vibration → Rest timer** (off by default): the end of a rest rings as an alarm instead of a notification, with the alarm tone, volume and vibration chosen on that screen.
- **Rings on time with the app closed and the phone locked:** Android's alarm-clock timer (the same one the clock app uses: works in battery saving / Doze, shows the alarm icon in the status bar) starts a small ringing service.
- **Lock-screen alarm screen:** turns the screen on and shows the time, "Rest is over", **Snooze 30 s** and **Stop**, without unlocking the phone. The alarm's notification has the same buttons.
- **In the app:** a card with **+30 s rest** / **Stop** (Android shows only a notification while you use the phone). Snooze shows up in the rest timer as 30 more seconds of rest.
- Starting the next rest silences a ringing rest alarm; **+15 s** moves it; **Skip** cancels it. An alarm nobody stops rings for 5 minutes, then leaves a "Missed" notification.
- **Restarts and updates:** saved alarms are set again after the phone restarts or the app updates.
- **Phone settings guidance:** the screen lists anything that weakens the alarm (notifications off, "Alarms & reminders" off, full-screen alerts off on Android 14+, battery optimisation) with an **Allow** button opening the right settings page. If exact alarms are refused, the rest timer quietly falls back to its notification.
- New Android permissions (all for the alarm, all in the app's own manifest): exact alarms, foreground service (the type Android reserves for alarm apps), full-screen alerts, wake lock, start at boot, and asking to be exempt from battery optimisation (only when you tap Allow).

### Alarm sound and vibration — Phase A (Android foundation)

- **A small native Android module** (`modules/nya-alarm`, Kotlin) plays sound the way the clock app does: on the **alarm audio stream** (so it rings in silent and vibrate mode, and Do Not Disturb lets it through when the phone's DND allows alarms), looping until stopped, with the phone's **default alarm tone** (falling back to the ringtone, then the notification sound).
- **Vibration** repeats one-second pulses at **maximum strength** (amplitude 255 on phones that support it), marked as alarm vibration so the system doesn't mute it.
- **Volume**: "Phone" uses your alarm volume; 50/75/100% raise it for the alarm and put it back afterwards.
- **Profile → Alarm sound & vibration** shows the tone, the alarm volume and vibration support, has **Test alarm** / **Stop**, the Vibrate switch and the volume choice. A test stops by itself after 30 s, and when you leave the screen.
- Expo Go, iOS and web don't have the native part: the screen says so, and nothing else changes. The existing notifications are untouched; the alarm becomes an **opt-in per alert** in Phase B.
- **Android build check**: a new GitHub workflow compiles the native code on every push that changes it and reports compiler errors on the commit.

### Per-workout weight units (your request)

Gyms differ: some have kg plates, some lb, many mix kg dumbbells with lb plates.

- **Each workout has its own unit.** It starts as your default (Profile → Units & formulas → **Default weight unit**). Tap the **kg / lb** button at the top of a workout to switch that workout. Every weight in it switches: sets, "previous", suggestions, plate calculator.
- **One weight in the other unit:** the keypad has a **kg | lb** switch. Type `225` with **lb** selected in a kg workout and it shows `= 102.06 kg`, storing exactly 102.05828325 kg. An untouched value is converted when you switch (100 kg → 220.46 lb); digits you already typed keep their number in the new unit ("that 45 was lb").
- **Nothing is ever rounded away:** weights are stored in kg at full precision, and opening, switching and closing a cell without typing never rewrites it (this also fixed a latent rounding issue).
- **History and summaries show each workout in its own unit**; a past workout's ⋯ menu can switch it. Totals, charts and body measurements use your default unit.
- Synced, backed up and restored with the workout (new Supabase migration, see setup step 2).

### Phase 6: polish and testing

- **Performance** (measured with render-count tests):
  - The live workout's clock ticks in its own component: **0** exercise cards or set rows re-render per second (before: every card, every second).
  - Ticking one set re-renders **1** set row instead of all of them.
  - Long lists load a page at a time ("Show 30 more"): body measurements, all records, chart table views. The chart table used to overflow onto the content below it.
- **Errors are never silent:**
  - A crash screen (**Try again** / **Go to Home**) for the whole app, the tabs and the live workout.
  - A failed load shows a toast, and the workout, exercise and routine detail screens show the error with **Try again**.
- **Accessibility:**
  - Every text colour meets WCAG AA (4.5:1) on every background, checked by a test; the dim caption grey was raised.
  - An automated screen-reader audit of 12 screens: every control has a role and a name (two search boxes were fixed).
  - Large system text is respected; dense number cells are capped and shrink to fit.
  - Dialogs don't slide when Reduce motion is on.
- **Date and time picker** replaces typed "YYYY-MM-DD HH:mm" entry: calendar, hour and minute, no future times. Used for a past workout's start time and for measurement dates.
- **Branding:** a cat-and-barbell icon generated from one SVG (`assets/brand/mark.svg`, `npm run icons`): iOS icon, Android adaptive foreground/background/monochrome, splash mark and favicon.
- **Edge cases** covered by tests: workouts across midnight, accented and emoji text through CSV and backups, name limits. Two unused native packages removed.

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

`npm run verify`: **67 suites, 484 tests, all passing** (including the PostgreSQL suites). Typecheck, lint and formatting are clean.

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
| **Render performance**                 | `src/features/workout/renderPerformance.test.tsx`                                                                   | Live workout with 9 set rows: 0 card or row re-renders while the clock ticks; completing a set re-renders ≤ 3 rows (measured: 1)                                                                                                                                                                                                                                                                                                                                  |
| Error handling                         | `src/features/errors/Errors.test.tsx`                                                                               | A failing load shows the error, a toast and **Try again**, which recovers; the crash screen's Try again / Go to Home                                                                                                                                                                                                                                                                                                                                              |
| **Accessibility**                      | `src/ui/theme/contrast.test.ts`, `src/features/a11y/ScreensA11y.test.tsx`, `src/ui/overlays/OverlayHost.test.tsx`   | Contrast of every text/background pair; role and name of every control on 12 screens; dialogs drawn in the main window                                                                                                                                                                                                                                                                                                                                            |
| Date and time picker                   | `src/ui/overlays/DateTimeDialog.test.tsx`, `src/core/dates/dateTime.test.ts`                                        | Pick a day and time; future blocked; cancel; DST-safe combine and split                                                                                                                                                                                                                                                                                                                                                                                           |
| Paging, keyboard, edge cases           | `src/features/body/BodyPaging.test.tsx`, `src/ui/hooks/*.test.ts`, `tests/data/edgeCases.test.ts`                   | 75 measurements paged 30/30/15; keyboard overlap maths; midnight, international text, name limits                                                                                                                                                                                                                                                                                                                                                                 |
| Earlier phases                         | (all other suites)                                                                                                  | Units, schema, gate, repositories, plates, volume, rest timer, sessions, keypad, live workout UI, routines — all still passing                                                                                                                                                                                                                                                                                                                                    |

Further verification:

- **Native bundles** compile for iOS and Android with Supabase configured (Hermes, 8 MB each).
- **Phase 5 web smoke:** Profile explains sync isn't configured; workouts CSV and JSON backup download correctly; after logging another workout, **restoring the backup through the browser's file picker** leaves exactly the backed-up workout; the reminders screen explains they're phone notifications. Full smoke test passed 3 out of 3 runs, no console errors.
- **Web smoke test** (real Chromium) passed 3 out of 3 runs: Phase 2–3 flow, then History list and detail, calendar, Progress totals and charts, the "First workout" badge, and logging body weight; no console errors.
- **Screens checked visually:** Progress, History calendar, Records & badges, history detail, week overview, Home.
- **Feedback round:** the web smoke test also hides a Progress chart, reloads (still hidden), resets it, opens the week overview from Home and browses back a week, and selects the Custom exercise category. Passed with no console errors.

### Found during the alarm work

- **A rest timer could be lost right after completing a set:** the timer was saved only after its notification (or alarm) was scheduled, so an app killed, or a web page reloaded, in that moment came back without the rest. It is now saved first (regression test in `restTimerStore.test.ts`). The web smoke test still reloaded within a few milliseconds of completing a set, which can lose the write in progress on any storage; it now waits half a second first.
- **A snoozed rest alarm could be cancelled by reopening the app:** an expired timer cleaned up its delivered alert by id, and a snoozed rest alarm reuses that id. Expired alerts are no longer cancelled (tested in `deviceNotifier.test.ts`).

### Found while adding per-workout units

1. **A generated database migration would have deleted workout history.** For the new column, drizzle-kit produced a SQLite table rebuild whose `PRAGMA foreign_keys=OFF` has no effect inside the app's migration transaction, so dropping the old table would cascade-delete every exercise and set. It also copied a column that didn't exist yet. Replaced with a single `ALTER TABLE … ADD COLUMN`; `tests/data/migrationUpgrade.test.ts` upgrades a database with real data and checks nothing is lost.
2. **Rounding on an untouched cell:** the keypad compared values at 3 decimals while showing 2, so opening and closing a weight entered in the other unit (e.g. 225 lb = 102.0583 kg) would have rewritten it as 102.06 kg. It now compares at the precision shown.

### Bugs found and fixed during Phase 6

1. **The whole live workout re-rendered every second** (the clock lived in the screen component), and **all set rows re-rendered when one set was ticked**. Both are now measured by a test.
2. **The chart table view overflowed** its card with long histories (a fixed-height box that didn't scroll).
3. **Dim caption text failed contrast** (3.4–4.1:1); it is now at least 4.9:1.
4. Two search boxes had no screen-reader label.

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
3. **Badges** use metric thresholds (100/140/180 kg); pounds users see the equivalent in the description.
4. **Web** is still a development preview (COOP/COEP headers, one tab).
5. Reordering exercises uses up/down arrows rather than drag-and-drop (arrows also work better with a screen reader). Routine drafts are held in memory until saved.
6. **Keyboard handling, large text and screen readers are verified by tests and the web build only;** please check checklist items 6, 8, 28 and 29 on your phone.
7. `expo-doctor` passes 18 of 20 checks here; the other two need Expo's servers, which this environment can't reach.
8. **Sync has not run against a real Supabase project from here** (this environment can't reach supabase.com). The SQL and the whole sync protocol are tested on real PostgreSQL 16 with a small stand-in for Supabase's `auth` schema; the Supabase client calls are tested for their arguments. Please run checklist items 2–8 and 12.
9. **Last write wins uses each device's clock.** A phone whose clock is far behind loses conflicts (the tests show it then converges to the server copy instead of diverging).
10. **Two workouts in progress at the same time on two devices** both stay active after sync; finish one of them.
11. Two devices that each create a custom exercise with the same name while offline end up with two exercises of that name.
12. **Reminders and the Progress layout are per device** (not synced): notifications are scheduled by each phone's system.
13. Restoring a backup on a signed-in device: changes already in the account that are newer than the backup are kept.
14. Google and Apple sign-in are not included (they need developer accounts and OAuth setup; can be added later).
15. **Alarms on Android:** the tone list shows the phone's **built-in** sounds; your own music files would need a storage permission the app deliberately doesn't ask for (set one as the phone's alarm tone and choose "Phone default" instead). **Force stop** in Android settings cancels scheduled alarms until the app is opened again (Android's rule). Some phone makers (Xiaomi, Huawei, Oppo…) also stop apps in the background unless battery optimisation is off; the alarm screen's **Phone settings** list offers this. After a restart, alarms are set again once the phone has been unlocked. The native code is compiled on GitHub but **has not run on a real phone yet**: please run checklist sections I and J.
16. **If you publish to Google Play later:** the alarm uses Android's alarm-app permissions (exact alarms, full-screen alerts), which Play allows only for apps whose main purpose includes alarms or timers. A rest timer qualifies, but Play asks you to declare it. The GitHub APK is not affected.
17. **iOS can't play a looping alarm sound in silent mode from an ordinary app.** Phase D uses Apple's AlarmKit (iOS 26+); older iOS versions keep the normal notification sound.

## Remaining tasks

- **You:** connect a Supabase project (steps above) and run the [full device checklist](#full-device-checklist).
- **Me, after your checklist:** fix whatever it finds.
- **Optional next steps** (beyond the six phases): an installable build via EAS (needs an Apple Developer account for iOS), Google / Apple sign-in, drag-and-drop reordering, tablet layouts.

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
| 2026-12-02 | Weight unit stored per workout (`workout_sessions.unit`); weights stay canonical kg                             | A gym's plates decide the unit; switching is display-only, so no data is converted or lost                                                                   |
| 2026-12-02 | Hand-written SQLite migrations for column additions; generated rebuilds reviewed                                | Table rebuilds inside the migration transaction cascade-delete children (foreign keys can't be disabled there)                                               |
| 2026-11-01 | App dialogs drawn in the main window; native modal routes replaced by slide-up cards                            | iOS can't show root overlays above native modals; Android reports the keyboard only to the main window                                                       |
| 2026-11-01 | Long lists paged in-screen ("Show 30 more") rather than virtualised                                             | They sit inside scrolling screens with other content; paging keeps them fast and simple                                                                      |
| 2026-11-01 | In-app date-and-time picker instead of a native picker module                                                   | Same on iOS, Android and web; enforces "no future dates"; no extra native dependency                                                                         |
| 2026-10-31 | Body measurements stored canonically (kg, cm, %), shown in the user's unit                                      | Lossless switching between kg/cm and lb/in                                                                                                                   |
