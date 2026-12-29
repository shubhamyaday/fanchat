import express from 'express';
import { WebSocketServer } from 'ws';
import * as webpush from 'web-push';
import { createServer } from 'node:http';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readdir, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createEngine } from '../shared/engine.js';
import { openStore } from './store.js';
import { page, PAGES } from './pages.js';

const PORT = Number(process.env.PORT || 8787);
const store = openStore(resolve(process.env.DATA_DIR || 'data'));
let ice;
try { ice = process.env.ICE_SERVERS && JSON.parse(process.env.ICE_SERVERS); } catch { console.error('ICE_SERVERS is not valid JSON, so calls will run without a relay.'); }
const ICE = Array.isArray(ice) ? ice : [{ urls: 'stun:stun.l.google.com:19302' }];
const config = process.env.CALL_SECONDS ? { CALL_MS: Number(process.env.CALL_SECONDS) * 1000 } : {};
const legal = { operator: process.env.OPERATOR_NAME?.trim() || 'The Fanchat team', email: process.env.SUPPORT_EMAIL?.trim() || '' };
if (!legal.email) console.warn('SUPPORT_EMAIL is not set. The privacy and safety pages need a contact address before launch.');
const admins = (process.env.SAFETY_HANDLES ?? '').split(',').map((h) => h.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
const hashPassword = promisify(scrypt);
const sha = (t) => createHash('sha256').update(String(t)).digest('hex');
const newId = () => randomBytes(12).toString('base64url');

const vapid = store.setting('vapid', () => webpush.generateVAPIDKeys());
webpush.setVapidDetails(process.env.PUSH_CONTACT || 'mailto:admin@example.com', vapid.publicKey, vapid.privateKey);

// ---- live updates ----
const sockets = new Map(); // userId -> Set<ws>
const guests = new Set();
let queued = null;
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
function pushState(ws, shared) {
  const state = engine.view(ws.userId, shared);
  // times always differ, so compare without them to skip updates that change nothing
  const key = sha(JSON.stringify(state, (k, v) => (k === 'waitMs' || k === 'leftMs' || k === 'nextInMs' ? v != null : v)) + (state.call?.phase === 'live' ? Math.round((Date.now() + state.call.leftMs) / 250) : ''));
  if (key === ws.last) return;
  ws.last = key;
  send(ws, { t: 'state', state });
}
function changed() {
  queued ??= setTimeout(() => {
    queued = null;
    const shared = engine.shared();
    for (const set of sockets.values()) for (const ws of set) pushState(ws, shared);
    for (const ws of guests) pushState(ws, shared);
  }, 60);
}

const engine = createEngine({
  store, config, newId, admins, onChange: changed,
  onGone: (id, why) => {
    store.forget(id);
    for (const ws of sockets.get(id) ?? []) { send(ws, { t: 'signedout', why }); setTimeout(() => ws.close(), 200); }
  },
  onSignal: (to, data) => { for (const ws of sockets.get(to) ?? []) send(ws, { t: 'signal', ...data }); },
  onNotice: (to, n) => {
    for (const ws of sockets.get(to) ?? []) send(ws, { t: 'notice', notice: n });
    const urgent = n.type === 'turn' || n.type === 'next' || n.type === 'near';
    for (const sub of store.pushFor(to)) {
      webpush.sendNotification(sub, JSON.stringify({ title: n.title, body: n.body, link: n.link, type: n.type }), { TTL: urgent ? 60 : 3600, urgency: urgent ? 'high' : 'normal' })
        .catch((e) => { if (e.statusCode === 404 || e.statusCode === 410) store.delPush(sub.endpoint); });
    }
  },
});

// ---- http ----
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(self), microphone=(self)' });
  next();
});
app.use(express.json({ limit: '3mb' }));

