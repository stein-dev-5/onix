#!/usr/bin/env bash
# Builds a signed release APK: android/app/build/outputs/apk/release/app-release.apk
# Needs: JDK 17, Android SDK (ANDROID_HOME), credentials/release.properties + keystore.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${ANDROID_HOME:=$LOCALAPPDATA/Android/Sdk}"
: "${JAVA_HOME:=/c/Program Files/Microsoft/jdk-17.0.18.8-hotspot}"
export ANDROID_HOME JAVA_HOME

# Expose signing values to Gradle as project properties without writing them into android/.
while IFS='=' read -r key value; do
  [[ -z "$key" || "$key" == \#* ]] && continue
  export "ORG_GRADLE_PROJECT_${key}=${value}"
done < credentials/release.properties

[ -d android ] || npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease --no-daemon
echo "APK: $(pwd)/app/build/outputs/apk/release/app-release.apk"
