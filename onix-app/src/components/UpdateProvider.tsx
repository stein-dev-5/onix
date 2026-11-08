import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, AppState } from 'react-native';

import {
  checkForUpdate,
  getDownloadStatus,
  getVersionInfo,
  installDownloadedApk,
  isApkUpdaterSupported,
  startDownload,
  type ApkManifest,
  type DownloadStatus,
  type VersionInfo,
} from '../services/apkUpdate';
import { UpdatePrompt } from './UpdatePrompt';

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'error';

export interface ApkUpdateState {
  phase: UpdatePhase;
  manifest?: ApkManifest;
  current?: VersionInfo;
  progress: number;
  downloaded: number;
  total: number;
  error?: string;
  supported: boolean;
}

interface UpdateContextValue {
  state: ApkUpdateState;
  check: (manual?: boolean) => Promise<void>;
  start: () => Promise<void>;
  installNow: () => Promise<void>;
  dismiss: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export function UpdateProvider({ children }: { children: ReactNode }) {
  const supported = isApkUpdaterSupported;
  const [phase, setPhase] = useState<UpdatePhase>('idle');
  const [manifest, setManifest] = useState<ApkManifest>();
  const [current, setCurrent] = useState<VersionInfo>();
  const [progress, setProgress] = useState(0);
  const [downloaded, setDownloaded] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string>();

  const phaseRef = useRef<UpdatePhase>('idle');
  const checkingRef = useRef(false);
  const dismissedRef = useRef<number | null>(null);
  const lastCheckRef = useRef(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const installNowRef = useRef<() => Promise<void>>(async () => {});

  const setPhaseSafe = useCallback((next: UpdatePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    dismissedRef.current = manifest?.versionCode ?? null;
    setError(undefined);
    setPhaseSafe('idle');
  }, [manifest?.versionCode, setPhaseSafe]);

  const installNow = useCallback(async () => {
    if (!supported) return;
    setPhaseSafe('installing');
    setError(undefined);
    try {
      await installDownloadedApk();
      setPhaseSafe('idle');
      setManifest(undefined);
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code === 'install_permission') {
        setPhaseSafe('ready');
        Alert.alert(
          'Разрешите установку',
          'Откройте «Установка неизвестных приложений», разрешите для Феникса и нажмите «Установить» ещё раз.',
        );
      } else {
        setPhaseSafe('error');
        setError(messageOf(e));
      }
    }
  }, [setPhaseSafe, supported]);

  useEffect(() => {
    installNowRef.current = installNow;
  }, [installNow]);

  const start = useCallback(async () => {
    if (!manifest || !supported) return;
    stopPolling();
    setError(undefined);
    setDownloaded(0);
    setTotal(manifest.size ?? 0);
    setProgress(0);
    setPhaseSafe('downloading');

    try {
      await startDownload(manifest);
      pollRef.current = setInterval(async () => {
        try {
          const status = await getDownloadStatus();
          if (status.total > 0) setTotal(status.total);
          setDownloaded(status.downloaded);
          setProgress(status.total > 0 ? Math.min(1, status.downloaded / status.total) : 0);

          if (status.status === 'successful') {
            stopPolling();
            setDownloaded(status.total || status.downloaded);
            setProgress(1);
            setPhaseSafe('ready');
            void installNowRef.current();
          } else if (status.status === 'failed') {
            stopPolling();
            setPhaseSafe('error');
            setError(downloadError(status));
          }
        } catch {
          // Keep polling: the app may have just returned from the background.
        }
      }, 700);
    } catch (e) {
      setPhaseSafe('error');
      setError(messageOf(e));
    }
  }, [manifest, setPhaseSafe, stopPolling, supported]);

  const check = useCallback(
    async (manual = false) => {
      if (!supported) {
        if (manual) {
          Alert.alert(
            'Обновления',
            'Проверка обновлений работает в установленном Android-приложении. В Expo Go и браузере она недоступна.',
          );
        }
        return;
      }
      if (
        checkingRef.current ||
        phaseRef.current === 'downloading' ||
        phaseRef.current === 'installing'
      ) {
        return;
      }

      checkingRef.current = true;
      if (manual) setPhaseSafe('checking');
      try {
        const result = await checkForUpdate();
        setCurrent(result.current);
        lastCheckRef.current = Date.now();

        if (result.hasUpdate && (manual || dismissedRef.current !== result.manifest.versionCode)) {
          setManifest(result.manifest);
          setError(undefined);
          setPhaseSafe('available');
        } else {
          setPhaseSafe('idle');
          if (manual) {
            Alert.alert(
              'Обновления',
              result.hasUpdate
                ? 'Новая версия уже готова к установке.'
                : `У вас последняя версия — ${result.current.versionName}.`,
            );
          }
        }
      } catch (e) {
        setPhaseSafe('idle');
        if (manual) Alert.alert('Не удалось проверить обновления', messageOf(e));
      } finally {
        checkingRef.current = false;
      }
    },
    [setPhaseSafe, supported],
  );

  useEffect(() => {
    if (!supported) return;
    void getVersionInfo().then(setCurrent).catch(() => {});
    const timer = setTimeout(() => void check(false), 1800);
    return () => clearTimeout(timer);
  }, [check, supported]);

  useEffect(() => {
    if (!supported) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (phaseRef.current !== 'idle' && phaseRef.current !== 'available') return;
      if (Date.now() - lastCheckRef.current < CHECK_INTERVAL_MS) return;
      void check(false);
    });
    return () => sub.remove();
  }, [check, supported]);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const state: ApkUpdateState = {
    phase,
    manifest,
    current,
    progress,
    downloaded,
    total,
    error,
    supported,
  };

  const value: UpdateContextValue = {
    state,
    check,
    start,
    installNow,
    dismiss,
  };

  return (
    <UpdateContext.Provider value={value}>
      {children}
      <UpdatePrompt state={state} onStart={start} onInstall={installNow} onDismiss={dismiss} />
    </UpdateContext.Provider>
  );
}

export function useApkUpdate(): UpdateContextValue {
  const value = useContext(UpdateContext);
  if (!value) throw new Error('useApkUpdate must be used inside UpdateProvider');
  return value;
}

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Неизвестная ошибка. Попробуйте ещё раз.';
}

function downloadError(status: DownloadStatus): string {
  if (status.reason === 'checksum_mismatch') {
    return 'Файл обновления повреждён. Попробуйте скачать его ещё раз.';
  }
  if (status.reason === 'file_missing' || status.reason === 'download_missing') {
    return 'Система не нашла скачанный файл. Попробуйте скачать обновление ещё раз.';
  }
  return 'Не удалось скачать обновление. Проверьте интернет и попробуйте снова.';
}
