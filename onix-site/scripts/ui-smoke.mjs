import { chromium } from 'playwright';
import { startPreview } from './test-server.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const preview = await startPreview();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const out = fileURLToPath(new URL('../../.runtime/cabinet-preview/', import.meta.url));
await mkdir(out, { recursive: true });
try {
    for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: 1000 } });
        let user = { id: 'test', role: 'client', name: 'Александра', email: 'preview@example.test', balance: 145000, age: 28, gender: 'female', about: 'Хочу лучше понимать себя' };
        const ops = [{ id: 'a', acceptsChat: true, pricePerMessage: 1000, name: 'Анна Сергеева', category: 'psychology', about: 'Помогаю разобраться с тревогой, выгоранием и отношениями с собой.', experienceYears: 8, education: 'МГУ, клиническая психология', pricePerMinute: 4500, rating: 4.9 }, { id: 'b', name: 'Михаил Волков', category: 'coaching', about: 'Поддержу на пути к переменам. Карьера, цели и баланс в жизни.', experienceYears: 6, pricePerMinute: 6000, rating: 4.8 }, { id: 'c', name: 'Елена Миронова', category: 'psychology', about: 'Бережно работаю с самооценкой и отношениями. Помогу услышать себя.', experienceYears: 10, pricePerMinute: 5000, rating: 5 }].map(o => ({ ...o, online: true, role: 'operator', busy: false }));
        let topup;
        const errors = [];
        await context.addInitScript(() => localStorage.setItem('fenix.token', 'isolated-ui'));
        await context.route('**/v1/**', async (route) => {
            const path = new URL(route.request().url()).pathname;
            let body = {};
            if (path === '/v1/me') {
                if (route.request().method() === 'PATCH')
                    user = { ...user, ...route.request().postDataJSON() };
                body = user;
            }
            else if (path === '/v1/operators')
                body = ops;
            else if (path === '/v1/calls')
                body = [];
            else if (path === '/v1/wallet/transactions')
                body = [{ id: '1', title: 'Пополнение баланса', amount: 150000, createdAt: Date.now() }];
            else if (path === '/v1/wallet/topup') {
                topup = route.request().postDataJSON().amount;
                body = { balance: user.balance + topup };
            }
            await route.fulfill({ json: body });
        });
        const page = await context.newPage();
        page.on('pageerror', e => errors.push(e.message));
        await page.routeWebSocket('**/v1/ws?*', () => { });
        await page.goto(preview.url + '/app');
        await page.locator('.specialist-card').first().waitFor();
        assert.equal(await page.locator('.specialist-card').count(), 3);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow');
        await page.screenshot({ path: out + `catalog-${width}.png`, fullPage: true });
        await page.getByLabel('Поиск специалиста').fill('Анна');
        assert.equal(await page.locator('.specialist-card').count(), 1);
        await page.getByRole('button', { name: 'О специалисте', exact: false }).click();
        await page.getByRole('dialog').waitFor();
        assert(await page.getByText('МГУ, клиническая психология').isVisible());
        const buttons = await page.locator('.specialist-dialog .contact-actions button').evaluateAll(nodes =>
            nodes.map(b => [b.offsetTop, b.offsetHeight, b.clientWidth >= b.scrollWidth]));
        assert.equal(buttons.length, 3);
        assert(buttons.every(([y, height, fits]) => y === buttons[0][0] && height === buttons[0][1] && fits));
        await page.getByLabel('Закрыть карточку').click();
        await page.getByLabel('Поиск специалиста').fill('');
        await page.getByRole('button', { name: 'Коучинг', exact: true }).click();
        assert.equal(await page.locator('.specialist-card').count(), 1);
        await page.getByRole('button', { name: 'Мои звонки', exact: true }).click();
        await page.getByText('Ваш первый разговор ещё впереди').waitFor();
        await page.getByRole('button', { name: 'Баланс', exact: true }).click();
        await page.getByRole('heading', { name: 'Мой баланс' }).waitFor();
        await page.screenshot({ path: out + `wallet-${width}.png`, fullPage: true });
        await page.getByRole('button', { name: '1 000 ₽', exact: true }).click();
        await page.getByRole('button', { name: 'Пополнить на 1 000 ₽', exact: true }).click();
        assert.equal(topup, 100000);
        await page.getByRole('button', { name: 'Профиль', exact: true }).click();
        await page.getByRole('heading', { name: 'Мой профиль' }).waitFor();
        await page.getByLabel('Имя', { exact: true }).fill('Александра Тест');
        await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await page.getByText('Сохранено', { exact: true }).waitFor();
        assert.equal(user.name, 'Александра Тест');
        await page.screenshot({ path: out + `profile-${width}.png`, fullPage: true });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Profile fits viewport');
        assert.deepEqual(errors, []);
        print_log('PASS workspace', width, 'catalog, search, filters, details, history, wallet, profile');
        await context.close();
    }
}
finally {
    await browser.close();
    preview.server.closeAllConnections();
    preview.server.close();
}

function print_log(...values) { console.log(...values); }
