async function request(path, options = {}) {
  const session = await fetch('/students/realtime-session', {
    redirect: 'error',
    signal: options.signal,
    cache: 'no-store',
  })

  if (!session.ok) throw new Error('Требуется вход')

  const response = await fetch(path, { ...options, cache: 'no-store' })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    let message = data?.error?.message
    if (!message && response.status === 429)
      message = 'Слишком много запросов. Повторите позже'

    throw Object.assign(
      new Error(message || 'Ошибка HTTP ' + response.status),
      { status: response.status },
    )
  }

  return response
}

export async function previewCsv(file) {
  if (file.size > 1024 * 1024)
    throw new Error('Максимальный размер CSV - 1 МиБ')

  const response = await request('/live/preview', {
    method: 'POST',
    body: file,
  })

  return response.json()
}

export async function getProgress(id, signal) {
  const response = await request(
    '/live/progress?id=' + encodeURIComponent(id),
    { signal },
  )

  return response.json()
}

export async function downloadStudents() {
  const response = await request('/live/export')
  const archive = response.headers
    .get('content-type')
    ?.includes('application/zip')

  const link = document.createElement('a')
  link.download = archive ? 'students.zip' : 'students.csv'
  link.href = URL.createObjectURL(await response.blob())
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
