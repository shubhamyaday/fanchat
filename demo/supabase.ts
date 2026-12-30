// Demo only: stands in for src/lib/supabase.ts. The first version's in-memory rules, with drawn sample people who answer by themselves.
import { createEngine } from './engine.js';
import { SAMPLE_FANS, SAMPLE_HOSTS, still, YOU, type Look } from './people';

let n = 0; const newId = () => `d${++n}`;
export const looks = new Map<string, Look>();
const files = new Map<string, string>(), callOf = new Map<string, string>(), pokes = new Set<() => void>(), authSubs = new Set<(e: string, s: any) => void>();
let fanMe = '', hostMe = '', viewer = '', queued = false;
const mine = (id: string) => id === fanMe || id === hostMe;
const e: any = (createEngine as any)({
  store: { all: () => [], put() {}, del() {} }, newId, config: { GAP_MS: 6000, HOLD_MS: 1500 },
  callMs: (c: any, C: any) => (mine(c.hostId) || mine(c.fanId) ? C.CALL_MS : 9000 + Math.random() * 5000), // other people's calls run short so the line moves
  onChange: () => { if (!queued) { queued = true; setTimeout(() => { queued = false; pokes.forEach((f) => f()); }, 40); } },
});
const add = (l: Look, role: string, color: number) => { const u = e.addUser({ accept: true, name: l.name, handle: l.handle, role, category: l.category, bio: l.bio, color, photo: still(l) }); looks.set(u.id, l); return u.id as string; };
const hosts = SAMPLE_HOSTS.map((l, i) => add(l, 'host', [0, 3, 4, 1, 2][i])), fans = SAMPLE_FANS.map((l, i) => add(l, 'fan', (i * 2) % 5));
fanMe = add({ ...YOU, handle: 'you' }, 'fan', 1); hostMe = add({ ...YOU, handle: 'your_page', category: 'Your topic', bio: 'This is how your page looks to fans.' }, 'host', 3); viewer = fanMe;
const join = (f: number, h: string) => { try { const q = SAMPLE_FANS[f].asks ?? ''; e.act(fans[f], 'join', { hostId: h, kind: q ? 'question' : 'hi', question: q }); } catch { /* already in line */ } };
[[0, 1, 2], [4, 5, 6, 7, 8], [1, 5, 8], [2, 6], [0, 3, 4, 7]].forEach((l, h) => l.forEach((f) => join(f, hosts[h]))); [0, 3, 5, 2, 7, 8].forEach((f) => join(f, hostMe));
for (const id of [...hosts, ...fans, fanMe, hostMe]) e.connect(id);
e.act(hosts[0], 'goLive'); e.act(hosts[1], 'goLive');
const acted = new Set<string>();
setInterval(() => {
  for (const id of [...fans, ...hosts]) {
    const c = e.view(id).call; if (!c) continue;
    const once = (k: string, ms: number, fn: () => void) => { if (!acted.has(c.id + id + k)) { acted.add(c.id + id + k); setTimeout(() => { try { fn(); } catch { /* the call moved on */ } }, ms); } };
    if (c.role === 'fan' && c.phase === 'ringing') once('a', 1800, () => e.act(id, 'accept'));
    if (c.phase === 'connecting') once('r', 1200, () => e.act(id, 'ready', { callId: c.id }));
  }
  hosts.slice(0, 2).forEach((h) => { if (e.lineIds(h).length < 3) join(Math.floor(Math.random() * fans.length), h); });
}, 700);

