'use client'

import { useTransition } from 'react'
import { Button, Spinner } from 'react-bootstrap'

import { logoutAction } from '../../lib/actions/auth.js'

export default function LogoutButton() {
  const [isPending, startTransition] = useTransition()

  return (
    <Button
      variant="outline-danger"
      className="ms-auto"
      disabled={isPending}
      onClick={() => startTransition(() => logoutAction())}
    >
      {isPending && <Spinner animation="border" size="sm" className="me-2" />}
      {isPending ? 'Выходим...' : 'Выйти'}
    </Button>
  )
}
