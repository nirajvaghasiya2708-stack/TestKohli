import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader and keeps { data, error, loading, reload }. */
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const alive = useRef(true);
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await loader();
      if (alive.current) setState({ data, error: null, loading: false });
    } catch (e) {
      if (alive.current) setState({ data: null, error: e.message || String(e), loading: false });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; }, [run]);
  useEffect(() => {
    let last = Date.now();
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - last > 15000) { last = Date.now(); run(); } };
    window.addEventListener('focus', again);
    document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); };
  }, [run]);
  return { ...state, reload: run };
}

/** Throws a readable error for a Supabase { data, error } result, otherwise returns data. */
export function must({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}
