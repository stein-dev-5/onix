import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, '..');
const repoRoot = resolve(siteRoot, '..');
const appConfig = JSON.parse(readFileSync(resolve(repoRoot, 'onix-app/app.json'), 'utf8'));
const apkPath = resolve(process.argv[2] || resolve(repoRoot, 'onix-app/android/app/build/outputs/apk/release/app-release.apk'));
if (!existsSync(apkPath)) {
    print_error(`APK not found: ${apkPath}`);
    print_error('Build it first: bash onix-app/scripts/build-apk.sh');
    process.exit(1);
}
const size = statSync(apkPath).size;
const sha256 = await new Promise((resolveHash, reject) => {
    const hash = createHash('sha256');
    createReadStream(apkPath)
        .on('data', (chunk) => hash.update(chunk))
        .on('end', () => resolveHash(hash.digest('hex')))
        .on('error', reject);
});
const versionCode = appConfig.expo?.android?.versionCode;
const versionName = appConfig.expo?.version;
if (typeof versionCode !== 'number' || typeof versionName !== 'string') {
    print_error('app.json must contain expo.version and expo.android.versionCode');
    process.exit(1);
}
const manifest = {
    versionCode,
    versionName,
    apkUrl: process.env.APK_PUBLIC_URL || 'https://fenix.80-71-224-68.sslip.io/download/android',
    size,
    sha256,
    notes: process.env.APK_RELEASE_NOTES || 'Скачайте APK и установите поверх текущей версии — аккаунт и данные сохранятся.',
    publishedAt: new Date().toISOString(),
};
const outDir = resolve(siteRoot, 'public/downloads');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'android.json'), `${JSON.stringify(manifest, null, 2)}\n`);
print_log(`Wrote ${resolve(outDir, 'android.json')}`);
print_log(`APK: ${apkPath} (${(size / 1024 / 1024).toFixed(1)} MB, sha256 ${sha256.slice(0, 12)}…)`);

function print_log(...values) { console.log(...values); }

function print_error(...values) { console.error(...values); }
