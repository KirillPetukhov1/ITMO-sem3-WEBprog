'use client'

import { useState } from 'react'
import { previewCsv } from '../lib/client/previewCsv.js'
import { applyImport } from '../lib/actions/exchange.js'

const labels = {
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

export default function StudentExchange() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(task) {
    setBusy(true)
    setError('')
    try {
      const data = await task()
      if (data.error) throw new Error(data.error)

      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function preview(event) {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get('csv')
    setResult(null)
    run(() => previewCsv(file))
  }

  return (
    <>
      <h1>Обмен CSV</h1>
      <p>
        <a href="/live/export" download>
          Скачать список студентов
        </a>
      </p>
      <form onSubmit={preview} className="mb-3">
        <label htmlFor="csv">Файл CSV в формате экспорта</label>
        <input
          id="csv"
          name="csv"
          type="file"
          accept=".csv,text/csv"
          required
          disabled={busy}
          className="form-control my-2"
          onChange={() => setResult(null)}
        />
        <button className="btn btn-secondary" disabled={busy}>
          Предпросмотр
        </button>
      </form>
      {busy && <p role="status">Идёт обработка…</p>}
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
              disabled={busy}
              onClick={() => run(() => applyImport(result.id))}
            >
              Применить импорт
            </button>
          )}
        </>
      )}
    </>
  )
}
