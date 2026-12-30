// One copy of "my state", refreshed when the database says something changed, when a countdown ends, and every so often in case a message was missed.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { db, rpc, say } from './supabase';
import type { Notice, State } from './types';

type Snap = { signedIn: boolean | null; state: State | null; online: boolean };
let snap: Snap = { signedIn: null, state: null, online: true };
const subs = new Set<() => void>(), noticeSubs = new Set<(n: Notice) => void>();
const set = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
export const useMine = () => useStore().state!;
export const onNotice = (f: (n: Notice) => void) => { noticeSubs.add(f); return () => { noticeSubs.delete(f); }; };
export const clock = () => performance.now();

const POLL = Number(process.env.EXPO_PUBLIC_POLL_MS) || 15000;
let uid = '', running = false, again = false, seen: Set<string> | null = null, deadline: any, poll: any;
const channels = new Map<string, RealtimeChannel>();

export async function refresh(): Promise<void> {
  if (!uid) return;
  if (running) { again = true; return; }
  running = true;
  const who = uid;
  try {
    const s = await rpc<Partial<State> & { me: State["me"] }>('my_state');
    if (who !== uid) return;
    const now = clock();
    if (s.call) s.call.until = now + s.call.leftMs;
    if (s.studio) s.studio.nextAt = s.studio.nextInMs == null ? null : now + s.studio.nextInMs;
    set({ state: { blocked: [], tickets: [], call: null, studio: null, moments: [], notices: [], safety: null, ...s }, online: true });
    if (s.me) { listen([`user:${uid}`, ...(s.tickets ?? []).map((t) => `line:${t.host.id}`)]); announce(s.notices ?? []); schedule(snap.state!); }
  } catch (e: any) { if (/fetch|network/i.test(String(e?.message))) set({ online: false }); else say(e); }
  finally { running = false; if (again) { again = false; refresh(); } }
}
/** Tells the database when a countdown this phone can see has ended. Anyone in the call may do it, and doing it twice is harmless. */
function schedule(s: State) {
  clearTimeout(deadline);
  const at = s.call ? s.call.until + (s.call.phase === 'live' ? 1600 : 200) : s.studio?.nextAt ? s.studio.nextAt + 100 : null;
  if (at == null) return;
  deadline = setTimeout(async () => { await rpc('tick', { host: s.call?.hostId ?? uid }).catch(() => {}); refresh(); }, Math.max(150, at - clock()));
}
function announce(list: Notice[]) {
  const fresh = seen ? list.filter((n) => !seen!.has(n.id) && !n.read) : [];
  seen = new Set([...(seen ?? []), ...list.map((n) => n.id)]);
  fresh.reverse().forEach((n) => noticeSubs.forEach((f) => f(n)));
}
function listen(topics: string[]) {
  for (const [t, c] of channels) if (!topics.includes(t)) { db.removeChannel(c); channels.delete(t); }
  for (const t of topics) if (!channels.has(t)) {
    const c = db.channel(t, { config: { private: true } }).on('broadcast', { event: 'changed' }, () => {
      // people far back in a long line spread their refreshes out
      const ahead = t.startsWith('line:') ? snap.state?.tickets.find((x) => t.endsWith(x.host.id))?.ahead ?? 0 : 0;
      setTimeout(refresh, ahead > 5 ? Math.random() * Math.min(8000, ahead * 60) : 0);
    }).subscribe();
    channels.set(t, c);
  }
}
function stop() { listen([]); clearTimeout(deadline); clearInterval(poll); seen = null; }

db.auth.onAuthStateChange((_event, session) => {
  const id = session?.user.id ?? '';
  if (id === uid && snap.signedIn !== null) return;
  stop(); uid = id;
  set({ signedIn: !!id, state: null });
  if (!id) return;
  db.realtime.setAuth(session!.access_token);
  poll = setInterval(() => AppState.currentState === 'active' && refresh(), POLL);
  setTimeout(refresh, 0);
});
AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });

/** Runs an action, refreshes, and shows its error if it had one. */
export async function act(name: string, args?: Record<string, any>): Promise<boolean> {
  try { await rpc(name, args); await refresh(); return true; } catch (e) { toast(say(e)); refresh(); return false; }
}

// ---- short messages at the top of the screen ----
type Msg = { id: number; title?: string; body: string } | null;
let msg: Msg = null, msgTimer: any, msgId = 0; const msgSubs = new Set<() => void>();
export function toast(body: string, title?: string) { clearTimeout(msgTimer); msg = { id: ++msgId, body, title }; msgSubs.forEach((f) => f()); msgTimer = setTimeout(hideToast, title ? 8000 : 5000); }
export function hideToast() { msg = null; msgSubs.forEach((f) => f()); }
export const useToast = () => useSyncExternalStore((f) => { msgSubs.add(f); return () => msgSubs.delete(f); }, () => msg, () => msg);

export function useLeft(until: number | null | undefined, every = 200) {
  const [, tick] = useState(0);
  useEffect(() => { if (until == null) return; const t = setInterval(() => tick((n) => n + 1), every); return () => clearInterval(t); }, [until, every]);
  return until == null ? 0 : Math.max(0, until - clock());
}
export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
export const wait = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'less than a minute' : m < 60 ? `about ${m} min` : `about ${Math.round(m / 6) / 10} hr`; };
export const first = (name: string) => name.split(' ')[0];
