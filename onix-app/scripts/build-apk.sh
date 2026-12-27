#!/usr/bin/env bash
# Builds a signed release APK: android/app/build/outputs/apk/release/app-release.apk
# Needs: JDK 17, Android SDK (ANDROID_HOME), credentials/release.properties + keystore.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${ANDROID_HOME:=$LOCALAPPDATA/Android/Sdk}"
: "${JAVA_HOME:=/c/Program Files/Microsoft/jdk-17.0.18.8-hotspot}"
export ANDROID_HOME JAVA_HOME

# Never embed a developer's LAN .env value into a public release.
export NODE_ENV=production
export EXPO_PUBLIC_API_URL="${RELEASE_API_URL:-https://fenix.80-71-224-68.sslip.io}"
export EXPO_PUBLIC_UPDATE_URL="${RELEASE_UPDATE_URL:-https://fenix.80-71-224-68.sslip.io/downloads/android.json}"

# Expose signing values to Gradle as project properties without writing them into android/.
while IFS='=' read -r key value; do
  [[ -z "$key" || "$key" == \#* ]] && continue
  export "ORG_GRADLE_PROJECT_${key}=${value}"
done < credentials/release.properties

[ -d android ] || npx expo prebuild --platform android --no-install
node -e "require('./plugins/withBackgroundCalls').syncSources(process.cwd())"
cd android
./gradlew assembleRelease --no-daemon
echo "APK: $(pwd)/app/build/outputs/apk/release/app-release.apk"
