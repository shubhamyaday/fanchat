// Fanchat queue engine. No I/O: the server (or the demo) supplies storage and delivery.
// One host has one line. One call at a time per host. A line keeps its order between sessions.

// Raise this date when the terms or privacy policy change: everyone is asked to accept again.
export const TERMS_VERSION = '2026-12-29';
export const REPORT_REASONS = {
  child: 'Involves someone under 18', sexual: 'Nudity or sexual content', abuse: 'Harassment, threats or hate',
  impersonation: 'Pretending to be someone else', spam: 'Spam or a scam', other: 'Something else',
};
const REPORT_KEEP_MS = 365 * 864e5; // closed reports are erased after a year

export const DEFAULTS = {
  CALL_MS: 60_000,     // length of a call, counted from when both cameras are connected
  SMILE_MS: 5_000,     // the "smile" countdown at the end of a call
  HOLD_MS: 1_200,      // time on screen after the photo, before the call closes
  RING_MS: 30_000,     // time a fan has to tap "Join"
  CONNECT_MS: 25_000,  // time for both videos to connect
  GAP_MS: 6_000,       // breather between calls when "call the next fan automatically" is on
  GRACE_MS: 10_000,    // time to come back after losing connection mid-call
  HOST_GONE_MS: 45_000,// a live host who disappears is taken offline after this
  PHOTO_WAIT_MS: 5_000,// wait for the second copy of the photo
  NEAR: 3,             // alert a fan when they reach this place in line
  MOVE_BACK: 3,        // places a fan drops after missing a turn once
  QUESTION_MAX: 140,
};

