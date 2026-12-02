import { open } from './client.js'

class StudentEvents extends HTMLElement {
  connectedCallback() {
    this.start()
  }
  disconnectedCallback() {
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
      if (this.isConnected) this.retry = setTimeout(() => this.start(), 3000)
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

          if (event.cursor !== undefined)
            return sessionStorage.setItem(key, event.cursor)

          if (event.id <= Number(sessionStorage.getItem(key))) return

          sessionStorage.setItem(key, event.id)
          const actions = {
            POST: 'создал запись',
            PATCH: 'изменил запись',
            DELETE: 'удалил запись',
          }

          this.className = 'alert alert-info d-block'
          this.textContent =
            event.actor + ' ' + actions[event.method] + ' студента ' + event.isu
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
