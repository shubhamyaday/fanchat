// Fanchat queue engine. No I/O: the server (or the demo) supplies storage and delivery.
// One host has one line. One call at a time per host. A line keeps its order between sessions.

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

export function createEngine({ store, config = {}, onChange = () => {}, onNotice = () => {}, onSignal = () => {}, newId, callMs }) {
  const C = { ...DEFAULTS, ...config };
  const users = new Map(), rooms = new Map(), entries = new Map(), moments = new Map(), notices = new Map();
  const lines = new Map();     // hostId -> ordered waiting entries
  const calls = new Map();     // hostId -> active call
  const busy = new Map();      // userId -> active call (host or fan side)
  const recent = new Map();    // callId -> finished call that may still upload a photo
  const online = new Map();    // userId -> open connections
  const goneTimers = new Map(), gapTimers = new Map();
  const tables = { users, rooms, entries, moments, notices };

  const save = (table, row) => { tables[table].set(row.id, row); store.put(table, row); onChange(); };
  const drop = (table, id) => { tables[table].delete(id); store.del(table, id); };
  const after = (ms, fn) => { const t = setTimeout(fn, ms); t.unref?.(); return t; };
  const line = (hostId) => lines.get(hostId) ?? lines.set(hostId, []).get(hostId);
  const user = (id) => users.get(id) ?? fail('Sign in again to continue.');
  const room = (hostId) => rooms.get(hostId) ?? fail('That host is no longer on Fanchat.');

  // ---- load what was saved ----
  for (const name of Object.keys(tables)) for (const row of store.all(name)) tables[name].set(row.id, row);
  for (const r of rooms.values()) if (r.live) save('rooms', { ...r, live: false });
  for (const e of [...entries.values()]) {
    if (e.status === 'called') e.status = 'waiting';       // the server restarted mid-turn: keep their place
    if (e.status === 'waiting') line(e.hostId).push(e);
    else drop('entries', e.id);
  }
  for (const l of lines.values()) l.sort((a, b) => a.order - b.order);

  // ---- alerts ----
  function notify(userId, type, title, body, link) {
    const n = { id: newId(), userId, type, title, body, link, at: Date.now(), read: false };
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
      if (i === 0) notify(e.fanId, 'next', `You're next with ${host.name}`, 'Keep Fanchat open and get your camera ready.', `ticket/${hostId}`);
      else notify(e.fanId, 'near', `Almost your turn with ${host.name}`, `${i === 1 ? '1 person is' : `${i} people are`} ahead of you. Stay close.`, `ticket/${hostId}`);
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
    notify(e.fanId, 'turn', `${users.get(hostId).name} is ready for you`, 'Tap to join your call. Your spot is held for 30 seconds.', `ticket/${hostId}`);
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
      notify(e.fanId, 'info', `You left ${host.name}'s line`, why === 'connect' ? "Your video didn't connect twice. Check your connection, then join again." : 'You missed your turn twice. You can join again any time.', `host/${host.handle}`);
    } else {
      insertAt(e, C.MOVE_BACK);
      notify(e.fanId, 'info', why === 'connect' ? "Your video didn't connect" : `You missed your turn with ${host.name}`, `You're still in line, at number ${line(call.hostId).indexOf(e) + 1}. You get one more try.`, `ticket/${host.id}`);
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
      else notify(e.fanId, 'live', `${host.name} is live`, `You're number ${i + 1} in line. We'll alert you when you're close.`, `ticket/${hostId}`);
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

  // ---- what each person may do ----
  const actions = {
    join(me, { hostId, kind, question }) {
      const u = user(me), r = room(hostId);
      if (hostId === me) fail("You can't join your own line.");
      if (r.blocked.includes(me)) fail("You can't join this line.");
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
    hangup(me, { block } = {}) {
      const call = busy.get(me);
      if (!call) return;
      if (block && call.hostId === me) {
        const r = room(me);
        save('rooms', { ...r, blocked: [...new Set([...r.blocked, call.fanId])] });
      }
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
    removeFan(me, { entryId, block }) {
      const e = line(me).find((x) => x.id === entryId);
      if (!e) return;
      takeOut(e); drop('entries', e.id);
      if (block) { const r = room(me); save('rooms', { ...r, blocked: [...new Set([...r.blocked, e.fanId])] }); }
      notify(e.fanId, 'info', `You're no longer in ${users.get(me).name}'s line`, 'The host removed you from the line.', '');
      alertNear(me);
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

  function addUser({ name, handle, role, category, bio, color, photo = '', ...secret }) {
    const h = String(handle ?? '').trim().toLowerCase().replace(/^@/, '');
    const n = text(name, 40) || fail('Enter your name.');
    if (!/^[a-z0-9_.]{3,24}$/.test(h)) fail('Usernames are 3 to 24 letters, numbers, dots or underscores.');
    if (userByHandle(h)) fail('That username is taken.');
    const u = { id: newId(), name: n, handle: h, role: role === 'host' ? 'host' : 'fan', category: text(category, 30), bio: text(bio, 160), color: color ?? h.charCodeAt(0) % 5, photo, createdAt: Date.now(), ...secret };
    save('users', u);
    if (u.role === 'host') save('rooms', { id: u.id, live: false, auto: true, accepting: true, served: 0, sessionServed: 0, blocked: [] });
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
    if (m.ready) return;
    m.ready = true; save('moments', m);
    notify(m.fanId, 'photo', `Your photo with ${users.get(m.hostId).name} is ready`, 'Open it to download or share.', 'photos');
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
    const hosts = [...rooms.values()].map((r) => users.get(r.id)).filter(Boolean).map(hostCard)
      .sort((a, b) => b.live - a.live || b.waiting - a.waiting || b.served - a.served).slice(0, 60);
    return { place, byFan, hosts,
      moments: by([...moments.values()].filter((m) => m.ready).flatMap((m) => [[m.hostId, m], [m.fanId, m]])),
      notices: by([...notices.values()].map((n) => [n.userId, n])) };
  }

  function view(me, s = shared()) {
    const u = users.get(me);
    if (!u) return { me: null, hosts: s.hosts, tickets: [], moments: [], notices: [], call: null, studio: null };
    const call = busy.get(me);
    const r = rooms.get(me);
    return {
      me: { ...face(u), role: u.role, category: u.category, bio: u.bio },
      hosts: s.hosts,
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
    user(me);
    return actions[name](me, args ?? {});
  }

  return { act, addUser, userByHandle, getUser: (id) => users.get(id), getMoment: (id) => moments.get(id), hostByHandle: (h) => { const u = userByHandle(h); return u && rooms.has(u.id) ? hostCard(u) : null; },
    connect, disconnect, shared, view, addPhoto, config: C, lineIds: (h) => line(h).map((e) => e.fanId) };
}
