"use client";

import { useCallback, useEffect, useState } from "react";

export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    run().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (e: unknown) =>
        alive && setState({ data: null, error: e instanceof Error ? e.message : "Something went wrong.", loading: false }),
    );
    return () => {
      alive = false;
    };
  }, [run, attempt]);

  return { ...state, retry: () => setAttempt((a) => a + 1) };
}
