import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

/**
 * Manifest served by the site. Override with EXPO_PUBLIC_UPDATE_URL for a
 * staging build; the default is the same public file the website reads.
 */
export const UPDATE_MANIFEST_URL = (
  process.env.EXPO_PUBLIC_UPDATE_URL || 'https://45-67-193-199.sslip.io/downloads/android.json'
).replace(/\/$/, '');

export interface ApkManifest {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  size?: number;
  sha256?: string;
  notes?: string;
  publishedAt?: string;
}

export interface VersionInfo {
  versionCode: number;
  versionName: string;
}

export interface DownloadStatus {
  status: 'idle' | 'running' | 'successful' | 'failed';
  downloaded: number;
  total: number;
  reason?: string;
}

interface NativeApkUpdater {
  getVersionInfo(): Promise<VersionInfo>;
  download(url: string, fileName: string, expectedSha256: string): Promise<number>;
  getDownloadStatus(): Promise<DownloadStatus>;
  install(): Promise<boolean>;
  canInstall(): Promise<boolean>;
  openInstallSettings(): Promise<boolean>;
}

const native = (NativeModules.ApkUpdater ?? null) as NativeApkUpdater | null;

/** The updater only exists in a real Android build, not in Expo Go or on the web. */
export const isApkUpdaterSupported = Platform.OS === 'android' && native != null;

export async function getVersionInfo(): Promise<VersionInfo> {
  if (native) {
    try {
      return await native.getVersionInfo();
    } catch {
      // Fall through to the Expo config on a broken native module.
    }
  }
  return { versionCode: 0, versionName: Constants.expoConfig?.version ?? '—' };
}

export async function fetchManifest(): Promise<ApkManifest> {
  const res = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  });
  if (!res.ok) throw new Error(`Не удалось проверить обновление (${res.status})`);

  const data = (await res.json()) as Partial<ApkManifest>;
  if (
    typeof data.versionCode !== 'number' ||
    typeof data.versionName !== 'string' ||
    typeof data.apkUrl !== 'string' || !data.apkUrl.startsWith('https://') ||
    !Number.isSafeInteger(data.versionCode) || data.versionCode <= 0 ||
    typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(data.sha256)
  ) {
    throw new Error('Сервер вернул некорректный манифест обновления');
  }
  return data as ApkManifest;
}

export async function checkForUpdate(): Promise<{
  manifest: ApkManifest;
  current: VersionInfo;
  hasUpdate: boolean;
}> {
  const [manifest, current] = await Promise.all([fetchManifest(), getVersionInfo()]);
  return { manifest, current, hasUpdate: manifest.versionCode > current.versionCode };
}

export async function startDownload(manifest: ApkManifest): Promise<number> {
  if (!native) throw new Error('Обновления доступны только в установленном Android-приложении');
  return native.download(
    manifest.apkUrl,
    `fenix-${manifest.versionName}.apk`,
    manifest.sha256 ?? '',
  );
}

export async function getDownloadStatus(): Promise<DownloadStatus> {
  if (!native) return { status: 'idle', downloaded: 0, total: 0 };
  return native.getDownloadStatus();
}

export async function installDownloadedApk(): Promise<void> {
  if (!native) throw new Error('Установка доступна только в Android-приложении');
  await native.install();
}

export async function canInstallApk(): Promise<boolean> {
  if (!native) return false;
  return native.canInstall();
}

export async function openInstallSettings(): Promise<void> {
  if (native) await native.openInstallSettings();
}
