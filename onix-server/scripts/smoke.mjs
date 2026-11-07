// End-to-end smoke test against a running server: node scripts/smoke.mjs [baseUrl]
// Covers auth, profile, operator status/price, wallet, the full call lifecycle over
// REST + WebSocket, server-side billing, busy and insufficient-funds rules.
const BASE = process.argv[2] ?? 'http://localhost:8080';
const run = Date.now().toString(36);
let failures = 0;

function check(cond, label, extra) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond && extra !== undefined ? '  → ' + JSON.stringify(extra) : ''}`);
  if (!cond) failures++;
}

async function api(method, path, token, body) {
  const res = await fetch(BASE + '/v1' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function socket(token) {
  const events = [];
  const waiters = [];
  const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/v1/ws?token=' + token);
  ws.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    events.push(ev);
    for (const w of [...waiters]) if (w.type === ev.type) { waiters.splice(waiters.indexOf(w), 1); w.resolve(ev); }
  };
  const opened = new Promise((r) => (ws.onopen = r));
  return {
    opened,
    close: () => ws.close(),
    next(type, ms = 5000) {
      const idx = events.findIndex((e) => e.type === type);
      if (idx >= 0) return Promise.resolve(events.splice(idx, 1)[0]);
      return new Promise((resolve, reject) => {
        const w = { type, resolve };
        waiters.push(w);
        setTimeout(() => reject(new Error('timeout waiting for ' + type)), ms);
      });
    },
  };
}

const pw = 'smoke-' + run;

// ── Auth ──
check((await fetch(BASE + '/healthz')).status === 200, 'healthz');
const client = await api('POST', '/auth/register', null, { role: 'client', name: 'Клиент Смоук', email: `c-${run}@onix.test`, password: pw });
check(client.status === 201 && client.body.user.balance === 0, 'register client', client.body);
const op = await api('POST', '/auth/register', null, { role: 'operator', name: 'Оператор Смоук', email: `o-${run}@onix.test`, password: pw });
check(op.status === 201 && op.body.user.pricePerMinute === 5000 && op.body.user.online === false, 'register operator', op.body);
const dup = await api('POST', '/auth/register', null, { role: 'client', name: 'Дубль', email: `C-${run}@onix.test`, password: pw });
check(dup.status === 409 && dup.body.error.code === 'email_taken', 'duplicate email rejected (case-insensitive)', dup.body);
const badLogin = await api('POST', '/auth/login', null, { email: `c-${run}@onix.test`, password: 'wrong-pass' });
check(badLogin.status === 401, 'wrong password rejected');
const login = await api('POST', '/auth/login', null, { email: `c-${run}@onix.test`, password: pw });
check(login.status === 200 && login.body.token, 'login');
check((await api('GET', '/me', 'garbage')).status === 401, 'bad token rejected');

const C = client.body.token;
const O = op.body.token;
const opId = op.body.user.id;

// ── Operator profile, status, price ──
const early = await api('PUT', '/me/online', O, { online: true });
check(early.status === 409 && early.body.error.code === 'profile_incomplete', 'cannot go online with empty profile', early.body);
const patched = await api('PATCH', '/me', O, { age: 33, gender: 'female', about: 'Помогаю с тревогой', category: 'psychology', experienceYears: 7 });
check(patched.status === 200 && patched.body.age === 33 && patched.body.experienceYears === 7, 'operator updates profile', patched.body);
check((await api('PATCH', '/me', C, { category: 'law' })).status === 400, 'client cannot set operator fields');
check((await api('PATCH', '/me', C, { age: 5 })).status === 400, 'age validation');
check((await api('PUT', '/me/online', C, { online: true })).status === 403, 'client cannot use operator endpoint');
const online = await api('PUT', '/me/online', O, { online: true });
check(online.status === 200 && online.body.online === true, 'operator goes online');
const price = await api('PUT', '/me/price', O, { pricePerMinute: 3000 });
check(price.status === 200 && price.body.pricePerMinute === 3000, 'operator sets price 30 ₽/min');
check((await api('PUT', '/me/price', O, { pricePerMinute: 50 })).status === 400, 'price below 1 ₽ rejected');

// ── Catalog ──
const list = await api('GET', '/operators?category=psychology&online=true', C);
const listed = list.body.find((o) => o.id === opId);
check(list.status === 200 && listed && listed.email === undefined && listed.earned === undefined, 'operator listed without private fields', listed);
const lessons = await api('GET', '/lessons');
check(lessons.status === 200 && lessons.body.length >= 5, 'lessons');

// ── Wallet ──
check((await api('POST', '/calls', C, { operatorId: opId, kind: 'audio' })).body.error?.code === 'insufficient_funds', 'call blocked with zero balance');
check((await api('POST', '/wallet/topup', C, { amount: 5000 })).status === 400, 'top-up under 100 ₽ rejected');
const top = await api('POST', '/wallet/topup', C, { amount: 100000 });
check(top.status === 200 && top.body.balance === 100000, 'top-up 1000 ₽');
check((await api('GET', '/wallet', O)).status === 403, 'operator has no wallet endpoint');

// ── Call lifecycle ──
const cws = socket(C);
const ows = socket(O);
await Promise.all([cws.opened, ows.opened]);

const created = await api('POST', '/calls', C, { operatorId: opId, kind: 'video' });
check(created.status === 201 && created.body.call.status === 'ringing', 'client starts call → ringing', created.body);
check(created.body.join?.token?.startsWith('007') && created.body.join.appId && created.body.join.uid > 0, 'client gets Agora token (v007)');
const callId = created.body.call.id;

const incoming = await ows.next('call.incoming');
check(incoming.data.id === callId && incoming.data.clientName === 'Клиент Смоук', 'operator receives call.incoming over WS');

// Operator is busy for everyone else.
const other = await api('POST', '/auth/register', null, { role: 'client', name: 'Второй', email: `c2-${run}@onix.test`, password: pw });
await api('POST', '/wallet/topup', other.body.token, { amount: 100000 });
const busy = await api('POST', '/calls', other.body.token, { operatorId: opId, kind: 'audio' });
check(busy.status === 409 && busy.body.error.code === 'busy', 'second caller gets busy', busy.body);
const listedBusy = (await api('GET', '/operators', other.body.token)).body.find((o) => o.id === opId);
check(listedBusy?.busy === true, 'operator shown as busy during a call');

check((await api('POST', `/calls/${callId}/accept`, other.body.token)).status === 403, 'client cannot accept');
const accepted = await api('POST', `/calls/${callId}/accept`, O);
check(accepted.status === 200 && accepted.body.call.status === 'active' && accepted.body.join.uid !== created.body.join.uid,
  'operator accepts → active, own Agora uid', accepted.body);
await cws.next('call.accepted');
const billed = await cws.next('call.billed');
// 30 ₽/min = 50 kop per second.
check(billed.data.call.billedSeconds >= 1 && billed.data.call.total === billed.data.call.billedSeconds * 50 &&
  billed.data.balance === 100000 - billed.data.call.total && billed.data.secondsLeft > 1000, 'billed per second (0.5 ₽/s), live balance', billed.data);
await new Promise((r) => setTimeout(r, 1500));
check((await api('POST', `/calls/${callId}/accept`, O)).status === 409, 'double accept rejected');

const rejoin = await api('POST', `/calls/${callId}/join`, C);
check(rejoin.status === 200 && rejoin.body.token, 'token refresh during call');

const ended = await api('POST', `/calls/${callId}/end`, C);
check(ended.status === 200 && ended.body.status === 'ended' && ended.body.billedSeconds >= 2 && ended.body.total === ended.body.billedSeconds * 50 && ended.body.endReason === 'hangup_client', 'client hangs up, charged exact seconds', ended.body);
const paid = ended.body.total;
const opEnded = await ows.next('call.ended');
check(opEnded.data.id === callId, 'operator notified call.ended');
check((await api('POST', `/calls/${callId}/end`, O)).status === 200, 'end is idempotent');

const txs = await api('GET', '/wallet/transactions', C);
check(txs.body.length === 2 && txs.body[0].type === 'call' && txs.body[0].amount === -paid, 'transactions: top-up + call', txs.body);
const me = await api('GET', '/me', O);
check(me.body.earned === paid, 'operator earned the same (fee 0 %)', me.body.earned);
const hist = await api('GET', '/calls', O);
check(hist.body[0]?.id === callId, 'operator call history');
check((await api('GET', `/calls/${callId}`, other.body.token)).status === 404, 'outsider cannot read call');

// ── Reviews ──
check((await api('POST', `/calls/${callId}/review`, O, { rating: 5 })).status === 403, 'operator cannot review');
check((await api('POST', `/calls/${callId}/review`, C, { rating: 9 })).status === 400, 'rating 1..5 only');
const rev = await api('POST', `/calls/${callId}/review`, C, { rating: 4, comment: 'Спасибо, помогло' });
check(rev.status === 204, 'client leaves review');
const rev2 = await api('POST', `/calls/${callId}/review`, C, { rating: 5 });
check(rev2.status === 409 && rev2.body.error.code === 'already_reviewed', 'one review per call');
const reviews = await api('GET', `/operators/${opId}/reviews`, C);
check(reviews.body[0]?.rating === 4 && reviews.body[0]?.authorName === 'Клиент', 'reviews list shows first name only', reviews.body);
const rated = await api('GET', `/operators/${opId}`, C);
check(rated.body.rating === 4 && rated.body.reviewsCount === 1 && rated.body.busy === false, 'rating recalculated', rated.body);
check((await api('GET', `/calls/${callId}`, C)).body.reviewed === true, 'call marked reviewed');

// ── Favorites ──
check((await api('PUT', `/operators/${opId}/favorite`, C)).status === 204, 'add favorite');
const favs = await api('GET', '/operators?favorites=true', C);
check(favs.body.length === 1 && favs.body[0].id === opId && favs.body[0].favorite === true, 'favorites filter', favs.body.length);
await api('DELETE', `/operators/${opId}/favorite`, C);
check((await api('GET', '/operators?favorites=true', C)).body.length === 0, 'remove favorite');

// ── Decline & cancel ──
const c2 = await api('POST', '/calls', C, { operatorId: opId, kind: 'audio' });
const declined = await api('POST', `/calls/${c2.body.call.id}/decline`, O);
check(declined.body.status === 'declined', 'operator declines');
await cws.next('call.declined');
const c3 = await api('POST', '/calls', C, { operatorId: opId, kind: 'audio' });
const canceled = await api('POST', `/calls/${c3.body.call.id}/end`, C);
check(canceled.body.status === 'canceled' && canceled.body.total === 0, 'client cancels while ringing, nothing charged');

// ── Offline operator ──
await api('PUT', '/me/online', O, { online: false });
const off = await api('POST', '/calls', C, { operatorId: opId, kind: 'audio' });
check(off.status === 409 && off.body.error.code === 'offline', 'cannot call offline operator', off.body);

// ── Diagnostics & reports ──
check((await api('POST', `/calls/${callId}/events`, C, { type: 'media_joined', details: { platform: 'test' } })).status === 204, 'app reports media event');
check((await api('POST', `/calls/${callId}/events`, C, { type: 'rm -rf' })).status === 400, 'unknown event type rejected');
check((await api('POST', `/calls/${callId}/events`, other.body.token, { type: 'media_joined' })).status === 403, 'outsider cannot write call log');
check((await api('POST', `/calls/${callId}/report`, C, { reason: 'other' })).status === 400, 'report "other" needs a comment');
const rep = await api('POST', `/calls/${callId}/report`, C, { reason: 'billing', comment: 'Списали больше, чем говорили' });
check(rep.status === 201 && rep.body.id, 'client files a report');
check((await api('POST', `/calls/${callId}/report`, C, { reason: 'rude' })).body.error?.code === 'already_reported', 'one report per call per user');
check((await api('POST', `/calls/${callId}/report`, O, { reason: 'rude', comment: 'Грубил' })).status === 201, 'operator can report the client too');
check((await api('GET', '/admin/stats', C)).status === 403, 'non-admin cannot open admin API');

// ── Admin (needs .admin-credentials.local from create-admin) ──
const credFile = new URL('../.admin-credentials.local', import.meta.url);
let A = null;
try {
  const txt = (await import('node:fs')).readFileSync(credFile, 'utf8');
  const email = /email=(.*)/.exec(txt)[1].trim();
  const password = /password=(.*)/.exec(txt)[1].trim();
  A = (await api('POST', '/auth/login', null, { email, password })).body.token;
} catch {
  console.log('SKIP  admin checks (no .admin-credentials.local)');
}
if (A) {
  const stats = await api('GET', '/admin/stats', A);
  check(stats.status === 200 && stats.body.openReports >= 2 && stats.body.clients >= 2, 'admin stats', stats.body);
  const found = await api('GET', `/admin/users?q=${encodeURIComponent('c-' + run)}`, A);
  check(found.body.total === 1 && found.body.items[0].id === client.body.user.id, 'admin user search');
  const detail = await api('GET', `/admin/users/${client.body.user.id}`, A);
  check(detail.body.calls.length >= 1 && detail.body.transactions.length >= 2, 'admin user detail with calls and transactions');

  const callInfo = await api('GET', `/admin/calls/${callId}`, A);
  const types = callInfo.body.events.map((e) => e.type);
  check(['created', 'incoming_sent', 'accepted', 'hangup', 'ended', 'media_joined', 'report_filed'].every((t) => types.includes(t)),
    'call timeline has server + app events', types);
  const endEvent = callInfo.body.events.find((e) => e.type === 'ended');
  check(endEvent.details.reason === 'hangup_client' && endEvent.source === 'server', 'end reason logged');

  // Resolve the client's report with a partial refund.
  const queue = await api('GET', '/admin/reports?status=open', A);
  const mine = queue.body.find((r) => r.id === rep.body.id);
  check(mine && mine.reason === 'billing' && mine.callTotal === paid, 'report in the open queue', mine);
  const half = Math.floor(paid / 2);
  const before = (await api('GET', '/wallet', C)).body.balance;
  const resolved = await api('POST', `/admin/reports/${rep.body.id}/resolve`, A, { status: 'resolved', resolution: 'Частичный возврат', refund: half });
  check(resolved.status === 200 && resolved.body.status === 'resolved' && resolved.body.refundAmount === half, 'report resolved with refund');
  check((await api('GET', '/wallet', C)).body.balance === before + half, 'refund credited to client');
  check((await api('POST', `/admin/reports/${rep.body.id}/resolve`, A, { status: 'rejected', resolution: 'x' })).status === 409, 'report cannot be resolved twice');
  check((await api('POST', `/admin/calls/${callId}/refund`, A, { amount: paid })).status === 400, 'refund cannot exceed what was paid');

  const adj = await api('POST', `/admin/users/${client.body.user.id}/balance`, A, { amount: 5000, comment: 'Компенсация' });
  check(adj.status === 200 && adj.body.balance === before + half + 5000, 'admin balance adjustment');
  check((await api('POST', `/admin/users/${client.body.user.id}/balance`, A, { amount: -99999999, comment: 'x' })).status === 400, 'balance cannot go negative');

  // Blocking.
  check((await api('POST', `/admin/users/${other.body.user.id}/block`, A, {})).status === 400, 'block needs a reason');
  const blocked = await api('POST', `/admin/users/${other.body.user.id}/block`, A, { reason: 'Спам' });
  check(blocked.status === 200 && blocked.body.user.blockedAt, 'admin blocks user');
  const deny = await api('GET', '/me', other.body.token);
  check(deny.status === 403 && deny.body.error.code === 'blocked', 'blocked user is locked out of the API');
  check((await api('POST', '/auth/login', null, { email: `c2-${run}@onix.test`, password: pw })).status === 403, 'blocked user cannot log in');
  await api('POST', `/admin/users/${other.body.user.id}/unblock`, A);
  check((await api('GET', '/me', other.body.token)).status === 200, 'unblock restores access');

  const audit = await api('GET', '/admin/audit', A);
  const actions = audit.body.slice(0, 10).map((a) => a.action);
  check(['user.block', 'user.unblock', 'user.balance_adjust', 'report.resolved'].every((a) => actions.includes(a)), 'admin actions audited', actions);
}

cws.close();
ows.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
