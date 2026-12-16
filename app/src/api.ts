export interface ApiErrorBody {
  code: string
  message: string
  details: Record<string, unknown>
  request_id: string
}

export interface AuthUser {
  id: string
  username: string
  nickname: string
  avatar_url: string | null
  version: number
}

export interface AuthSession {
  user: AuthUser
  access_token: string
  refresh_token: string
  token_type: 'bearer'
  expires_in: number
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: Record<string, unknown>
  readonly requestId: string

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}, requestId = '') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface ServerNote {
  id: string
  client_note_id?: string | null
  book_id: string
  type: 'highlight' | 'reading' | 'lesson' | 'official' | 'free'
  content: string
  quote?: string | null
  chapter_id?: string | null
  chapter_version_id?: string | null
  block_id?: string | null
  anchor_start?: number | null
  anchor_end?: number | null
  version: number
  created_at: string
  updated_at?: string
}

export interface ServerAnchor {
  chapter_version_id?: string | null
  block_id?: string | null
  offset?: number | null
  offset_unit?: 'unicode_code_point'
}

export interface ServerReadingPosition {
  id?: string
  book_id: string
  version: number
  revision_id?: string | null
  chapter_version_id?: string | null
  anchor: ServerAnchor | null
  max_anchor?: ServerAnchor | null
  max_position?: number
  marked_complete?: boolean
  duplicate?: boolean
  activity_version?: number | null
}

export interface ServerInsightPosition {
  book_id: string
  insight_id: string | null
  version: number
  activity_version?: number | null
  duplicate?: boolean
}

export interface ServerShelfItem {
  book_id: string
  status: 'want' | 'reading' | 'done'
  title: string
  author: string
  added_at: string
}

export interface ServerChapter {
  id: string
  title: string
  order: number
  unit?: string
  estimated_minutes?: number
}

export interface ServerChapterDetail {
  id: string
  revision_id: string
  title: string
  blocks: Array<{ id: string; type?: string; text?: string }>
}

export interface ServerInsight {
  id: string
  order: number
  question: string
  judgment: string
  content: string
  case_text?: string
  sources: Array<Record<string, unknown>>
  audio_available: boolean
}

export interface ServerProgress {
  reading: ServerReadingPosition[]
  insights: ServerInsightPosition[]
  listening: Array<Record<string, unknown>>
  quiz: { attempts: number; passed_quiz_ids: string[]; exp: number }
}

export interface ServerHome {
  mode: 'reading' | 'insights' | null
  target: { book_id?: string; chapter_version_id?: string; block_id?: string; insight_id?: string } | null
  summary: string
  activity_version: number
  other_progress: { reading: ServerReadingPosition[]; insights: ServerInsightPosition[] }
}

const TOKEN_KEY = 'iread-api-session-v1'
const DEVICE_KEY = 'iread-device-id-v1'
// The local preview works without storing environment files or credentials.
// Production builds have no fallback: set VITE_API_BASE_URL for a deployed API.
const developmentBase = import.meta.env.DEV ? 'http://127.0.0.1:8100' : ''
const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || developmentBase
export const apiConfigured = Boolean(configuredBase)
let refreshPromise: Promise<AuthSession | null> | null = null
let sessionExpiredHandler: (() => void) | null = null

function readSession(): AuthSession | null {
  try {
    const saved = localStorage.getItem(TOKEN_KEY)
    return saved ? JSON.parse(saved) as AuthSession : null
  } catch {
    return null
  }
}

export function getSession() {
  return readSession()
}

export function saveSession(session: AuthSession) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(session))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
}

export function onSessionExpired(handler: (() => void) | null) {
  sessionExpiredHandler = handler
}

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return null
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', '服务返回了无法识别的内容，请稍后重试')
  }
}

