import { stringify } from 'csv-stringify/sync'
import { pipeline } from 'node:stream/promises'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'

import { fail, java } from '../http/http.js'
import { exportRevision } from '../students/students.js'
import { quota } from '../http/limits.js'
import { fields, maxRows, maxBytes } from './csvFormat.js'

const reserveExport = quota(3, 1, 'Достигнут лимит одновременных экспортов')

const zip = promisify(execFile)

async function buildParts(dir, auth, signal) {
  const revision = exportRevision()
  const header = Buffer.from('\uFEFF' + stringify([fields]))
  let chunks = [header]
  let size = header.length
  let parts = 0

  async function flush() {
    parts++
    const name = 'students-' + String(parts).padStart(4, '0') + '.csv'
    await writeFile(dir + '/' + name, Buffer.concat(chunks, size))
    chunks = [header]
    size = header.length
  }

  let page = 1
  do {
    signal.throwIfAborted()
    const result = await java(
      '/api/students?sortBy=isuId&order=asc&page_size=100&page=' + page,
      auth.token,
    )

    for (const row of result.results) {
      const line = Buffer.from(
        stringify([fields.map((key) => row[key])], {
          cast: { boolean: String },
        }),
      )

      if (header.length + line.length > maxBytes)
        throw fail(422, 'Одна запись превышает лимит CSV')

      if (chunks.length > maxRows || size + line.length > maxBytes)
        await flush()

      chunks.push(line)
      size += line.length
    }
    page = result.next
    if (revision !== exportRevision())
      throw fail(409, 'Список изменился. Повторите экспорт')
  } while (page)

  await flush()

  return parts
}

export async function exportCsv(res, auth) {
  const done = reserveExport(auth.user.username)
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  let dir
  try {
    dir = await mkdtemp(tmpdir() + '/students-')
    const parts = await buildParts(dir, auth, controller.signal)
    const isMultipart = parts > 1
    let name = 'students-0001.csv'
    if (isMultipart) {
      name = 'students.zip'
      await zip('zip', ['-q', '-0', name, '-r', '.', '-i', '*.csv'], {
        cwd: dir,
        signal: controller.signal,
      })
    }
    res.writeHead(200, {
      'Content-Type': isMultipart
        ? 'application/zip'
        : 'text/csv; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="' + (isMultipart ? name : 'students.csv') + '"',
      'Cache-Control': 'no-store',
    })

    await pipeline(createReadStream(dir + '/' + name), res)
  } finally {
    done()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
}
