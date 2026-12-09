import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'

const dir = process.env.DATA_DIR || './data'
mkdirSync(dir, { recursive: true })

const db = new DatabaseSync(dir + '/audit.sqlite')
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')

try {
  const isLegacy =
    db
      .prepare(
        "SELECT name FROM pragma_table_info('operations') WHERE name='method'",
      )
      .get() !== undefined

  if (isLegacy) {
    db.exec(`
      DROP TABLE IF EXISTS events;
      DROP TABLE operations;
    `)
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS methods(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS statuses(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE);
    INSERT OR IGNORE INTO methods(code) VALUES ('POST'), ('PATCH'), ('DELETE');
    INSERT OR IGNORE INTO statuses(code) VALUES ('pending'), ('success'), ('uncertain'), ('rejected');
    CREATE TABLE IF NOT EXISTS operations (
      id INTEGER PRIMARY KEY, time TEXT NOT NULL, actor TEXT NOT NULL,
      method_id INTEGER NOT NULL REFERENCES methods(id), isu INTEGER NOT NULL, source TEXT NOT NULL,
      status_id INTEGER NOT NULL REFERENCES statuses(id));
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, operation INTEGER UNIQUE NOT NULL REFERENCES operations(id));
  `)

  db.exec(`UPDATE operations SET status_id=(SELECT id FROM statuses WHERE code='uncertain')
    WHERE status_id=(SELECT id FROM statuses WHERE code='pending'); COMMIT`)
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}

const operationsQuery = `SELECT o.id,o.time,o.actor,m.code AS method,o.isu,o.source,s.code AS status
  FROM operations o JOIN methods m ON m.id=o.method_id JOIN statuses s ON s.id=o.status_id`

const eventsQuery = `SELECT e.id,o.time,o.actor,o.method,o.isu,o.source FROM events e
  JOIN (${operationsQuery}) o ON o.id=e.operation `

export const latest = () =>
  db.prepare('SELECT COALESCE(MAX(id),0) AS n FROM events').get().n

export const after = (id) =>
  db.prepare(eventsQuery + 'WHERE e.id>? ORDER BY e.id LIMIT 100').all(id)

export const audit = (page) =>
  db
    .prepare(operationsQuery + ' ORDER BY o.id DESC LIMIT 50 OFFSET ?')
    .all((page - 1) * 50)

export function begin(actor, method, isu, source) {
  return db
    .prepare(
      'INSERT INTO operations(time,actor,method_id,isu,source,status_id) VALUES(?,?,(SELECT id FROM methods WHERE code=?),?,?,(SELECT id FROM statuses WHERE code=?))',
    )
    .run(new Date().toISOString(), actor, method, isu, source, 'pending')
    .lastInsertRowid
}

export function finish(id, status) {
  db.exec('BEGIN')
  try {
    db.prepare(
      'UPDATE operations SET status_id=(SELECT id FROM statuses WHERE code=?) WHERE id=?',
    ).run(status, id)

    if (status === 'success')
      db.prepare('INSERT INTO events(operation) VALUES(?)').run(id)

    const event = db.prepare(eventsQuery + 'WHERE e.operation=?').get(id)
    db.exec('COMMIT')

    return event
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
