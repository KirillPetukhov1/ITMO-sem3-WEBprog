function flattenText(text) {
  if (typeof text === 'string') return text

  if (!Array.isArray(text)) return ''

  return text
    .map((part) => (typeof part === 'string' ? part : part.text || ''))
    .join('')
}

export function readMessages(chat) {
  if (!Array.isArray(chat.messages) || !chat.id) {
    throw new Error('Ожидался JSON-экспорт одного Telegram-чата')
  }

  const messages = new Map()
  for (const entry of chat.messages) {
    if (entry.type !== 'message') continue

    if (!Number.isSafeInteger(entry.id) || messages.has(entry.id)) {
      throw new Error('Некорректный или повторяющийся ID сообщения')
    }

    const original = flattenText(entry.text)
    const links = [
      ...(entry.text_entities || []).map((entity) => entity.href || ''),
      original,
    ]

    const references = new Set()
    for (const value of links) {
      for (const match of value.matchAll(
        /https?:\/\/t\.me\/c\/(\d+)\/(\d+)\b/g,
      )) {
        if (match[1] === String(chat.id)) references.add(Number(match[2]))
      }
    }
    messages.set(entry.id, {
      id: entry.id,
      author: entry.from || 'Автор неизвестен',
      authorId: entry.from_id,
      date: entry.date,
      timestamp: Number(entry.date_unixtime),
      original,
      text: original.replace(/\s+/gu, ' ').trim(),
      replyTo: entry.reply_to_message_id || null,
      references: [...references],
    })
  }

  return messages
}
