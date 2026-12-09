/**
 * Every app version has its release text (release-notes/<version>.md), which the Android APK
 * workflow publishes. Install steps are added by the workflow, so the file must not repeat them.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo.version;

it(`has release notes for the current version (${version})`, () => {
  const file = path.join(root, 'release-notes', `${version}.md`);
  expect(fs.existsSync(file)).toBe(true);
  const text = fs.readFileSync(file, 'utf8');
  expect(text).toMatch(new RegExp(`^## What's new in ${version.replace('.', '\\.')}`));
  expect(text).not.toMatch(/^### Install/m);
});
