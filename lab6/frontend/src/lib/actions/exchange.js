'use server'

import { updateTag } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import { actAuthorized } from '../session.js'
import { serviceFetch } from '../backend.js'
import { STUDENTS_TAG } from '../students.js'

export async function applyImport(id) {
  try {
    return await actAuthorized((token) =>
      serviceFetch('/live/apply', {
        method: 'POST',
        token,
        body: { id },
        timeout: 15 * 60 * 1000,
      }),
    )
  } catch (error) {
    unstable_rethrow(error)

    return { error: error.message }
  } finally {
    updateTag(STUDENTS_TAG)
  }
}
