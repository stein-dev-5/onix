# ONIX — сервер (Go)

REST + WebSocket API для мобильного приложения, сайта и админ-панели (`../onix-admin`).
Go 1.27, PostgreSQL 17, chi, pgx, JWT, WebRTC (сигналинг по WebSocket, медиа напрямую между собеседниками), Firebase Cloud Messaging.

## Запуск локально

```bash
cp .env.example .env            # заполнить JWT_SECRET (от 32 символов)
docker compose up -d            # PostgreSQL (или свой Postgres: onix/onix@localhost:5432/onix)
go run ./cmd/server             # миграции применяются автоматически
go run ./cmd/server create-admin -email you@company.ru -name "Имя"   # пароль спросит в консоли
```

Админ-панель: `cd ../onix-admin && npm run build`, затем `ADMIN_DIR=../onix-admin/dist` — панель откроется на `/admin`.

На этой машине Postgres стоит без Docker, в `%LOCALAPPDATA%\onix-pg`:

```bash
"$LOCALAPPDATA/onix-pg/pgsql/bin/pg_ctl.exe" -D "$LOCALAPPDATA/onix-pg/data" -l "$LOCALAPPDATA/onix-pg/pg.log" start
```

## Тесты

```bash
go test ./...                                                        # юнит-тесты
TEST_DATABASE_URL=postgres://onix:onix@localhost:5432/onix_test?sslmode=disable go test ./...   # + биллинг и присутствие с БД
node scripts/smoke.mjs                                               # e2e против запущенного сервера (+ админка, если есть .admin-credentials.local)
```

## Устройство

```
cmd/server            точка входа, graceful shutdown
internal/config       настройки из env / .env
internal/db           пул PostgreSQL и встроенные миграции (migrations/*.sql)
internal/store        весь SQL
internal/auth         JWT (HS256) и bcrypt
internal/calls        жизненный цикл звонка, посекундный биллинг, ретрансляция WebRTC-сигналов
internal/presence     автоматический «не в сети»
internal/realtime     WebSocket-хаб событий
internal/push         FCM-уведомления о входящих звонках
internal/api          HTTP-роутер и обработчики
```

### Звонок

1. Клиент `POST /v1/calls {operatorId, kind}` → `ringing`, оба участника получают ICE-серверы. Offer, answer и ICE идут по WebSocket только между ними.
   Оператору уходит WS-событие `call.incoming` и push.
2. Оператор `POST /v1/calls/{id}/accept` → `active`. Списание **посекундное**: каждую секунду
   (`BILLING_INTERVAL`) сервер доводит оплату до текущей секунды. Стоимость = ⌈цена_за_минуту × секунды / 60⌉
   копеек — округление не накапливается. Обоим приходит `call.billed` (клиенту — с балансом и `secondsLeft`).
   Для старта звонка на балансе должно хватать на `MIN_START_SECONDS` (по умолчанию 60).
3. Кончились деньги → `ended` (`insufficient_funds`). Никто не ответил за `RING_TIMEOUT` → `missed`.
4. Любая сторона `POST /v1/calls/{id}/end` — перед закрытием доплачиваются секунды с последнего тика.
5. Клиент может оставить отзыв (1–5 звёзд) на оплаченный звонок — рейтинг оператора пересчитывается.
6. Любая сторона может подать жалобу на завершённый звонок — она попадает в очередь админки.

### Журнал звонка (для поддержки)

Таблица `call_events`: сервер пишет создание, доставку вызова (WebSocket и push), принятие/отказ, «Завершить»,
причину окончания, нехватку денег, ошибки списания, перезапуск, действия админа. Приложения добавляют свои
события через `POST /v1/calls/{id}/events`: экран открыт/закрыт, подключение WebRTC и ошибки, нет доступа
к микрофону/камере, собеседник появился/пропал, приложение свёрнуто. Не больше 100 событий на участника.

### Автоматический «не в сети»

Специалиста снимают с линии, если его приложение не подключено дольше `OFFLINE_GRACE` (3 мин; во время
звонка не трогаем) или он пропустил `MISSED_CALLS_LIMIT` звонков подряд (2). Он получает push и WS-событие
`operator.auto_offline` с причиной; решение пишется в `audit_log`.

### Модерация

