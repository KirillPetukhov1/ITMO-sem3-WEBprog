import http from 'node:http'
import { admin, fail, json, readBody } from './http/http.js'
import { locked, mutate } from './students/students.js'
import { audit } from './audit/store.js'
import {
  apply,
  exportCsv,
  preview,
  progress,
  verifyCacheKey,
} from './csv/exchange.js'

import { installWebSocket } from './realtime/socket.js'

import { handleRag } from './rag/routes.js'
import { startWorker } from './rag/indexing/worker.js'

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = url.pathname
    if (path === '/internal/cache-key' && req.method === 'POST') {
      return json(
        res,
        null,
        verifyCacheKey(req.headers.authorization) ? 200 : 403,
      )
    }

    if (path.startsWith('/live/rag/')) return await handleRag(req, res, path)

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

startWorker()
installWebSocket(server)
server.listen(Number(process.env.PORT || 4000), '0.0.0.0')
