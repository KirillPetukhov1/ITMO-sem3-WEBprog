import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readMessages } from '../service/rag/ingestion/messages.js'
import { buildChunks } from '../service/rag/ingestion/chunks.js'

const data = JSON.parse(
  readFileSync(new URL('../data/result.json', import.meta.url)),
)

const messages = readMessages(data)
const chunks = buildChunks(messages)

test('Все текстовые сообщения представлены в индексе; источники существуют', () => {
  const ids = new Set(chunks.flatMap((chunk) => chunk.ids))
  for (const id of ids) assert.ok(messages.has(id))
  for (const message of messages.values()) {
    if (message.text) assert.ok(ids.has(message.id))
  }
})

test('Цена и состояние холодильника: сохраняется цепочка из трёх оригиналов', () => {
  const fragment = chunks.find((chunk) => chunk.root === 40659)
  assert.deepEqual(fragment.ids, [40659, 40665, 40667])
  assert.equal(messages.get(40659).authorId, messages.get(40667).authorId)
  assert.match(fragment.text, /Новый, 17/)
  assert.doesNotMatch(fragment.text, /17\s*000/)
})

test('Поздний статус, торг и ссылка на публикацию', () => {
  assert.ok(
    chunks.some((chunk) => chunk.root === 41077 && chunk.ids.includes(41142)),
  )

  assert.ok(
    chunks.some((chunk) => chunk.root === 41269 && chunk.ids.includes(41273)),
  )

  assert.deepEqual(messages.get(40910).references, [40906])
})

test('Уточнение без reply: одно совпадение, два похожих товара, другой автор', () => {
  const offers = [
    'Продам письменный стол дубовый',
    'Цена на письменный стол теперь 3500',
    'Продам письменный стол белый',
    'Цена на письменный стол теперь 2000',
    'Цена на дубовый письменный стол 500',
  ]

  const sample = readMessages({
    id: 1,
    messages: offers.map((text, index) => ({
      type: 'message',
      id: index + 1,
      from_id: index === 4 ? 'buyer' : 'seller',
      text,
    })),
  })

  const result = buildChunks(sample)
  assert.deepEqual(
    result.map((chunk) => chunk.ids),
    [[1, 2], [3], [4], [5]],
  )

  assert.match(result[0].text, /Возможное уточнение/)
})
