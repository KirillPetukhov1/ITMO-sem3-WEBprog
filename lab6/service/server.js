import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { admin, fail, json, readBody } from './http.js'
import { locked, mutate, subscribe } from './students.js'
import { after, audit, latest } from './store.js'
import {
  apply,
  exportCsv,
  preview,
  progress,
  verifyCacheKey,
} from './exchange.js'

import { reserveConnection } from './limits.js'

const variant = process.env.VARIANT_DIR || '../variants/websocket'
const root = new URL(variant + '/', import.meta.url)
const adapter = await import(new URL('server.js', root))
const client = await readFile(new URL('client.js', root))
const moduleScript = await readFile(
  new URL('./notifications.js', import.meta.url),
)

function connect(raw, auth, send, close) {
  const last = Number(raw)
  let cursor =
    raw !== null && Number.isSafeInteger(last) && last >= 0
      ? Math.min(last, latest())
      : latest()

  send({ cursor })
  for (let batch = after(cursor); batch.length; batch = after(cursor)) {
    for (const event of batch) {
      send(event)
      cursor = event.id
    }
  }

  const unsubscribe = subscribe(send)
  const timer = setTimeout(close, Math.max(1, auth.exp * 1000 - Date.now()))

  return () => {
    clearTimeout(timer)
    unsubscribe()
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = url.pathname
    if (
      req.method === 'GET' &&
      ['/live/client.js', '/live/notifications.js'].includes(path)
    ) {
      res.writeHead(200, {
        'Content-Type': 'text/javascript',
        'Cache-Control': 'no-store',
      })

      return res.end(path.endsWith('/client.js') ? client : moduleScript)
    }

    if (path === '/internal/cache-key' && req.method === 'POST') {
      return json(
        res,
        null,
        verifyCacheKey(req.headers.authorization) ? 200 : 403,
      )
    }

    const auth = await admin(req)
    const match = /^\/api\/students(?:\/([1-9]\d{5}))?$/.exec(path)
    if (
      match &&
      (req.method === 'POST'
        ? !match[1]
        : match[1] && ['PATCH', 'DELETE'].includes(req.method))
    ) {
      const body =
        req.method === 'DELETE' ? undefined : JSON.parse(await readBody(req))

      const isu = match[1] || body.isuId
      const result = await locked(isu, () =>
        mutate(auth, req.method, isu, body, 'form'),
      )

      return json(res, result)
    }

    if (path === '/live/audit' && req.method === 'GET') {
      const page = Number(url.searchParams.get('page') || 1)
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000000)
        throw fail(400, 'Некорректная страница')

      return json(res, audit(page))
    }

    if (path === '/live/export' && req.method === 'GET')
      return await exportCsv(res, auth)

    if (path === '/live/preview' && req.method === 'POST')
      return json(res, await preview(req, auth))

    if (path === '/live/progress' && req.method === 'GET') {
      return json(res, progress(url.searchParams.get('id'), auth))
    }

    if (path === '/live/apply' && req.method === 'POST') {
      const { id } = JSON.parse(await readBody(req))

      return json(res, apply(id, auth), 202)
    }

    if (adapter.handle && path === '/live/connect' && req.method === 'POST') {
      return await adapter.handle({
        req,
        res,
        url,
        auth,
        connect,
        json,
        readBody,
        reserveConnection,
      })
    }
    throw fail(404, 'Маршрут не найден')
  } catch (error) {
    if (res.headersSent || res.destroyed) return res.destroy()

    const status =
      error.status ||
      (error instanceof SyntaxError || error.code?.startsWith('CSV_')
        ? 400
        : 502)

    json(res, error.payload || { error: { message: error.message } }, status)
  }
})

adapter.install?.(server, { admin, connect, reserveConnection })
server.listen(Number(process.env.PORT || 4000), '0.0.0.0')
