export async function previewCsv(file) {
  if (file.size > 1024 * 1024) throw new Error('Максимальный размер CSV — 1 МиБ')

  const session = await fetch('/students/realtime-session', {
    redirect: 'error',
  })

  if (!session.ok) throw new Error('Требуется вход')

  const response = await fetch('/live/preview', { method: 'POST', body: file })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error?.message || 'Ошибка загрузки')

  return data
}
