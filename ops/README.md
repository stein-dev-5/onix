# Оникс на Linux Mint и панель питания

Исходники проекта находятся на сервере в /opt/onix/source. Рабочие сборки размещены в /opt/onix/site, /opt/onix/admin и /opt/onix/bin. APK расположен в /opt/onix/ONIX.apk.

Служба onix-site.service обслуживает HTTPS и сайт через отдельный Nginx. Служба onix-backend.service запускает API, WebSocket и TURN. PostgreSQL работает локально. Конфигурация хранится в /opt/onix/.env, ключ Firebase — в /opt/onix/secrets. Эти файлы должны сохраняться при обновлениях.

Структура базы создаётся миграциями из onix-server/internal/db/migrations. Пользовательские данные хранятся в PostgreSQL и не входят в Git. Для резервной копии используется pg_dump базы onix, вместе с каталогами uploads и private.

В ops/home-power находятся исходники существующей панели VPS. Её рабочий каталог — /opt/home-power. При публикации сохраняются config.json, mint_key, known_hosts и журнал /var/lib/home-power/events.sqlite3. Команды onix-site-start, onix-backend-start, onix-site-stop и onix-backend-stop используют действующее SSH-соединение панели и управляют только двумя фиксированными службами. Состояние проверяется отдельно для каждой службы. Действия записываются в журнал панели.

Файл ops/linux/home-power-command устанавливается на домашнем сервере как /home/vendy/home-power-command. Его владельцем должен быть root, права — 755. Этот путь используется ограниченным SSH-ключом панели. Дополнительное правило /etc/sudoers.d/home-power-onix разрешает пользователю vendy только systemctl start/stop --no-block для onix-site.service и onix-backend.service.

Сертификат домена 45-67-193-199.sslip.io обновляется Certbot. Обработчик /etc/letsencrypt/renewal-hooks/deploy/onix-reload перезагружает конфигурацию работающей службы сайта после обновления сертификата.

Главная вкладка управляет питанием машины. Во вкладке «Майнкрафт» находится управление игровым сервером, во вкладке «Феникс» — запуск и выключение сайта и бэкенда. Нижняя панель прокручивается по горизонтали на телефонах.
