import { WebSocketServer } from 'ws'
import { admin, fail } from '../http/http.js'
import { reserveConnection } from '../http/limits.js'
import { after, latest } from '../audit/store.js'
import { subscribe } from '../students/students.js'

import { watchJob } from '../rag/indexing/worker.js'
import { job } from '../rag/storage/db.js'

function watchStudents(url, ws, send) {
  const raw = url.searchParams.get('after')
  const end = latest()
  let cursor =
    raw !== null && /^\d+$/.test(raw) ? Math.min(Number(raw), end) : end

  send({ cursor })
  while (cursor < end && ws.readyState === ws.OPEN) {
    for (const event of after(cursor)) {
      send(event)
      cursor = event.id
    }
  }

  return subscribe(send)
}

export function installWebSocket(server) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', async (req, stream, head) => {
    stream.on('error', () => stream.destroy())
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname !== '/live/connect') throw fail(404, 'Unknown route')

      if (
        !req.headers.origin ||
        req.headers.origin !== process.env.PUBLIC_ORIGIN
      )
        throw fail(403, 'Invalid origin')

      const auth = await admin(req)
      if (stream.destroyed) return

      const taskId = url.searchParams.get('job')
      if (taskId !== null && (!/^\d+$/.test(taskId) || !job(Number(taskId)))) {
        throw fail(404, 'Задача не найдена')
      }

      const release = reserveConnection(auth.user.username)
      stream.once('close', release)
      sockets.handleUpgrade(req, stream, head, (ws) => {
        let isAlive = true
        const send = (data) => {
          if (ws.bufferedAmount > 512 * 1024) return ws.terminate()

          ws.send(JSON.stringify(data))
        }

        const unsubscribe = taskId === null
          ? watchStudents(url, ws, send)
          : watchJob(Number(taskId), send)

        const expiry = setTimeout(
          () => ws.close(1008, 'Session expired'),
          Math.max(1, auth.exp * 1000 - Date.now()),
        )

        const heartbeat = setInterval(() => {
          if (!isAlive) return ws.terminate()

          isAlive = false
          ws.ping()
        }, 30000)

        ws.on('pong', () => {
          isAlive = true
        })

        ws.on('message', () => ws.close(1008, 'Read only'))
        ws.on('error', () => ws.terminate())
        ws.once('close', () => {
          unsubscribe()
          clearInterval(heartbeat)
          clearTimeout(expiry)
        })
      })
    } catch (error) {
      stream.end(
        'HTTP/1.1 ' +
          (error.status || 502) +
          ' Connection rejected\r\nConnection: close\r\n\r\n',
      )
    }
  })
}