Блокировка сразу закрывает доступ (все запросы и WebSocket → 403 `blocked`), рвёт соединения, завершает
звонки и снимает специалиста с линии. Возврат по звонку идёт клиенту на баланс, доля специалиста
уменьшается пропорционально; вернуть больше оплаченного нельзя. Все действия админов — в `audit_log`.

Списание — одна транзакция: баланс клиента ↓, доход оператора ↑ (минус `PLATFORM_FEE_PERCENT`),
итог звонка ↑, строка в истории операций. Два одновременных звонка у одного человека запрещены
уникальным индексом в БД.

### API

| Метод | Путь | Кто |
|---|---|---|
| POST | `/v1/auth/register`, `/v1/auth/login` | все |
| GET/PATCH | `/v1/me` · POST `/v1/me/avatar` · POST `/v1/me/devices` | вошедшие |
| PUT | `/v1/me/online`, `/v1/me/price` | оператор |
| GET | `/v1/operators` (`?category=&online=true&favorites=true`), `/v1/operators/{id}`, `/v1/operators/{id}/reviews` | вошедшие |
| PUT/DELETE | `/v1/operators/{id}/favorite` | клиент |
| POST | `/v1/calls/{id}/review` | клиент |
| GET/POST | `/v1/wallet`, `/v1/wallet/transactions`, `/v1/wallet/topup` | клиент |
| POST | `/v1/calls` | клиент |
| POST | `/v1/calls/{id}/accept`, `/decline` | оператор |
| POST/GET | `/v1/calls/{id}/end`, `/join`, `/v1/calls`, `/v1/calls/{id}` | участники |
| POST | `/v1/calls/{id}/report`, `/v1/calls/{id}/events` | участники |
| GET | `/v1/lessons` | все |
| GET | `/v1/admin/stats`, `/users`, `/users/{id}`, `/calls`, `/calls/{id}`, `/reports`, `/audit` | админ |
| POST | `/v1/admin/users/{id}/block`, `/unblock`, `/balance`, `/offline` | админ |
| POST | `/v1/admin/calls/{id}/end`, `/refund` · `/v1/admin/reports/{id}/resolve` · `/v1/admin/lessons` (+DELETE) | админ |
| GET | `/v1/ws?token=…` | WebSocket событий |

Ошибки: `{"error": {"code": "...", "message": "текст для пользователя"}}`. Деньги — в копейках.

## До продакшна

- **APK**: положить подписанный файл на сервер и указать путь в `APK_PATH` (например,
  `C:\fenix\ONIX.apk`). Тогда `GET /download/android` отдаёт его с корректным
  `Content-Type` и поддерживает докачку. Манифест обновления лежит в статике сайта:
  `onix-site/public/downloads/android.json`.
- **Push**: положить JSON сервисного аккаунта Firebase (Project settings → Service accounts →
  Generate new private key) и указать путь в `FIREBASE_CREDENTIALS_FILE`. `google-services.json` для этого не подходит — он для приложения.
- **Оплата**: подключить эквайринг (ЮKassa / CloudPayments / T-Bank) с зачислением по вебхуку; `DEV_TOPUP=false`.
- **HTTPS** (reverse proxy; он должен перезаписывать `X-Forwarded-For`, иначе лимит на `/auth/*` можно обойти), refresh-токены, хранилище аватаров (S3), 2FA для админов.

## Встроенный TURN для звонков между сетями

`TURN_PUBLIC_IP` включает встроенный Pion TURN. Укажите публичный IPv4, `TURN_USERNAME`, случайный `TURN_CREDENTIAL` и `TURN_URL` с двумя адресами:
`turn:PUBLIC_IP:3478?transport=udp,turn:PUBLIC_IP:3478?transport=tcp`.
Без `TURN_PUBLIC_IP` встроенный сервер выключен, а `TURN_URL` может указывать на внешнего провайдера.

Откройте TCP/UDP 3478 и UDP 49160–49260. Если Windows находится за NAT, направьте эти порты с публичного адреса на внутренний IP Windows, сохранив номера портов. Одного правила брандмауэра Windows недостаточно.
TURN требует авторизацию и запрещает ретрансляцию на private/loopback/link-local адреса.
Для сетей, блокирующих обычный TURN, нужен внешний TURN/TLS-провайдер либо отдельная настройка TLS; встроенный сервер обслуживает UDP/TCP, без TLS.
