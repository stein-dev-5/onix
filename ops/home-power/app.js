let csrf = '';
let busy = false;
let checking = false;
let latestSample = 0;
const history = { cpu: [], memory: [] };
const byId = (id) => document.getElementById(id);
const tabButtons = [...document.querySelectorAll('[data-tab]')];
function selectTab(name, focus = false) {
  const selected = tabButtons.find((button) => button.dataset.tab === name) || tabButtons[0];
  document.querySelectorAll('[data-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== selected.dataset.tab;
  });
  tabButtons.forEach((button) => {
    const active = button === selected;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  });
  window.history.replaceState(null, '', '#' + selected.dataset.tab);
  window.scrollTo({ top: 0, behavior: 'instant' });
  selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (focus) selected.focus();
}
tabButtons.forEach((button, index) => {
  button.addEventListener('click', () => selectTab(button.dataset.tab));
  button.addEventListener('keydown', (event) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabButtons.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabButtons.length - 1;
    else return;
    event.preventDefault();
    selectTab(tabButtons[next].dataset.tab, true);
  });
});
selectTab(window.location.hash.slice(1));
function showLogin() {
  byId('login').hidden = false;
  byId('dashboard').hidden = true;
  byId('logout').hidden = true;
}
function showDashboard() {
  byId('login').hidden = true;
  byId('dashboard').hidden = false;
  byId('logout').hidden = false;
}
async function request(path, data) {
  const options = { credentials: 'same-origin' };
  if (data) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
    options.body = JSON.stringify(data);
  }
  const response = await fetch('/power' + path, options);
  const result = await response.json();
  if (response.status === 401) showLogin();
  if (!response.ok) throw new Error(result.error || 'Ошибка соединения');
  return result;
}
async function refresh() {
  if (checking || byId('dashboard').hidden) return;
  checking = true;
  byId('refresh').disabled = true;
  try {
    const status = await request('/api/status');
    const online = status.state === 'online';
    document.body.classList.toggle('online', online);
    byId('state').textContent = online ? 'Сервер включён' : 'Нет связи с сервером';
    byId('detail').textContent = status.detail;
    byId('on').disabled = busy || online || !status.wake_ready;
    byId('off').disabled = busy || !online;
    byId('restart').disabled = busy || !online;
    const minecraft = status.minecraft || { state: 'unknown', detail: 'Нет данных о Minecraft' };
    const mcRunning = minecraft.state === 'active' || minecraft.state === 'activating';
    const mcStopped = minecraft.state === 'inactive' || minecraft.state === 'unknown';
    byId('mc-state').textContent =
      {
        active: 'Minecraft включён',
        activating: 'Minecraft запускается',
        deactivating: 'Minecraft останавливается',
        inactive: 'Minecraft выключен',
        failed: 'Minecraft остановился с ошибкой',
        unknown: 'Состояние неизвестно',
      }[minecraft.state] || minecraft.state;
    byId('mc-detail').textContent = minecraft.detail || '';
    byId('mc-on').disabled = busy || mcRunning;
    byId('mc-off').disabled = busy || mcStopped || minecraft.state === 'deactivating';
    for (const component of ['site', 'backend']) {
      const service = status.onix?.[component] || { state: 'unknown', detail: 'Нет данных' };
      byId('onix-' + component + '-state').textContent = service.detail;
      byId('onix-' + component + '-start').disabled =
        busy ||
        !online ||
        ['active', 'activating', 'not-found', 'deactivating', 'unknown'].includes(service.state);
      byId('onix-' + component + '-stop').disabled =
        busy || !online || !['active', 'activating'].includes(service.state);
    }
    byId('checked').textContent = 'Проверено в ' + new Date().toLocaleTimeString('ru-RU');
    document.querySelectorAll('[data-live]').forEach((section) => (section.hidden = !status.metrics));
    byId('metrics-note').textContent =
      status.metrics_error || (online ? '' : 'Метрики появятся после подключения к серверу.');
    if (status.metrics) renderMetrics(status.metrics);
    await refreshEvents();
  } catch (error) {
    byId('message').textContent = error.message;
  } finally {
    checking = false;
    byId('refresh').disabled = false;
  }
}
function size(bytes) {
  if (bytes == null) return '—';
  const units = ['Б', 'КиБ', 'МиБ', 'ГиБ', 'ТиБ'];
  let value = Number(bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return value.toLocaleString('ru-RU', { maximumFractionDigits: unit > 1 ? 1 : 0 }) + ' ' + units[unit];
}
function percent(value) {
  return Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' %';
}
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function line(label, value) {
  const row = element('div', null, 'data-row');
  row.append(element('span', label, 'subtle'), element('span', value));
  return row;
}
function chart(id, values, color) {
  const canvas = byId(id);
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.strokeStyle = '#31483a';
  context.lineWidth = 1;
  for (const level of [0, 50, 100]) {
    const y = height - 4 - (level / 100) * (height - 8);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.beginPath();
  context.strokeStyle = color;
  context.lineWidth = 2.5;
  values.forEach((value, index) => {
    const x = (index / 39) * width;
    const y = height - 4 - (Math.min(100, Math.max(0, value)) / 100) * (height - 8);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
  if (values.length === 1) {
    context.beginPath();
    context.arc(3, height - 4 - (values[0] / 100) * (height - 8), 3, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }
}
function renderMetrics(metrics) {
  const cpu = metrics.cpu;
  const memory = metrics.memory;
  byId('cpu-value').textContent = percent(cpu.percent);
  byId('cpu-detail').textContent =
    cpu.count + ' логических ядер · load ' + cpu.load.map((value) => value.toFixed(2)).join(' / ');
  byId('cpu-model').textContent = cpu.model;
  byId('memory-value').textContent = percent(memory.percent);
  byId('memory-detail').textContent = size(memory.used) + ' из ' + size(memory.total);
  byId('swap-detail').textContent =
    'Доступно ' +
    size(memory.available) +
    ' · swap ' +
    size(memory.swap_used) +
    ' из ' +
    size(memory.swap_total);
  if (latestSample !== metrics.collected_at) {
    history.cpu.push(cpu.percent);
    history.memory.push(memory.percent);
    history.cpu = history.cpu.slice(-40);
    history.memory = history.memory.slice(-40);
    latestSample = metrics.collected_at;
  }
  chart('cpu-chart', history.cpu, '#b9ef91');
  chart('memory-chart', history.memory, '#8adbd1');
  const temperatureRows = metrics.temperatures.filter(
    (sensor) => sensor.chip !== 'coretemp' || sensor.label.startsWith('Package'),
  );
  byId('temperatures').replaceChildren(
    ...temperatureRows.map((sensor) => {
      const label =
        sensor.chip === 'coretemp' ? 'CPU' : sensor.chip.startsWith('nouveau') ? 'Видеокарта' : sensor.chip;
      return line(label, sensor.celsius + ' °C');
    }),
  );
  if (!temperatureRows.length) byId('temperatures').textContent = 'Датчики недоступны';
  byId('network').replaceChildren(
    ...metrics.network.map((network) => {
      const block = element('div', null, 'network-interface');
      block.append(
        element('p', network.name, 'fine'),
        line('Приём', size(network.receive_rate) + '/с'),
        line('Отправка', size(network.send_rate) + '/с'),
        element(
          'p',
          'Получено ' + size(network.received) + ' · отправлено ' + size(network.sent) + ' после загрузки',
          'fine',
        ),
      );
      return block;
    }),
  );
  byId('filesystems').replaceChildren(
    ...metrics.filesystems.map((filesystem) => {
      const block = element('div', null, 'filesystem');
      const meter = element('meter');
      meter.min = 0;
      meter.max = 100;
      meter.low = 75;
      meter.high = 90;
      meter.optimum = 0;
      meter.value = filesystem.percent;
      meter.setAttribute('aria-label', 'Заполнение ' + filesystem.mount);
      block.append(
        line(filesystem.mount + ' · ' + filesystem.type, percent(filesystem.percent)),
        meter,
        element(
          'p',
          size(filesystem.used) +
            ' занято · ' +
            size(filesystem.available) +
            ' доступно · ' +
            filesystem.device,
          'fine',
        ),
      );
      return block;
    }),
  );
  byId('disks').replaceChildren(
    ...metrics.disks.map((disk) => {
      const block = element('article', null, 'disk');
      block.append(
        element('h3', disk.model || disk.name),
        element('p', disk.name + ' · ' + size(disk.size), 'fine'),
      );
      const warnings =
        disk.pending > 0 || disk.uncorrectable > 0 || disk.reallocated > 0 || disk.media_errors > 0;
      const health =
        disk.health === 'failed'
          ? 'SMART сообщает о неисправности'
          : warnings
            ? 'SMART — есть предупреждения'
            : disk.health === 'passed'
              ? 'SMART в норме'
              : 'SMART недоступен';
      block.append(element('p', health, disk.health === 'failed' || warnings ? 'warning' : 'health'));
      for (const [key, label, suffix] of [
        ['temperature', 'Температура', ' °C'],
        ['power_on_hours', 'Наработка', ' ч'],
        ['power_cycles', 'Включений', ''],
        ['reallocated', 'Переназначенных секторов', ''],
        ['pending', 'Нестабильных секторов', ''],
        ['uncorrectable', 'Неисправимых секторов', ''],
        ['percentage_used', 'Израсходовано ресурса', ' %'],
        ['media_errors', 'Ошибок носителя', ''],
      ]) {
        if (disk[key] != null) block.append(line(label, disk[key] + suffix));
      }
      if (disk.detail) block.append(element('p', disk.detail, 'fine'));
      return block;
    }),
  );
  byId('processes').replaceChildren(
    ...metrics.processes.map((process) => {
      const row = element('tr');
      for (const text of [process.name, process.pid, percent(process.cpu), size(process.memory)])
        row.append(element('td', text));
      return row;
    }),
  );
  byId('sessions').replaceChildren(
    ...metrics.sessions.map((session) => {
      const block = element('div', null, 'session');
      const location =
        session.host ||
        (session.type === 'x11' || session.type === 'wayland' ? 'Рабочий стол' : 'Локальный сеанс');
      block.append(
        line(session.user, location),
        element(
          'p',
          [session.tty, session.type, session.idle ? 'нет активности' : session.state]
            .filter(Boolean)
            .join(' · '),
          'fine',
        ),
      );
      return block;
    }),
  );
  if (!metrics.sessions.length) byId('sessions').textContent = 'Других сеансов ОС нет';
  byId('ssh-connections').replaceChildren(
    ...metrics.ssh_connections.map((connection) =>
      line(connection.peer.startsWith('80.71.224.68:') ? 'Панель · VPS' : 'TCP к SSH', connection.peer),
    ),
  );
  renderEventList(
    'linux-events',
    metrics.linux_events.map((event) => ({ time: event.time, title: event.source, detail: event.message })),
    'За последние 24 часа подходящих событий нет',
  );
}
function renderEventList(id, events, emptyText) {
  byId(id).replaceChildren(
    ...events.map((event) => {
      const row = element('article', null, 'event');
      row.append(
        element('p', event.title, 'event-title'),
        element('p', event.detail, 'event-detail'),
        element('time', new Date(event.time * 1000).toLocaleString('ru-RU'), 'fine'),
      );
      return row;
    }),
  );
  if (!events.length) byId(id).append(element('p', emptyText, 'fine'));
}
async function refreshEvents() {
  const result = await request('/api/events');
  const titles = {
    'onix-site-start': 'Запуск сайта Феникс',
    'onix-backend-start': 'Запуск бэкенда Феникс',
    'onix-site-stop': 'Выключение сайта Феникс',
    'onix-backend-stop': 'Выключение бэкенда Феникс',
    on: 'Включение',
    off: 'Выключение',
    restart: 'Перезагрузка',
    'mc-on': 'Включение Minecraft',
    'mc-off': 'Выключение Minecraft',
    login: 'Вход в панель',
    logout: 'Выход из панели',
    login_failed: 'Ошибка входа',
  };
  renderEventList(
    'panel-events',
    result.events.map((event) => ({
      time: event.time,
      title: titles[event.action] || event.action,
      detail: event.detail.replaceAll('Оникс', 'Феникс') + ' · IP ' + event.address,
    })),
    'Событий пока нет',
  );
}
byId('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const session = await request('/api/login', { password: byId('password').value });
    csrf = session.csrf;
    byId('password').value = '';
    byId('message').textContent = '';
    showDashboard();
    await refresh();
  } catch (error) {
    byId('message').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', async () => {
    const action = button.dataset.action;
    busy = true;
    document.querySelectorAll('[data-action]').forEach((item) => (item.disabled = true));
    try {
      const result = await request('/api/action', { action });
      byId('message').textContent = result.message;
    } catch (error) {
      byId('message').textContent = error.message;
    } finally {
      setTimeout(async () => {
        busy = false;
        await refresh();
      }, 10000);
    }
  });
});
byId('refresh').addEventListener('click', refresh);
byId('logout').addEventListener('click', async () => {
  try {
    await request('/api/logout', {});
    csrf = '';
    byId('message').textContent = '';
    showLogin();
  } catch (error) {
    byId('message').textContent = error.message;
  }
});
(async () => {
  try {
    const session = await request('/api/session');
    csrf = session.csrf;
    showDashboard();
    await refresh();
  } catch {
    showLogin();
  }
})();
setInterval(refresh, 15000);
