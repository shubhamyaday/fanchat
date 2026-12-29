import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../shared/engine.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const memory = () => { const t = {}; return { t, all: (n) => Object.values(t[n] ?? {}).map((x) => structuredClone(x)), put: (n, r) => { (t[n] ??= {})[r.id] = structuredClone(r); }, del: (n, id) => { delete t[n]?.[id]; } }; };
function setup(config = {}, store = memory()) {
  let id = 0; const notes = [];
  const e = createEngine({ store, newId: () => `i${++id}-${Math.random()}`, onNotice: (u, n) => notes.push([u, n.type]),
    config: { CALL_MS: 120, SMILE_MS: 40, HOLD_MS: 10, RING_MS: 60, CONNECT_MS: 60, GAP_MS: 15, GRACE_MS: 30, HOST_GONE_MS: 40, PHOTO_WAIT_MS: 30, ...config } });
  return { e, notes, store };
}
function people(e, n) {
  const host = e.addUser({ name: 'Host', handle: 'host1', role: 'host' }).id; e.connect(host);
  const fans = Array.from({ length: n }, (_, i) => { const f = e.addUser({ name: `Fan ${i}`, handle: `fan_${i}` }).id; e.connect(f); e.act(f, 'join', { hostId: host, kind: 'hi' }); return f; });
  return { host, fans };
}
const talk = (e, host, fan) => { e.act(fan, 'accept'); const callId = e.view(fan).call.id; e.act(host, 'ready', { callId }); e.act(fan, 'ready', { callId }); return callId; };

test('line moves in order, and stopping keeps the rest in place for next time', async () => {
  const { e } = setup(); const { host, fans } = people(e, 4);
  e.act(host, 'goLive'); await wait(20);
  assert.equal(e.view(fans[0]).call.phase, 'ringing');
  talk(e, host, fans[0]);
  assert.equal(e.view(host).call.phase, 'live');
  e.act(host, 'stop');                              // stop mid-call: the current fan still gets their minute
  assert.equal(e.view(host).call.phase, 'live');
  await wait(180);
  assert.equal(e.view(host).call, null);
  assert.deepEqual(e.lineIds(host), fans.slice(1)); // nobody else was called
  e.act(host, 'goLive'); await wait(20);
  assert.equal(e.view(host).call.peer.id, fans[1]); // picks up where it stopped
});

test('stopping while a fan is being called returns them to the front', async () => {
  const { e } = setup(); const { host, fans } = people(e, 2);
  e.act(host, 'goLive'); await wait(20); e.act(host, 'stop');
  assert.deepEqual(e.lineIds(host), fans);
});

test('alerts: near at 3rd, next at 1st, once each', async () => {
  const { e, notes } = setup(); const { host, fans } = people(e, 5);
  assert.equal(notes.length, 0);
  e.act(host, 'goLive');
  const types = (f) => notes.filter(([u]) => u === f).map(([, t]) => t);
  assert.deepEqual(types(fans[0]), ['next']); assert.deepEqual(types(fans[2]), ['near']); assert.deepEqual(types(fans[4]), ['live']);
  await wait(20);
  assert.deepEqual(types(fans[0]), ['next', 'turn']); assert.deepEqual(types(fans[1]), ['near', 'next']); assert.deepEqual(types(fans[3]), ['live', 'near']);
});

test('a missed turn moves the fan back once, then removes them', async () => {
  const { e } = setup({ MOVE_BACK: 1 }); const { host, fans } = people(e, 2);
  e.act(host, 'setRoom', { auto: false }); e.act(host, 'goLive');
  e.act(host, 'callNext'); await wait(80);
  assert.deepEqual(e.lineIds(host), [fans[1], fans[0]]);
  e.act(fans[1], 'leave', { hostId: host });
  e.act(host, 'callNext'); await wait(80);
  assert.deepEqual(e.lineIds(host), []);
});

test('the minute starts only when both sides are connected', async () => {
  const { e } = setup(); const { host, fans } = people(e, 1);
  e.act(host, 'goLive'); await wait(20);
  e.act(fans[0], 'accept'); const callId = e.view(host).call.id;
  e.act(host, 'ready', { callId }); assert.equal(e.view(host).call.phase, 'connecting');
  e.act(fans[0], 'ready', { callId }); assert.equal(e.view(host).call.phase, 'live');
});