const host = (h: any) => h && ({ ...h, topic: h.category });
function state() {
  const v = e.view(viewer);
  return { ...v, me: { ...v.me, topic: v.me.category, suspended: false }, blocked: v.me.blocked, tickets: v.tickets.map((t: any) => ({ ...t, host: host(t.host) })),
    moments: v.moments.map((m: any) => ({ ...m, id: callOf.get(m.id) ?? m.id, at: new Date(m.at).toISOString(), hostFrame: m.frames.host, fanFrame: m.frames.fan })), notices: v.notices.map((x: any) => ({ ...x, at: new Date(x.at).toISOString() })) };
}
const A = (name: string, args?: any) => e.act(viewer, name, args);
const calls: Record<string, (a: any) => any> = {
  my_state: state, hosts: ({ q }) => e.view(viewer).hosts.map(host).filter((h: any) => h.id !== hostMe && `${h.name} ${h.handle} ${h.topic}`.toLowerCase().includes(String(q ?? '').trim().toLowerCase())),
  host_page: ({ h }) => host(e.hostByHandle(h)), join_line: ({ host, question }) => A('join', { hostId: host, kind: question.trim() ? 'question' : 'hi', question }), edit_question: ({ host, question }) => A('editQuestion', { hostId: host, question }), leave_line: ({ host }) => A('leave', { hostId: host }),
  go_live: () => A('goLive'), stop_live: () => A('stop'), call_next: () => A('callNext'), set_line: (a) => A('setRoom', a), remove_fan: ({ entry, block }) => A('removeFan', { entryId: entry, block }), accept_call: () => A('accept'),
  beat: ({ call, connected }) => connected && A('ready', { callId: call }), tick: () => {}, wrap_up: () => A('wrapUp'), hang_up: () => A('hangup'),
  add_photo: ({ call, own, peer }) => { const r = e.addPhoto(viewer, call, { own, peer }); callOf.set(r.moment.id, call); r.moment.from.push(r.moment.from[0] === 'fan' ? 'host' : 'fan'); setTimeout(r.done, 500); },
  block_user: ({ who }) => A('block', { userId: who }), unblock_user: ({ who }) => A('unblock', { userId: who }), report_user: ({ who, ...a }) => A('report', { userId: who, ...a }), read_notices: () => A('readNotices'), accept_terms: () => A('acceptTerms'),
  update_profile: ({ name, topic, bio, photo }) => A('updateProfile', { name, category: topic, bio, ...(photo && { photo: files.get(photo) }) }),
};
export const ready = true;
export const oops = (message: string) => Object.assign(new Error(message), { friendly: true });
export const say = (x: any) => String(x?.message ?? 'Something went wrong. Try again.');
export async function rpc<T = any>(name: string, args: any = {}): Promise<T> { return (calls[name]?.(args) ?? null) as T; }
export async function fn<T = any>(name: string): Promise<T> { if (name === 'delete-account') throw oops("There's no account to delete in this demo."); return {} as T; }
export const faceUrl = (photo: string) => photo;
export const frameUrl = async (path: string) => files.get(path) ?? '';
const session = () => ({ access_token: 'demo', user: { id: viewer, email: 'you@example.com' } });
const put = async (path: string, body: ArrayBuffer) => { files.set(path, `data:image/jpeg;base64,${btoa(Array.from(new Uint8Array(body), (b) => String.fromCharCode(b)).join(''))}`); return { error: null }; };
export const db: any = {
  auth: { onAuthStateChange(f: any) { authSubs.add(f); setTimeout(() => f('SIGNED_IN', session()), 0); }, getSession: async () => ({ data: { session: session() } }), signOut: async () => {}, startAutoRefresh() {}, stopAutoRefresh() {} },
  realtime: { setAuth() {} }, storage: { from: () => ({ upload: put, remove: async () => ({}) }) },
  channel: () => { let f = () => {}; const c = { on: (_a: any, _b: any, g: any) => { f = g; return c; }, subscribe: () => { pokes.add(f); return c; }, end: () => pokes.delete(f) }; return c; }, removeChannel: (c: any) => c.end(),
};
export function viewAs(role: 'fan' | 'host') { viewer = role === 'host' ? hostMe : fanMe; authSubs.forEach((f) => f('SIGNED_IN', session())); }
export const viewing = () => viewer;
export const callNow = () => e.view(viewer).call;
export const skip = () => { const c = callNow(); if (c) e.act(c.hostId, 'wrapUp'); };
