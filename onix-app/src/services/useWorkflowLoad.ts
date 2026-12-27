import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
export function useWorkflowLoad<T>(load: () => Promise<T>, deps: unknown[] = [], poll = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  const signature = JSON.stringify(deps);
  useEffect(() => {
    loader.current = load;
  });
  useFocusEffect(
    useCallback(() => {
      void signature;
      void tick;
      let alive = true;
      const refresh = () =>
        loader
          .current()
          .then((value) => {
            if (alive) {
              setData(value);
              setError('');
            }
          })
          .catch((e: Error) => {
            if (alive) setError(e.message);
          });
      void refresh();
      const timer = poll
        ? setInterval(() => {
            if (AppState.currentState === 'active') void refresh();
          }, poll)
        : undefined;
      return () => {
        alive = false;
        if (timer) clearInterval(timer);
      };
    }, [signature, tick, poll]),
  );
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data, error, reload };
}
