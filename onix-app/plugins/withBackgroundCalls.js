const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withAppBuildGradle } = require('expo/config-plugins');
module.exports = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const m = cfg.modResults.manifest;
    m.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    m['uses-permission'] ||= [];
    for (const name of [
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_MICROPHONE',
      'FOREGROUND_SERVICE_CAMERA',
      'WAKE_LOCK',
      'USE_FULL_SCREEN_INTENT',
    ]) {
      const full = 'android.permission.' + name;
      if (!m['uses-permission'].some((p) => p.$['android:name'] === full))
        m['uses-permission'].push({ $: { 'android:name': full } });
    }
    const app = m.application[0];
    app.service ||= [];
    app.receiver ||= [];
    app.activity ||= [];
    const services = [
      {
        $: {
          'android:name': 'expo.modules.notifications.service.ExpoFirebaseMessagingService',
          'tools:node': 'remove',
        },
      },
      {
        $: { 'android:name': 'onix.ru.calls.CallFirebaseService', 'android:exported': 'false' },
        'intent-filter': [
          {
            $: { 'android:priority': '10' },
            action: [{ $: { 'android:name': 'com.google.firebase.MESSAGING_EVENT' } }],
          },
        ],
      },
      {
        $: {
          'android:name': 'onix.ru.calls.CallSessionService',
          'android:exported': 'false',
          'android:stopWithTask': 'false',
          'android:foregroundServiceType': 'microphone|camera',
        },
      },
    ];
    for (const service of services) {
      app.service = app.service.filter((s) => s.$['android:name'] !== service.$['android:name']);
      app.service.push(service);
    }
    if (!app.receiver.some((r) => r.$['android:name'] === 'onix.ru.calls.CallActionReceiver'))
      app.receiver.push({
        $: { 'android:name': 'onix.ru.calls.CallActionReceiver', 'android:exported': 'false' },
      });
    if (!app.activity.some((a) => a.$['android:name'] === 'onix.ru.calls.IncomingCallActivity'))
      app.activity.push({
        $: {
          'android:name': 'onix.ru.calls.IncomingCallActivity',
          'android:exported': 'false',
          'android:excludeFromRecents': 'true',
          'android:launchMode': 'singleTop',
          'android:theme': '@android:style/Theme.Material.NoActionBar',
          'android:showWhenLocked': 'true',
          'android:turnScreenOn': 'true',
        },
      });
    return cfg;
  });
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const source = path.join(cfg.modRequest.projectRoot, 'plugins', 'calls');
      const dest = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'onix',
        'ru',
        'calls',
      );
      fs.mkdirSync(dest, { recursive: true });
      for (const file of fs.readdirSync(source).filter((f) => f.endsWith('.kt')))
        fs.copyFileSync(path.join(source, file), path.join(dest, file));
      return cfg;
    },
  ]);
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('// Fenix native call notifications'))
      cfg.modResults.contents +=
        '\n// Fenix native call notifications\ndependencies {\n implementation("androidx.core:core:1.17.0")\n implementation("com.google.firebase:firebase-messaging:25.0.1")\n}\n';
    return cfg;
  });
};
module.exports.syncSources = (projectRoot) => {
  const source = path.join(projectRoot, 'plugins', 'calls');
  const dest = path.join(projectRoot, 'android', 'app', 'src', 'main', 'java', 'onix', 'ru', 'calls');
  fs.mkdirSync(dest, { recursive: true });
  for (const file of fs.readdirSync(source).filter((f) => f.endsWith('.kt')))
    fs.copyFileSync(path.join(source, file), path.join(dest, file));
};
