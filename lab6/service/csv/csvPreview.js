import { parse } from 'csv-parse'
import { fields, maxRows } from './csvFormat.js'
import { fail } from '../http/http.js'
import { loadStudent } from '../students/students.js'

function student(record) {
  const dto = Object.fromEntries(fields.map((key) => [key, record[key].trim()]))
  for (const key of ['isuId', 'room', 'dormitory']) {
    if (!/^\d+$/.test(dto[key]))
      throw fail(422, 'Ожидалось число в поле ' + key)

    dto[key] = Number(dto[key])
  }

  if (!/^[1-9]\d{5}$/.test(dto.isuId))
    throw fail(422, 'ИСУ должен состоять из шести цифр')

  if (!['true', 'false'].includes(dto.isForeigner))
    throw fail(422, 'isForeigner должен быть true или false')

  dto.isForeigner = dto.isForeigner === 'true'

  return dto
}

function diff(before, row) {
  return Object.fromEntries(
    fields
      .filter((key) => key !== 'isuId' && before[key] !== row[key])
      .map((key) => [key, row[key]]),
  )
}

export async function parsePreview(input, auth) {
  let isHeaderPresent = false
  const rows = []
  const seen = new Map()
  const parser = parse({
    bom: true,
    skip_empty_lines: true,
    max_record_size: 8192,
    columns(header) {
      if (
        header.length !== fields.length ||
        !fields.every((key) => header.includes(key))
      )
        throw fail(422, 'Проверьте заголовки CSV')

      isHeaderPresent = true

      return header
    },
  })

  parser.end(input)
  for await (const record of parser) {
    if (rows.length >= maxRows)
      throw fail(413, 'Максимум 1000 студентов в одном импорте')

    const item = { number: rows.length + 2, isu: record.isuId }
    rows.push(item)
    try {
      item.row = student(record)
      const id = item.row.isuId
      if (seen.has(id)) {
        seen.get(id).status = item.status = 'duplicate'
        continue
      }
      seen.set(id, item)
      item.before = await loadStudent(id, auth.token)
      item.changes = item.before ? diff(item.before, item.row) : item.row
      item.status = item.before
        ? Object.keys(item.changes).length
          ? 'update'
          : 'skip'
        : 'create'
    } catch (error) {
      if (error.status !== 422) throw error

      item.status = 'invalid'
      item.error = error.message
    }
  }

  if (!isHeaderPresent) throw fail(422, 'CSV не содержит заголовок')

  return rows
}
