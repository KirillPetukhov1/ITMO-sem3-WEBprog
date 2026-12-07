'use client'

import { useState, useEffect } from 'react'
import {
  previewCsv,
  downloadStudents,
  getProgress,
} from '../../../lib/client/previewCsv.js'
import { applyImport } from '../../../lib/actions/exchange.js'

const labels = {
  unprocessed: 'Не обработано',
  create: 'Создать',
  update: 'Изменить',
  skip: 'Без изменений',
  duplicate: 'Повтор ИСУ',
  invalid: 'Ошибка',
  conflict: 'Конфликт',
  rejected: 'Отклонено',
  applied: 'Сохранено',
  uncertain: 'Требует сверки',
}

export default function StudentExchange({ account }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [jobId, setJobId] = useState(null)
  const [progress, setProgress] = useState(null)
  const storageKey = 'students-import-' + account
  const isWorking = isBusy || Boolean(jobId)

  useEffect(() => {
    setJobId(sessionStorage.getItem(storageKey))
  }, [storageKey])

  useEffect(() => {
    if (!jobId) return

    const controller = new AbortController()
    let timer

    async function poll() {
      try {
        const data = await getProgress(jobId, controller.signal)
        if (controller.signal.aborted) return

        setError('')
        setProgress(data)
        if (data.state === 'running') {
          timer = setTimeout(poll, 1200)

          return
        }

        if (data.rows) setResult({ rows: data.rows })

        setError(data.error || '')
      } catch (reason) {
        if (controller.signal.aborted) return

        setError(reason.message)
        if (![401, 403, 404].includes(reason.status)) {
          timer = setTimeout(poll, 4000)

          return
        }
      }
      sessionStorage.removeItem(storageKey)
      setJobId(null)
    }

    void poll()

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [jobId, storageKey])

  async function start() {
    const id = result.id
    sessionStorage.setItem(storageKey, id)
    await run(async () => {
      const data = await applyImport(id)
      if (data?.error) {
        sessionStorage.removeItem(storageKey)
        throw new Error(data.error)
      }
      setJobId(id)
      setProgress({ processed: 0, total: result.rows.length, state: 'running' })
    })
  }

  async function run(task) {
    setIsBusy(true)
    setError('')
    try {
      const data = await task()
      if (data?.error) throw new Error(data.error)

      if (data) setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setIsBusy(false)
    }
  }

  function preview(event) {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get('csv')
    setResult(null)
    setProgress(null)
    run(() => previewCsv(file))
  }

  return (
    <>
      <h1>Обмен CSV</h1>
      <p>
        <button
          className="btn btn-outline-secondary"
          disabled={isWorking}
          onClick={() => run(downloadStudents)}
        >
          Скачать список студентов
        </button>
      </p>
      <p>
        Большой список скачивается как ZIP. Распакуйте его и загружайте
        CSV-файлы по очереди.
      </p>
      <form onSubmit={preview} className="mb-3">
        <label htmlFor="csv">Файл CSV в формате экспорта</label>
        <input
          id="csv"
          name="csv"
          type="file"
          accept=".csv,text/csv"
          required
          disabled={isWorking}
          className="form-control my-2"
          onChange={() => setResult(null)}
        />
        <button className="btn btn-secondary" disabled={isWorking}>
          Предпросмотр
        </button>
      </form>
      {progress && (
        <p role="status">
          Обработано {progress.processed} из {progress.total}
        </p>
      )}
      {isBusy && <p role="status">Идёт обработка…</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {result && (
        <>
          <h2>{result.id ? 'Предпросмотр' : 'Результат импорта'}</h2>
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Запись CSV</th>
                  <th>ИСУ</th>
                  <th>Состояние</th>
                  <th>Подробности</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.number}>
                    <td>{row.number}</td>
                    <td>{row.isu}</td>
                    <td>{labels[row.status]}</td>
                    <td>
                      {row.error ||
                        Object.entries(row.changes || {})
                          .map(([key, value]) => key + ' = ' + value)
                          .join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.id && (
            <button
              className="btn btn-primary"
              disabled={isWorking}
              onClick={start}
            >
              Применить импорт
            </button>
          )}
        </>
      )}
    </>
  )
}
