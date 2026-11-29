import hashlib
import hmac
import json
import logging
import secrets
import socket
import sqlite3
import subprocess
import threading
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT / 'config.json').read_text())
SESSIONS = {}
ATTEMPTS = {}
LOCK = threading.Lock()
ACTION_LOCK = threading.Lock()
LAST_ACTION = 0.0
STATUS_LOCK = threading.Lock()
STATUS_CACHE = {'expires': 0, 'data': None}
AUDIT_DB = Path('/var/lib/home-power/events.sqlite3')
SSH = ['ssh', '-i', str(ROOT / 'mint_key'), '-o', 'BatchMode=yes',
       '-o', 'ConnectTimeout=5', '-o', 'StrictHostKeyChecking=yes',
       '-o', 'UserKnownHostsFile=' + str(ROOT / 'known_hosts'),
       'vendy@' + CONFIG['home_address']]


def remote(command):
    return subprocess.run(SSH + [command], capture_output=True, text=True, timeout=9)


def minecraft_call(command, timeout=20):
    remote_command = {'status': 'mc-status', 'start': 'mc-on', 'stop': 'mc-off'}[command]
    result = subprocess.run(SSH + [remote_command], capture_output=True, text=True, timeout=timeout)
    if command == 'status':
        state = (result.stdout or '').strip() or 'unknown'
        detail = {
            'active': 'Мир запущен. Заходи на 45.67.193.199:25565',
            'activating': 'Запускается. Подожди, пока прогрузится мир',
            'deactivating': 'Останавливается',
            'inactive': 'Выключен. Игроки подключиться не смогут',
            'failed': 'Остановился с ошибкой',
        }.get(state, 'Не удалось прочитать состояние')
        return {'state': state, 'detail': detail}
    if result.returncode != 0:
        error = (result.stderr or result.stdout).strip()[:300] or 'Команда не выполнена'
        return {'ok': False, 'error': error}
    message = 'Minecraft запускается. Мир обычно открывается в течение минуты.' if command == 'start' else 'Minecraft останавливается.'
    return {'ok': True, 'message': message}


def onix_call(component, operation="status"):
    if component not in ('site', 'backend'):
        raise ValueError('Unknown Onix component')
    if operation not in ('status', 'start', 'stop'):
        raise ValueError('Unknown service operation')
    command = 'onix-' + component + '-' + operation
    result = remote(command)
    if result.returncode != 0:
        if operation != 'status':
            return {'ok': False, 'error': 'Не удалось выполнить команду службы Феникса'}
        return {'state': 'unknown', 'detail': 'Нет связи со службой'}
    if operation != 'status':
        verb = 'запуска' if operation == 'start' else 'выключения'
        return {'ok': True, 'message': 'Команда ' + verb + ' ' + ('сайта' if component == 'site' else 'бэкенда') + ' Феникса принята.'}
    state = result.stdout.strip()
    details = {
        'active': 'Работает',
        'activating': 'Запускается',
        'inactive': 'Остановлен',
        'deactivating': 'Останавливается',
        'failed': 'Ошибка запуска — проверьте журнал службы',
        'not-found': 'Служба ещё не установлена',
    }
    return {'state': state, 'detail': details.get(state, 'Не удалось прочитать состояние')}


def audit_event(action, address, detail):
    database = sqlite3.connect(AUDIT_DB, timeout=5)
    try:
        database.execute('INSERT INTO events (time, action, address, detail) VALUES (?, ?, ?, ?)',
                         (time.time(), action, address, detail))
        database.execute('DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY time DESC, id DESC LIMIT 2000)')
        database.commit()
    finally:
        database.close()


def recent_events():
    database = sqlite3.connect(AUDIT_DB, timeout=5)
    database.row_factory = sqlite3.Row
    try:
        rows = database.execute('SELECT time, action, address, detail FROM events ORDER BY time DESC, id DESC LIMIT 40').fetchall()
        return [dict(row) for row in rows]
    finally:
        database.close()


