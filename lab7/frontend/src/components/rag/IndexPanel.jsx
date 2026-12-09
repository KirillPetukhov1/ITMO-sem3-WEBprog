'use client'

import { useEffect, useState } from 'react'
import {
  isActive,
  latestJob,
  startIndex,
  watchIndex,
} from '../../lib/client/rag.js'

export default function IndexPanel() {
  const [task, setTask] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    latestJob(controller.signal)
      .then(setTask)
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false)
      })

    return () => controller.abort()
  }, [])

  const activeId = isActive(task) ? task.id : null
  useEffect(() => {
    if (activeId === null) return

    return watchIndex(
      activeId,
      (snapshot) => {
        setTask(snapshot)
        setError('')
      },
      setError,
    )
  }, [activeId])

  async function start() {
    setBusy(true)
    setError('')
    try {
      setTask(await startIndex())
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card card-body mb-4">
      <h2 className="h5">Индекс переписки</h2>
      <button
        className="btn btn-outline-primary align-self-start"
        onClick={start}
        disabled={busy || isActive(task)}
      >
        Запустить индексацию
      </button>
      {task && (
        <div className="mt-2" role="status">
          Задача №{task.id}. {task.stage}. Обработано фрагментов:{' '}
          {task.processed}
          {task.total > 0 && <> из {task.total}</>}
          {task.error && <p className="text-danger">Ошибка: {task.error}</p>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
