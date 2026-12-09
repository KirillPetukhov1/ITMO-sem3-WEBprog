'use client'

import { useState } from 'react'
import { ask } from '../../lib/client/rag.js'

export default function QuestionForm() {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy || !question.trim()) return

    setBusy(true)
    setResult(null)
    setError('')
    try {
      setResult(await ask(question.trim()))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form onSubmit={submit}>
        <label className="form-label" htmlFor="question">
          Вопрос об объявлениях
        </label>
        <textarea
          className="form-control mb-2"
          id="question"
          value={question}
          maxLength={2000}
          required
          disabled={busy}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button className="btn btn-primary" disabled={busy || !question.trim()}>
          {busy ? 'Идёт поиск…' : 'Задать вопрос'}
        </button>
      </form>
      {error && (
        <p className="mt-3 text-danger" role="alert">
          {error}
        </p>
      )}
      {result && (
        <section className="mt-4" aria-live="polite">
          <h2 className="h4">Ответ</h2>
          {result.facts.map((fact, index) => (
            <p key={index}>
              {fact.text}{' '}
              {fact.ids.map((id) => (
                <a className="me-1" key={id} href={'#source-' + id}>
                  №{id}
                </a>
              ))}
            </p>
          ))}
          {result.missing && <p>{result.missing}</p>}
          {result.sources.length > 0 && (
            <h3 className="h5">Сообщения-источники</h3>
          )}
          {result.sources.map((source) => (
            <article
              id={'source-' + source.id}
              key={source.id}
              className="card card-body mb-2"
            >
              <strong>
                {source.author} · {source.date.replace('T', ' ')} · №{source.id}
              </strong>
              <blockquote
                className="mb-0 mt-2 text-break"
                style={{ whiteSpace: 'pre-wrap' }}
              >
                {source.quote}
              </blockquote>
            </article>
          ))}
        </section>
      )}
    </>
  )
}
