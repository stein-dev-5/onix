#Requires -Version 5.1
# Builds a signed production APK without inheriting a developer LAN API URL.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot' }
$env:NODE_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = if ($env:RELEASE_API_URL) { $env:RELEASE_API_URL } else { 'https://fenix.80-71-224-68.sslip.io' }
$env:EXPO_PUBLIC_UPDATE_URL = if ($env:RELEASE_UPDATE_URL) { $env:RELEASE_UPDATE_URL } else { 'https://fenix.80-71-224-68.sslip.io/downloads/android.json' }

if (-not (Test-Path "$env:ANDROID_HOME\platforms")) { throw "Android SDK not found: $env:ANDROID_HOME" }
if (-not (Test-Path '.\credentials\release.properties')) { throw 'credentials/release.properties is missing' }
Get-Content '.\credentials\release.properties' | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    [Environment]::SetEnvironmentVariable("ORG_GRADLE_PROJECT_$($matches[1].Trim())", $matches[2], 'Process')
  }
}

if (-not (Test-Path '.\android')) {
  & npx.cmd expo prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'expo prebuild failed' }
}
$sdkPath = $env:ANDROID_HOME.Replace('\', '\\')
Set-Content -Path '.\android\local.properties' -Value "sdk.dir=$sdkPath" -Encoding Ascii

# A stale generated project must never publish a new manifest for an old APK.
$config = Get-Content '.\app.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$gradleConfig = Get-Content '.\android\app\build.gradle' -Raw
if ($gradleConfig -notmatch ('versionCode\s+' + $config.expo.android.versionCode + '\b') -or
    $gradleConfig -notmatch ('versionName\s+"' + [regex]::Escape($config.expo.version) + '"')) {
  throw 'Android version differs from app.json. Run: npx expo prebuild --platform android --no-install'
}
foreach ($key in @('ONIX_UPLOAD_STORE_FILE','ONIX_UPLOAD_STORE_PASSWORD','ONIX_UPLOAD_KEY_ALIAS','ONIX_UPLOAD_KEY_PASSWORD')) {
  if (-not [Environment]::GetEnvironmentVariable("ORG_GRADLE_PROJECT_$key", 'Process')) { throw "Missing signing property: $key" }
}

# Copy maintained native call sources through the config plugin for incremental builds.
& node -e "require('./plugins/withBackgroundCalls').syncSources(process.cwd())"
if ($LASTEXITCODE -ne 0) { throw 'Native call source synchronization failed' }

Push-Location '.\android'
try {
  & .\gradlew.bat assembleRelease --no-daemon
  if ($LASTEXITCODE -ne 0) { throw "Gradle assembleRelease failed with exit code $LASTEXITCODE" }
} finally {
  Pop-Location
}
$apk = Resolve-Path '.\android\app\build\outputs\apk\release\app-release.apk'
Write-Output "APK: $apk"
Write-Output "API: $env:EXPO_PUBLIC_API_URL"
