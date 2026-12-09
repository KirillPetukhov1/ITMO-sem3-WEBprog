import { fail } from './http.js'

export function quota(totalLimit, userLimit, message) {
  let total = 0
  const users = new Map()

  return (user) => {
    const current = users.get(user) || 0
    if (total >= totalLimit || current >= userLimit) throw fail(429, message)

    users.set(user, current + 1)
    total++
    let isReleased = false

    return () => {
      if (isReleased) return

      isReleased = true
      total--
      const remaining = users.get(user) - 1
      if (remaining) users.set(user, remaining)
      else users.delete(user)
    }
  }
}

export const reserveConnection = quota(24, 4, 'Достигнут лимит подключений')