async function rawRequest<T>(path: string, options: {
  method?: string
  body?: unknown
  token?: string
  signal?: AbortSignal
} = {}): Promise<T> {
  if (!configuredBase) throw new ApiError(0, 'API_NOT_CONFIGURED', '尚未配置后端服务地址')
  const method = options.method || 'GET'
  let response: Response
  try {
    response = await fetch(`${configuredBase}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK_ERROR', '暂时无法连接云端，修改会保留在本机等待同步')
  }
  const data = await parseResponse(response)
  if (!response.ok) {
    const error = (data && typeof data === 'object' ? data : {}) as Partial<ApiErrorBody>
    throw new ApiError(
      response.status,
      error.code || 'REQUEST_FAILED',
      error.message || `请求失败（${response.status}）`,
      error.details,
      error.request_id,
    )
  }
  return data as T
}

export async function refreshSession(): Promise<AuthSession | null> {
  const current = readSession()
  if (!current?.refresh_token) return null
  if (!refreshPromise) {
    refreshPromise = rawRequest<AuthSession>('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refresh_token: current.refresh_token },
    }).then((session) => {
      saveSession(session)
      return session
    }).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clearSession()
        sessionExpiredHandler?.()
      }
      throw error
    }).finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

export async function apiRequest<T>(path: string, options: {
  method?: string
  body?: unknown
  authenticated?: boolean
  signal?: AbortSignal
} = {}): Promise<T> {
  const session = readSession()
  if (options.authenticated !== false && !session) {
    throw new ApiError(401, 'LOGIN_REQUIRED', '登录后可同步这条记录')
  }
  try {
    return await rawRequest<T>(path, { ...options, token: session?.access_token })
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || options.authenticated === false || !session?.refresh_token) throw error
    const refreshed = await refreshSession()
    if (!refreshed) throw error
    return rawRequest<T>(path, { ...options, token: refreshed.access_token })
  }
}

export const authApi = {
  register(input: { username: string; password: string; nickname: string }) {
    return apiRequest<AuthSession>('/api/v1/auth/register', { method: 'POST', body: input, authenticated: false })
  },
  login(input: { username: string; password: string }) {
    return apiRequest<AuthSession>('/api/v1/auth/login', { method: 'POST', body: input, authenticated: false })
  },
  me() {
    return apiRequest<AuthUser>('/api/v1/me')
  },
  async logout() {
    const session = readSession()
    if (!session) return
    try {
      await apiRequest<unknown>('/api/v1/auth/logout', { method: 'POST', body: { refresh_token: session.refresh_token } })
    } finally {
      clearSession()
    }
  },
}

export function createOperationId() {
  return crypto.randomUUID()
}

export interface ReadingWriteInput {
  operation_id: string
  device_id: string
  sequence: number
  expected_version: number
  expected_activity_version?: number
  book_id: string
  revision_id?: string
  mode: 'primary'
  intent?: 'continue_here'
  anchor: Required<Pick<ServerAnchor, 'chapter_version_id' | 'block_id' | 'offset'>> & { offset_unit: 'unicode_code_point' }
  max_position: number
}

export interface InsightWriteInput {
  operation_id: string
  device_id: string
  sequence: number
  expected_version: number
  expected_activity_version?: number
  book_id: string
  insight_id: string
  mode: 'primary'
}

export const cloudApi = {
  listBooks() {
    return apiRequest<Paginated<Record<string, unknown>>>('/api/v1/books?page=1&page_size=100', { authenticated: false })
  },
  chapters(bookId: string) {
    return apiRequest<Paginated<ServerChapter>>(`/api/v1/books/${encodeURIComponent(bookId)}/chapters`, { authenticated: false })
  },
  chapter(chapterId: string) {
    return apiRequest<ServerChapterDetail>(`/api/v1/chapters/${encodeURIComponent(chapterId)}`, { authenticated: false })
  },
  insights(bookId: string) {
    return apiRequest<{ items: ServerInsight[]; total: number; has_audio: boolean }>(`/api/v1/books/${encodeURIComponent(bookId)}/insights`, { authenticated: false })
  },
  shelf() {
    return apiRequest<Paginated<ServerShelfItem>>('/api/v1/me/shelf')
  },
  putShelf(bookId: string, status: ServerShelfItem['status']) {
    return apiRequest<unknown>(`/api/v1/me/shelf/${encodeURIComponent(bookId)}`, { method: 'PUT', body: { status } })
  },
  deleteShelf(bookId: string) {
    return apiRequest<unknown>(`/api/v1/me/shelf/${encodeURIComponent(bookId)}`, { method: 'DELETE' })
  },
  notes() {
    return apiRequest<Paginated<ServerNote>>('/api/v1/me/notes?page=1&page_size=100')
  },
  createNote(input: Record<string, unknown>) {
    return apiRequest<ServerNote>('/api/v1/me/notes', { method: 'POST', body: input })
  },
  updateNote(noteId: string, content: string, expectedVersion: number) {
    return apiRequest<ServerNote>(`/api/v1/me/notes/${encodeURIComponent(noteId)}`, {
      method: 'PATCH', body: { content, expected_version: expectedVersion },
    })
  },
  deleteNote(noteId: string, expectedVersion: number) {
    return apiRequest<unknown>(`/api/v1/me/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE', body: { expected_version: expectedVersion },
    })
  },
  progress() {
    return apiRequest<ServerProgress>('/api/v1/me/progress')
  },
  home() {
    return apiRequest<ServerHome>('/api/v1/me/reading-home')
  },
  putReading(input: ReadingWriteInput) {
    return apiRequest<ServerReadingPosition>('/api/v1/me/progress/reading', { method: 'PUT', body: input })
  },
  putInsight(input: InsightWriteInput) {
    return apiRequest<ServerInsightPosition>('/api/v1/me/progress/insights', { method: 'PUT', body: input })
  },
}
