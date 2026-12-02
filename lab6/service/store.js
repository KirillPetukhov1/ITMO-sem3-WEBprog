import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
const dir = process.env.DATA_DIR || './data'
mkdirSync(dir, { recursive: true })
const db = new DatabaseSync(dir + '/audit.sqlite')
db.exec(`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS operations (
    id INTEGER PRIMARY KEY, time TEXT NOT NULL, actor TEXT NOT NULL, method TEXT NOT NULL,
    isu INTEGER NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY, operation INTEGER UNIQUE NOT NULL REFERENCES operations(id));
  UPDATE operations SET status='uncertain' WHERE status='pending';
`)

const eventsQuery =
  'SELECT e.id, o.time, o.actor, o.method, o.isu, o.source FROM events e JOIN operations o ON o.id=e.operation '

export const latest = () =>
  db.prepare('SELECT COALESCE(MAX(id),0) AS n FROM events').get().n

export const after = (id) =>
  db.prepare(eventsQuery + 'WHERE e.id>? ORDER BY e.id LIMIT 100').all(id)

export const audit = (page) =>
  db
    .prepare('SELECT * FROM operations ORDER BY id DESC LIMIT 50 OFFSET ?')
    .all((page - 1) * 50)

export function begin(actor, method, isu, source) {
  return db
    .prepare(
      'INSERT INTO operations(time,actor,method,isu,source,status) VALUES(?,?,?,?,?,?)',
    )
    .run(new Date().toISOString(), actor, method, isu, source, 'pending')
    .lastInsertRowid
}

export function finish(id, status) {
  db.exec('BEGIN')
  try {
    db.prepare('UPDATE operations SET status=? WHERE id=?').run(status, id)
    if (status === 'success')
      db.prepare('INSERT INTO events(operation) VALUES(?)').run(id)

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