test('photo: own frames win, both people see it, outsiders cannot add', async () => {
  const { e, notes } = setup(); const { host, fans } = people(e, 2);
  e.act(host, 'setRoom', { auto: false }); e.act(host, 'goLive'); e.act(host, 'callNext');
  const callId = talk(e, host, fans[0]);
  assert.throws(() => e.addPhoto(fans[0], callId, { own: true }));      // too early
  await wait(150);
  assert.throws(() => e.addPhoto(fans[1], callId, { own: true }));
  const a = e.addPhoto(fans[0], callId, { own: true, peer: true }); a.done();
  const b = e.addPhoto(host, callId, { own: true, peer: true });
  assert.deepEqual(b.write, [['own', 'host']]); b.done();
  assert.deepEqual(e.view(fans[0]).moments[0].frames, { fan: 'own', host: 'own' });
  assert.equal(e.view(host).moments.length, 1); assert.equal(e.view(fans[1]).moments.length, 0);
  assert.ok(notes.some(([u, t]) => u === fans[0] && t === 'photo'));
});

test('one side sending the photo is enough', async () => {
  const { e } = setup(); const { host, fans } = people(e, 1);
  e.act(host, 'goLive'); await wait(20); const callId = talk(e, host, fans[0]); await wait(150);
  e.addPhoto(host, callId, { own: true, peer: true }).done(); await wait(50);
  assert.equal(e.view(fans[0]).moments.length, 1);
});

test('wrap up jumps to the photo; ending now gives none', async () => {
  const { e } = setup({ CALL_MS: 5000, SMILE_MS: 40 }); const { host, fans } = people(e, 2);
  e.act(host, 'setRoom', { auto: false }); e.act(host, 'goLive'); e.act(host, 'callNext');
  talk(e, host, fans[0]); e.act(host, 'wrapUp');
  assert.ok(e.view(host).call.leftMs <= 540); e.act(host, 'hangup', { block: true });
  assert.throws(() => e.act(fans[0], 'join', { hostId: host, kind: 'hi' }));
});

test('fan can wait in two lines and is skipped, not dropped, while busy', () => {
  const { e } = setup(); const { host, fans } = people(e, 2);
  const h2 = e.addUser({ name: 'Two', handle: 'host2', role: 'host' }).id;
  e.act(fans[0], 'join', { hostId: h2, kind: 'hi' }); e.act(fans[1], 'join', { hostId: h2, kind: 'hi' });
  for (const h of [host, h2]) { e.act(h, 'setRoom', { auto: false }); e.act(h, 'goLive'); e.act(h, 'callNext'); }
  assert.equal(e.view(h2).call.peer.id, fans[1]); assert.deepEqual(e.lineIds(h2), [fans[0]]);
});

test('lost connection ends the call; an absent host goes offline', async () => {
  const { e } = setup({ CALL_MS: 5000 }); const { host, fans } = people(e, 2);
  e.act(host, 'setRoom', { auto: false }); e.act(host, 'goLive'); e.act(host, 'callNext'); talk(e, host, fans[0]);
  e.disconnect(fans[0]); await wait(45); assert.equal(e.view(host).call, null);
  e.disconnect(host); await wait(60); assert.equal(e.view(host).studio.live, false); assert.deepEqual(e.lineIds(host), [fans[1]]);
});

test('the line survives a restart, including someone mid-call', async () => {
  const { e, store } = setup({ CALL_MS: 5000 }); const { host, fans } = people(e, 3);
  e.act(host, 'goLive'); await wait(20); talk(e, host, fans[0]);
  const again = setup({}, { ...store }).e;
  assert.deepEqual(again.lineIds(host), fans); assert.equal(again.view(host).studio.live, false);
});

test('input rules', () => {
  const { e } = setup(); const { host, fans } = people(e, 1);
  assert.throws(() => e.act(host, 'join', { hostId: host, kind: 'hi' })); assert.throws(() => e.act(fans[0], 'join', { hostId: host, kind: 'hi' }));
  assert.throws(() => e.addUser({ name: 'x', handle: 'HOST1' }), /taken/); assert.throws(() => e.act(fans[0], 'constructor'));
  assert.throws(() => e.act(fans[0], 'goLive'));
});
