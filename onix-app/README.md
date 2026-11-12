# Феникс — мобильное приложение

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

По умолчанию используется production API `https://45-67-193-199.sslip.io`.
Для локальной разработки укажите `EXPO_PUBLIC_API_URL=http://10.0.2.2:8080` в эмуляторе
или IP компьютера в локальной сети на реальном телефоне. Для HTTP в development-сборке
потребуется временно включить `usesCleartextTraffic`; в публичном APK он отключён.

Firebase: пакет Android — `onix.ru`, конфиг `google-services.json` лежит в корне.

## Фирменный знак

Векторный оригинал логотипа — `assets/phoenix-mark.svg`. После его изменения PNG-иконки
приложения, splash и assets сайта пересоздаются одной командой (нужен Python + Pillow):

```bash
python scripts/generate-brand-assets.py
```

## Релизный APK

```bash
bash scripts/build-apk.sh     # → android/app/build/outputs/apk/release/app-release.apk
# Windows PowerShell:
powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1
```

- Релизный скрипт принудительно использует `https://45-67-193-199.sslip.io`, игнорируя локальный `.env`.
  Для staging можно задать `RELEASE_API_URL` и `RELEASE_UPDATE_URL` перед запуском.
- Подпись: ключ `credentials/onix-release.jks`, пароли — `credentials/release.properties` (папка в .gitignore).
  **Сохраните её резервную копию** — без этого ключа нельзя выпускать обновления того же приложения.
- Публичный APK использует только HTTPS (`usesCleartextTraffic: false`).
- Архитектуры: `arm64-v8a` и `armeabi-v7a`.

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
