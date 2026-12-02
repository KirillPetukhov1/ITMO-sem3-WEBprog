'use server'

import { unstable_rethrow } from 'next/navigation'
import { actAuthorized } from '../session.js'
import { serviceFetch } from '../backend.js'

export async function applyImport(id) {
  try {
    return await actAuthorized((token) =>
      serviceFetch('/live/apply', {
        method: 'POST',
        token,
        body: { id },
      }),
    )
  } catch (error) {
    unstable_rethrow(error)

    return { error: error.message }
  }
}
