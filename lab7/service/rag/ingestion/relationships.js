const listing = /(?:прода[юм]|продаётся|продается|отдам|продаю)/iu
const update = /(?:цен[ау]|теперь|скидк|за\s+\d|подешев|продан|забрали)/iu
const common = new Set([
  'продам',
  'продаю',
  'отдам',
  'цена',
  'теперь',
  'рублей',
  'рубля',
  'скидка',
  'состоянии',
  'новая',
  'новый',
  'продано',
  'продан',
  'стоит',
  'тысяч',
  'торг',
  'хочу',
  'можно',
  'продается',
])

function terms(text) {
  return new Set(
    (text.toLowerCase().match(/[а-яёa-z0-9]+/gu) || [])
      .filter(
        (word) =>
          !common.has(word) &&
          (word.length >= 4 || /^\d+[a-zа-я]+$/u.test(word)),
      )
      .map((word) =>
        word.replace(/(?:ого|ому|ыми|ами|ая|ый|ой|ом|ую|ые|ов|ам|а|у|е)$/u, ''),
      ),
  )
}

function inferParent(message, listings) {
  if (
    !message.authorId ||
    !update.test(message.text) ||
    listing.test(message.text)
  )
    return null

  const words = terms(message.text)
  const candidates = listings.filter(
    (candidate) =>
      candidate.words.filter((word) => words.has(word)).length >= 2,
  )

  if (candidates.length === 1) return candidates[0].id

  return null
}

export function groupMessages(messages) {
  const groups = new Map()
  const authors = new Map()
  const rootById = new Map()
  const ordered = [...messages.values()].sort((a, b) => a.id - b.id)
  for (const message of ordered) {
    const listings = authors.get(message.authorId) || []
    const inferred =
      message.replyTo || message.references.length
        ? null
        : inferParent(message, listings)

    const parent = message.replyTo || inferred
    const root = rootById.get(parent) ?? message.id
    rootById.set(message.id, root)
    const related = message.references.filter(
      (id) => id !== message.id && messages.has(id),
    )

    if (!groups.has(root)) groups.set(root, [])

    groups.get(root).push({ message, parent, related, inferred })
    if (!parent && listing.test(message.text) && message.authorId) {
      listings.push({ id: message.id, words: [...terms(message.text)] })
      authors.set(message.authorId, listings)
    }
  }

  return groups
}
