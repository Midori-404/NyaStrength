/**
 * Expo config plugin: sign Android release builds with the app's own upload key and stamp
 * an increasing versionCode, when the build provides them through environment variables
 * (the GitHub workflow does; see .github/workflows/android-apk.yml):
 *
 *   NYA_UPLOAD_STORE_FILE, NYA_UPLOAD_STORE_PASSWORD, NYA_UPLOAD_KEY_ALIAS,
 *   NYA_UPLOAD_KEY_PASSWORD   → release signing (otherwise the debug key, as before)
 *   NYA_VERSION_CODE          → android versionCode (otherwise the value from app.json)
 *
 * Without these variables nothing changes, so local and EAS builds behave as before.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// nyastrength: release signing';

function applyReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;

  // 1. The release build type uses the release key when one is provided.
  const releaseUsesDebug =
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!releaseUsesDebug.test(gradle)) {
    throw new Error('withReleaseSigning: release signingConfig not found in app/build.gradle');
  }
  let out = gradle.replace(
    releaseUsesDebug,
    "$1signingConfig System.getenv('NYA_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
  );

  // 2. A release signing config read from the environment.
  const signingConfigs = /signingConfigs\s*\{/;
  if (!signingConfigs.test(out)) {
    throw new Error('withReleaseSigning: signingConfigs block not found in app/build.gradle');
  }
  out = out.replace(
    signingConfigs,
    `signingConfigs {
        ${MARKER}
        release {
            if (System.getenv('NYA_UPLOAD_STORE_FILE')) {
                storeFile file(System.getenv('NYA_UPLOAD_STORE_FILE'))
                storePassword System.getenv('NYA_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('NYA_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('NYA_UPLOAD_KEY_PASSWORD')
            }
        }`,
  );

  // 3. versionCode from the build number, so each new APK installs as an update.
  out = out.replace(
    /versionCode (\d+)/,
    "versionCode((System.getenv('NYA_VERSION_CODE') ?: '$1').toInteger())",
  );
  return out;
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    if (c.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning: only Groovy build.gradle is supported');
    }
    c.modResults.contents = applyReleaseSigning(c.modResults.contents);
    return c;
  });
}

module.exports = withReleaseSigning;
module.exports.applyReleaseSigning = applyReleaseSigning;
