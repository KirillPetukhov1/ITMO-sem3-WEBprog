export function watchStudentEvents(account, onEvent) {
  const key = 'students-event-' + account
  let socket
  let retry
  let delay = 1000
  const controller = new AbortController()

  function reconnect() {
    if (controller.signal.aborted) return

    retry = setTimeout(connect, delay)
    delay = Math.min(delay * 2, 30000)
  }

  async function connect() {
    try {
      const session = await fetch('/students/realtime-session', {
        signal: controller.signal,
        redirect: 'error',
        cache: 'no-store',
      })

      if (!session.ok) throw new Error('Session unavailable')

      if (controller.signal.aborted) return

      const url = new URL('/live/connect', location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const cursor = sessionStorage.getItem(key)
      if (cursor !== null) url.searchParams.set('after', cursor)

      socket = new WebSocket(url)
      socket.onclose = reconnect
      socket.onmessage = ({ data }) => {
        if (controller.signal.aborted) return

        const event = JSON.parse(data)
        delay = 1000
        if (event.cursor !== undefined) {
          sessionStorage.setItem(key, event.cursor)
        } else if (event.id > Number(sessionStorage.getItem(key))) {
          onEvent(event)
          sessionStorage.setItem(key, event.id)
        }
      }
    } catch {
      reconnect()
    }
  }

  connect()

  return () => {
    controller.abort()
    clearTimeout(retry)
    socket?.close()
  }
}