def status_snapshot():
    with STATUS_LOCK:
        if STATUS_CACHE['expires'] > time.monotonic():
            return STATUS_CACHE['data']
        status = {'state': 'unreachable', 'detail': 'Сервер выключен или недоступен по сети',
                  'wake_ready': CONFIG['wake_ready'], 'metrics': None}
        try:
            result = remote('metrics')
            if result.returncode == 0:
                metrics = json.loads(result.stdout)
                if not isinstance(metrics, dict) or 'uptime_seconds' not in metrics:
                    raise ValueError('Invalid metrics response')
                minutes = metrics['uptime_seconds'] // 60
                status.update(state='online', detail=f'Время работы: {minutes // 60} ч {minutes % 60} мин', metrics=metrics)
            elif result.returncode != 255:
                fallback = remote('status')
                if fallback.returncode == 0:
                    status.update(state='online', detail=fallback.stdout.strip(),
                                  metrics_error='Не удалось прочитать метрики сервера')
        except (OSError, ValueError, subprocess.TimeoutExpired):
            status['detail'] = 'Не удалось получить состояние сервера. Повторите обновление.'
        try:
            status['minecraft'] = minecraft_call('status', timeout=8)
        except (OSError, ValueError, json.JSONDecodeError, subprocess.TimeoutExpired):
            status['minecraft'] = {'state': 'unknown', 'detail': 'Не удалось узнать состояние Minecraft'}
        status['onix'] = {}
        for component in ('site', 'backend'):
            try:
                if status['state'] != 'online':
                    status['onix'][component] = {'state': 'unknown', 'detail': 'Домашний сервер недоступен'}
                    continue
                status['onix'][component] = onix_call(component)
            except (OSError, subprocess.TimeoutExpired):
                status['onix'][component] = {'state': 'unknown', 'detail': 'Нет связи с домашним сервером'}
        STATUS_CACHE.update(expires=time.monotonic() + 10, data=status)
        return status


