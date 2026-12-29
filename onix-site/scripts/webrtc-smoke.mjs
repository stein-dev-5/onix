import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startPreview } from './test-server.mjs';
const preview = process.env.RTC_BASE_URL ? null : await startPreview();
const base = process.env.RTC_BASE_URL || preview.url;
const iceServers = process.env.TURN_TEST_CONFIG ? JSON.parse(readFileSync(process.env.TURN_TEST_CONFIG, 'utf8')) : [];
const forceRelay = process.env.RTC_FORCE_RELAY === '1';
assert(!forceRelay || iceServers.length, 'Forced relay requires TURN_TEST_CONFIG');
const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
});
try {
    for (const kind of ['audio', 'video']) {
        const client = { id: 'rtc-client', role: 'client', name: 'Тестовый клиент', balance: 100000 };
        const operator = { id: 'rtc-operator', role: 'operator', name: 'Тестовый специалист', online: true, age: 30, gender: 'male', about: 'Проверка связи', category: 'psychology', pricePerMinute: 100 };
        let call;
        const sockets = {};
        const contexts = [];
        const errors = [];
        const signals = [];
        for (const [side, user] of [['client', client], ['operator', operator]]) {
            const context = await browser.newContext({ permissions: ['microphone', 'camera'] });
            contexts.push(context);
            await context.addInitScript(({ side, forceRelay }) => {
                localStorage.setItem('fenix.token', 'isolated-' + side);
                window.__pcs = [];
                window.__iceErrors = [];
                const Native = window.RTCPeerConnection;
                window.RTCPeerConnection = class extends Native {
                    constructor(config) {
                        super({ ...config, ...(forceRelay ? { iceTransportPolicy: 'relay' } : {}) });
                        window.__pcs.push(this);
                        this.addEventListener('icecandidateerror', e => window.__iceErrors.push({ url: e.url, code: e.errorCode, text: e.errorText }));
                    }
                };
            }, { side, forceRelay });
            await context.route('**/v1/**', async (route) => {
                const path = new URL(route.request().url()).pathname;
                const method = route.request().method();
                let body = {};
                if (path === '/v1/me')
                    body = user;
                else if (path === '/v1/me/verification')
                    body = { user: { ...user, verificationStatus: 'approved' }, documents: [] };
                else if (path === '/v1/operators')
                    body = [operator];
                else if (path === '/v1/calls' && method === 'POST') {
                    call = { id: 'isolated-' + kind, clientId: client.id, operatorId: operator.id, clientName: client.name, operatorName: operator.name, kind, status: 'ringing', pricePerMinute: 100, billedSeconds: 0, total: 0, operatorShare: 0, reviewed: false };
                    sockets.operator.send(JSON.stringify({ type: 'call.incoming', data: call }));
                    body = { call, join: { callId: call.id, iceServers } };
                }
                else if (path.endsWith('/accept')) {
                    call = { ...call, status: 'active' };
                    sockets.client.send(JSON.stringify({ type: 'call.accepted', data: call }));
                    await new Promise(resolve => setTimeout(resolve, 1500));
                    body = { call, join: { callId: call.id, iceServers } };
                }
                else if (path.endsWith('/end')) {
                    call = { ...call, status: 'ended', billedSeconds: 16, total: 27, operatorShare: 0 };
                    for (const ws of Object.values(sockets))
                        ws.send(JSON.stringify({ type: 'call.ended', data: call }));
                    body = call;
                }
                else if (path.endsWith('/join'))
                    body = { callId: call.id, iceServers };
                else if (path.startsWith('/v1/calls/'))
                    body = call;
                else if (path.includes('public/'))
                    body = path.endsWith('operators') ? [] : {};
                await route.fulfill({ json: body });
            });
            const page = await context.newPage();
            page.on('pageerror', e => errors.push(e.message));
            await page.routeWebSocket('**/v1/ws?*', ws => {
                sockets[side] = ws;
                ws.onMessage(message => {
                    const signal = JSON.parse(String(message));
                    signals.push({ side, kind: signal.kind });
                    sockets[side === 'client' ? 'operator' : 'client']?.send(JSON.stringify({ type: 'signal', data: signal }));
                });
            });
            await page.goto(base + '/app');
            await page.getByRole('heading', { name: side === 'client' ? 'Каталог специалистов' : 'Кабинет специалиста' }).waitFor();
        }
        print_log('Ready', kind, Object.keys(sockets));
        const [cp, op] = contexts.map(c => c.pages()[0]);
        await cp.getByRole('button', { name: kind === 'audio' ? 'Голос' : 'Видео: Тестовый специалист', exact: true }).click();
        await op.getByRole('button', { name: 'Ответить', exact: true }).click();
        print_log('Accepted', kind);
        for (const page of [cp, op]) {
            try {
                await page.waitForFunction(() => window.__pcs.some(pc => pc.connectionState === 'connected'), null, { timeout: 30000 });
            }
            catch (error) {
                print_log('Signals:', signals);
                for (const context of contexts)
                    print_log(await context.pages()[0].evaluate(() => ({ pcs: window.__pcs.map(pc => ({ state: pc.connectionState, ice: pc.iceConnectionState, local: pc.localDescription?.type, remote: pc.remoteDescription?.type })), iceErrors: window.__iceErrors, errors: document.querySelector('.err')?.textContent })));
                throw error;
            }
        }
        await new Promise(resolve => setTimeout(resolve, 2500));
        const report = await Promise.all([cp, op].map(page => page.evaluate(async () => {
            const pc = window.__pcs.find(pc => pc.connectionState === 'connected');
            const stats = await pc.getStats();
            const pair = [...stats.values()].find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated);
            return {
                state: pc.connectionState,
                candidate: stats.get(pair?.localCandidateId)?.candidateType,
                media: [...stats.values()].filter(s => s.type === 'inbound-rtp').map(s => ({ kind: s.kind, bytes: s.bytesReceived, frames: s.framesDecoded })),
                playing: !document.querySelector('.call-stage video').paused,
            };
        })));
        print_log('Media report', JSON.stringify(report));
        for (const result of report) {
            assert.equal(result.state, 'connected');
            assert(result.media.some(m => m.kind === 'audio' && m.bytes > 0));
            if (kind === 'video')
                assert(result.media.some(m => m.kind === 'video' && m.frames > 0));
            if (forceRelay)
                assert.equal(result.candidate, 'relay');
            assert(result.playing, 'Remote media must be playing');
        }
        assert(signals.some(s => s.kind === 'offer') && signals.some(s => s.kind === 'answer'));
        assert.deepEqual(errors, []);
        await cp.getByRole('button', { name: 'Завершить', exact: true }).click();
        await Promise.all([cp, op].map(page => page.waitForFunction(() => window.__pcs.every(pc => pc.connectionState === 'closed'))));
        assert.equal(await op.locator('.meter b').first().innerText(), '0:16');
        assert.match(await op.locator('.meter b').nth(1).innerText(), /^0\s*₽$/);
        // The operator stays on the previous call summary when another client calls.
        call = { ...call, id: call.id + '-next', status: 'ringing', billedSeconds: 0, total: 0 };
        sockets.operator.send(JSON.stringify({ type: 'call.incoming', data: call }));
        await op.getByRole('button', { name: 'Ответить', exact: true }).click();
        await op.getByRole('button', { name: 'Завершить', exact: true }).waitFor();
        assert.match(await op.locator('.meter b').first().innerText(), /^0:0[0-9]$/);
        await op.getByRole('button', { name: 'Завершить', exact: true }).click();
        await op.waitForFunction(() => window.__pcs.length === 2 && window.__pcs.every(pc => pc.connectionState === 'closed'));
        assert.deepEqual(errors, []);
        print_log('PASS', kind, JSON.stringify(report));
        for (const context of contexts)
            await context.close();
    }
}
finally {
    await browser.close();
    preview?.server.closeAllConnections();
    preview?.server.close();
}

function print_log(...values) { console.log(...values); }
