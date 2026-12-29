import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(dir) {
  mkdirSync(join(dir, 'images'), { recursive: true });
  const db = new DatabaseSync(join(dir, 'fanchat.db'));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS rows (kind TEXT, id TEXT, json TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const q = (sql) => db.prepare(sql);
  const s = {
    all: q('SELECT json FROM rows WHERE kind = ?'), put: q('INSERT OR REPLACE INTO rows VALUES (?, ?, ?)'), del: q('DELETE FROM rows WHERE kind = ? AND id = ?'),
    newSession: q('INSERT INTO sessions VALUES (?, ?, ?)'), session: q('SELECT user_id FROM sessions WHERE token_hash = ? AND created > ?'), endSession: q('DELETE FROM sessions WHERE token_hash = ?'), endAll: q('DELETE FROM sessions WHERE user_id = ?'), expire: q('DELETE FROM sessions WHERE created < ?'),
    addPush: q('INSERT OR REPLACE INTO push VALUES (?, ?, ?)'), pushFor: q('SELECT json FROM push WHERE user_id = ?'), delPush: q('DELETE FROM push WHERE endpoint = ?'), delPushAll: q('DELETE FROM push WHERE user_id = ?'),
    get: q('SELECT value FROM settings WHERE key = ?'), set: q('INSERT OR REPLACE INTO settings VALUES (?, ?)'),
  };
  s.expire.run(Date.now() - 60 * 864e5);
  return {
    /** Signs someone out everywhere and stops their alerts. */
    forget: (userId) => { s.endAll.run(userId); s.delPushAll.run(userId); },
    all: (kind) => s.all.all(kind).map((r) => JSON.parse(r.json)),
    put: (kind, row) => { s.put.run(kind, row.id, JSON.stringify(row)); },
    del: (kind, id) => { s.del.run(kind, id); },
    addSession: (hash, userId) => { s.newSession.run(hash, userId, Date.now()); },
    session: (hash) => s.session.get(hash, Date.now() - 60 * 864e5)?.user_id,
    endSession: (hash) => { s.endSession.run(hash); },
    addPush: (userId, sub) => { s.addPush.run(sub.endpoint, userId, JSON.stringify(sub)); },
    pushFor: (userId) => s.pushFor.all(userId).map((r) => JSON.parse(r.json)),
    delPush: (endpoint) => { s.delPush.run(endpoint); },
    setting(key, make) { const v = s.get.get(key)?.value; if (v) return JSON.parse(v); const made = make(); s.set.run(key, JSON.stringify(made)); return made; },
    imageDir: join(dir, 'images'),
  };
}
