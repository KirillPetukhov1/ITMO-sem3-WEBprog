import { randomUUID } from 'node:crypto'
import { fail, readBody } from '../http/http.js'
import { quota } from '../http/limits.js'
import { maxBytes } from './csvFormat.js'
import { parsePreview } from './csvPreview.js'
import { runImport } from './csvImport.js'

export { exportCsv } from './csvExport.js'

export { verifyCacheKey } from '../students/studentCache.js'

const jobs = new Map()

const reservePreview = quota(
  4,
  1,
  'Предпросмотр уже выполняется или сервис занят',
)

const reserveImport = quota(2, 1, 'Достигнут лимит одновременных импортов')

const reserveJob = quota(32, 4, 'Достигнут лимит сохранённых заданий')

const ttl = 15 * 60 * 1000
setInterval(() => {
  for (const [key, job] of jobs) {
    if (job.state !== 'running' && job.expires < Date.now()) {
      jobs.delete(key)
      job.release()
    }
  }
}, 60000).unref()

export async function preview(req, auth) {
  const owner = auth.user.username
  const done = reservePreview(owner)
  let release
  try {
    const retained = [...jobs.entries()].filter(
      ([, job]) => job.owner === owner,
    )

    if (retained.length >= 4) {
      const oldest = retained.find(([, job]) =>
        ['completed', 'failed'].includes(job.state),
      )

      if (oldest) {
        jobs.delete(oldest[0])
        oldest[1].release()
      }
    }
    release = reserveJob(owner)
    const rows = await parsePreview(await readBody(req, maxBytes), auth)
    const id = randomUUID()
    jobs.set(id, {
      owner,
      rows,
      release,
      state: 'preview',
      processed: 0,
      expires: Date.now() + ttl,
    })

    return { id, rows: rows.map(({ before, row, ...summary }) => summary) }
  } catch (error) {
    release?.()
    throw error
  } finally {
    done()
  }
}

function owned(id, auth) {
  const job = jobs.get(id)
  if (
    !job ||
    job.owner !== auth.user.username ||
    (job.state !== 'running' && job.expires < Date.now())
  ) {
    throw fail(404, 'Задание недоступно или срок хранения истёк')
  }

  return job
}

export function progress(id, auth) {
  const job = owned(id, auth)
  const result = {
    id,
    state: job.state,
    total: job.rows.length,
    processed: job.processed,
  }

  if (['completed', 'failed'].includes(job.state)) {
    result.error = job.error
    result.rows = job.rows.map(({ number, isu, status, error }) => ({
      number,
      isu,
      status,
      error,
    }))
  }

  return result
}

export function apply(id, auth) {
  const job = owned(id, auth)
  if (job.state === 'preview') {
    const done = reserveImport(job.owner)
    job.state = 'running'
    void runImport(job, auth).finally(() => {
      job.expires = Date.now() + ttl
      done()
    })
  }

  return { id }
}
