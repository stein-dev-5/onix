// Signs Android release builds with the Onix upload key when these Gradle
// properties are provided (e.g. as ORG_GRADLE_PROJECT_* env vars or in
// ~/.gradle/gradle.properties), and falls back to the debug key otherwise:
//   ONIX_UPLOAD_STORE_FILE, ONIX_UPLOAD_STORE_PASSWORD, ONIX_UPLOAD_KEY_ALIAS, ONIX_UPLOAD_KEY_PASSWORD
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// onix-release-signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (gradle.includes(MARK)) return cfg;

    gradle = gradle.replace(
      /signingConfigs\s*\{/,
      `signingConfigs { ${MARK}
        release {
            if (project.hasProperty('ONIX_UPLOAD_STORE_FILE')) {
                storeFile file(ONIX_UPLOAD_STORE_FILE)
                storePassword ONIX_UPLOAD_STORE_PASSWORD
                keyAlias ONIX_UPLOAD_KEY_ALIAS
                keyPassword ONIX_UPLOAD_KEY_PASSWORD
            }
        }`,
    );
    gradle = gradle.replace(
      /(release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug/,
      `$1signingConfig project.hasProperty('ONIX_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
    );
    if (!gradle.includes("signingConfigs.release : signingConfigs.debug")) {
      throw new Error('withReleaseSigning: could not find the release buildType signingConfig');
    }
    cfg.modResults.contents = gradle;
    return cfg;
  });
};
