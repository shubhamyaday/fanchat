// A stand-in for Supabase that runs the real database rules in memory, for testing the app without an account.
// Covers only what the app uses. Live update messages are left out, so test builds check for changes every second.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite(), sql = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key, email text unique, password text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; grant usage on schema auth to anon, authenticated;
  create schema realtime; create function realtime.send(jsonb, text, text, boolean) returns void language sql as $$ select 1 $$; create schema net; create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ select 1::bigint $$;`);
await db.exec(sql('20261230000001_tables.sql')); await db.exec(sql('20261230000002_rules.sql'));
if (process.env.CALL_SECONDS) await db.exec(`do $$ declare d text := pg_get_functiondef('private.cfg(text)'::regprocedure); begin execute replace(d, '60 seconds', '${Number(process.env.CALL_SECONDS)} seconds'); end $$`);
setInterval(() => db.query('select private.advance_all()').catch(console.error), 5000);
const files = new Map(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (u) => ({ access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: u.id, exp: 4e9, role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 1e6, expires_at: 4e9, refresh_token: u.id, user: { id: u.id, email: u.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } });
const who = (req) => { try { return JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub ?? ''; } catch { return ''; } };
const run = (uid, q, p) => db.transaction(async (t) => { await t.query(`select set_config('app.uid', $1, true)`, [uid]); await t.exec(`set local role ${uid ? 'authenticated' : 'anon'}`); return (await t.query(q, p)).rows; });
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks), url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
  if (req.method === 'OPTIONS') return send(200, {});
  const body = () => { try { return JSON.parse(raw.toString() || '{}'); } catch { return {}; } };
  try {
    let m;
    if (path === '/auth/v1/signup') { const { email, password } = body(), id = randomUUID(); try { await db.query('insert into auth.users values ($1, $2, $3)', [id, email, password]); } catch { return send(422, { msg: 'User already registered', code: 422 }); } return send(200, session({ id, email })); }
    if (path === '/auth/v1/token') { const { email, password, refresh_token } = body(); const u = (await db.query(refresh_token ? 'select * from auth.users where id::text = $1' : 'select * from auth.users where email = $1 and password = $2', refresh_token ? [refresh_token] : [email, password])).rows[0]; return u ? send(200, session(u)) : send(400, { error_description: 'Invalid login credentials', msg: 'Invalid login credentials' }); }
    if (path === '/auth/v1/logout') return send(200, {});
    if ((m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path))) {
      const args = body(), keys = Object.keys(args), q = `select ${m[1]}(${keys.map((k, i) => `"${k}" := $${i + 1}`).join(', ')}) as r`;
      const rows = await run(who(req), q, Object.values(args)); return send(200, rows[0]?.r ?? null);
    }
    if ((m = /^\/storage\/v1\/object\/(moments|faces)\/(.+)$/.exec(path)) && req.method === 'POST') { files.set(`${m[1]}/${m[2]}`, raw); return send(200, { Key: m[2] }); }
    if ((m = /^\/storage\/v1\/object\/sign\/(moments\/.+)$/.exec(path)) && req.method === 'POST') return send(200, { signedURL: `/object/get/${m[1]}` });
    if ((m = /^\/storage\/v1\/object\/(?:get|public)\/(.+)$/.exec(path))) return files.has(m[1]) ? send(200, files.get(m[1]), 'image/jpeg') : send(404, {});
    if (path === '/functions/v1/call-token') return send(200, { appId: 'test', uid: 1, token: 'test' });
    if (path === '/functions/v1/delete-account') { const { email, password } = body(); const u = (await db.query('select id from auth.users where email = $1 and password = $2', [email, password])).rows[0]; if (!u) return send(400, { error: "That email and password don't match." }); await db.query('select prepare_deletion($1)', [u.id]); await db.query('delete from auth.users where id = $1', [u.id]); return send(200, { ok: true }); }
    if (path === '/test/staff') { await db.query('update profiles set is_staff = true where handle = $1', [url.searchParams.get('h')]); return send(200, {}); }
    send(404, { message: path });
  } catch (e) { send(400, { code: e.code, message: e.message }); }
}).listen(Number(process.env.PORT || 54321), () => console.log('ready'));
