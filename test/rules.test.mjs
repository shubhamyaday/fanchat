// Runs the real database rules in an in-memory Postgres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create schema realtime; create table realtime.sent (topic text); create function realtime.send(jsonb, text, text, boolean) returns void language sql as $$ insert into realtime.sent values ($3) $$;
    create schema net; create table net.posts (body jsonb); create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ insert into net.posts values (body); select 1::bigint $$;`);
  await db.exec(sql('20261230000001_tables.sql')); await db.exec(sql('20261230000002_rules.sql'));
  let n = 0;
  const as = async (u, q, p = []) => { // exactly what an app gets: the "authenticated" role and nothing more
    await db.query(`select set_config('app.uid', $1, false)`, [u ?? '']);
    await db.exec(`set role ${u ? 'authenticated' : 'anon'}`);
    try { return (await db.query(q, p)).rows; } finally { await db.exec('reset role'); }
  };
  const person = async (name, role = 'fan') => {
    const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    await db.query('insert into auth.users values ($1)', [id]);
    await as(id, `select create_profile($1, $2, $3, '', '', true)`, [name, name.toLowerCase().replace(/\W/g, '_'), role]);
    return id;
  };
  const state = async (u) => (await as(u, 'select my_state() as s'))[0].s;
  const root = async (q, p) => (await db.query(q, p)).rows;
  const later = async (h) => { await db.exec(`update calls set until = now() - interval '2 seconds' where phase <> 'ended'; update lines set next_at = now() where next_at is not null`); await root('select private.advance($1)', [h]); };
  const join = (u, h, q = '') => as(u, 'select join_line($1, $2)', [h, q]);
  const line = async (h) => (await state(h)).studio.line.map((e) => e.fan.id);
  const talk = async (h, f) => { await as(f, 'select accept_call()'); const { id } = (await state(f)).call; await as(h, 'select beat($1, true)', [id]); await as(f, 'select beat($1, true)', [id]); return id; };
  const notes = async (u) => (await root('select type from notices where user_id = $1 order by at, ctid', [u])).map((r) => r.type);
  const party = async (k) => { const host = await person('Host', 'host'); const fans = []; for (let i = 0; i < k; i++) { const f = await person(`Fan ${i}`); await join(f, host, i ? '' : 'My question'); fans.push(f); } return { host, fans }; };
  return { db, as, person, state, root, later, join, line, talk, notes, party };
}
const no = (p, re) => assert.rejects(p, (e) => { assert.match(e.message, re); return true; });

test('line moves in order; stopping mid-call keeps everyone else for next time', async () => {
  const t = await setup(); const { host, fans } = await t.party(4);
  await t.as(host, 'select go_live()'); await t.later(host);
  assert.equal((await t.state(fans[0])).call.phase, 'ringing');
  await t.talk(host, fans[0]);
  let s = await t.state(host); assert.equal(s.call.phase, 'live'); assert.ok(s.call.leftMs > 58000 && s.call.leftMs <= 60000); assert.equal(s.call.question, 'My question');
  await t.as(host, 'select stop_live()'); assert.equal((await t.state(host)).call.phase, 'live');
  await t.later(host); s = await t.state(host); assert.equal(s.call, null); assert.equal(s.studio.sessionServed, 1);
  assert.deepEqual(await t.line(host), fans.slice(1));
  await t.later(host); assert.equal((await t.state(host)).call, null);
  await t.as(host, 'select go_live()'); await t.later(host); assert.equal((await t.state(host)).call.peer.id, fans[1]);
  await t.as(host, 'select stop_live()'); assert.deepEqual(await t.line(host), fans.slice(1));  // still ringing: back to the front
});
test('alerts at 3rd, next and turn, once each, and they reach phones', async () => {
  const t = await setup(); const { host, fans } = await t.party(5);
  await t.as(fans[0], `select save_push_token('ExponentPushToken[abc]')`); await t.as(fans[1], `select save_push_token('nonsense')`);
  await t.as(host, 'select go_live()');
  assert.deepEqual(await t.notes(fans[0]), ['next']); assert.deepEqual(await t.notes(fans[2]), ['near']); assert.deepEqual(await t.notes(fans[4]), ['live']);
  await t.later(host);
  assert.deepEqual(await t.notes(fans[0]), ['next', 'turn']); assert.deepEqual(await t.notes(fans[1]), ['near', 'next']); assert.deepEqual(await t.notes(fans[3]), ['live', 'near']);
  const posts = await t.root('select body from net.posts'); assert.equal(posts.length, 2); assert.equal(posts[1].body[0].channelId, 'turn');
});
test('a missed turn moves back 3 places once, then out', async () => {
  const t = await setup(); const { host, fans } = await t.party(5);
  await t.as(host, 'select set_line(auto := false)'); await t.as(host, 'select go_live()'); await t.as(host, 'select call_next()'); await t.later(host);
  assert.deepEqual(await t.line(host), [fans[1], fans[2], fans[3], fans[0], fans[4]]);
  for (const f of fans.slice(1)) await t.as(f, 'select leave_line($1)', [host]);
  await t.as(host, 'select call_next()'); await t.later(host); assert.deepEqual(await t.line(host), []);
});
test('the minute waits for both sides; lost connections and absent hosts are cleaned up', async () => {
  const t = await setup(); const { host, fans } = await t.party(2);
  await t.as(host, 'select go_live()'); await t.later(host); await t.as(fans[0], 'select accept_call()');
  const { id } = (await t.state(host)).call; await t.as(host, 'select beat($1, true)', [id]); await t.as(fans[1], 'select beat($1, true)', [id]);
  assert.equal((await t.state(host)).call.phase, 'connecting');
  await t.as(fans[0], 'select beat($1, true)', [id]); assert.equal((await t.state(host)).call.phase, 'live');
  await t.root(`update calls set fan_beat = now() - interval '20 seconds'`); await t.root('select private.advance_all()'); assert.equal((await t.state(host)).call, null);
  await t.root(`update lines set seen_at = now() - interval '5 minutes', next_at = null`); await t.root('select private.advance_all()'); assert.equal((await t.root('select live from lines'))[0].live, false);
});
test('photos: only after the countdown, only from the two people, own frame wins', async () => {
  const t = await setup(); const { host, fans } = await t.party(2);
  await t.as(host, 'select go_live()'); await t.later(host); const id = await t.talk(host, fans[0]);
  await no(t.as(fans[0], 'select add_photo($1, true, true)', [id]), /no photo/);
  await t.later(host); await no(t.as(fans[1], 'select add_photo($1, true, true)', [id]), /no photo/);
  await t.as(fans[0], 'select add_photo($1, true, true)', [id]); assert.equal((await t.state(fans[0])).moments.length, 0);
  await t.as(host, 'select add_photo($1, true, true)', [id]);
  const m = (await t.state(fans[0])).moments[0]; assert.equal(m.hostFrame, 'own'); assert.equal(m.fanFrame, 'own'); assert.equal((await t.state(host)).moments.length, 1); assert.equal((await t.state(fans[1])).moments.length, 0);
  assert.equal((await t.notes(fans[0])).at(-1), 'photo');
});
test('one side sending is enough; ending early gives no photo; wrap up jumps to it', async () => {
  const t = await setup(); const { host, fans } = await t.party(2);
  await t.as(host, 'select go_live()'); await t.later(host); let id = await t.talk(host, fans[0]);
  await t.as(host, 'select wrap_up()'); assert.ok((await t.state(host)).call.leftMs <= 5500);
  await t.later(host); await t.as(host, 'select add_photo($1, true, true)', [id]); await t.root(`update moments set at = now() - interval '1 minute'`); await t.root('select private.advance_all()');
  assert.equal((await t.state(fans[0])).moments[0].fanFrame, 'peer');
  await t.later(host); id = await t.talk(host, fans[1]); await t.as(fans[1], 'select hang_up()'); await no(t.as(fans[1], 'select add_photo($1, true, true)', [id]), /no photo/);
});
test('waiting in two lines: skipped while busy, not dropped', async () => {
  const t = await setup(); const { host, fans } = await t.party(2); const two = await t.person('Two', 'host');
  await t.join(fans[0], two); await t.join(fans[1], two); await no(t.join(fans[0], two), /already/);
  for (const h of [host, two]) { await t.as(h, 'select set_line(auto := false)'); await t.as(h, 'select go_live()'); await t.as(h, 'select call_next()'); }
  assert.equal((await t.state(two)).call.peer.id, fans[1]); assert.deepEqual(await t.line(two), [fans[0]]); await no(t.as(two, 'select call_next()'), /already on a call/);
});
test('consent is required, and asked again when the terms change', async () => {
  const t = await setup(); const id = '00000000-0000-4000-8000-0000000000ff'; await t.root('insert into auth.users values ($1)', [id]);
  for (const v of ['false', 'null']) await no(t.as(id, `select create_profile('A', 'aaa', 'fan', '', '', ${v})`), /Accept/);
  const { host, fans } = await t.party(1); await t.root(`update profiles set terms = 'old' where id = $1`, [fans[0]]);
  assert.equal((await t.state(fans[0])).me.accepted, false); await no(t.as(fans[0], 'select leave_line($1)', [host]), /updated terms/);
  await t.as(fans[0], 'select accept_terms()'); await t.as(fans[0], 'select leave_line($1)', [host]);
  await no(t.as(id, `select create_profile('A', 'HOST', 'fan', '', '', true)`), /taken/);
});
test('either side can block; reports reach staff only and can suspend', async () => {
  const t = await setup(); const { host, fans } = await t.party(3); const boss = await t.person('Boss'); await t.root('update profiles set is_staff = true where id = $1', [boss]);
  await t.as(host, 'select go_live()'); await t.later(host); await t.talk(host, fans[0]);
  await t.as(fans[1], `select report_user($1, 'spam', 'x', false)`, [host]); await t.as(fans[0], `select report_user($1, 'child', '', true)`, [host]);
  assert.equal((await t.state(host)).call, null); assert.equal((await t.as(fans[0], 'select hosts() as h'))[0].h.length, 0); assert.equal((await t.as(fans[1], 'select hosts() as h'))[0].h.length, 1);
  await no(t.join(fans[0], host), /blocked this host/); await no(t.as(fans[1], `select report_user($1, 'bogus', '', false)`, [host]), /Choose/);
  assert.equal((await t.state(fans[0])).safety, null); await no(t.as(fans[1], 'select close_report($1, true)', [boss]), /safety staff/);
  const open = (await t.state(boss)).safety.open; assert.equal(open.length, 2); assert.equal(open[0].reason, 'child'); assert.equal(open[0].duringCall, true);
  await t.as(boss, 'select close_report($1, true)', [open[0].id]); assert.equal((await t.state(boss)).safety.open.length, 0);
  assert.equal((await t.state(host)).me.suspended, true); await no(t.as(host, 'select go_live()'), /suspended/); assert.equal((await t.state(fans[1])).tickets.length, 0); assert.equal((await t.as(null, 'select hosts() as h'))[0].h.length, 0);
  await t.as(boss, 'select restore_user($1)', [host]); await t.as(host, 'select go_live()');
});
test('deleting an account erases everything except the safety record', async () => {
  const t = await setup(); const { host, fans } = await t.party(3);
  await t.as(host, 'select go_live()'); await t.later(host); const id = await t.talk(host, fans[0]); await t.later(host); await t.as(fans[0], 'select add_photo($1, true, true)', [id]); await t.as(host, 'select add_photo($1, true, true)', [id]);
  await t.join(fans[0], host, 'secret words'); await t.as(host, `select report_user($1, 'spam', '', false)`, [fans[1]]);
  const [{ d }] = await t.root('select prepare_deletion($1) as d', [fans[0]]); assert.ok(d.moments.includes(id)); await t.root('delete from auth.users where id = $1', [fans[0]]);
  const all = JSON.stringify(await Promise.all(['profiles', 'entries', 'calls', 'moments', 'notices', 'blocks', 'push_tokens', 'reports'].map((x) => t.root(`select * from ${x}`))));
  assert.ok(!all.includes(fans[0])); assert.ok(!all.includes('secret words')); assert.equal((await t.state(host)).moments.length, 0);
  await t.later(host); await t.root('select prepare_deletion($1)', [host]); await t.root('delete from auth.users where id = $1', [host]);
  assert.deepEqual((await t.state(fans[2])).tickets, []); assert.equal((await t.state(fans[1])).call, null); const [r] = await t.root('select * from reports'); assert.equal(r.by, null);
});
test('the app cannot reach tables or inner functions directly', async () => {
  const t = await setup(); const { host, fans } = await t.party(1);
  for (const x of ['profiles', 'lines', 'entries', 'calls', 'moments', 'notices', 'blocks', 'reports', 'push_tokens']) { await no(t.as(fans[0], `select * from ${x}`), /permission denied/); await no(t.as(null, `select * from ${x}`), /permission denied/); }
  await no(t.as(fans[0], 'select prepare_deletion($1)', [host]), /permission denied/); await no(t.as(fans[0], 'select private.stop($1)', [host]), /permission denied/); await no(t.as(null, 'select my_state()'), /permission denied/);
  await no(t.as(fans[0], 'select go_live()'), /Only hosts/); await no(t.as(fans[0], `select update_profile('A', '', '', 'someone-else/x.jpg')`), /couldn't be saved/);
});
