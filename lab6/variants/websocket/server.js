import { WebSocketServer } from 'ws'

export function install(server, { admin, connect }) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname !== '/live/connect') return socket.destroy()

    try {
      const auth = await admin(req)
      sockets.handleUpgrade(req, socket, head, (ws) => {
        const cleanup = connect(
          url.searchParams.get('after'),
          auth,
          (value) => ws.send(JSON.stringify(value)),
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
    } catch {
      socket.destroy()
    }
  })
}