const fail = (message) => { throw Object.assign(new Error(message), { expected: true }); };
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function createEngine({ store, config = {}, onChange = () => {}, onNotice = () => {}, onSignal = () => {}, onGone = () => {}, admins = [], newId, callMs }) {
  const C = { ...DEFAULTS, ...config };
  const users = new Map(), rooms = new Map(), entries = new Map(), moments = new Map(), notices = new Map(), reports = new Map();
  const lines = new Map();     // hostId -> ordered waiting entries
  const calls = new Map();     // hostId -> active call
  const busy = new Map();      // userId -> active call (host or fan side)
  const recent = new Map();    // callId -> finished call that may still upload a photo
  const online = new Map();    // userId -> open connections
  const goneTimers = new Map(), gapTimers = new Map();
  const tables = { users, rooms, entries, moments, notices, reports };

  const save = (table, row) => { tables[table].set(row.id, row); store.put(table, row); onChange(); };
  const drop = (table, id) => { tables[table].delete(id); store.del(table, id); };
  const after = (ms, fn) => { const t = setTimeout(fn, ms); t.unref?.(); return t; };
  const line = (hostId) => lines.get(hostId) ?? lines.set(hostId, []).get(hostId);
  const user = (id) => users.get(id) ?? fail('Sign in again to continue.');
  const isAdmin = (id) => admins.includes(users.get(id)?.handle);
  const accepted = (u) => u.terms === TERMS_VERSION;
  const blocks = (a, b) => !!users.get(a)?.blocked?.includes(b);
  const apart = (a, b) => blocks(a, b) || blocks(b, a);
  const room = (hostId) => rooms.get(hostId) ?? fail('That host is no longer on Fanchat.');

  // ---- load what was saved ----
  for (const name of Object.keys(tables)) for (const row of store.all(name)) tables[name].set(row.id, row);
  for (const r of rooms.values()) if (r.blocked) { // older versions kept a host's blocks on the room
    const { blocked, ...rest } = r, u = users.get(r.id);
    if (u) save('users', { ...u, blocked: [...new Set([...(u.blocked ?? []), ...blocked])] });
    save('rooms', rest);
  }
  const tidy = () => { for (const x of [...reports.values()]) if (x.closedAt && Date.now() - x.closedAt > REPORT_KEEP_MS) drop('reports', x.id); };
  tidy(); setInterval(tidy, 864e5).unref?.();
  for (const r of rooms.values()) if (r.live) save('rooms', { ...r, live: false });
  for (const e of [...entries.values()]) {
    if (e.status === 'called') e.status = 'waiting';       // the server restarted mid-turn: keep their place
    if (e.status === 'waiting') line(e.hostId).push(e);
    else drop('entries', e.id);
  }
  for (const l of lines.values()) l.sort((a, b) => a.order - b.order);

  // ---- alerts ----
  function notify(userId, type, title, body, link, about) {
    const n = { id: newId(), userId, type, title, body, link, about, at: Date.now(), read: false };
    save('notices', n);
    const mine = [...notices.values()].filter((x) => x.userId === userId).sort((a, b) => b.at - a.at);
    for (const old of mine.slice(30)) drop('notices', old.id);
    onNotice(userId, n);
  }

  function alertNear(hostId) {
    const r = rooms.get(hostId);
    if (!r?.live) return;
    const host = users.get(hostId);
    line(hostId).slice(0, C.NEAR).forEach((e, i) => {
      const level = i === 0 ? 2 : 1;
      if ((e.alerted ?? 0) >= level) return;
      save('entries', Object.assign(e, { alerted: level }));
      if (i === 0) notify(e.fanId, 'next', `You're next with ${host.name}`, 'Keep Fanchat open and get your camera ready.', `ticket/${hostId}`, hostId);
      else notify(e.fanId, 'near', `Almost your turn with ${host.name}`, `${i === 1 ? '1 person is' : `${i} people are`} ahead of you. Stay close.`, `ticket/${hostId}`, hostId);
    });
  }

  // ---- line order ----
  function insertAt(entry, index) {
    const l = line(entry.hostId);
    const i = Math.min(index, l.length);
    const before = l[i - 1]?.order, next = l[i]?.order;
    entry.order = before == null ? (next == null ? Date.now() : next - 1) : next == null ? before + 1 : (before + next) / 2;
    entry.status = 'waiting';
    l.splice(i, 0, entry);
    save('entries', entry);
  }
  function takeOut(entry) {
    const l = line(entry.hostId), i = l.indexOf(entry);
    if (i >= 0) l.splice(i, 1);
  }
  const findEntry = (hostId, fanId) => line(hostId).find((e) => e.fanId === fanId);

  // ---- turns ----
  function clearGap(hostId) { clearTimeout(gapTimers.get(hostId)?.t); gapTimers.delete(hostId); }

  function callNext(hostId) {
    clearGap(hostId);
    const r = room(hostId);
    if (!r.live) fail('Go live before you call someone.');
    if (busy.has(hostId)) fail('You are already on a call.');
    const e = line(hostId).find((x) => !busy.has(x.fanId));
    if (!e) return onChange();
    takeOut(e);
    e.status = 'called';
    save('entries', e);
    const call = { id: newId(), hostId, fanId: e.fanId, entry: e, phase: 'ringing', until: Date.now() + C.RING_MS, ready: new Set(), done: false };
    calls.set(hostId, call); busy.set(hostId, call); busy.set(e.fanId, call);
    call.timer = after(C.RING_MS, () => missed(call, 'ring'));
    notify(e.fanId, 'turn', `${users.get(hostId).name} is ready for you`, 'Tap to join your call. Your spot is held for 30 seconds.', `ticket/${hostId}`, hostId);
    alertNear(hostId);
    onChange();
  }

  function release(call) {
    call.done = true;
    clearTimeout(call.timer); clearTimeout(call.grace);
    calls.delete(call.hostId); busy.delete(call.hostId); busy.delete(call.fanId);
    // the fan may be first in another live host's line, which skipped them while they were busy
    queueMicrotask(() => {
      for (const l of lines.values()) {
        const h = l[0] && l.some((e) => e.fanId === call.fanId) && l[0].hostId;
        if (h && h !== call.hostId && rooms.get(h).live && rooms.get(h).auto && !busy.has(h) && !gapTimers.has(h)) moveOn(h);
      }
    });
  }

  function missed(call, why) {
    if (call.done) return;
    release(call);
    const e = call.entry, host = users.get(call.hostId);
    e.misses = (e.misses ?? 0) + 1; e.alerted = 0;
    if (e.misses >= 2) {
      drop('entries', e.id);
      notify(e.fanId, 'info', `You left ${host.name}'s line`, why === 'connect' ? "Your video didn't connect twice. Check your connection, then join again." : 'You missed your turn twice. You can join again any time.', `host/${host.handle}`, host.id);
    } else {
      insertAt(e, C.MOVE_BACK);
      notify(e.fanId, 'info', why === 'connect' ? "Your video didn't connect" : `You missed your turn with ${host.name}`, `You're still in line, at number ${line(call.hostId).indexOf(e) + 1}. You get one more try.`, `ticket/${host.id}`, host.id);
    }
    moveOn(call.hostId);
  }

  function startIfReady(call) {
    if (call.phase !== 'connecting' || call.ready.size < 2) return;
    clearTimeout(call.timer);
    call.phase = 'live';
    call.reached = false;
    setEnd(call, callMs ? callMs(call, C) : C.CALL_MS);
  }
  function setEnd(call, ms) {
    clearTimeout(call.timer);
    call.until = Date.now() + ms;
    call.timer = after(ms, () => {
      call.reached = true;                // the photo moment happened
      call.timer = after(C.HOLD_MS, () => finish(call, 'complete'));
    });
    onChange();
  }

  function finish(call, why) {
    if (call.done) return;
    release(call);
    drop('entries', call.entry.id);
    call.ended = why;
    if (call.reached) { recent.set(call.id, call); after(60_000, () => recent.delete(call.id)); }
    const r = rooms.get(call.hostId);
    save('rooms', { ...r, served: r.served + 1, sessionServed: r.sessionServed + 1 });
    moveOn(call.hostId);
  }

  function moveOn(hostId) {
    const r = rooms.get(hostId);
    alertNear(hostId);
    clearGap(hostId);
    if (r?.live && r.auto && line(hostId).length) {
      gapTimers.set(hostId, { at: Date.now() + C.GAP_MS, t: after(C.GAP_MS, () => { if (rooms.get(hostId).live && !busy.has(hostId)) callNext(hostId); }) });
    }
    onChange();
  }

  function goLive(hostId) {
    const r = room(hostId);
    if (r.live) return;
    save('rooms', { ...r, live: true, sessionServed: 0, liveSince: Date.now() });
    const host = users.get(hostId);
    line(hostId).forEach((e, i) => {
      if (i < C.NEAR) e.alerted = 0;      // near alerts cover the first few
      else notify(e.fanId, 'live', `${host.name} is live`, `You're number ${i + 1} in line. We'll alert you when you're close.`, `ticket/${hostId}`, hostId);
    });
    moveOn(hostId);
  }
  function stop(hostId) {
    clearGap(hostId);
    const r = room(hostId);
    const call = calls.get(hostId);
    if (call && call.phase !== 'live') { // not talking yet: the fan goes back to the front
      release(call);
      call.entry.alerted = 0;
      insertAt(call.entry, 0);
    }
    if (r.live) save('rooms', { ...r, live: false });
  }

  // ---- safety ----
  function endCall(call) {
    if (!call || call.done) return;
    if (call.phase === 'live') return finish(call, 'ended');
    release(call); drop('entries', call.entry.id); moveOn(call.hostId);
  }
  function removeEntry(e) { takeOut(e); drop('entries', e.id); alertNear(e.hostId); }
  function block(me, other) {
    const u = user(me);
    if (me === other || !users.has(other)) return;
    save('users', { ...u, blocked: [...new Set([...(u.blocked ?? []), other])] });
    const call = busy.get(me);
    if (call && (call.hostId === other || call.fanId === other)) endCall(call);
    for (const [h, f] of [[me, other], [other, me]]) { const e = findEntry(h, f); if (e) removeEntry(e); }
  }
  /** Takes someone out of every line and call, closing their own line if they host one. */
  function withdraw(id) {
    endCall(busy.get(id));
    if (rooms.has(id)) {
      stop(id);
      for (const e of [...line(id)]) { takeOut(e); drop('entries', e.id); notify(e.fanId, 'info', 'A line you were in has closed', 'The host is no longer on Fanchat.', ''); }
    }
    for (const l of [...lines.values()]) for (const e of [...l]) if (e.fanId === id) removeEntry(e);
  }
  function suspend(id) {
    withdraw(id);
    save('users', { ...user(id), suspended: Date.now() });
    onGone(id, 'suspended');
  }
  /** Erases an account and everything tied to it. Reports about the person are kept for safety. */
  function removeUser(id) {
    const u = user(id), photos = [];
    withdraw(id);
    for (const [k, c] of recent) if (c.hostId === id || c.fanId === id) { clearTimeout(c.photoTimer); recent.delete(k); }
    for (const m of [...moments.values()]) if (m.hostId === id || m.fanId === id) { photos.push(m.id); drop('moments', m.id); }
    for (const n of [...notices.values()]) if (n.userId === id || n.about === id) drop('notices', n.id);
    for (const x of [...reports.values()]) if (x.by === id) save('reports', { ...x, by: null });
    for (const x of [...users.values()]) if (x.blocked?.includes(id)) save('users', { ...x, blocked: x.blocked.filter((b) => b !== id) });
    if (rooms.has(id)) drop('rooms', id);
    clearTimeout(goneTimers.get(id)); clearGap(id); lines.delete(id);
    drop('users', id);
    onGone(id, 'deleted'); onChange();
    return { photos, face: u.photo };
  }

  // ---- what each person may do ----
  const actions = {
    join(me, { hostId, kind, question }) {
      const u = user(me), r = room(hostId);
      if (hostId === me) fail("You can't join your own line.");
      if (blocks(me, hostId)) fail('You blocked this host. Unblock them in your account to join.');
      if (apart(me, hostId) || users.get(hostId).suspended) fail("You can't join this line.");
      if (!r.accepting) fail('This line is closed to new people right now.');
      if (findEntry(hostId, me) || busy.get(me)?.hostId === hostId) fail("You're already in this line.");
      const q = kind === 'question' ? text(question, C.QUESTION_MAX) : '';
      if (kind === 'question' && !q) fail('Type your question, or choose "Just say hi".');
      insertAt({ id: newId(), hostId, fanId: u.id, kind: q ? 'question' : 'hi', question: q, joinedAt: Date.now(), misses: 0, alerted: 0 }, Infinity);
      if (r.live && !busy.has(hostId) && r.auto && !gapTimers.has(hostId)) moveOn(hostId);
      else alertNear(hostId);
    },
    editQuestion(me, { hostId, question }) {
      const e = findEntry(hostId, me) ?? fail("You're not in this line.");
      const q = text(question, C.QUESTION_MAX);
      save('entries', Object.assign(e, { question: q, kind: q ? 'question' : 'hi' }));
    },
    leave(me, { hostId }) {
      const e = findEntry(hostId, me);
      if (!e) return;
      takeOut(e); drop('entries', e.id); alertNear(hostId); onChange();
    },
    accept(me) {
      const call = busy.get(me);
      if (!call || call.fanId !== me || call.phase !== 'ringing') fail('That turn has ended.');
      clearTimeout(call.timer);
      call.phase = 'connecting';
      call.until = Date.now() + C.CONNECT_MS;
      call.timer = after(C.CONNECT_MS, () => missed(call, 'connect'));
      onChange();
    },
    ready(me, { callId }) {
      const call = busy.get(me);
      if (!call || call.id !== callId) return;
      call.ready.add(me); startIfReady(call);
    },
    signal(me, { callId, data }) {
      const call = busy.get(me);
      if (!call || call.id !== callId) return;
      onSignal(call.hostId === me ? call.fanId : call.hostId, { callId, data });
    },
    hangup(me, { block: andBlock } = {}) {
      const call = busy.get(me);
      if (!call) return;
      if (andBlock) return block(me, call.hostId === me ? call.fanId : call.hostId);
      if (call.phase === 'live' || call.hostId === me) finish(call, 'ended');
      else { release(call); drop('entries', call.entry.id); moveOn(call.hostId); }
    },
    wrapUp(me) { // host: jump to the photo countdown
      const call = calls.get(me);
      if (call?.phase !== 'live' || call.reached) return;
      if (call.until - Date.now() > C.SMILE_MS + 500) setEnd(call, C.SMILE_MS + 500);
    },
    goLive(me) { goLive(me); },
    stop(me) { stop(me); },
    callNext(me) { callNext(me); },
    setRoom(me, { auto, accepting }) {
      const r = { ...room(me) };
      if (typeof auto === 'boolean') r.auto = auto;
      if (typeof accepting === 'boolean') r.accepting = accepting;
      save('rooms', r);
      if (!r.auto) clearGap(me); else if (r.live && !busy.has(me)) moveOn(me);
    },
    removeFan(me, { entryId, block: andBlock }) {
      const e = line(me).find((x) => x.id === entryId);
      if (!e) return;
      takeOut(e); drop('entries', e.id);
      if (andBlock) block(me, e.fanId);
      notify(e.fanId, 'info', `You're no longer in ${users.get(me).name}'s line`, 'The host removed you from the line.', '', me);
      alertNear(me);
    },
    acceptTerms(me) { save('users', { ...user(me), terms: TERMS_VERSION, termsAt: Date.now() }); },
    block(me, { userId }) { block(me, userId); },
    unblock(me, { userId }) { const u = user(me); save('users', { ...u, blocked: (u.blocked ?? []).filter((x) => x !== userId) }); },
    report(me, { userId, reason, details, block: andBlock }) {
      const who = users.get(userId);
      if (!who || userId === me) fail("You can't report this account.");
      if (!Object.hasOwn(REPORT_REASONS, reason)) fail('Choose what happened.');
      if ([...reports.values()].filter((x) => x.by === me && Date.now() - x.at < 864e5).length >= 20) fail("You've sent a lot of reports today. Email us if it's urgent.");
      const call = busy.get(me), together = call && (call.hostId === userId || call.fanId === userId);
      const said = (together ? call.entry : findEntry(me, userId))?.question || '';
      save('reports', { id: newId(), by: me, about: userId, name: who.name, handle: who.handle, reason, details: text(details, 500), question: said, duringCall: !!together, at: Date.now(), closedAt: 0 });
      if (andBlock) block(me, userId);
      for (const u of users.values()) if (isAdmin(u.id)) notify(u.id, 'report', reason === 'child' ? 'Urgent: child safety report' : 'New report', `${who.name}: ${REPORT_REASONS[reason]}`, 'safety', userId);
    },
    closeReport(me, { reportId, suspend: andSuspend }) {
      if (!isAdmin(me)) fail('Only safety staff can do that.');
      const x = reports.get(reportId);
      if (!x) return;
      if (andSuspend && users.has(x.about)) { if (isAdmin(x.about)) fail("You can't suspend safety staff."); suspend(x.about); }
      for (const y of andSuspend ? [...reports.values()].filter((y) => y.about === x.about && !y.closedAt) : [x]) save('reports', { ...y, closedAt: Date.now(), outcome: andSuspend ? 'suspended' : 'no action' });
    },
    restore(me, { userId }) {
      if (!isAdmin(me)) fail('Only safety staff can do that.');
      const { suspended, ...u } = user(userId); save('users', u);
    },
    readNotices(me) {
      for (const n of notices.values()) if (n.userId === me && !n.read) save('notices', { ...n, read: true });
    },
    updateProfile(me, p) {
      const u = { ...user(me) };
      if (p.name != null) u.name = text(p.name, 40) || fail('Enter your name.');
      if (p.bio != null) u.bio = text(p.bio, 160);
      if (p.category != null) u.category = text(p.category, 30);
      if (p.photo != null) u.photo = p.photo;
      save('users', u);
    },
  };

  function addUser({ name, handle, role, accept, category, bio, color, photo = '', ...secret }) {
    if (accept !== true) fail('Accept the terms and privacy policy to create an account.');
    const h = String(handle ?? '').trim().toLowerCase().replace(/^@/, '');
    const n = text(name, 40) || fail('Enter your name.');
    if (!/^[a-z0-9_.]{3,24}$/.test(h)) fail('Usernames are 3 to 24 letters, numbers, dots or underscores.');
    if (userByHandle(h)) fail('That username is taken.');
    const u = { id: newId(), name: n, handle: h, role: role === 'host' ? 'host' : 'fan', category: text(category, 30), bio: text(bio, 160), color: color ?? h.charCodeAt(0) % 5, photo, createdAt: Date.now(), terms: TERMS_VERSION, termsAt: Date.now(), blocked: [], ...secret };
    save('users', u);
    if (u.role === 'host') save('rooms', { id: u.id, live: false, auto: true, accepting: true, served: 0, sessionServed: 0 });
    return u;
  }
  const userByHandle = (h) => { for (const u of users.values()) if (u.handle === h) return u; };

  // ---- presence ----
  function connect(id) {
    online.set(id, (online.get(id) ?? 0) + 1);
    clearTimeout(goneTimers.get(id));
    clearTimeout(busy.get(id)?.grace);
    onChange();
  }
  function disconnect(id) {
    const n = (online.get(id) ?? 1) - 1;
    if (n > 0) return online.set(id, n);
    online.delete(id);
    const call = busy.get(id);
    if (call && call.phase !== 'ringing') call.grace = after(C.GRACE_MS, () => (call.phase === 'live' ? finish(call, 'lost') : missed(call, 'connect')));
    if (rooms.get(id)?.live) goneTimers.set(id, after(C.HOST_GONE_MS, () => stop(id)));
    onChange();
  }

  // ---- photos ----
  // Each phone sends its own frame plus a copy of what it saw. A person's own frame always wins.
  function addPhoto(me, callId, has) {
    const call = recent.get(callId) ?? [...calls.values()].find((c) => c.id === callId && c.reached);
    if (!call || (call.hostId !== me && call.fanId !== me)) fail('This call has no photo to save.');
    const side = call.hostId === me ? 'host' : 'fan', other = side === 'host' ? 'fan' : 'host';
    let m = call.moment;
    if (!m) {
      m = call.moment = { id: newId(), hostId: call.hostId, fanId: call.fanId, at: Date.now(), question: call.entry.question, frames: {}, from: [], ready: false };
      call.photoTimer = after(C.PHOTO_WAIT_MS, () => photoReady(m));
    }
    const write = [];
    if (has.own) { m.frames[side] = 'own'; write.push(['own', side]); }
    if (has.peer && !m.frames[other]) { m.frames[other] = 'peer'; write.push(['peer', other]); }
    m.from.push(side);
    save('moments', m);
    return { moment: m, write, done: () => { if (m.from.includes('host') && m.from.includes('fan')) { clearTimeout(call.photoTimer); photoReady(m); } } };
  }
  function photoReady(m) {
    if (m.ready || !moments.has(m.id)) return; // already sent, or deleted meanwhile
    m.ready = true; save('moments', m);
    notify(m.fanId, 'photo', `Your photo with ${users.get(m.hostId).name} is ready`, 'Open it to download or share.', 'photos', m.hostId);
  }

  // ---- views ----
  const face = (u) => u && ({ id: u.id, name: u.name, handle: u.handle, color: u.color, photo: u.photo || '' });
  function hostCard(u) {
    const r = rooms.get(u.id);
    return { ...face(u), category: u.category, bio: u.bio, live: r.live, accepting: r.accepting, waiting: line(u.id).length, served: r.served, onCall: calls.get(u.id)?.phase === 'live' };
  }
  const waitMs = (hostId, i) => {
    const c = calls.get(hostId);
    const now = c?.phase === 'live' ? Math.max(0, c.until - Date.now()) : c ? C.CALL_MS : 0;
    return now + i * (C.CALL_MS + C.GAP_MS + 4_000);
  };

  /** Everything shared by all viewers, computed once per update. */
  function shared() {
    const place = new Map();
    for (const l of lines.values()) l.forEach((e, i) => place.set(e.id, i));
    const byFan = new Map();
    for (const l of lines.values()) for (const e of l) (byFan.get(e.fanId) ?? byFan.set(e.fanId, []).get(e.fanId)).push(e);
    const by = (rows) => { const m = new Map(); for (const [k, v] of rows) (m.get(k) ?? m.set(k, []).get(k)).push(v); return m; };
    const hosts = [...rooms.values()].map((r) => users.get(r.id)).filter((u) => u && !u.suspended).map(hostCard)
      .sort((a, b) => b.live - a.live || b.waiting - a.waiting || b.served - a.served).slice(0, 60);
    return { place, byFan, hosts,
      moments: by([...moments.values()].filter((m) => m.ready).flatMap((m) => [[m.hostId, m], [m.fanId, m]])),
      notices: by([...notices.values()].map((n) => [n.userId, n])) };
  }

  function view(me, s = shared()) {
    const u = users.get(me);
    if (!u) return { me: null, hosts: s.hosts, tickets: [], moments: [], notices: [], call: null, studio: null, safety: null };
    const call = busy.get(me);
    const r = rooms.get(me);
    return {
      me: { ...face(u), role: u.role, category: u.category, bio: u.bio, accepted: accepted(u), blocked: (u.blocked ?? []).map((id) => face(users.get(id))).filter(Boolean) },
      safety: isAdmin(me) ? {
        open: [...reports.values()].filter((x) => !x.closedAt).sort((a, b) => (b.reason === 'child') - (a.reason === 'child') || a.at - b.at).slice(0, 50)
          .map((x) => ({ ...x, reason: REPORT_REASONS[x.reason], urgent: x.reason === 'child', gone: !users.has(x.about), before: [...reports.values()].filter((y) => y.about === x.about && y.id !== x.id).length })),
        suspended: [...users.values()].filter((x) => x.suspended).map(face),
      } : null,
      hosts: s.hosts.filter((h) => !apart(me, h.id)),
      tickets: (s.byFan.get(me) ?? []).map((e) => {
        const i = s.place.get(e.id);
        return { id: e.id, host: hostCard(users.get(e.hostId)), kind: e.kind, question: e.question, ahead: i, total: line(e.hostId).length, waitMs: waitMs(e.hostId, i), missed: e.misses };
      }),
      call: call ? {
        id: call.id, role: call.hostId === me ? 'host' : 'fan', phase: call.phase, leftMs: call.until - Date.now(),
        peer: face(users.get(call.hostId === me ? call.fanId : call.hostId)), hostId: call.hostId, question: call.entry.question, peerOnline: online.has(call.hostId === me ? call.fanId : call.hostId),
      } : null,
      studio: r ? {
        live: r.live, auto: r.auto, accepting: r.accepting, served: r.served, sessionServed: r.sessionServed, waiting: line(me).length,
        nextInMs: gapTimers.has(me) ? gapTimers.get(me).at - Date.now() : null,
        line: line(me).slice(0, 50).map((e) => ({ id: e.id, fan: face(users.get(e.fanId)), question: e.question, online: online.has(e.fanId), busy: busy.has(e.fanId), missed: e.misses })),
      } : null,
      moments: (s.moments.get(me) ?? []).sort((a, b) => b.at - a.at).slice(0, 60).map((m) => ({ id: m.id, at: m.at, question: m.question, host: face(users.get(m.hostId)), fan: face(users.get(m.fanId)), frames: m.frames })),
      notices: (s.notices.get(me) ?? []).sort((a, b) => b.at - a.at).slice(0, 15),
    };
  }

  function act(me, name, args = {}) {
    if (!Object.hasOwn(actions, name)) fail('Unknown action.');
    const u = user(me);
    if (u.suspended) fail('This account is suspended.');
    if (!accepted(u) && !['acceptTerms', 'readNotices'].includes(name)) fail('Accept the updated terms and privacy policy to continue.');
    return actions[name](me, args ?? {});
  }

  return { act, addUser, userByHandle, getUser: (id) => users.get(id), getMoment: (id) => moments.get(id), hostByHandle: (h) => { const u = userByHandle(h); return u && !u.suspended && rooms.has(u.id) ? hostCard(u) : null; },
    connect, disconnect, shared, view, addPhoto, removeUser, config: C, lineIds: (h) => line(h).map((e) => e.fanId) };
}
