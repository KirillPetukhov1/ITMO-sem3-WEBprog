import { WebSocketServer } from 'ws'

export function install(server, { admin, connect, reserveConnection }) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname !== '/live/connect') return socket.destroy()

    try {
      const auth = await admin(req)
      if (socket.destroyed) return

      const release = reserveConnection(auth.user.username)
      socket.once('close', release)
      sockets.handleUpgrade(req, socket, head, (ws) => {
        const cleanup = connect(
          url.searchParams.get('after'),
          auth,
          (value) => {
            if (ws.bufferedAmount > 1024 * 1024) {
              ws.terminate()
              throw new Error('Переполнен буфер подписки')
            }
            ws.send(JSON.stringify(value))
          },
          () => ws.close(1008),
        )

        let alive = true
        const timer = setInterval(() => {
          if (!alive) return ws.terminate()

          alive = false
          ws.ping()
        }, 25000)

        ws.on('pong', () => {
          alive = true
        })

        ws.on('error', () => ws.terminate())
        ws.on('close', () => {
          clearInterval(timer)
          cleanup()
        })
      })
    } catch (error) {
      if (error.status === 429 && !socket.destroyed) {
        socket.end(
          'HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\nContent-Length: 0\r\n\r\n',
        )

        return
      }
      socket.destroy()
    }
  })
}
