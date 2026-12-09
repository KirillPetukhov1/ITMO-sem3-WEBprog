import 'server-only'
import { createHash } from 'node:crypto'
import { backendFetch } from './backend.js'
import { STUDENTS_REVALIDATE } from './config.js'
import { pageFromDto, searchDto, studentFromDto } from './domain/student.js'
import { ApiError } from './errors.js'

export const STUDENTS_TAG = 'students'

export const studentTag = (isuId) => `student-${isuId}`
const ISU_PATTERN = /^[1-9][0-9]{5}$/

export function isIsuId(value) {
  return typeof value === 'string' && ISU_PATTERN.test(value)
}

function cached(tags) {
  return {
    cache: 'force-cache',
    next: {
      tags,
      revalidate: STUDENTS_REVALIDATE,
    },
  }
}

export function studentsVersion({ count, page, total_pages, results }) {
  return createHash('sha256')
    .update(JSON.stringify([count, page, total_pages, results]))
    .digest('hex')
}

export async function listStudents(params, token, { isFresh = false } = {}) {
  const query = searchDto(params)
  const dto = await backendFetch('/api/students', {
    query,
    token,
    ...(isFresh ? { cache: 'no-store' } : cached([STUDENTS_TAG])),
  })

  return pageFromDto(dto)
}

export async function getStudent(isuId, token) {
  if (!isIsuId(isuId)) {
    throw new ApiError('Студент не найден', 404, 'STUDENT_NOT_FOUND')
  }

  const dto = await backendFetch(`/api/students/${isuId}`, {
    token,
    ...cached([STUDENTS_TAG, studentTag(isuId)]),
  })

  return studentFromDto(dto)
}
