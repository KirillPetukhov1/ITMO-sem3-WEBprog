import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

test('Очередь, сохранение, ответ с цитатами и сбой при переиндексации', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'rag-test-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const points = []
  let modelUnavailable = false
  let invalidCitation = false
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const part of req) raw += part
    const input = JSON.parse(raw)
    let output
    if (req.url === '/api/embed') {
      if (modelUnavailable) res.statusCode = 503

      output = { embeddings: input.input.map(() => [1, 0]) }
    } else if (req.url === '/api/chat') {
      const context = JSON.parse(input.messages[1].content)
      assert.ok(context.metadata.some((entry) => entry.id === 40667))
      output = {
        message: {
          content: JSON.stringify({
            facts: [
              {
                text: 'Состояние: новый.',
                ids: invalidCitation ? [0] : [40659, 40665, 40667],
              },
            ],
            missing: 'Единица цены не указана.',
          }),
        },
      }
    } else if (req.url.endsWith('/points/query')) {
      output = {
        result: {
          points: points.filter((point) => point.payload.root === 40659),
        },
      }
    } else {
      if (input.points) points.push(...input.points)

      output = { result: true }
    }
    res.end(JSON.stringify(output))
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })

  const base = 'http://127.0.0.1:' + server.address().port
  Object.assign(process.env, {
    OLLAMA_URL: base,
    QDRANT_URL: base,
    DATA_DIR: temp,
    TELEGRAM_EXPORT: fileURLToPath(
      new URL('../data/result.json', import.meta.url),
    ),
  })

  const { schedule, startWorker, watchJob } =
    await import('../service/rag/indexing/worker.js')

  const { answer } = await import('../service/rag/search/answer.js')
  const { activeIndex, job, recover, enqueue, progress } =
    await import('../service/rag/storage/db.js')

  async function wait(id) {
    for (let attempt = 0; attempt < 300; attempt++) {
      const task = job(id)
      if (['done', 'failed'].includes(task.status)) return task

      await delay(10)
    }
    assert.fail('Истёк срок ожидания задачи')
  }

  startWorker()
  await assert.rejects(answer('Цена?'), { status: 409 })
  const first = schedule()
  assert.equal(schedule().id, first.id)
  const snapshots = []
  const unsubscribe = watchJob(first.id, (snapshot) => snapshots.push(snapshot))
  const ready = await wait(first.id)
  unsubscribe()
  assert.equal(ready.status, 'done', ready.error)
  assert.equal(ready.processed, points.length)
  assert.equal(snapshots.at(-1).status, 'done')
  assert.ok(
    snapshots.some(
      (snapshot) =>
        snapshot.processed > 0 && snapshot.processed < snapshot.total,
    ),
  )

  const result = await answer('Состояние холодильника?')
  assert.deepEqual(
    result.sources.map((source) => source.id),
    [40659, 40665, 40667],
  )

  assert.equal(result.sources.at(-1).quote, 'Новый, 17')
  invalidCitation = true
  await assert.rejects(answer('Цена?'), { status: 502 })
  modelUnavailable = true
  const second = await wait(schedule().id)
  assert.equal(second.status, 'failed')
  assert.equal(activeIndex().id, first.id)
  const interrupted = enqueue('bge-m3')
  progress(interrupted.id, 'running', 'Эмбеддинги', 4, 10)
  recover()
  assert.equal(job(interrupted.id).status, 'failed')
})
