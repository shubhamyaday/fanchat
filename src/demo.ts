// Demo build only: the real queue engine running in this page, with sample people drawn on canvas.
import { createEngine } from '../shared/engine.js';
import { stamp } from './backend';
import { SAMPLE_HOSTS, SAMPLE_FANS, YOU, faceStream, still, type Look } from './sample-people';
import type { Backend, Notice, Snapshot } from './types';

export function createDemo(): Backend {
  let n = 0; const newId = () => `d${++n}`;
  let snap: Snapshot = { state: null, link: 'on' }, viewer = '', queued = false;
  const subs = new Set<() => void>(), noticeSubs = new Set<(x: Notice) => void>();
  const looks = new Map<string, Look>(), frames = new Map<string, string>(), mouths = new Set<{ until: () => number }>();
  const store = { all: () => [], put() {}, del() {} };
  const mine = (id: string) => id === fanMe || id === hostMe;
  let fanMe = '', hostMe = '';
  let ready = false;

  const e: any = (createEngine as any)({
    store, newId, config: { GAP_MS: 5000 } as any,
    callMs: (c: any, C: any) => (mine(c.hostId) || mine(c.fanId) ? C.CALL_MS : 9_000 + Math.random() * 5_000), // other people's calls run short so the demo line moves
    onChange: () => { if (!queued) { queued = true; setTimeout(refresh, 40); } },
    onNotice: (to: string, x: Notice) => { if (to === viewer) noticeSubs.forEach((f) => f(x)); },
  });
  function refresh() {
    queued = false; if (!ready) return;
    snap = { state: stamp(e.view(viewer)), link: 'on' }; subs.forEach((f) => f());
  }
  const add = (l: Look, role: string) => { const u = e.addUser({ accept: true, name: l.name, handle: l.handle, role, category: l.category, bio: l.bio, photo: still(l) }); looks.set(u.id, l); return u.id as string; };

  const hosts = SAMPLE_HOSTS.map((l) => add(l, 'host')), fans = SAMPLE_FANS.map((l) => add(l, 'fan'));
  fanMe = add({ ...YOU, handle: 'you' }, 'fan'); hostMe = add({ ...YOU, name: 'You', handle: 'your_page', category: 'Your topic', bio: 'This is how your page looks to fans.' }, 'host');
  viewer = fanMe;
  const asks = SAMPLE_FANS.map((l) => l.asks ?? '');
  const join = (f: number, h: string) => { try { e.act(fans[f], 'join', { hostId: h, kind: asks[f] ? 'question' : 'hi', question: asks[f] }); } catch { /* already there */ } };
  [[0, 1, 2, 3], [4, 5, 6, 7, 8], [1, 5, 8], [2, 6], [0, 3, 4, 7]].forEach((list, h) => list.forEach((f) => join(f, hosts[h])));
  [0, 3, 5, 2, 7, 8].forEach((f) => join(f, hostMe));
  for (const id of [...hosts, ...fans, fanMe, hostMe]) e.connect(id);
  ready = true;
  e.act(hosts[0], 'goLive'); e.act(hosts[1], 'goLive');

  // sample people answer, connect, and get back in line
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

  const api: Backend & { viewAs(role: string): void; skip(): void } = {
    demo: true,
    get: () => snap,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    onNotice: (f) => { noticeSubs.add(f); return () => noticeSubs.delete(f); },
    act: async (name, args) => e.act(viewer, name, args),
    signup: async () => {}, login: async () => {}, logout: async () => {}, deleteAccount: async () => { throw new Error("There's no account to delete in this demo. It works in the app itself."); },
    saveProfile: async (p) => { e.act(viewer, 'updateProfile', p); },
    findHost: async (h) => e.hostByHandle(h),
    async uploadPhoto(callId, own, peer) {
      const { moment, write, done } = e.addPhoto(viewer, callId, { own: !!own, peer: !!peer });
      for (const [which, side] of write) frames.set(`${moment.id}/${side}`, (which === 'own' ? own : peer)!);
      setTimeout(done, 700); moment.from.push(moment.from[0] === 'fan' ? 'host' : 'fan');
    },
    frame: async (id, side) => frames.get(`${id}/${side}`)!,
    async saveFile(name, dataUrl) {
      const d = await (window as any).claude?.use?.('downloads');
      if (!d) throw new Error('Downloads are off in this preview. They work in the app itself.');
      await d.save({ filename: name, data: await (await fetchBlob(dataUrl)) });
    },
    alerts: async () => 'on', enableAlerts: async () => 'on',
    openCamera: async () => faceStream(looks.get(viewer)!, false, () => snap.state?.call),
    connect(call, _local, onRemote) {
      const s = faceStream(looks.get(call.peer.id)!, true, () => snap.state?.call);
      const t = setTimeout(() => onRemote(s), 700);
      return () => { clearTimeout(t); s.getTracks().forEach((x) => x.stop()); };
    },
    viewAs(role) { viewer = role === 'host' ? hostMe : fanMe; refresh(); },
    skip() { const c = snap.state?.call; if (c) e.act(c.hostId, 'wrapUp'); },
  };
  refresh();
  return api;
}
async function fetchBlob(u: string) { const b = atob(u.split(',')[1]); return new Blob([Uint8Array.from(b, (c) => c.charCodeAt(0))], { type: 'image/jpeg' }); }
