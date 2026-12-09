'use client'

import { useEffect, useState } from 'react'
import { watchStudentEvents } from '../../../lib/client/studentEvents.js'

const actions = {
  POST: 'создал запись',
  PATCH: 'изменил запись',
  DELETE: 'удалил запись',
}

const expiresTime = 5000

export default function StudentNotifications({ account }) {
  const [cards, setCards] = useState([])
  useEffect(
    () =>
      watchStudentEvents(account, (event) => {
        const now = Date.now()
        const expires = now + expiresTime
        setCards((previous) => {
          const visible = previous.filter((card) => card.expires > now)
          const count = visible.reduce((sum, card) => sum + card.count, 1)
          if (count >= 4)
            return [
              {
                id: event.id,
                count,
                expires,
                text: 'Изменений в списке студентов: ' + count,
              },
            ]

          return [
            ...visible,
            {
              id: event.id,
              count: 1,
              expires,
              text:
                event.actor +
                ' ' +
                actions[event.method] +
                ' студента ' +
                event.isu,
            },
          ]
        })
      }),
    [account],
  )

  useEffect(() => {
    if (!cards.length) return

    const timer = setTimeout(
      () => {
        const now = Date.now()
        setCards((previous) => previous.filter((card) => card.expires > now))
      },
      Math.max(0, cards[0].expires - Date.now()),
    )

    return () => clearTimeout(timer)
  }, [cards])

  return (
    <div aria-live="polite">
      {cards.map((card) => (
        <div key={card.id} className="alert alert-info">
          {card.text}
        </div>
      ))}
    </div>
  )
}
