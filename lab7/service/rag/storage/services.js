const ollama = process.env.OLLAMA_URL || 'http://ollama:11434'
const qdrant = process.env.QDRANT_URL || 'http://qdrant:6333'

export const embeddingModel = process.env.EMBEDDING_MODEL || 'bge-m3'
const chatModel = process.env.CHAT_MODEL || 'qwen2.5:7b'

async function request(base, path, method, data) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(600000),
  })

  if (!response.ok) {
    const details = (await response.text()).slice(0, 350)
    throw new Error(
      'Ошибка ' +
        new URL(base).hostname +
        ' (' +
        response.status +
        '): ' +
        details,
    )
  }

  return response.json()
}

export async function embed(texts, model) {
  const { embeddings } = await request(ollama, '/api/embed', 'POST', {
    model,
    input: texts,
  })

  if (
    embeddings?.length !== texts.length ||
    embeddings.some((vector) => !vector?.length)
  ) {
    throw new Error('Не получены эмбеддинги всех фрагментов')
  }

  return embeddings
}

const collection = (id) => '/collections/rag_' + id

export function createCollection(id, size) {
  return request(qdrant, collection(id), 'PUT', {
    vectors: { size, distance: 'Cosine' },
  })
}

export function savePoints(id, points) {
  return request(qdrant, collection(id) + '/points?wait=true', 'PUT', {
    points,
  })
}

export async function nearest(id, vector) {
  const { result } = await request(
    qdrant,
    collection(id) + '/points/query',
    'POST',
    {
      query: vector,
      limit: 12,
      with_payload: true,
    },
  )

  return result.points
}

export async function generate(messages, format) {
  const response = await request(ollama, '/api/chat', 'POST', {
    model: chatModel,
    stream: false,
    messages,
    format,
    options: { temperature: 0, num_ctx: 12288 },
  })

  return JSON.parse(response.message.content)
}
