import { admin, authenticate, fail, json, readBody } from '../http/http.js'
import { schedule } from './indexing/worker.js'
import { job, latestJob } from './storage/db.js'
import { answer } from './search/answer.js'

export async function handleRag(req, res, path) {
  if (path === '/live/rag/questions' && req.method === 'POST') {
    await authenticate(req)
    const body = JSON.parse(await readBody(req, 16384))
    const question = body?.question
    if (
      typeof question !== 'string' ||
      !question.trim() ||
      question.length > 2000
    ) {
      throw fail(400, 'Введите вопрос длиной до 2000 символов')
    }

    return json(res, await answer(question.trim()))
  }

  await admin(req)
  if (path === '/live/rag/index-jobs' && req.method === 'POST') {
    return json(res, schedule(), 202)
  }

  if (path === '/live/rag/index-jobs/latest' && req.method === 'GET') {
    return json(res, latestJob())
  }

  const match = /^\/live\/rag\/index-jobs\/(\d+)$/.exec(path)
  if (match && req.method === 'GET') {
    const task = job(Number(match[1]))
    if (!task) throw fail(404, 'Задача не найдена')

    return json(res, task)
  }
  throw fail(404, 'Маршрут не найден')
}
