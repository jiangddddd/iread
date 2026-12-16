const base = process.env.BACKEND_URL?.replace(/\/$/, '')
if (!base) throw new Error('BACKEND_URL is required')
const origin = 'http://localhost:7100'
const marker = `accept-${Date.now()}`
const results = []
let noteId = ''
let shareId = ''

async function request(path, { method = 'GET', token, body, expected = 200, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Origin: origin,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  const accepted = Array.isArray(expected) ? expected : [expected]
  if (!accepted.includes(response.status)) {
    throw new Error(`${method} ${path}: expected ${accepted.join('/')}, got ${response.status}: ${text.slice(0, 600)}`)
  }
  if (method !== 'OPTIONS' && (!response.headers.get('content-type') || !response.headers.get('content-type')?.includes('application/json'))) {
    throw new Error(`${method} ${path}: expected JSON response`)
  }
  results.push({ method, path, status: response.status })
  return { data, response }
}

async function register(suffix) {
  const username = `${marker}-${suffix}`
  const password = 'ReaderPass2026'
  const { data } = await request('/api/v1/auth/register', {
    method: 'POST', body: { username, password, nickname: `验收用户${suffix}` }, expected: [200, 201],
  })
  return { ...data, username, password }
}

try {
  const health = await request('/api/health')
  if (health.data.status !== 'ok' || health.data.database !== 'postgresql') throw new Error('Health check does not confirm PostgreSQL')
  await request('/api/v1/me', { expected: 401 })
  await request('/api/v1/auth/register', { method: 'POST', body: { username: `${marker}-weak`, password: '123', nickname: '弱密码' }, expected: 422 })

  const userA = await register('a')
  const userB = await register('b')
  await request('/api/v1/auth/register', { method: 'POST', body: { username: userA.username, password: userA.password, nickname: '重复' }, expected: 409 })
  await request('/api/v1/me', { token: userA.access_token })
  await request('/api/v1/admin/books', { token: userA.access_token, expected: 403 })

  const books = await request('/api/v1/books?page=1&page_size=20')
  if (!Array.isArray(books.data.items) || !books.data.items.some((book) => book.id === 'awakening')) throw new Error('Seed book awakening missing')
  await request('/api/v1/books/awakening')
  await request('/api/v1/books/awakening/chapters')
  await request('/api/v1/books/awakening/map')
  await request('/api/v1/books/awakening/outline')

  await request('/api/v1/me/shelf/awakening', { method: 'PUT', token: userA.access_token, body: { status: 'reading' } })
  await request('/api/v1/me/shelf/awakening', { method: 'PUT', token: userA.access_token, body: { status: 'reading' } })
  const shelf = await request('/api/v1/me/shelf', { token: userA.access_token })
  if (shelf.data.items.filter((item) => item.book_id === 'awakening').length !== 1) throw new Error('Shelf idempotency failed')

  const created = await request('/api/v1/me/notes', {
    method: 'POST', token: userA.access_token, expected: [200, 201],
    body: { book_id: 'awakening', type: 'reading', content: `${marker} 原始笔记` },
  })
  noteId = created.data.id
  await request(`/api/v1/me/notes/${noteId}`, { method: 'PATCH', token: userB.access_token, body: { content: '越权修改', expected_version: created.data.version }, expected: 404 })
  const updated = await request(`/api/v1/me/notes/${noteId}`, { method: 'PATCH', token: userA.access_token, body: { content: `${marker} 已修改`, expected_version: created.data.version } })
  const notes = await request('/api/v1/me/notes?book_id=awakening', { token: userA.access_token })
  if (!notes.data.items.some((note) => note.id === noteId && note.content.includes('已修改'))) throw new Error('Note update was not persisted')

  const chapters = await request('/api/v1/books/awakening/chapters')
  const chapter = chapters.data.items?.[0] || chapters.data[0]
  const reading = await request('/api/v1/me/progress/reading', {
    method: 'PUT', token: userA.access_token,
    body: { book_id: 'awakening', chapter_version_id: chapter.revision_id || chapter.id, anchor: { block_id: 'b1', offset: 20 }, max_position: 36, marked_complete: false, device_id: `${marker}-device-1`, sequence: 12, expected_version: 0 },
  })
  const progress = await request('/api/v1/me/progress', { token: userA.access_token })
  if (!JSON.stringify(progress.data).includes('36')) throw new Error('Reading progress missing')
  await request('/api/v1/me/progress/reading', {
    method: 'PUT', token: userA.access_token, expected: 409,
    body: { book_id: 'awakening', chapter_version_id: chapter.revision_id || chapter.id, anchor: { block_id: 'b0', offset: 1 }, max_position: 10, marked_complete: false, device_id: `${marker}-device-old`, sequence: 1, expected_version: 0 },
  })

  const share = await request('/api/v1/shares', { method: 'POST', token: userA.access_token, body: { resource_type: 'note', resource_id: noteId }, expected: [200, 201] })
  shareId = share.data.id
  await request(`/api/v1/shares/${share.data.token}`)
  const preflight = await request('/api/v1/me/notes/' + noteId, { method: 'OPTIONS', expected: [200, 204], headers: { 'Access-Control-Request-Method': 'PATCH', 'Access-Control-Request-Headers': 'authorization,content-type' } })
  if (!preflight.response.headers.get('access-control-allow-origin')) throw new Error('CORS allow-origin missing')

  await request(`/api/v1/me/shares/${shareId}`, { method: 'DELETE', token: userA.access_token, expected: [200, 204] })
  shareId = ''
  await request(`/api/v1/me/notes/${noteId}`, { method: 'DELETE', token: userA.access_token, expected: [200, 204] })
  noteId = ''
  await request('/api/v1/me/shelf/awakening', { method: 'DELETE', token: userA.access_token, expected: [200, 204] })
  await request('/api/v1/auth/logout', { method: 'POST', token: userA.access_token, body: { refresh_token: userA.refresh_token }, expected: [200, 204] })
  await request('/api/v1/auth/refresh', { method: 'POST', body: { refresh_token: userA.refresh_token }, expected: 401 })

  console.log(JSON.stringify({ ok: true, marker, checks: results.length, results }, null, 2))
} catch (error) {
  console.error(JSON.stringify({ ok: false, marker, error: error.message, results }, null, 2))
  if (shareId) await request(`/api/v1/me/shares/${shareId}`, { method: 'DELETE', expected: [200, 204] }).catch(() => {})
  process.exitCode = 1
}
