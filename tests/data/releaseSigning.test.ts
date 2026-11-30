/**
 * The config plugin that makes GitHub-built APKs use the app's own signing key.
 * Runs against the app/build.gradle Expo SDK 58 generates (tests/fixtures).
 */
import fs from 'node:fs';
import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyReleaseSigning } = require('../../plugins/withReleaseSigning.cjs') as {
  applyReleaseSigning: (gradle: string) => string;
};

const generated = fs.readFileSync(
  path.join(__dirname, '../fixtures/expo58-app.build.gradle'),
  'utf8',
);

describe('release signing plugin', () => {
  const out = applyReleaseSigning(generated);
  const buildTypes = out.slice(out.indexOf('buildTypes {'));

  it('adds a release signing config read from the environment', () => {
    expect(out).toContain("storeFile file(System.getenv('NYA_UPLOAD_STORE_FILE'))");
    expect(out).toContain("keyAlias System.getenv('NYA_UPLOAD_KEY_ALIAS')");
    // The debug config is untouched.
    expect(out).toContain("storeFile file('debug.keystore')");
  });

  it('release builds use it only when a key is provided; debug builds keep the debug key', () => {
    const release = buildTypes.slice(buildTypes.indexOf('release {'));
    expect(release).toMatch(
      /^release \{[\s\S]*?signingConfig System\.getenv\('NYA_UPLOAD_STORE_FILE'\) \? signingConfigs\.release : signingConfigs\.debug/,
    );
    const debug = buildTypes.slice(buildTypes.indexOf('debug {'), buildTypes.indexOf('release {'));
    expect(debug).toContain('signingConfig signingConfigs.debug');
  });

  it('takes versionCode from the build number, defaulting to app.json', () => {
    expect(out).toContain("versionCode((System.getenv('NYA_VERSION_CODE') ?: '1').toInteger())");
    expect(out).not.toMatch(/versionCode 1\b/);
  });

  it('is idempotent and fails loudly if Expo changes the template', () => {
    expect(applyReleaseSigning(out)).toBe(out);
    expect(() => applyReleaseSigning('android { }')).toThrow(/not found/);
  });
});