class Handler(BaseHTTPRequestHandler):
    def client_address_text(self):
        return self.headers.get('X-Forwarded-For', self.client_address[0]).split(',')[0].strip()[:100]

    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def reply(self, code, body, content_type='application/json', cookie=None):
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(body)

    def session(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get('Cookie', ''))
        except Exception:
            return None, None
        token = cookie.get('home_session')
        token = token.value if token else ''
        with LOCK:
            session = SESSIONS.get(token)
            if session and session['expires'] > time.time():
                return token, session
            SESSIONS.pop(token, None)
        return None, None

    def do_GET(self):
        assets = {'/': ('index.html', 'text/html; charset=utf-8'),
                  '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
                  '/style.css': ('style.css', 'text/css; charset=utf-8'),
                  '/manifest.json': ('manifest.json', 'application/manifest+json'),
                  '/icon.png': ('icon.png', 'image/png')}
        if self.path in assets:
            filename, mime = assets[self.path]
            self.reply(200, (ROOT / filename).read_bytes(), mime)
            return
        _, session = self.session()
        if not session:
            self.reply(401, {'error': 'Нужно войти в панель'})
            return
        if self.path == '/api/session':
            self.reply(200, {'csrf': session['csrf']})
            return
        if self.path == '/api/events':
            self.reply(200, {'events': recent_events()})
            return
        if self.path != '/api/status':
            self.reply(404, {'error': 'Страница не найдена'})
            return
        self.reply(200, status_snapshot())

    def do_POST(self):
        global LAST_ACTION
        if self.headers.get('Origin') != CONFIG['origin']:
            self.reply(403, {'error': 'Недопустимый источник запроса'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 2048:
                raise ValueError()
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError()
        except (ValueError, json.JSONDecodeError):
            self.reply(400, {'error': 'Некорректный запрос'})
            return
        if self.path == '/api/login':
            self.login(data)
            return
        token, session = self.session()
        if not session:
            self.reply(401, {'error': 'Нужно войти в панель'})
            return
        if not hmac.compare_digest(self.headers.get('X-CSRF-Token', ''), session['csrf']):
            self.reply(403, {'error': 'Обновите страницу и повторите'})
            return
        if self.path == '/api/logout':
            with LOCK:
                SESSIONS.pop(token, None)
            audit_event('logout', self.client_address_text(), 'Выход из панели')
            self.reply(200, {'ok': True}, cookie='home_session=; Path=/power/; Secure; HttpOnly; SameSite=Strict; Max-Age=0')
            return
        if self.path != '/api/action' or data.get('action') not in ('on', 'off', 'restart', 'mc-on', 'mc-off', 'onix-site-start', 'onix-backend-start', 'onix-site-stop', 'onix-backend-stop'):
            self.reply(400, {'error': 'Неизвестная команда'})
            return
        action = data['action']
        with ACTION_LOCK:
            if time.monotonic() - LAST_ACTION < 10:
                self.reply(429, {'error': 'Подождите 10 секунд перед следующей командой'})
                return
            LAST_ACTION = time.monotonic()
            try:
                if action in ('onix-site-start', 'onix-backend-start', 'onix-site-stop', 'onix-backend-stop'):
                    component = 'site' if action.startswith('onix-site-') else 'backend'
                    operation = 'start' if action.endswith('-start') else 'stop'
                    result = onix_call(component, operation)
                    if result.get('ok') is False:
                        audit_event(action, self.client_address_text(), result['error'])
                        self.reply(502, {'error': result['error']})
                        return
                    audit_event(action, self.client_address_text(), result['message'])
                    STATUS_CACHE['expires'] = 0
                    self.reply(200, {'message': result['message']})
                    return
                if action in ('mc-on', 'mc-off'):
                    result = minecraft_call('start' if action == 'mc-on' else 'stop')
                    if result.get('ok') is False:
                        audit_event(action, self.client_address_text(), result.get('error') or 'Команда не выполнена')
                        self.reply(502, {'error': result.get('error') or 'Не удалось выполнить команду Minecraft'})
                        return
                    message = result.get('message') or 'Команда Minecraft принята.'
                    logging.info('Minecraft action: %s', action)
                    audit_event(action, self.client_address_text(), message)
                    STATUS_CACHE['expires'] = 0
                    self.reply(200, {'message': message})
                    return
                if action == 'on':
                    if not CONFIG['wake_ready']:
                        self.reply(503, {'error': 'Включение через интернет ещё настраивается'})
                        return
                    packet = b'\xff' * 6 + bytes.fromhex(CONFIG['mac'].replace(':', '')) * 16
                    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
                        for _ in range(3):
                            udp.sendto(packet, (CONFIG['home_address'], CONFIG['wake_port']))
                    message = 'Команда включения отправлена. Загрузка обычно занимает около минуты.'
                else:
                    result = remote(action)
                    if result.returncode != 0:
                        audit_event(action, self.client_address_text(), 'Не удалось подтвердить команду')
                        self.reply(502, {'error': 'Не удалось подтвердить команду. Обновите состояние сервера.'})
                        return
                    message = 'Команда выключения принята.' if action == 'off' else 'Команда перезагрузки принята.'
                logging.info('Power action: %s', action)
                audit_event(action, self.client_address_text(), message)
                STATUS_CACHE['expires'] = 0
                self.reply(200, {'message': message})
            except (OSError, subprocess.TimeoutExpired, ValueError):
                if action.startswith('onix-'):
                    audit_event(action, self.client_address_text(), 'Ошибка связи со службой Феникса')
                    self.reply(502, {'error': 'Не удалось связаться с домашним сервером'})
                elif action in ('mc-on', 'mc-off'):
                    audit_event(action, self.client_address_text(), 'Ошибка управления Minecraft')
                    self.reply(502, {'error': 'Не удалось связаться с управлением Minecraft'})
                else:
                    audit_event(action, self.client_address_text(), 'Ошибка связи с домашним сервером')
                    self.reply(502, {'error': 'Ошибка связи с домашним сервером'})

    def login(self, data):
        address = self.client_address_text()
        now = time.time()
        with LOCK:
            for key in list(ATTEMPTS):
                if now - ATTEMPTS[key]['time'] > 900:
                    del ATTEMPTS[key]
            for key in list(SESSIONS):
                if SESSIONS[key]['expires'] < now:
                    del SESSIONS[key]
            entry = ATTEMPTS.get(address, {'count': 0, 'time': now})
            if entry['count'] >= 8 or len(ATTEMPTS) >= 4096:
                self.reply(429, {'error': 'Слишком много попыток. Повторите через 15 минут.'})
                return
            entry['count'] += 1
            ATTEMPTS[address] = entry
        password = data.get('password', '')
        if not isinstance(password, str) or len(password) > 256:
            self.reply(401, {'error': 'Неверный пароль'})
            return
        digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(CONFIG['salt']), n=16384, r=8, p=1).hex()
        if not hmac.compare_digest(digest, CONFIG['password_hash']):
            audit_event('login_failed', address, 'Неверный пароль панели')
            self.reply(401, {'error': 'Неверный пароль'})
            return
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        with LOCK:
            ATTEMPTS.pop(address, None)
            if len(SESSIONS) >= 1024:
                SESSIONS.pop(next(iter(SESSIONS)))
            SESSIONS[token] = {'csrf': csrf, 'expires': now + 30 * 86400}
        audit_event('login', address, 'Вход в панель')
        self.reply(200, {'csrf': csrf}, cookie=f'home_session={token}; Path=/power/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000')


if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(message)s')
    AUDIT_DB.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(AUDIT_DB) as database:
        database.execute('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, time REAL NOT NULL, action TEXT NOT NULL, address TEXT NOT NULL, detail TEXT NOT NULL)')
    ThreadingHTTPServer(('172.18.0.1', 8766), Handler).serve_forever()
