import { readFile } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import { readMessages } from '../ingestion/messages.js'
import { buildChunks } from '../ingestion/chunks.js'
import {
  enqueue,
  job,
  nextJob,
  progress,
  recover,
  saveMessages,
} from '../storage/db.js'
import {
  createCollection,
  embed,
  embeddingModel,
  savePoints,
} from '../storage/services.js'

const events = new EventEmitter()
let busy = false

async function index(task) {
  let processed = 0
  let total = 0
  let stage = 'Чтение экспорта'

  function publish(status, error = null) {
    events.emit(
      String(task.id),
      progress(task.id, status, stage, processed, total, error),
    )
  }

  try {
    publish('running')
    const data = await readFile(
      process.env.TELEGRAM_EXPORT || '/imports/result.json',
      'utf8',
    )

    stage = 'Подготовка сообщений и связей'
    publish('running')
    const messages = readMessages(JSON.parse(data))
    const chunks = buildChunks(messages)
    total = chunks.length
    if (!total) throw new Error('В выгрузке нет текстовых фрагментов')

    saveMessages(task.id, messages)
    stage = 'Построение и сохранение эмбеддингов'
    publish('running')
    while (processed < total) {
      const batch = chunks.slice(processed, processed + 12)
      const vectors = await embed(
        batch.map((chunk) => chunk.text),
        task.embedding,
      )

      if (!processed) await createCollection(task.id, vectors[0].length)

      await savePoints(
        task.id,
        batch.map((payload, offset) => ({
          id: processed + offset,
          vector: vectors[offset],
          payload,
        })),
      )

      processed += batch.length
      publish('running')
    }
    stage = 'Индекс готов'
    publish('done')
  } catch (error) {
    publish('failed', error.message)
  }
}

async function drain() {
  if (busy) return

  busy = true
  try {
    let task
    while ((task = nextJob())) await index(task)
  } finally {
    busy = false
  }
}

export function startWorker() {
  recover()
  setImmediate(drain)
}

export function schedule() {
  const task = enqueue(embeddingModel)
  setImmediate(drain)

  return task
}

export function watchJob(id, send) {
  const key = String(id)
  events.on(key, send)
  send(job(id))

  return () => events.off(key, send)
}
