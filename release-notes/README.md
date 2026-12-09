# Release notes

The text of each GitHub release. When the **Android APK** workflow publishes version `X`
(the `"version"` in `app.json`), it uses `release-notes/X.md`, then adds the install
instructions and GitHub's "Full Changelog" link itself.

To release a new version:

1. Change `"version"` in `app.json` (for example `1.2` → `1.3`).
2. Add `release-notes/1.3.md`: what's new, what changed, what's fixed. Write it for people
   using the app, not for developers. Don't add install steps; the workflow does that.
3. Run **Actions → Android APK → Run workflow** with **Publish** ticked.

If the file is missing, the release still goes out, with only the install instructions and a
warning on the workflow run; add the text later with **Edit release** on GitHub.
