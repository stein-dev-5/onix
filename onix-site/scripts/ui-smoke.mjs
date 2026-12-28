import { chromium } from 'playwright';
import { startPreview } from './test-server.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const preview = await startPreview();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
// Three seconds of silent 8 kHz mono PCM make playback and seeking deterministic.
const wav = Buffer.alloc(24044, 128);
wav.write('RIFF');
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(8000, 28);
wav.writeUInt16LE(1, 32);
wav.writeUInt16LE(8, 34);
wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
const out = fileURLToPath(new URL('../../.runtime/cabinet-preview/', import.meta.url));
await mkdir(out, { recursive: true });
try {
    for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: 1000 } });
        let user = { id: 'test', role: 'client', name: 'Александра', email: 'preview@example.test', balance: 145000, age: 28, gender: 'female', about: 'Хочу лучше понимать себя' };
        const ops = [{ id: 'a', voiceUri: 'data:audio/wav;base64,' + wav.toString('base64'), acceptsChat: true, pricePerMessage: 1000, name: 'Анна Сергеева', category: 'psychology', about: 'Помогаю разобраться с тревогой, выгоранием и отношениями с собой.', experienceYears: 8, education: 'МГУ, клиническая психология', pricePerMinute: 4500, rating: 4.9 }, { id: 'b', name: 'Михаил Волков', category: 'coaching', about: 'Поддержу на пути к переменам. Карьера, цели и баланс в жизни.', experienceYears: 6, pricePerMinute: 6000, rating: 4.8 }, { id: 'c', name: 'Елена Миронова', acceptsCalls: false, acceptsChat: false, pricePerMessage: 0, category: 'psychology', about: 'Бережно работаю с самооценкой и отношениями. Помогу услышать себя.', experienceYears: 10, pricePerMinute: 5000, rating: 5 }].map(o => ({ ...o, online: true, role: 'operator', busy: false }));
        let topup;
        let attemptedCalls = 0;
        const errors = [];
        const home = await context.newPage();
        await home.route('**/v1/public/operators*', route => route.fulfill({ json: ops }));
        await home.goto(preview.url + '/#specialists');
        await home.locator('.fh-practice-title').waitFor();
        await home.evaluate(() => document.fonts.ready);
        assert(await home.locator('.fh-art').evaluate(img => img.decode().then(() => img.naturalWidth > 0)));
        assert(await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await home.screenshot({path: out + `practice-${width}.png`});
        if (width === 390) await home.getByLabel('Открыть меню').click();
        await home.getByRole('link',{ name:'Оплата', exact: true }).click();
        await home.getByRole('button',{name:'Чат',exact:true}).click();
        await home.locator('#specialists-price').waitFor();
        await home.getByRole('link',{name:'Наверх ↑'}).click();
        await home.getByRole('link',{ name:'Создать анкету' }).click();
        await home.getByRole('button',{name:/Я специалист/,pressed:true}).waitFor();
        await home.goBack();
        await home.locator('.fh-header .fh-logo').click();
        await home.getByRole('button',{name:'Выбрать специалиста'}).click();
        const directory = home.getByRole('dialog');
        await directory.getByLabel('Поиск специалиста').fill('Елена');
        await directory.getByText('Только просмотр').waitFor();
        assert.equal(await directory.locator('.fh-person').count(),1);
        await directory.getByLabel('Направление').selectOption('coaching');
        await directory.getByText('Сбросить фильтры').click();
        assert.equal(await directory.locator('.fh-person').count(),3);
        await directory.screenshot({path: out + `directory-${width}.png`});
        await home.close();
        await context.addInitScript(() => localStorage.setItem('fenix.token', 'isolated-ui'));
        await context.route('**/v1/**', async (route) => {
            const path = new URL(route.request().url()).pathname;
            let body = {};
            if (path === '/v1/calls' && route.request().method() === 'POST') attemptedCalls++;
            if (path === '/v1/me') {
                if (route.request().method() === 'PATCH')
                    user = { ...user, ...route.request().postDataJSON() };
                body = user;
            }
            else if (path === '/v1/me/verification/materials') {
                user = { ...user, canConsult:true,verificationStatus:'unverified',materialCheck:{photo:true,voice:true,description:true} };
                body = {user};
            }
            else if (path === '/v1/me/verification')
                body = {user,documents:[]};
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
        const previewCard = page.locator('.specialist-card').filter({ hasText: 'Елена Миронова' });
        assert(await previewCard.getByText('В сети').isVisible());
        assert(await previewCard.getByText('Только просмотр').isVisible());
        assert.equal(await previewCard.locator('.contact-actions button').count(), 0);
        await previewCard.getByText('О специалисте').click();
        assert.equal(await page.getByRole('dialog').locator('.contact-actions button').count(), 0);
        await page.getByLabel('Закрыть карточку').click();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow');
        await page.screenshot({ path: out + `catalog-${width}.png`, fullPage: true });
        await page.getByLabel('Поиск специалиста').fill('Анна');
        assert.equal(await page.locator('.specialist-card').count(), 1);
        await page.getByRole('button', { name: 'О специалисте', exact: false }).click();
        await page.getByRole('dialog').waitFor();
        assert(await page.getByText('МГУ, клиническая психология').isVisible());
        const voice = page.locator('.specialist-dialog .voice-player');
        await voice.locator('input:enabled').waitFor({ timeout: 5000 });
        await page.locator('.specialist-dialog').screenshot({ path: out + `dialog-${width}.png` });
        await voice.locator('.voice-play').click();
        await page.waitForFunction(() => !document.querySelector('.specialist-dialog audio').paused);
        await voice.locator('.voice-play').click();
        await voice.locator('input').press('ArrowRight');
        assert(await page.locator('.specialist-dialog audio').evaluate(a => a.paused && a.currentTime > 0));
        if (await voice.locator('.voice-volume').isVisible()) {
            await voice.locator('.voice-volume').click();
            assert(await page.locator('.specialist-dialog audio').evaluate(a => a.muted));
        }
        const buttons = await page.locator('.specialist-dialog .contact-actions button').evaluateAll(nodes =>
            nodes.map(b => [b.offsetTop, b.offsetHeight, b.clientWidth >= b.scrollWidth]));
        assert.equal(buttons.length, 3);
        assert(buttons.every(([y, height, fits]) => y === buttons[0][0] && height === buttons[0][1] && fits));
        const dialog = page.getByRole('dialog');
        for (const [name, action, message] of [
            ['NotFoundError', 'video', 'Камера не найдена'],
            ['NotFoundError', 'audio', 'Микрофон не найден'],
            ['NotAllowedError', 'video', 'Разрешите сайту доступ'],
            ['NotReadableError', 'video', 'Закройте приложения'],
            ['OtherError', 'audio', 'Не удалось включить микрофон'],
        ]) {
            await page.evaluate(errorName => {
                navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Requested device not found', errorName); };
                navigator.mediaDevices.enumerateDevices = async () => [{kind: 'audioinput'}];
            }, name);
            await dialog.locator(action === 'audio' ? '.voice-button' : '.video-button').click();
            const alert = dialog.getByRole('alert');
            await alert.waitFor({ timeout: 3000 });
            assert((await alert.innerText()).includes(message));
            assert(!/requested device/i.test(await alert.innerText()));
            assert(await alert.evaluate(e => e.scrollWidth <= e.clientWidth));
            if (name === 'NotFoundError' && action === 'video')
                await dialog.screenshot({path:out + `no-camera-${width}.png`});
        }
        assert.equal(attemptedCalls, 0, 'No call must be placed before media access');
        print_log('PASS localized camera, microphone, denied, busy and unknown device errors', width);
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
        user = {...ops[0],id:'test',age:30,gender:'female',avatarUri:'/favicon.svg',canConsult:false,verificationStatus:'draft',online:false};
        await page.goto(preview.url+'/app');
        const goOnline = page.getByRole('button',{name:'Выйти на линию'});
        await goOnline.waitFor();
        assert(await goOnline.isDisabled());
        assert.equal(await page.getByLabel('Документ о квалификации').count(),0);
        await page.locator('.wf-verification').screenshot({path:out+`stage-one-${width}.png`});
        await page.getByRole('button',{name:'Проверить и опубликовать'}).click();
        await page.getByText('Не подтверждён',{exact:true}).waitFor();
        assert(await goOnline.isEnabled());
        assert.equal(await page.getByLabel('Документ о квалификации').count(),1);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Verification fits viewport');
        print_log('PASS two-stage verification',width);
        await context.close();
    }
}
finally {
    await browser.close();
    preview.server.closeAllConnections();
    preview.server.close();
}

function print_log(...values) { console.log(...values); }
