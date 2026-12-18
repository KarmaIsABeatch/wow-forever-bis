/** Loads the JSON files written by the sync script (web/public/data). */
import { useEffect, useState } from "react";

const cache = new Map<string, Promise<unknown>>();

export function load<T>(file: string): Promise<T> {
  if (!cache.has(file)) {
    cache.set(
      file,
      fetch(`data/${file}`, { cache: "no-cache" }).then((r) => {
        if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
        return r.json();
      }),
    );
  }
  return cache.get(file) as Promise<T>;
}

export function useData<T>(file: string | null): { data: T | null; error: boolean } {
  const [state, setState] = useState<{ data: T | null; error: boolean }>({ data: null, error: false });
  useEffect(() => {
    if (!file) return;
    let alive = true;
    setState({ data: null, error: false });
    load<T>(file).then(
      (data) => alive && setState({ data, error: false }),
      () => alive && setState({ data: null, error: true }),
    );
    return () => {
      alive = false;
    };
  }, [file]);
  return state;
}
