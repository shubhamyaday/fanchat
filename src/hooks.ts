import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { useToast } from '@astryxdesign/core/Toast';
import type { Backend } from './types';

export const ApiContext = createContext<Backend>(null as any);
export const useApi = () => useContext(ApiContext);
export function useSnapshot() { const api = useApi(); return useSyncExternalStore(api.subscribe, api.get); }

/** Runs an action and shows its error, if any. */
export function useAct() {
  const api = useApi(), toast = useToast();
  return useCallback(async (name: string, args?: any) => {
    try { await api.act(name, args); return true; } catch (e: any) { toast({ body: e.message, type: 'error', isAutoHide: true }); return false; }
  }, [api, toast]);
}

// ---- pages ----
let memory = '';
const subs = new Set<() => void>();
declare const __DEMO__: boolean;
const read = () => (__DEMO__ ? memory : location.hash.replace(/^#\/?/, ''));
export function go(path: string) {
  if (__DEMO__) { memory = path; subs.forEach((f) => f()); } else location.hash = `/${path}`;
  scrollTo(0, 0);
}
export function useRoute() {
  return useSyncExternalStore((f) => { subs.add(f); addEventListener('hashchange', f); return () => { subs.delete(f); removeEventListener('hashchange', f); }; }, read);
}

/** Milliseconds left until a moment on this device's clock, refreshed often enough for a countdown. */
export function useLeft(until: number | null | undefined, every = 100) {
  const [, tick] = useState(0);
  useEffect(() => { if (until == null) return; const t = setInterval(() => tick((n) => n + 1), every); return () => clearInterval(t); }, [until, every]);
  return until == null ? 0 : Math.max(0, until - performance.now());
}

// ---- one camera shared by the whole app ----
type Cam = { stream: MediaStream | null; error: string; starting: boolean };
let cam: Cam = { stream: null, error: '', starting: false };
const camSubs = new Set<() => void>();
const setCam = (c: Partial<Cam>) => { cam = { ...cam, ...c }; camSubs.forEach((f) => f()); };
let wanted = false;
export async function startCamera(api: Backend) {
  wanted = true;
  if (cam.stream || cam.starting) return cam.stream;
  setCam({ starting: true, error: '' });
  try {
    const stream = await api.openCamera();
    if (!wanted) { stream.getTracks().forEach((t) => t.stop()); setCam({ starting: false }); return null; }
    setCam({ stream, starting: false });
    return stream;
  } catch (e: any) { setCam({ starting: false, error: e.message }); return null; }
}
export function stopCamera() { wanted = false; cam.stream?.getTracks().forEach((t) => t.stop()); if (cam.stream || cam.error) setCam({ stream: null, error: '' }); }
export const useCamera = () => useSyncExternalStore((f) => { camSubs.add(f); return () => camSubs.delete(f); }, () => cam);

export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
export const wait = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'less than a minute' : m < 60 ? `about ${m} min` : `about ${Math.round(m / 6) / 10} hr`; };
