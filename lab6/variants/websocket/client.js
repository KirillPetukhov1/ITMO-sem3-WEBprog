export function open(query, receive, lost, signal) {
  const url = new URL('/live/connect' + query, location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(url)
  signal.addEventListener('abort', () => ws.close(), { once: true })
  ws.onmessage = (e) => receive(JSON.parse(e.data))
  ws.onclose = lost
}
