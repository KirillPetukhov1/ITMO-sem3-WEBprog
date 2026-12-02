import { parse } from 'csv-parse'
import { stringify } from 'csv-stringify'
import { pipeline } from 'node:stream/promises'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { fail, java } from './http.js'
import { exportRevision, loadStudent, locked, mutate } from './students.js'

const fields = [
  'isuId',
  'fullName',
  'group',
  'dormitory',
  'room',
  'settlementDate',
  'isForeigner',
  'notes',
]

const jobs = new Map()
const ttl = 15 * 60 * 1000
setInterval(() => {
  for (const [key, job] of jobs) {
    if (!job.running && job.expires < Date.now()) jobs.delete(key)
  }
}, 60000).unref()

function student(record) {
  const dto = Object.fromEntries(fields.map((key) => [key, record[key].trim()]))
  for (const key of ['isuId', 'room', 'dormitory']) {
    if (!/^\d+$/.test(dto[key]))
      throw fail(422, 'Ожидалось число в поле ' + key)

    dto[key] = Number(dto[key])
  }

  if (!/^[1-9]\d{5}$/.test(dto.isuId))
    throw fail(422, 'ИСУ должен состоять из шести цифр')

  if (!['true', 'false'].includes(dto.isForeigner))
    throw fail(422, 'isForeigner должен быть true или false')

  dto.isForeigner = dto.isForeigner === 'true'

  return dto
}

function diff(before, row) {
  return Object.fromEntries(
    fields
      .filter((key) => key !== 'isuId' && before[key] !== row[key])
      .map((key) => [key, row[key]]),
  )
}

export async function preview(input, auth) {
  const rows = []
  const seen = new Map()
  const parser = parse({
    bom: true,
    skip_empty_lines: true,
    max_record_size: 8192,
    columns(header) {
      if (
        header.length !== fields.length ||
        !fields.every((key) => header.includes(key))
      )
        throw fail(422, 'Проверьте заголовки CSV')

      return header
    },
  })

  parser.end(input)
  for await (const record of parser) {
    if (rows.length >= 1000)
      throw fail(413, 'Максимум 1000 студентов в одном импорте')

    const item = { number: rows.length + 2, isu: record.isuId }
    rows.push(item)
    try {
      item.row = student(record)
      const id = item.row.isuId
      if (seen.has(id)) {
        seen.get(id).status = item.status = 'duplicate'
        continue
      }
      seen.set(id, item)
      item.before = await loadStudent(id, auth.token)
      item.changes = item.before ? diff(item.before, item.row) : item.row
      item.status = item.before
        ? Object.keys(item.changes).length
          ? 'update'
          : 'skip'
        : 'create'
    } catch (error) {
      if (error.status !== 422) throw error

      item.status = 'invalid'
      item.error = error.message
    }
  }

  if (!rows.length) throw fail(422, 'CSV не содержит строк данных')

  const id = randomUUID()
  jobs.set(id, { owner: auth.user.username, rows, expires: Date.now() + ttl })

  return { id, rows: rows.map(({ before, row, ...summary }) => summary) }
}

export async function apply(id, auth) {
  const job = jobs.get(id)
  if (!job || job.owner !== auth.user.username || job.expires < Date.now())
    throw fail(404, 'Предпросмотр истёк')

  if (job.running) throw fail(409, 'Импорт уже выполняется')

  job.running = true
  try {
    for (const item of job.rows) {
      if (!['create', 'update'].includes(item.status)) continue

      await locked(item.row.isuId, async () => {
        try {
          const current = await loadStudent(item.row.isuId, auth.token)
          if (fields.some((key) => current?.[key] !== item.before?.[key])) {
            item.status = 'conflict'

            return
          }

          await mutate(
            auth,
            current ? 'PATCH' : 'POST',
            item.row.isuId,
            item.changes,
            'csv',
          )

          item.status = 'applied'
        } catch (error) {
          if (error.status === 401 || error.status === 403) throw error

          item.status =
            error.status >= 400 && error.status < 500 ? 'rejected' : 'uncertain'
          item.error = error.message
        }
      })
    }

    return {
      rows: job.rows.map(({ number, isu, status, error }) => ({
        number,
        isu,
        status,
        error,
      })),
    }
  } finally {
    job.running = false
  }
}

export async function exportCsv(res, auth) {
  const cursor = exportRevision()

  async function* records() {
    let page = 1
    while (page) {
      const data = await java(
        '/api/students?sortBy=isuId&order=asc&page_size=100&page=' + page,
        auth.token,
      )

      yield* data.results
      page = data.next
    }
  }

  const dir = await mkdtemp(tmpdir() + '/students-')
  const file = dir + '/students.csv'
  try {
    await pipeline(
      records(),
      stringify({
        columns: fields,
        header: true,
        bom: true,
        cast: { boolean: (value) => String(value) },
      }),
      createWriteStream(file),
    )

    if (cursor !== exportRevision())
      throw fail(409, 'Список изменился. Повторите экспорт.')

    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="students.csv"',
      'Cache-Control': 'no-store',
    })

    await pipeline(createReadStream(file), res)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
