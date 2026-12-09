async function refreshSession(signal) {
  const response = await fetch('/students/realtime-session', {
    cache: 'no-store',
    redirect: 'error',
    signal,
  })

  if (!response.ok) throw new Error('Войдите в систему ещё раз')
}

async function request(path, method, body, signal) {
  await refreshSession(signal)
  const response = await fetch('/live/rag/' + path, {
    method,
    signal,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const data = await response.json()
  if (!response.ok) throw new Error(data?.error?.message || 'Ошибка запроса')

  return data
}

export const ask = (question) => request('questions', 'POST', { question })

export const startIndex = () => request('index-jobs', 'POST')

export const latestJob = (signal) =>
  request('index-jobs/latest', 'GET', undefined, signal)

export const isActive = (task) => ['queued', 'running'].includes(task?.status)

export function watchIndex(id, receive, onError) {
  const controller = new AbortController()
  let socket
  let timer
  let delay = 1000

  function retry() {
    if (controller.signal.aborted) return

    onError('Связь прервана. Восстанавливаем соединение…')
    timer = setTimeout(connect, delay)
    delay = Math.min(delay * 2, 15000)
  }

  async function connect() {
    try {
      const current = await request(
        'index-jobs/' + id,
        'GET',
        undefined,
        controller.signal,
      )

      if (controller.signal.aborted) return

      receive(current)
      if (!isActive(current)) return

      const url = new URL('/live/connect', location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('job', id)
      socket = new WebSocket(url)
      socket.onclose = retry
      socket.onmessage = (event) => {
        if (controller.signal.aborted) return

        delay = 1000
        receive(JSON.parse(event.data))
      }
    } catch {
      retry()
    }
  }

  connect()

  return () => {
    controller.abort()
    clearTimeout(timer)
    socket?.close()
  }
}
