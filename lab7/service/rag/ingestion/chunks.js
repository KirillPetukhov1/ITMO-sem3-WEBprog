import { groupMessages } from './relationships.js'

function contextLines(path, messages) {
  const lines = []
  for (const item of path) {
    const { message } = item
    const relation = item.inferred
      ? 'Возможное уточнение #' + item.parent
      : message.replyTo
        ? 'Ответ на #' + message.replyTo
        : ''

    if (message.text)
      lines.push({
        id: message.id,
        value:
          relation +
          ' #' +
          message.id +
          ' ' +
          message.author +
          ': ' +
          message.text,
      })

    for (const id of item.related) {
      const target = messages.get(id)
      if (target.text)
        lines.push({
          id,
          value: 'Ссылка из #' + message.id + ' на #' + id + ': ' + target.text,
        })
    }
  }

  return lines
}

function splitContext(root, lines) {
  if (!lines.length) return []

  const chunks = []
  const anchor = lines[0]
  let parts = []
  let size = 0

  function flush() {
    if (!parts.length) return

    chunks.push({
      root,
      ids: [...new Set(parts.map((part) => part.id))],
      text: parts.map((part) => part.value).join('\n'),
    })

    parts = []
    size = 0
  }

  for (const line of lines) {
    for (let start = 0; start < line.value.length; start += 1400) {
      const value = line.value.slice(start, start + 1400)
      if (size + value.length > 2400) {
        flush()
        parts.push({ id: anchor.id, value: anchor.value.slice(0, 340) })
        size = parts[0].value.length
      }
      parts.push({ id: line.id, value })
      size += value.length + 1
    }
  }
  flush()

  return chunks
}

export function buildChunks(messages) {
  const chunks = []
  for (const [root, entries] of groupMessages(messages)) {
    const byId = new Map(entries.map((entry) => [entry.message.id, entry]))
    const parents = new Set(entries.map((entry) => entry.parent))
    for (const leaf of entries) {
      if (parents.has(leaf.message.id)) continue

      const path = []
      let entry = leaf
      while (entry) {
        path.push(entry)
        entry = byId.get(entry.parent)
      }

      const lines = contextLines(path.reverse(), messages)
      chunks.push(...splitContext(root, lines))
    }
  }

  return chunks
}