const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
// Many phones share one address on Indian mobile networks, so limits per address are loose and limits per username are tight.
const limit = (max, by = (req) => req.ip) => (req, res, next) => {
  const k = `${req.path}|${by(req)}`, n = (hits.get(k) ?? 0) + 1;
  hits.set(k, n);
  if (n > max) return res.status(429).json({ error: 'Too many tries. Wait a minute, then try again.' });
  next();
};
const byHandle = (req) => `@${String(req.body?.handle ?? '').trim().toLowerCase().replace(/^@/, '').slice(0, 40)}`;
const auth = (req, res, next) => {
  req.userId = store.session(sha(req.get('authorization')?.replace(/^Bearer /, '') ?? ''));
  if (!req.userId || !engine.getUser(req.userId)) return res.status(401).json({ error: 'Sign in again to continue.' });
  next();
};
const safe = (fn) => async (req, res) => {
  try { res.json((await fn(req, res)) ?? {}); }
  catch (e) { if (!e.expected) console.error(e); res.status(e.expected ? 400 : 500).json({ error: e.expected ? e.message : 'Something went wrong on our side. Try again.' }); }
};
const bad = (m) => { throw Object.assign(new Error(m), { expected: true }); };
function startSession(userId) { const token = randomBytes(32).toString('base64url'); store.addSession(sha(token), userId); return { token }; }
function jpeg(dataUrl, max) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl ?? '');
  const buf = m && Buffer.from(m[1], 'base64');
  if (!buf || buf.length > max || buf[0] !== 0xff || buf[1] !== 0xd8) bad("That picture couldn't be read. Try another one.");
  return buf;
}

app.get('/api/config', (req, res) => res.json({ ice: ICE, pushKey: vapid.publicKey }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.post('/api/signup', limit(120), safe(async ({ body }) => {
  const password = String(body.password ?? '');
  if (password.length < 8) bad('Use a password with at least 8 characters.');
  const photo = body.photo ? jpeg(body.photo, 400_000) : null;
  const salt = randomBytes(16).toString('hex');
  const hash = (await hashPassword(password, salt, 64)).toString('hex');
  const u = engine.addUser({ name: body.name, handle: body.handle, role: body.role, accept: body.accept, category: body.category, bio: body.bio, salt, hash });
  if (photo) await savePhoto(u.id, photo);
  return startSession(u.id);
}));
async function checkPassword(handle, password) {
  const u = engine.userByHandle(String(handle ?? '').trim().toLowerCase().replace(/^@/, ''));
  const hash = await hashPassword(String(password ?? ''), u?.salt ?? 'none', 64);
  if (!u?.hash || !timingSafeEqual(hash, Buffer.from(u.hash, 'hex'))) bad("That username and password don't match.");
  return u;
}
app.post('/api/login', limit(120), limit(10, byHandle), safe(async ({ body }) => {
  const u = await checkPassword(body.handle, body.password);
  if (u.suspended) bad(`This account is suspended for breaking our rules.${legal.email ? ` To appeal, email ${legal.email}.` : ''}`);
  return startSession(u.id);
}));
// Used by the app and by the public /delete-account page. Works for suspended accounts too.
app.post('/api/delete-account', limit(60), limit(10, byHandle), safe(async ({ body }) => {
  const u = await checkPassword(body.handle, body.password);
  if (!engine.getUser(u.id)) return;
  const { photos } = engine.removeUser(u.id);
  await removeImages((f) => f.startsWith(`face-${u.id}-`) || photos.some((id) => f.startsWith(`moment-${id}-`)));
}));
async function removeImages(match) {
  for (const f of await readdir(store.imageDir)) if (match(f)) await unlink(join(store.imageDir, f)).catch((e) => { if (e.code !== 'ENOENT') console.error(e); });
}
app.post('/api/logout', auth, safe(async (req) => { store.endSession(sha(req.get('authorization').replace(/^Bearer /, ''))); if (req.body.endpoint) store.delPush(String(req.body.endpoint)); }));
app.post('/api/push', auth, safe(async (req) => {
  const { endpoint, keys } = req.body;
  if (!/^https:\/\//.test(endpoint ?? '') || !keys?.p256dh || !keys?.auth) bad("Alerts couldn't be turned on.");
  // only real browser push services, so the server can't be pointed at other addresses
  if (!/(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|apple\.com)$/.test(new URL(endpoint).hostname)) bad("This browser's alert service isn't supported.");
  store.addPush(req.userId, { endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) } });
}));
async function savePhoto(id, buf) {
  const file = `${id}-${Date.now().toString(36)}.jpg`;
  await writeFile(join(store.imageDir, `face-${file}`), buf);
  engine.act(id, 'updateProfile', { photo: `/api/face/${file}` });
  await removeImages((f) => f.startsWith(`face-${id}-`) && f !== `face-${file}`);
}
app.post('/api/profile', auth, safe(async (req) => {
  const { name, bio, category, photo } = req.body;
  const buf = photo ? jpeg(photo, 400_000) : null;
  engine.act(req.userId, 'updateProfile', { name, bio, category });
  if (buf) await savePhoto(req.userId, buf);
}));
app.get('/api/face/:file', (req, res) => {
  if (!/^[\w-]+\.jpg$/.test(req.params.file)) return res.sendStatus(404);
  res.sendFile(join(store.imageDir, `face-${req.params.file}`), { maxAge: '365d', immutable: true }, (e) => e && !res.headersSent && res.sendStatus(404));
});
app.post('/api/moments/:callId', auth, safe(async (req) => {
  const own = req.body.own ? jpeg(req.body.own, 1_200_000) : null, peer = req.body.peer ? jpeg(req.body.peer, 1_200_000) : null;
  if (!own && !peer) bad('No photo was taken.');
  const { moment, write, done } = engine.addPhoto(req.userId, req.params.callId, { own: !!own, peer: !!peer });
  await Promise.all(write.map(([which, side]) => writeFile(join(store.imageDir, `moment-${moment.id}-${side}.jpg`), which === 'own' ? own : peer)));
  if (!engine.getMoment(moment.id)) return removeImages((f) => f.startsWith(`moment-${moment.id}-`)); // someone deleted their account meanwhile
  done();
}));
app.get('/api/moments/:id/:side', auth, (req, res) => {
  const m = engine.getMoment(req.params.id), side = req.params.side;
  if (!m || !['host', 'fan'].includes(side) || (m.hostId !== req.userId && m.fanId !== req.userId)) return res.sendStatus(404);
  res.sendFile(join(store.imageDir, `moment-${m.id}-${side}.jpg`), { headers: { 'Cache-Control': 'private, max-age=86400' } }, (e) => e && !res.headersSent && res.sendStatus(404));
});
app.get('/api/host/:handle', (req, res) => { const h = engine.hostByHandle(req.params.handle.toLowerCase()); h ? res.json(h) : res.status(404).json({ error: 'No host with that name.' }); });
app.use('/api', (req, res) => res.sendStatus(404));

// Proves to Android that the Play Store app and this site belong together. Without it the app shows an address bar.
app.get('/.well-known/assetlinks.json', (req, res) => {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  res.json(prints.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: process.env.ANDROID_PACKAGE || 'com.shubhamyaday.fanchat', sha256_cert_fingerprints: prints } }] : []);
});

