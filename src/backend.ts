import type { AlertStatus, Backend, Notice, Signal, Snapshot } from './types';
import { connectPeer } from './peer';

export function stamp(state: any) { // server times are "ms from now"; pin them to this device's clock
  const now = performance.now();
  if (state.call) state.call.until = now + state.call.leftMs;
  if (state.studio) state.studio.nextAt = state.studio.nextInMs == null ? null : now + state.studio.nextInMs;
  return state;
}

export function createBackend(): Backend {
  let snap: Snapshot = { state: null, link: 'connecting' };
  let token = localStorage.getItem('fanchat.token') ?? '';
  let ws: WebSocket, tries = 0, seq = 0;
  const subs = new Set<() => void>(), noticeSubs = new Set<(n: Notice) => void>();
  const waiting = new Map<number, { ok: () => void; no: (e: Error) => void }>();
  const inbox = new Map<string, Signal[]>(), listeners = new Map<string, (s: Signal) => void>();
  const set = (p: Partial<Snapshot>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
  const config = fetch('/api/config').then((r) => r.json()).catch(() => ({ ice: [{ urls: 'stun:stun.l.google.com:19302' }] }));

  function open() {
    const mine = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live`));
    mine.onopen = () => { tries = 0; mine.send(JSON.stringify({ t: 'hello', token })); };
    mine.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state') set({ state: stamp(m.state), link: 'on' });
      else if (m.t === 'notice') noticeSubs.forEach((f) => f(m.notice));
      else if (m.t === 'signedout') { token = ''; localStorage.removeItem('fanchat.token'); if (m.why === 'suspended') set({ notice: 'Your account has been suspended for breaking our rules.' }); }
      else if (m.t === 'done') { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w?.no(new Error(m.error)) : w?.ok(); }
      else if (m.t === 'signal') { const l = listeners.get(m.callId); if (l) l(m.data); else inbox.set(m.callId, [...(inbox.get(m.callId) ?? []), m.data]); }
    };
    mine.onclose = () => {
      if (mine !== ws) return;
      waiting.forEach((w) => w.no(new Error('Connection lost. Trying again.'))); waiting.clear();
      set({ link: 'off' });
      setTimeout(open, Math.min(8000, 400 * 2 ** tries++));
    };
  }
  open();
  const reopen = () => { const old = ws; tries = 0; open(); old.close(); };

  async function http(path: string, body?: any, method = 'POST') {
    const r = await fetch(path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) }).catch(() => { throw new Error("Can't reach Fanchat. Check your connection."); });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Something went wrong. Try again.');
    return r;
  }
  async function enter(path: string, p: any) {
    ({ token } = await (await http(path, p)).json());
    localStorage.setItem('fanchat.token', token);
    set({ state: null });
    reopen();
    await new Promise<void>((ok) => { const un = api.subscribe(() => { if (snap.state?.me) { un(); ok(); } }); });
  }
  const act = (name: string, args?: any) => new Promise<void>((ok, no) => {
    if (ws.readyState !== 1) return no(new Error('You are offline. Reconnecting now.'));
    waiting.set(++seq, { ok, no }); ws.send(JSON.stringify({ t: 'act', id: seq, name, args }));
  });

  // ---- alerts when the app is closed (Web Push) ----
  const reg = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);
  const isIOS = /iPhone|iPad/.test(navigator.userAgent);
  async function alerts(): Promise<AlertStatus> {
    if (!('Notification' in window) || !('PushManager' in window)) return isIOS && !(navigator as any).standalone ? 'install' : 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';
    const s = await (await reg)?.pushManager.getSubscription();
    return s && Notification.permission === 'granted' ? 'on' : 'off';
  }

  const api: Backend = {
    demo: false,
    get: () => snap,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    onNotice: (f) => { noticeSubs.add(f); return () => noticeSubs.delete(f); },
    act,
    signup: (p) => enter('/api/signup', p),
    login: (p) => enter('/api/login', p),
    async logout() {
      const s = await (await reg)?.pushManager?.getSubscription().catch(() => null);
      await http('/api/logout', { endpoint: s?.endpoint }).catch(() => {});
      await s?.unsubscribe();
      token = ''; localStorage.removeItem('fanchat.token'); set({ state: null }); reopen();
    },
    async deleteAccount(handle, password) {
      const s = await (await reg)?.pushManager?.getSubscription().catch(() => null);
      await http('/api/delete-account', { handle, password });
      await s?.unsubscribe().catch(() => {});
      token = ''; localStorage.removeItem('fanchat.token'); set({ state: null }); reopen();
    },
    saveProfile: async (p) => { await http('/api/profile', p); },
    findHost: (h) => http(`/api/host/${encodeURIComponent(h)}`, undefined, 'GET').then((r) => r.json()).catch(() => null),
    uploadPhoto: async (id, own, peer) => { await http(`/api/moments/${id}`, { own, peer }); },
    frame: async (id, side) => URL.createObjectURL(await (await http(`/api/moments/${id}/${side}`, undefined, 'GET')).blob()),
    async saveFile(name, dataUrl) {
      const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.append(a); a.click(); a.remove();
    },
    alerts,
    async enableAlerts() {
      if ((await alerts()) !== 'off') return alerts();
      if ((await Notification.requestPermission()) !== 'granted') return alerts();
      const { pushKey } = await config;
      const key = Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const sub = await (await reg)!.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await http('/api/push', sub.toJSON());
      return alerts();
    },
    async openCamera() {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Video calls need a secure (https) address.');
      try {
        return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (e: any) {
        throw new Error(e.name === 'NotAllowedError' ? 'Camera and microphone are blocked. Allow both in your browser settings, then try again.' : e.name === 'NotFoundError' ? 'No camera or microphone found on this device.' : "Your camera couldn't start. Close other apps that use it, then try again.");
      }
    },
    connect(call, local, onRemote) {
      let stop = () => {}, closed = false;
      config.then(({ ice }) => {
        if (closed) return;
        const peer = connectPeer({ ice, offers: call.role === 'fan', local, onRemote, send: (data) => act('signal', { callId: call.id, data }).catch(() => {}) });
        listeners.set(call.id, peer.receive);
        inbox.get(call.id)?.forEach(peer.receive); inbox.delete(call.id);
        stop = () => { listeners.delete(call.id); peer.close(); };
      });
      return () => { closed = true; stop(); };
    },
  };
  return api;
}
