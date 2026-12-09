import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fork } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const require = createRequire(
  new URL('../service/package.json', import.meta.url),
)

const WebSocket = require('ws')

test(
  'RAG HTTP и WebSocket: доступ, прогресс и повторное подключение',
  { timeout: 20000 },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'rag-http-'))
    t.after(() => rm(temp, { recursive: true, force: true }))
    const claims = Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url')

    const token = 'admin.' + claims + '.fixture'
    const headers = { authorization: 'Bearer ' + token }
    const external = createServer(async (req, res) => {
      let output
      if (req.url === '/api/auth/session/me') {
        output = {
          username: 'tester',
          role:
            req.headers.authorization === headers.authorization
              ? 'ADMIN'
              : 'USER',
        }
      } else if (req.url === '/api/embed') {
        let raw = ''
        for await (const part of req) raw += part
        await delay(10)
        output = { embeddings: JSON.parse(raw).input.map(() => [1, 0]) }
      } else {
        output = { result: true }
      }
      res.end(JSON.stringify(output))
    })

    external.listen(0, '127.0.0.1')
    await once(external, 'listening')
    t.after(() => {
      external.closeAllConnections()
      external.close()
    })

    const base = 'http://127.0.0.1:' + external.address().port
    const reservation = createServer()
    reservation.listen(0, '127.0.0.1')
    await once(reservation, 'listening')
    const port = reservation.address().port
    await new Promise((resolve) => reservation.close(resolve))
    const origin = 'http://127.0.0.1:' + port
    const child = fork(new URL('../service/server.js', import.meta.url), [], {
      silent: true,
      env: {
        ...process.env,
        PUBLIC_ORIGIN: origin,
        PORT: String(port),
        API_URL: base,
        OLLAMA_URL: base,
        QDRANT_URL: base,
        DATA_DIR: temp,
        TELEGRAM_EXPORT: new URL('../data/result.json', import.meta.url)
          .pathname,
      },
    })

    t.after(async () => {
      if (child.exitCode === null && !child.signalCode) {
        const stopped = once(child, 'exit')
        child.kill()
        await stopped
      }
    })

    const jobs = origin + '/live/rag/index-jobs'
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        await fetch(jobs + '/latest')
        break
      } catch {
        await delay(30)
      }
    }
    assert.equal((await fetch(jobs + '/latest')).status, 401)
    const user = { authorization: 'Bearer user.' + claims + '.fixture' }
    assert.equal(
      (await fetch(jobs, { method: 'POST', headers: user })).status,
      403,
    )

    assert.equal(
      (
        await fetch(origin + '/live/rag/questions', {
          method: 'POST',
          headers: user,
          body: '{"question":"Цена?"}',
        })
      ).status,
      409,
    )

    const response = await fetch(jobs, { method: 'POST', headers })
    assert.equal(response.status, 202)
    const task = await response.json()

    function connect(suffix) {
      return new WebSocket(
        origin.replace('http:', 'ws:') + '/live/connect' + suffix,
        { origin, headers },
      )
    }

    async function snapshot(suffix, terminal = false) {
      const socket = connect(suffix)

      return new Promise((resolve, reject) => {
        socket.on('error', reject)
        socket.on('message', (raw) => {
          const value = JSON.parse(raw)
          if (!terminal || ['done', 'failed'].includes(value.status)) {
            socket.close()
            resolve(value)
          }
        })
      })
    }

    const route = '?job=' + task.id
    assert.equal((await snapshot(route)).id, task.id)
    assert.equal((await snapshot(route, true)).status, 'done')
    const restored = await snapshot(route)
    assert.equal(restored.processed, restored.total)
    assert.deepEqual(
      restored,
      await (await fetch(jobs + '/' + task.id, { headers })).json(),
    )

    assert.deepEqual(await snapshot(''), { cursor: 0 })
  },
)
