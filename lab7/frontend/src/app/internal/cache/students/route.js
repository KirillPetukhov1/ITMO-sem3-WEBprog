import { revalidateTag } from 'next/cache'
import { STUDENTS_TAG } from '../../../../lib/students.js'

export async function POST(request) {
  const token = request.headers.get('authorization')
  if (!token) return new Response(null, { status: 403 })

  const verified = await fetch(
    (process.env.SERVICE_URL || 'http://localhost:4000') +
      '/internal/cache-key',
    {
      method: 'POST',
      headers: { Authorization: token },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    },
  )

  if (!verified.ok) return new Response(null, { status: 403 })

  revalidateTag(STUDENTS_TAG, { expire: 0 })

  return new Response(null, { status: 204 })
}
