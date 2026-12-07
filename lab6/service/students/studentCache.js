import { randomUUID } from 'node:crypto'
import { fail } from '../http/http.js'

const cacheKey = randomUUID()

export function verifyCacheKey(header) {
  return header === 'Bearer ' + cacheKey
}

export async function invalidateStudents() {
  const response = await fetch(
    (process.env.FRONTEND_URL || 'http://frontend:3000') +
      '/internal/cache/students',
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cacheKey },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    },
  )

  if (!response.ok) throw fail(502, 'Ошибка сброса кеша')
}
