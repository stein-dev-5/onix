// Adds the in-app APK updater to a generated Android project. The native
// sources live in ./apk-updater and are copied during `expo prebuild`.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');

const APK_MIME = 'application/vnd.android.package-archive';
const PROVIDER = 'androidx.core.content.FileProvider';

const FILE_PATHS_XML = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <external-files-path name="apk_downloads" path="Download/" />
  <files-path name="apk_internal" path="updates/" />
</paths>
`;

function ensurePermission(manifest) {
  manifest['uses-permission'] = manifest['uses-permission'] || [];
  if (!manifest['uses-permission'].some((p) => p.$?.['android:name'] === 'android.permission.REQUEST_INSTALL_PACKAGES')) {
    manifest['uses-permission'].push({
      $: { 'android:name': 'android.permission.REQUEST_INSTALL_PACKAGES' },
    });
  }
}

function ensurePackageQuery(manifest) {
  manifest.queries = manifest.queries || [];
  const query = manifest.queries[0] || { $: {}, intent: [] };
  query.intent = query.intent || [];
  const hasApkQuery = query.intent.some((intent) =>
    (intent.data || []).some((data) => data.$?.['android:mimeType'] === APK_MIME),
  );
  if (!hasApkQuery) {
    query.intent.push({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      data: [{ $: { 'android:mimeType': APK_MIME } }],
    });
  }
  manifest.queries[0] = query;
}

function ensureProvider(application) {
  application.provider = application.provider || [];
  if (application.provider.some((p) => p.$?.['android:name'] === PROVIDER)) return;
  application.provider.push({
    $: {
      'android:name': PROVIDER,
      'android:authorities': '${applicationId}.fileprovider',
      'android:exported': 'false',
      'android:grantUriPermissions': 'true',
    },
    'meta-data': [
      {
        $: {
          'android:name': 'android.support.FILE_PROVIDER_PATHS',
          'android:resource': '@xml/apk_file_paths',
        },
      },
    ],
  });
}

module.exports = function withApkUpdater(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    ensurePermission(manifest);
    ensurePackageQuery(manifest);
    const application = manifest.application?.[0];
    if (application) ensureProvider(application);
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const sourceDir = path.join(cfg.modRequest.projectRoot, 'plugins', 'apk-updater');
      const javaDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'onix',
        'ru',
        'apkupdater',
      );
      fs.mkdirSync(javaDir, { recursive: true });
      for (const file of ['ApkUpdaterModule.kt', 'ApkUpdaterPackage.kt', 'CallAudioModule.kt']) {
        fs.copyFileSync(path.join(sourceDir, file), path.join(javaDir, file));
      }

      const xmlDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'apk_file_paths.xml'), FILE_PATHS_XML);
      return cfg;
    },
  ]);

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('import onix.ru.apkupdater.ApkUpdaterPackage')) {
      contents = contents.replace(
        /(import expo\.modules\.ExpoReactHostFactory)/,
        '$1\nimport onix.ru.apkupdater.ApkUpdaterPackage',
      );
    }
    if (!contents.includes('add(ApkUpdaterPackage())')) {
      contents = contents.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{)/,
        '$1\n          add(ApkUpdaterPackage())',
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
};
