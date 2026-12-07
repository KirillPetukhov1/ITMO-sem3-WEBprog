'use client'

import { useState, useTransition } from 'react'
import { Alert, Button, Modal, Spinner } from 'react-bootstrap'
import { deleteStudentAction } from '../../../lib/actions/students.js'

export default function DeleteStudentButton({ isuId, fullName }) {
  const [isShown, setIsShown] = useState(false)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  function close() {
    if (!isPending) {
      setIsShown(false)
      setError('')
    }
  }

  function handleDelete() {
    if (isPending) {
      return
    }
    setError('')
    startTransition(async () => {
      const result = await deleteStudentAction(isuId)
      if (result?.error) {
        setError(result.error)
      }
    })
  }

  return (
    <>
      <Button
        variant="danger"
        className="ms-auto"
        onClick={() => setIsShown(true)}
      >
        Удалить
      </Button>

      <Modal show={isShown} onHide={close} centered>
        <Modal.Header closeButton>
          <Modal.Title>Удалить студента?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Студент <strong>{fullName}</strong> будет удалён навсегда. За что так
          с ним?
          {error && (
            <Alert variant="danger" className="mt-3 mb-0">
              {error}
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={close} disabled={isPending}>
            Отмена
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={isPending}>
            {isPending && (
              <Spinner animation="border" size="sm" className="me-2" />
            )}
            {isPending ? 'Удаляем...' : 'Удалить'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  )
}
