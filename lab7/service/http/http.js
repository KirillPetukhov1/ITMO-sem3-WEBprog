export function fail(status, message) {
  return Object.assign(new Error(message), { status })
}

export function json(res, value, status = 200) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })

  res.end(JSON.stringify(value))
}

export async function readBody(req, limit = 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw fail(413, 'Слишком большой файл')

    chunks.push(chunk)
  }

  return Buffer.concat(chunks).toString('utf8')
}

export async function java(path, token, method = 'GET', body) {
  const response = await fetch(process.env.API_URL + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })

  const data = await response.text()
  const value = data ? JSON.parse(data) : null
  if (!response.ok) {
    throw Object.assign(
      fail(response.status, value?.error?.message || 'Ошибка Java API'),
      { payload: value },
    )
  }

  return value
}

export async function authenticate(req) {
  if (req.headers.origin && req.headers.origin !== process.env.PUBLIC_ORIGIN) {
    throw fail(403, 'Недопустимый источник запроса')
  }

  const cookie = /(?:^|;\s*)lab5_access=([^;]+)/.exec(req.headers.cookie || '')
  const token =
    req.headers.authorization?.replace(/^Bearer /, '') || cookie?.[1]

  if (!token) throw fail(401, 'Требуется вход')

  const user = await java('/api/auth/session/me', token)

  const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))

  return { user, token, exp }
}

export async function admin(req) {
  const auth = await authenticate(req)
  if (auth.user.role !== 'ADMIN') throw fail(403, 'Требуется роль ADMIN')

  return auth
}
