import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const directory = process.env.DATA_DIR || './data'
mkdirSync(directory, { recursive: true })
const db = new DatabaseSync(join(directory, 'rag.sqlite'))
db.exec(`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'queued',
    stage TEXT NOT NULL DEFAULT 'В очереди', processed INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0, error TEXT, embedding TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    job INTEGER NOT NULL, id INTEGER NOT NULL, content TEXT NOT NULL,
    PRIMARY KEY(job,id)
  );
`)

export const job = (id) => db.prepare('SELECT * FROM jobs WHERE id=?').get(id)

export const latestJob = () =>
  db.prepare('SELECT * FROM jobs ORDER BY id DESC LIMIT 1').get() || null

export const activeIndex = () =>
  db
    .prepare("SELECT * FROM jobs WHERE status='done' ORDER BY id DESC LIMIT 1")
    .get()

export const nextJob = () =>
  db
    .prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY id LIMIT 1")
    .get()

export function enqueue(embedding) {
  const existing = db
    .prepare("SELECT * FROM jobs WHERE status IN ('queued','running') LIMIT 1")
    .get()

  if (existing) return existing

  return job(
    db.prepare('INSERT INTO jobs(embedding) VALUES(?)').run(embedding)
      .lastInsertRowid,
  )
}

export function recover() {
  db.exec(
    "UPDATE jobs SET status='failed', error='Обработка прервана перезапуском сервиса' WHERE status='running'",
  )
}

export function progress(id, status, stage, processed, total, error = null) {
  db.prepare(
    'UPDATE jobs SET status=?,stage=?,processed=?,total=?,error=? WHERE id=?',
  ).run(status, stage, processed, total, error, id)

  return job(id)
}

export function saveMessages(id, messages) {
  const insert = db.prepare(
    'INSERT INTO messages(job,id,content) VALUES(?,?,?)',
  )

  db.exec('BEGIN')
  try {
    for (const message of messages.values())
      insert.run(id, message.id, JSON.stringify(message))
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function source(jobId, messageId) {
  const row = db
    .prepare('SELECT content FROM messages WHERE job=? AND id=?')
    .get(jobId, messageId)

  if (row) return JSON.parse(row.content)
}
