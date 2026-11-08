# ONIX — мобильное приложение

Сервис помощи «Феникс»: психологи, коучи, мастера по дому. Звонки и видео через WebRTC.
React Native + Expo SDK 57 (TypeScript), один код для Android и iOS. Сервер — `../onix-server` (Go).

## Запуск

```bash
npm install
cp .env.example .env        # EXPO_PUBLIC_API_URL — адрес Go-сервера
npx expo start              # интерфейс в Expo Go (без звука/видео и push)
npx expo run:android        # dev-сборка: звонки WebRTC + push (нужен Android SDK)
# или без Android Studio:
npx eas-cli@latest build --profile development --platform android
```

Адрес сервера по умолчанию: эмулятор Android — `http://10.0.2.2:8080`, веб/iOS — `http://localhost:8080`.
Для реального телефона укажите IP компьютера в сети, например `EXPO_PUBLIC_API_URL=http://192.168.1.10:8080`.

Firebase: пакет Android — `onix.ru`, конфиг `google-services.json` лежит в корне.

## Релизный APK

```bash
bash scripts/build-apk.sh     # → android/app/build/outputs/apk/release/app-release.apk
```

- Адрес сервера берётся из `.env` (`EXPO_PUBLIC_API_URL`) в момент сборки.
- Подпись: ключ `credentials/onix-release.jks`, пароли — `credentials/release.properties` (папка в .gitignore).
  **Сохраните её резервную копию** — без этого ключа нельзя выпускать обновления того же приложения.
- Сейчас разрешён HTTP без TLS (`usesCleartextTraffic` в `app.json`) — только для теста в локальной сети.
  Для продакшна: сервер за HTTPS и `usesCleartextTraffic: false`.
- Архитектура — только `arm64-v8a` (все современные телефоны); для старых 32-битных добавьте `armeabi-v7a` в `buildArchs`.

## Обновления APK

В приложении есть собственный updater: при запуске оно читает
`https://45-67-193-199.sslip.io/downloads/android.json`, сравнивает `versionCode`
и предлагает скачать новый APK. Загрузка идёт через системный `DownloadManager`,
файл проверяется по SHA-256 и открывается системным установщиком Android.
Первую тестовую версию нужно установить вручную; дальше обновления приходят из
самого приложения (пользователь подтверждает установку в системном диалоге).

Выпуск новой версии:

1. Поднять `expo.version` и `expo.android.versionCode` в `app.json`, а также
   `versionName`/`versionCode` в `android/app/build.gradle` (если папка уже есть).
2. Собрать APK: `bash scripts/build-apk.sh`.
3. Пересчитать манифест:
   ```bash
   cd ../onix-site
   npm run publish:apk
   ```
4. Выложить APK на сервер по пути из `APK_PATH` и задеплоить обновлённый
   `onix-site/public/downloads/android.json` вместе с сайтом.

Нативные исходники updater лежат в `plugins/apk-updater`, а
`plugins/withApkUpdater.js` добавляет их, разрешение `REQUEST_INSTALL_PACKAGES`
и `FileProvider` при `expo prebuild`. Поэтому папку `android/` можно
регенерировать, не теряя обновления.

## Структура

```
src/
  app/                 экраны (Expo Router, файл = маршрут)
    (auth)/            приветствие, вход, регистрация с выбором роли
    client/            вкладки клиента: специалисты, кошелёк, уроки, профиль
    operator/          вкладки оператора: главная (в сети / цена), сессии, профиль
    specialist/[id]    карточка специалиста + кнопки звонка
    incoming/[id]      входящий звонок у оператора
    call/[id]          экран звонка (WebRTC), статус и списания — с сервера
    topup, edit-profile, lesson/[id]
  components/          стеклянная дизайн-система (GlassCard, GlassButton, GlassTabBar…)
  services/http.ts     fetch + JWT в SecureStore
  services/api.ts      все запросы к серверу
  services/realtime.ts WebSocket событий с автопереподключением
  services/push.ts     FCM-токен и нажатия на уведомления
  services/useWebRTCCall.ts  звонок через RTCPeerConnection
  store/auth.tsx       сессия пользователя, баланс в реальном времени
  theme.ts             цвета, радиусы, типографика
```
