import { useCallback, useEffect, useRef, useState } from 'react';

// Loads data for a page: { data, error, loading, reload }.
// `loader` is re-run when any item in `deps` changes. reload() refreshes quietly.
export default function useResource(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const run = useCallback(async (quiet) => {
    const ticket = ++latest.current;
    if (!quiet) setState({ data: null, error: null, loading: true });
    try {
      const data = await loaderRef.current();
      if (ticket === latest.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (ticket === latest.current) setState({ data: null, error, loading: false });
    }
  }, []);

  useEffect(() => {
    run(false);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, reload: useCallback(() => run(true), [run]), retry: useCallback(() => run(false), [run]) };
}
