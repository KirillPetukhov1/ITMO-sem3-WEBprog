import { begin, finish, after, latest } from './store.js'
import { fail, java } from './http.js'

const pending = new Map()
const listeners = new Set()
let revision = 0
let activeWrites = 0

export function exportRevision() {
  if (activeWrites > 0)
    throw fail(409, 'Выполняется изменение списка. Повторите экспорт.')

  return revision
}

export function subscribe(listener) {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

export async function locked(id, work) {
  const key = String(id)
  const result = (pending.get(key) || Promise.resolve()).then(work)
  const done = result.catch(() => {})
  pending.set(key, done)
  try {
    return await result
  } finally {
    if (pending.get(key) === done) pending.delete(key)
  }
}

export function loadStudent(id, token) {
  return java('/api/students/' + id, token).catch((error) => {
    if (error.status === 404) return null

    throw error
  })
}

export async function mutate(auth, method, isu, body, source) {
  if (!/^[1-9]\d{5}$/.test(String(isu))) throw fail(400, 'Некорректный ИСУ')

  const id = begin(auth.user.username, method, Number(isu), source)
  const path = method === 'POST' ? '/api/students' : '/api/students/' + isu
  let result
  try {
    activeWrites += 1
    revision += 1
    result = await java(path, auth.token, method, body)
  } catch (error) {
    finish(
      id,
      error.status >= 400 && error.status < 500 ? 'rejected' : 'uncertain',
    )

    throw error
  } finally {
    activeWrites -= 1
  }

  const cursor = latest()
  finish(id, 'success')
  const [event] = after(cursor)
  for (const send of listeners) {
    try {
      send(event)
    } catch {
      listeners.delete(send)
    }
  }

  return result
}
