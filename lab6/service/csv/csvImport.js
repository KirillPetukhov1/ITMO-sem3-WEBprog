import { fields } from './csvFormat.js'
import { loadStudent, locked, mutate } from '../students/students.js'
import { invalidateStudents } from '../students/studentCache.js'

export async function runImport(job, auth) {
  try {
    for (const item of job.rows) {
      if (!['create', 'update'].includes(item.status)) {
        job.processed++
        continue
      }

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

      job.processed++
    }
  } catch (error) {
    job.error = error.message
    for (const item of job.rows) {
      if (['create', 'update'].includes(item.status))
        item.status = 'unprocessed'
    }
  } finally {
    if (
      job.rows.some((item) => ['applied', 'uncertain'].includes(item.status))
    ) {
      try {
        await invalidateStudents()
      } catch {
        job.error = [
          job.error,
          'Не удалось обновить кеш. Данные обновятся по TTL',
        ]
          .filter(Boolean)
          .join(' ')
      }
    }
    job.state = job.error ? 'failed' : 'completed'
  }
}
