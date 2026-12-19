import { Cache } from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";

const queryCache = new Cache({ namespace: "mihomo-query" });

function readCache<T>(key: string): T | undefined {
  try {
    const raw = queryCache.get(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, value: string) {
  try {
    queryCache.set(key, value);
  } catch {
    // caching is best-effort
  }
}

export function useMihomoQuery<T>(
  cacheKey: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  intervalMs = 2000,
) {
  const initialData = useRef<T | undefined>(undefined);
  const initialized = useRef(false);
  if (!initialized.current) {
    initialized.current = true;
    initialData.current = readCache<T>(cacheKey);
  }

  const [data, setData] = useState<T | undefined>(initialData.current);
  const [error, setError] = useState<Error>();
  const [isLoading, setIsLoading] = useState(initialData.current === undefined);
  const dataRef = useRef<T | undefined>(initialData.current);
  const errorRef = useRef<Error | undefined>(undefined);
  const loadingRef = useRef(initialData.current === undefined);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const fresh = await fetchRef.current(controller.signal);
      if (controller.signal.aborted || !mountedRef.current) return;
      const serialized = JSON.stringify(fresh);
      if (dataRef.current === undefined || JSON.stringify(dataRef.current) !== serialized) {
        dataRef.current = fresh;
        setData(fresh);
        writeCache(cacheKey, serialized);
      }
      if (errorRef.current) {
        errorRef.current = undefined;
        setError(undefined);
      }
      if (loadingRef.current) {
        loadingRef.current = false;
        setIsLoading(false);
      }
    } catch (e) {
      if (controller.signal.aborted || !mountedRef.current) return;
      const err = e instanceof Error ? e : new Error(String(e));
      errorRef.current = err;
      setError(err);
      if (loadingRef.current) {
        loadingRef.current = false;
        setIsLoading(false);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [cacheKey]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [refresh]);

  useEffect(() => {
    if (intervalMs <= 0) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (cancelled) return;
      if (!abortRef.current) {
        await refresh();
      }
      if (!cancelled) timer = setTimeout(tick, intervalMs);
    };
    timer = setTimeout(tick, intervalMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [refresh, intervalMs]);

  return { data, error, isLoading, revalidate: refresh };
}