for (const name of Object.keys(PAGES)) app.get(`/${name}`, (req, res) => res.type('html').send(page(name, legal)));

const dist = resolve('dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { setHeaders: (res, f) => { if (/index\.html$|sw\.js$/.test(f)) res.set('Cache-Control', 'no-cache'); } }));
  app.use((req, res) => res.sendFile(join(dist, 'index.html')));
}

// ---- websocket ----
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/live', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  const origin = req.headers.origin;
  if (origin && process.env.NODE_ENV === 'production' && new URL(origin).host !== req.headers.host) return ws.close();
  ws.alive = true;
  let budget = 0;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m?.t === 'hello' && !ws.hello) {
      ws.hello = true;
      const id = m.token && store.session(sha(m.token));
      if (id && engine.getUser(id)) { ws.userId = id; (sockets.get(id) ?? sockets.set(id, new Set()).get(id)).add(ws); engine.connect(id); }
      else { guests.add(ws); if (m.token) send(ws, { t: 'signedout' }); }
      return pushState(ws);
    }
    if (m?.t === 'act' && ws.userId) {
      if (++budget > 200) return ws.close();
      try { engine.act(ws.userId, String(m.name), m.args); send(ws, { t: 'done', id: m.id }); }
      catch (e) { if (!e.expected) console.error(e); send(ws, { t: 'done', id: m.id, error: e.expected ? e.message : 'Something went wrong. Try again.' }); }
    }
  });
  const slow = setInterval(() => { budget = 0; }, 10_000);
  ws.on('close', () => {
    clearInterval(slow); guests.delete(ws);
    const set = sockets.get(ws.userId);
    if (set) { set.delete(ws); if (!set.size) sockets.delete(ws.userId); engine.disconnect(ws.userId); }
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15_000).unref();

server.listen(PORT, () => console.log(`Fanchat is running at http://localhost:${PORT}`));
