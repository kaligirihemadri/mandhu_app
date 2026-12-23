import { useCallback, useEffect, useRef, useState } from 'react';

export function usePoll<T>(key: string, fetcher: () => Promise<T>, ms = 3000) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    setData(undefined);
    setError(null);
    setLoading(true);

    const run = async (force = false) => {
      if (cancelled) return;
      const canFetch = navigator.onLine !== false && (force || document.visibilityState === 'visible');
      if (canFetch) {
        try {
          const next = await fetcherRef.current();
          if (!cancelled) {
            setData(next);
            setError(null);
          }
        } catch (e) {
          if (!cancelled) setError(e instanceof Error ? e : new Error('Could not load data.'));
        }
      }
      if (!cancelled) {
        setLoading(false);
        timer = window.setTimeout(() => void run(false), ms);
      }
    };

    const wake = () => {
      if (document.visibilityState === 'visible') {
        window.clearTimeout(timer);
        void run(true);
      }
    };

    void run(true);
    window.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [key, ms]);

  const refresh = useCallback(async () => {
    try {
      const next = await fetcherRef.current();
      setData(next);
      setError(null);
      setLoading(false);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Could not load data.'));
      setLoading(false);
      return undefined;
    }
  }, []);

  return { data, error, loading, refresh, setData };
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}
