'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

export default function ErrorPage({ error, reset }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function retry() {
    startTransition(() => {
      router.refresh()
      reset()
    })
  }

  return (
    <main>
      <div className="alert alert-danger">
        <h1 className="h4">Что-то пошло не так</h1>
        <p className="mb-0">
          Не удалось загрузить данные. Возможно, сервер недоступен - попробуйте
          ещё раз.
        </p>
        {error?.digest && (
          <p className="small text-body-secondary mb-0">код: {error.digest}</p>
        )}
      </div>
      <div className="d-flex gap-2">
        <button
          type="button"
          className="btn btn-outline-danger"
          onClick={retry}
          disabled={isPending}
        >
          {isPending ? 'Повторяем...' : 'Повторить'}
        </button>
        <Link href="/students" className="btn btn-outline-secondary">
          К списку
        </Link>
      </div>
    </main>
  )
}
