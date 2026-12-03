import { open } from './client.js'

class StudentEvents extends HTMLElement {
  delay = 1000
  cards = []

  clearCards() {
    for (const card of this.cards) clearTimeout(card.timer)
    this.cards = []
    this.replaceChildren()
  }

  showNotice(text) {
    let count = 1
    if (this.cards.length === 3 || this.cards[0]?.count > 1) {
      count += this.cards.reduce((sum, card) => sum + card.count, 0)
      this.clearCards()
    }

    const node = document.createElement('div')
    node.className = 'alert alert-info'
    node.textContent =
      count === 1 ? text : 'Изменений в списке студентов: ' + count
    const card = { node, count }
    card.timer = setTimeout(() => {
      node.remove()
      this.cards = this.cards.filter((item) => item !== card)
    }, 5000)
    this.cards.push(card)
    this.append(node)
  }

  connectedCallback() {
    if (open) this.start()
  }
  disconnectedCallback() {
    this.clearCards()
    clearTimeout(this.retry)
    this.controller?.abort()
  }
  async start() {
    const controller = new AbortController()
    this.controller = controller
    const key = 'students-event-' + this.getAttribute('account')
    const last = sessionStorage.getItem(key)
    const lost = () => {
      if (controller.signal.aborted) return
      controller.abort()
      if (this.isConnected) {
        const wait = this.delay * (0.5 + Math.random() / 2)
        this.delay = Math.min(30000, this.delay * 2)
        this.retry = setTimeout(() => this.start(), wait)
      }
    }
    const deadline = setTimeout(lost, 25000)
    controller.signal.addEventListener('abort', () => clearTimeout(deadline))
    try {
      const session = await fetch('/students/realtime-session', {
        signal: controller.signal,
        redirect: 'error',
      })
      if (!session.ok) throw new Error()
      await open(
        last === null ? '' : '?after=' + encodeURIComponent(last),
        (event) => {
          clearTimeout(deadline)
          if (controller.signal.aborted) return
          this.delay = 1000
          if (event.cursor !== undefined)
            return sessionStorage.setItem(key, event.cursor)
          if (event.id <= Number(sessionStorage.getItem(key))) return
          sessionStorage.setItem(key, event.id)
          const actions = {
            POST: 'создал запись',
            PATCH: 'изменил запись',
            DELETE: 'удалил запись',
          }
          this.showNotice(
            event.actor +
              ' ' +
              actions[event.method] +
              ' студента ' +
              event.isu,
          )
        },
        lost,
        controller.signal,
      )
    } catch {
      lost()
    }
  }
}
if (!customElements.get('student-events'))
  customElements.define('student-events', StudentEvents)
