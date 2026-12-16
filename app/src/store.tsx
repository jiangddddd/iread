import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ApiError, authApi, clearSession, cloudApi, createOperationId, getDeviceId, getSession,
  onSessionExpired, saveSession, type AuthUser, type ReadingWriteInput,
  type ServerChapterDetail, type ServerNote, type ServerReadingPosition,
} from './api'
import { chapters, initialNotes, type Note, type ShelfStatus } from './data'
import { sampleChapters } from './v2Data'

export interface ReadingAnchor {
  chapterId: string
  chapterIndex: number
  blockId: string
  offset: number
  label: string
}

export interface ReadingPosition {
  anchor: ReadingAnchor
  version: number
  updatedAt: string
}

export interface InsightPosition {
  index: number
  version: number
  updatedAt: string
}

export interface LastActivity {
  kind: 'reading' | 'insights' | 'listening'
  bookId: string
  label: string
  path: string
  updatedAt: string
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'pending' | 'conflict'

interface AppState {
  user: AuthUser | null
  syncStatus: SyncStatus
  syncMessage: string
  pendingCount: number
  shelf: Record<string, ShelfStatus>
  notes: Note[]
  readingProgress: Record<string, number>
  furthestProgress: Record<string, number>
  readingPositions: Record<string, ReadingPosition>
  insightPositions: Record<string, InsightPosition>
  lastActivity?: LastActivity
  favoriteInsights: string[]
  completedNodes: string[]
  bookmarks: string[]
  quizBest: Record<string, number>
  xp: number
  rewarded: Record<string, boolean>
  toast: string
  isPlaying: boolean
  hasStartedAudio: boolean
  currentTime: number
  duration: number
  playbackRate: number
  showToast: (message: string) => void
  signIn: (input: { username: string; password: string }) => Promise<void>
  signUp: (input: { username: string; password: string; nickname: string }) => Promise<void>
  signOut: () => Promise<void>
  syncNow: () => Promise<void>
  addToShelf: (bookId: string) => void
  removeFromShelf: (bookId: string) => void
  setShelfStatus: (bookId: string, status: ShelfStatus) => void
  addNote: (note: Omit<Note, 'id' | 'createdAt'>) => void
  updateNote: (id: string, content: string) => void
  deleteNote: (id: string) => void
  setReadingProgress: (bookId: string, value: number) => void
  saveReadingPosition: (bookId: string, anchor: ReadingAnchor, intent?: 'primary' | 'continue_here') => void
  saveInsightPosition: (bookId: string, index: number) => void
  toggleInsightFavorite: (insightId: string) => void
  toggleCompleteNode: (nodeId: string) => void
  toggleBookmark: (chapterId: string) => void
  saveQuizScore: (quizId: string, score: number) => void
  togglePlay: () => void
  seek: (value: number) => void
  skip: (seconds: number) => void
  changeRate: (rate: number) => void
}

type PendingOperation = { id: string } & (
  | { kind: 'shelf_put'; bookId: string; status: ShelfStatus }
  | { kind: 'shelf_delete'; bookId: string }
  | { kind: 'note_create'; note: Note }
  | { kind: 'note_update'; clientId: string; serverId: string; content: string; expectedVersion: number }
  | { kind: 'note_delete'; clientId: string; serverId: string; expectedVersion: number }
  | { kind: 'reading'; bookId: string; anchor: ReadingAnchor; intent: 'primary' | 'continue_here'; operationId: string; sequence: number; expectedVersion: number; expectedActivityVersion: number }
  | { kind: 'insight'; bookId: string; index: number; operationId: string; sequence: number; expectedVersion: number; expectedActivityVersion: number }
)

interface BookCatalog {
  chapters: Array<{ id: string; title: string; order: number }>
  details: ServerChapterDetail[]
}

const AppContext = createContext<AppState | null>(null)

function useStoredState<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved ? JSON.parse(saved) as T : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(state)) } catch { /* Keep the current session usable. */ }
  }, [key, state])
  return [state, setState] as const
}

const noteTypeToServer: Record<Note['type'], string> = {
  原文心得: 'reading', 讲解心得: 'lesson', 自由笔记: 'free', 原文划线: 'highlight',
}

function noteTypeFromServer(type: ServerNote['type']): Note['type'] {
  if (type === 'reading') return '原文心得'
  if (type === 'lesson') return '讲解心得'
  if (type === 'highlight') return '原文划线'
  return '自由笔记'
}

function chapterListFor(bookId: string) {
  return bookId === 'sunk-cost' ? sampleChapters : chapters
}

function formatServerDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '刚刚' : date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function localAnchorFromServer(bookId: string, row: ServerReadingPosition, catalog: BookCatalog): ReadingAnchor | null {
  const anchor = row.anchor
  const versionId = anchor?.chapter_version_id || row.chapter_version_id
  if (!anchor?.block_id || !versionId) return null
  const chapterIndex = catalog.details.findIndex((detail) => detail.revision_id === versionId)
  if (chapterIndex < 0) return null
  const localChapters = chapterListFor(bookId)
  const localChapter = localChapters[Math.min(chapterIndex, localChapters.length - 1)]
  if (!localChapter) return null
  const serverBlocks = catalog.details[chapterIndex].blocks || []
  const blockIndex = Math.max(0, serverBlocks.findIndex((block) => block.id === anchor.block_id))
  const blockId = bookId === 'sunk-cost' ? anchor.block_id : `${localChapter.id}-p${blockIndex}`
  return {
    chapterId: localChapter.id,
    chapterIndex,
    blockId,
    offset: anchor.offset || 0,
    label: localChapter.title,
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getSession()?.user || null)

  useEffect(() => {
    onSessionExpired(() => setUser(null))
    return () => onSessionExpired(null)
  }, [])

  const signIn = async (input: { username: string; password: string }) => {
    const session = await authApi.login(input)
    saveSession(session)
    setUser(session.user)
  }

  const signUp = async (input: { username: string; password: string; nickname: string }) => {
    const session = await authApi.register(input)
    saveSession(session)
    setUser(session.user)
  }

  const signOut = async () => {
    await authApi.logout().catch(() => undefined)
    clearSession()
    setUser(null)
  }

  return <AppStateProvider key={user?.id || 'guest'} user={user} signIn={signIn} signUp={signUp} signOut={signOut}>{children}</AppStateProvider>
}

function AppStateProvider({ children, user, signIn, signUp, signOut }: {
  children: ReactNode
  user: AuthUser | null
  signIn: (input: { username: string; password: string }) => Promise<void>
  signUp: (input: { username: string; password: string; nickname: string }) => Promise<void>
  signOut: () => Promise<void>
}) {
  const storageKey = (base: string) => user ? `${base}:account:${user.id}` : base
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(user ? 'syncing' : 'local')
  const [syncMessage, setSyncMessage] = useState(user ? '正在连接云端…' : '记录仅保存在本机')
  const [shelf, setShelf] = useStoredState<Record<string, ShelfStatus>>(storageKey('iread-shelf'), user ? {} : { awakening: 'reading', 'how-to-read': 'reading', courage: 'want' })
  const [notes, setNotes] = useStoredState<Note[]>(storageKey('iread-notes'), user ? [] : initialNotes)
  const [readingProgress, setReadingProgressState] = useStoredState<Record<string, number>>(storageKey('iread-progress'), user ? {} : { awakening: 36, 'how-to-read': 12 })
  const [furthestProgress, setFurthestProgress] = useStoredState<Record<string, number>>(storageKey('iread-furthest-progress'), {})
  const [readingPositions, setReadingPositions] = useStoredState<Record<string, ReadingPosition>>(storageKey('iread-reading-positions-v2'), {})
  const [insightPositions, setInsightPositions] = useStoredState<Record<string, InsightPosition>>(storageKey('iread-insight-positions-v2'), {})
  const [lastActivity, setLastActivity] = useStoredState<LastActivity | undefined>(storageKey('iread-last-activity-v2'), undefined)
  const [favoriteInsights, setFavoriteInsights] = useStoredState<string[]>(storageKey('iread-favorite-insights'), [])
  const [completedNodes, setCompletedNodes] = useStoredState<string[]>(storageKey('iread-nodes'), user ? [] : ['n1'])
  const [bookmarks, setBookmarks] = useStoredState<string[]>(storageKey('iread-bookmarks'), [])
  const [quizBest, setQuizBest] = useStoredState<Record<string, number>>(storageKey('iread-quiz'), {})
  const [xp, setXp] = useStoredState<number>(storageKey('iread-xp'), user ? 0 : 120)
  const [rewarded, setRewarded] = useStoredState<Record<string, boolean>>(storageKey('iread-rewards'), {})
  const [pendingOperations, setPendingOperations] = useStoredState<PendingOperation[]>(storageKey('iread-sync-outbox-v1'), [])
  const [activityVersion, setActivityVersion] = useStoredState<number>(storageKey('iread-activity-version-v2'), 0)
  const [cloudReady, setCloudReady] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const notesRef = useRef(notes)
  const readingPositionsRef = useRef(readingPositions)
  const insightPositionsRef = useRef(insightPositions)
  const readingProgressRef = useRef(readingProgress)
  const pendingRef = useRef(pendingOperations)
  const activityVersionRef = useRef(activityVersion)
  const catalogRef = useRef<Record<string, BookCatalog>>({})
  const insightsRef = useRef<Record<string, Array<{ id: string; order: number }>>>({})
  const flushingRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => { notesRef.current = notes }, [notes])
  useEffect(() => { readingPositionsRef.current = readingPositions }, [readingPositions])
  useEffect(() => { insightPositionsRef.current = insightPositions }, [insightPositions])
  useEffect(() => { readingProgressRef.current = readingProgress }, [readingProgress])
  useEffect(() => { pendingRef.current = pendingOperations }, [pendingOperations])
  useEffect(() => { activityVersionRef.current = activityVersion }, [activityVersion])

  const updateNotes = (updater: (previous: Note[]) => Note[]) => {
    const next = updater(notesRef.current)
    notesRef.current = next
    setNotes(next)
  }
  const updateReadingPositions = (updater: (previous: Record<string, ReadingPosition>) => Record<string, ReadingPosition>) => {
    const next = updater(readingPositionsRef.current)
    readingPositionsRef.current = next
    setReadingPositions(next)
  }
  const updateInsightPositions = (updater: (previous: Record<string, InsightPosition>) => Record<string, InsightPosition>) => {
    const next = updater(insightPositionsRef.current)
    insightPositionsRef.current = next
    setInsightPositions(next)
  }
  const updatePending = (updater: (previous: PendingOperation[]) => PendingOperation[]) => {
    const next = updater(pendingRef.current)
    pendingRef.current = next
    setPendingOperations(next)
  }
  const updateActivityVersion = (value: number) => {
    if (value <= activityVersionRef.current) return
    activityVersionRef.current = value
    setActivityVersion(value)
  }

  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [hasStartedAudio, setHasStartedAudio] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(72)
  const [playbackRate, setPlaybackRate] = useState(1)

  useEffect(() => {
    // React StrictMode replays mount effects in development. A replayed mount
    // is still live, so cloud responses must not be discarded as unmounted.
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  const showToast = (message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2600)
  }

  const getCatalog = async (bookId: string): Promise<BookCatalog> => {
    const cached = catalogRef.current[bookId]
    if (cached) return cached
    const list = (await cloudApi.chapters(bookId)).items.sort((a, b) => a.order - b.order)
    const details = await Promise.all(list.map((chapter) => cloudApi.chapter(chapter.id)))
    const catalog = { chapters: list, details }
    catalogRef.current[bookId] = catalog
    return catalog
  }

  const getInsights = async (bookId: string) => {
    const cached = insightsRef.current[bookId]
    if (cached) return cached
    const items = (await cloudApi.insights(bookId)).items.map(({ id, order }) => ({ id, order }))
    insightsRef.current[bookId] = items
    return items
  }

  const resolveServerAnchor = async (bookId: string, anchor: ReadingAnchor) => {
    const catalog = await getCatalog(bookId)
    const detail = catalog.details[anchor.chapterIndex]
    if (!detail) throw new ApiError(0, 'CONTENT_NOT_PUBLISHED', '这一章尚未发布到云端，本机位置会继续保留')
    const exact = detail.blocks.find((block) => block.id === anchor.blockId)
    const paragraphIndex = /-p(\d+)$/.exec(anchor.blockId)?.[1]
    const fallback = paragraphIndex === undefined ? undefined : detail.blocks[Number(paragraphIndex)]
    const block = exact || fallback
    if (!block) throw new ApiError(0, 'ANCHOR_NOT_PUBLISHED', '这一段尚未发布到云端，本机位置会继续保留')
    return {
      chapter_version_id: detail.revision_id,
      block_id: block.id,
      offset: anchor.offset,
      offset_unit: 'unicode_code_point' as const,
    }
  }

  const noteCloudFields = async (note: Note) => {
    const localChapters = chapterListFor(note.bookId)
    const chapterIndex = localChapters.findIndex((chapter) => chapter.title === note.chapter)
    if (chapterIndex < 0) return {}
    const catalog = await getCatalog(note.bookId)
    const detail = catalog.details[chapterIndex]
    if (!detail) return {}
    let blockId = note.blockId
    if (blockId && !detail.blocks.some((block) => block.id === blockId)) {
      const match = /-p(\d+)$/.exec(blockId)
      blockId = match ? detail.blocks[Number(match[1])]?.id : undefined
    }
    return {
      chapter_id: detail.id,
      chapter_version_id: detail.revision_id,
      block_id: blockId,
      anchor_start: note.anchorStart,
      anchor_end: note.anchorEnd,
    }
  }

  const serverNoteToLocal = async (server: ServerNote, previous?: Note): Promise<Note> => {
    let chapter = previous?.chapter || '阅读笔记'
    if (!previous && server.chapter_version_id) {
      try {
        const catalog = await getCatalog(server.book_id)
        chapter = catalog.details.find((detail) => detail.revision_id === server.chapter_version_id)?.title || chapter
      } catch { /* The note remains readable even when its chapter was unpublished. */ }
    }
    return {
      id: previous?.id || server.client_note_id || server.id,
      bookId: server.book_id,
      type: noteTypeFromServer(server.type),
      quote: server.quote || undefined,
      content: server.content,
      chapter,
      createdAt: previous?.createdAt || formatServerDate(server.updated_at || server.created_at),
      clientNoteId: server.client_note_id || previous?.clientNoteId,
      serverId: server.id,
      version: server.version,
      chapterId: server.chapter_id || undefined,
      chapterVersionId: server.chapter_version_id || undefined,
      blockId: server.block_id || undefined,
      anchorStart: server.anchor_start ?? undefined,
      anchorEnd: server.anchor_end ?? undefined,
      syncStatus: 'synced',
    }
  }

  const applyPendingToLocal = (operation: PendingOperation) => {
    if (operation.kind === 'shelf_put') setShelf((previous) => ({ ...previous, [operation.bookId]: operation.status }))
    if (operation.kind === 'shelf_delete') setShelf((previous) => {
      const next = { ...previous }
      delete next[operation.bookId]
      return next
    })
    if (operation.kind === 'note_create') updateNotes((previous) => previous.some((note) => note.id === operation.note.id) ? previous : [{ ...operation.note, syncStatus: 'pending' }, ...previous])
    if (operation.kind === 'note_update') updateNotes((previous) => previous.map((note) => note.id === operation.clientId ? { ...note, content: operation.content, version: operation.expectedVersion + 1, syncStatus: 'pending' } : note))
    if (operation.kind === 'note_delete') updateNotes((previous) => previous.filter((note) => note.id !== operation.clientId))
    if (operation.kind === 'reading') {
      const now = new Date().toISOString()
      updateReadingPositions((previous) => ({ ...previous, [operation.bookId]: { anchor: operation.anchor, version: operation.expectedVersion + 1, updatedAt: now } }))
      setLastActivity({ kind: 'reading', bookId: operation.bookId, label: operation.anchor.label, path: `/reader/${operation.bookId}?chapter=${operation.anchor.chapterIndex}&block=${encodeURIComponent(operation.anchor.blockId)}&offset=${operation.anchor.offset}`, updatedAt: now })
    }
    if (operation.kind === 'insight') {
      const now = new Date().toISOString()
      updateInsightPositions((previous) => ({ ...previous, [operation.bookId]: { index: operation.index, version: operation.expectedVersion + 1, updatedAt: now } }))
      setLastActivity({ kind: 'insights', bookId: operation.bookId, label: `第 ${operation.index + 1} 个观点`, path: `/insights/${operation.bookId}?point=${operation.index + 1}`, updatedAt: now })
    }
  }

  const loadCloud = async () => {
    if (!user) return
    setCloudReady(false)
    setSyncStatus('syncing')
    setSyncMessage('正在同步账号数据…')
    try {
      const [shelfResult, noteResult, progress, home] = await Promise.all([
        cloudApi.shelf(), cloudApi.notes(), cloudApi.progress(), cloudApi.home(),
      ])
      if (!mountedRef.current) return

      const nextShelf: Record<string, ShelfStatus> = {}
      shelfResult.items.forEach((item) => { nextShelf[item.book_id] = item.status })
      setShelf(nextShelf)

      const previousNotes = notesRef.current
      const nextNotes = await Promise.all(noteResult.items.map((server) => {
        const previous = previousNotes.find((note) => note.id === server.client_note_id || note.serverId === server.id)
        return serverNoteToLocal(server, previous)
      }))
      notesRef.current = nextNotes
      setNotes(nextNotes)

      const nextReading: Record<string, ReadingPosition> = {}
      await Promise.all(progress.reading.map(async (row) => {
        try {
          const catalog = await getCatalog(row.book_id)
          const anchor = localAnchorFromServer(row.book_id, row, catalog)
          if (anchor) nextReading[row.book_id] = { anchor, version: row.version, updatedAt: new Date().toISOString() }
        } catch { /* Skip positions whose content is no longer published. */ }
      }))
      readingPositionsRef.current = nextReading
      setReadingPositions(nextReading)

      const nextInsights: Record<string, InsightPosition> = {}
      await Promise.all(progress.insights.map(async (row) => {
        if (!row.insight_id) return
        try {
          const items = await getInsights(row.book_id)
          const index = items.find((item) => item.id === row.insight_id)?.order
          if (index) nextInsights[row.book_id] = { index: index - 1, version: row.version, updatedAt: new Date().toISOString() }
        } catch { /* Skip unavailable insight positions. */ }
      }))
      insightPositionsRef.current = nextInsights
      setInsightPositions(nextInsights)

      const nextProgress: Record<string, number> = {}
      const nextFurthest: Record<string, number> = {}
      Object.entries(nextReading).forEach(([bookId, position]) => {
        const count = chapterListFor(bookId).length
        nextProgress[bookId] = Math.round(((position.anchor.chapterIndex + 0.1) / count) * 100)
      })
      progress.reading.forEach((row) => { nextFurthest[row.book_id] = row.max_position || nextProgress[row.book_id] || 0 })
      setReadingProgressState(nextProgress)
      readingProgressRef.current = nextProgress
      setFurthestProgress(nextFurthest)
      setXp(progress.quiz.exp)

      const pending = pendingRef.current
      updateActivityVersion(Math.max(home.activity_version, ...pending.map((operation) => 'expectedActivityVersion' in operation ? operation.expectedActivityVersion + 1 : 0)))
      if (home.mode && home.target?.book_id) {
        const bookId = home.target.book_id
        if (home.mode === 'reading' && nextReading[bookId]) {
          const position = nextReading[bookId]
          setLastActivity({ kind: 'reading', bookId, label: home.summary || position.anchor.label, path: `/reader/${bookId}?chapter=${position.anchor.chapterIndex}&block=${encodeURIComponent(position.anchor.blockId)}&offset=${position.anchor.offset}`, updatedAt: new Date().toISOString() })
        } else if (home.mode === 'insights' && nextInsights[bookId]) {
          const position = nextInsights[bookId]
          setLastActivity({ kind: 'insights', bookId, label: home.summary || `第 ${position.index + 1} 个观点`, path: `/insights/${bookId}?point=${position.index + 1}`, updatedAt: new Date().toISOString() })
        }
      } else if (!pending.length) {
        setLastActivity(undefined)
      }

      pending.forEach(applyPendingToLocal)
      setCloudReady(true)
      setSyncStatus(pending.length ? 'pending' : 'synced')
      setSyncMessage(pending.length ? '已存本机，等待同步' : '账号数据已同步')
    } catch (error) {
      if (!mountedRef.current) return
      setCloudReady(true)
      setSyncStatus('pending')
      setSyncMessage(error instanceof ApiError && error.status === 0 ? '已存本机，等待同步' : error instanceof Error ? error.message : '同步失败，本机记录仍保留')
    }
  }

  useEffect(() => {
    if (user) void loadCloud()
    // The provider is remounted for each account, so this runs once per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const nextSequence = () => {
    const key = storageKey('iread-sync-sequence-v1')
    let previous = 0
    try { previous = Number(localStorage.getItem(key) || 0) } catch { /* Use the current timestamp. */ }
    const next = Math.max(Date.now(), previous + 1)
    try { localStorage.setItem(key, String(next)) } catch { /* The in-memory value still increases. */ }
    return next
  }

  const enqueue = (operation: PendingOperation) => {
    if (!user) return
    if (operation.kind === 'shelf_put' || operation.kind === 'shelf_delete') {
      updatePending((previous) => [...previous.filter((item) => !((item.kind === 'shelf_put' || item.kind === 'shelf_delete') && item.bookId === operation.bookId)), operation])
    } else {
      updatePending((previous) => [...previous, operation])
    }
    setSyncStatus('pending')
    setSyncMessage('已存本机，等待同步')
  }

  const hasPendingNoteOperation = (clientId: string, exceptId?: string) => pendingRef.current.some((operation) => operation.id !== exceptId && (
    (operation.kind === 'note_create' && operation.note.id === clientId)
    || ((operation.kind === 'note_update' || operation.kind === 'note_delete') && operation.clientId === clientId)
  ))

  const sendOperation = async (operation: PendingOperation) => {
    if (operation.kind === 'shelf_put') {
      await cloudApi.putShelf(operation.bookId, operation.status)
      return
    }
    if (operation.kind === 'shelf_delete') {
      await cloudApi.deleteShelf(operation.bookId)
      return
    }
    if (operation.kind === 'note_create') {
      const draft = pendingRef.current.find((item) => item.id === operation.id)
      const note = draft?.kind === 'note_create' ? draft.note : operation.note
      const fields = await noteCloudFields(note)
      const server = await cloudApi.createNote({
        book_id: note.bookId,
        client_note_id: note.clientNoteId || note.id,
        type: noteTypeToServer[note.type],
        content: note.content,
        quote: note.quote,
        ...fields,
      })
      const current = notesRef.current.find((item) => item.id === note.id)
      if (!current) {
        enqueue({ id: createOperationId(), kind: 'note_delete', clientId: note.id, serverId: server.id, expectedVersion: server.version })
        return
      }
      const hasLaterUpdate = pendingRef.current.some((item) => item.kind === 'note_update' && item.clientId === note.id)
      updateNotes((previous) => previous.map((item) => item.id === note.id ? {
        ...item, serverId: server.id, version: Math.max(item.version || 0, server.version),
        syncStatus: hasPendingNoteOperation(note.id, operation.id) ? 'pending' : 'synced',
      } : item))
      if (current.content !== server.content && !hasLaterUpdate) {
        updateNotes((previous) => previous.map((item) => item.id === note.id ? { ...item, version: server.version + 1, syncStatus: 'pending' } : item))
        enqueue({ id: createOperationId(), kind: 'note_update', clientId: note.id, serverId: server.id, content: current.content, expectedVersion: server.version })
      }
      return
    }
    if (operation.kind === 'note_update') {
      const server = await cloudApi.updateNote(operation.serverId, operation.content, operation.expectedVersion)
      updateNotes((previous) => previous.map((note) => note.id === operation.clientId ? {
        ...note, serverId: server.id, version: Math.max(note.version || 0, server.version),
        syncStatus: hasPendingNoteOperation(operation.clientId, operation.id) ? 'pending' : 'synced',
      } : note))
      return
    }
    if (operation.kind === 'note_delete') {
      await cloudApi.deleteNote(operation.serverId, operation.expectedVersion)
      return
    }
    if (operation.kind === 'reading') {
      const anchor = await resolveServerAnchor(operation.bookId, operation.anchor)
      const input: ReadingWriteInput = {
        operation_id: operation.operationId,
        device_id: getDeviceId(),
        sequence: operation.sequence,
        expected_version: operation.expectedVersion,
        expected_activity_version: operation.expectedActivityVersion,
        book_id: operation.bookId,
        mode: 'primary',
        intent: operation.intent === 'continue_here' ? 'continue_here' : undefined,
        anchor,
        max_position: readingProgressRef.current[operation.bookId] || 0,
      }
      const result = await cloudApi.putReading(input)
      updateActivityVersion(result.activity_version || 0)
      updateReadingPositions((previous) => {
        const current = previous[operation.bookId]
        if (!current) return previous
        return { ...previous, [operation.bookId]: { ...current, version: Math.max(current.version, result.version) } }
      })
      return
    }
    const insightItems = await getInsights(operation.bookId)
    const insight = insightItems.find((item) => item.order === operation.index + 1)
    if (!insight) throw new ApiError(0, 'CONTENT_NOT_PUBLISHED', '这个观点尚未发布到云端，本机位置会继续保留')
    const result = await cloudApi.putInsight({
      operation_id: operation.operationId,
      device_id: getDeviceId(),
      sequence: operation.sequence,
      expected_version: operation.expectedVersion,
      expected_activity_version: operation.expectedActivityVersion,
      book_id: operation.bookId,
      insight_id: insight.id,
      mode: 'primary',
    })
    updateActivityVersion(result.activity_version || 0)
    updateInsightPositions((previous) => {
      const current = previous[operation.bookId]
      if (!current) return previous
      return { ...previous, [operation.bookId]: { ...current, version: Math.max(current.version, result.version) } }
    })
  }

  const flushPending = async () => {
    if (!user || !cloudReady || flushingRef.current) return
    flushingRef.current = true
    setSyncStatus('syncing')
    setSyncMessage('正在同步本机修改…')
    while (pendingRef.current.length) {
      const operation = pendingRef.current[0]
      try {
        await sendOperation(operation)
        updatePending((previous) => previous.filter((item) => item.id !== operation.id))
      } catch (error) {
        if (!mountedRef.current) break
        const conflict = error instanceof ApiError && error.status === 409
        setSyncStatus(conflict ? 'conflict' : 'pending')
        setSyncMessage(conflict ? '另一设备已更新云端；本机修改仍保留，请核对后重试' : '已存本机，等待同步')
        showToast(conflict ? '检测到云端更新，本机修改尚未覆盖云端' : '已存本机，等待同步')
        break
      }
    }
    flushingRef.current = false
    if (!mountedRef.current) return
    if (!pendingRef.current.length) {
      updateNotes((previous) => previous.map((note) => note.syncStatus === 'pending' ? { ...note, syncStatus: 'synced' } : note))
      setSyncStatus('synced')
      setSyncMessage('账号数据已同步')
    }
  }

  useEffect(() => {
    if (user && cloudReady && pendingOperations.length) void flushPending()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudReady, pendingOperations, user?.id])

  const syncNow = async () => {
    if (!user) return
    if (pendingRef.current.length) await flushPending()
    else await loadCloud()
  }

  const addToShelf = (bookId: string) => {
    const status = shelf[bookId] || 'want'
    setShelf((previous) => ({ ...previous, [bookId]: previous[bookId] || 'want' }))
    if (user) enqueue({ id: createOperationId(), kind: 'shelf_put', bookId, status })
    showToast(user ? '已加入书架，正在同步' : '已加入书架，随时可以接着读')
  }

  const removeFromShelf = (bookId: string) => {
    setShelf((previous) => {
      const next = { ...previous }
      delete next[bookId]
      return next
    })
    if (user) enqueue({ id: createOperationId(), kind: 'shelf_delete', bookId })
    showToast('已移出书架，笔记与阅读记录仍保留')
  }

  const setShelfStatus = (bookId: string, status: ShelfStatus) => {
    setShelf((previous) => ({ ...previous, [bookId]: status }))
    if (user) enqueue({ id: createOperationId(), kind: 'shelf_put', bookId, status })
    showToast('书架状态已更新')
  }

  const addNote = (input: Omit<Note, 'id' | 'createdAt'>) => {
    const id = crypto.randomUUID()
    const note: Note = { ...input, id, clientNoteId: id, createdAt: '刚刚', version: 0, syncStatus: user ? 'pending' : undefined }
    updateNotes((previous) => [note, ...previous])
    if (user) {
      enqueue({ id: createOperationId(), kind: 'note_create', note })
      showToast('笔记已保存，正在同步')
    } else {
      showToast('笔记已保存在本机，仅自己可见')
    }
  }

  const updateNote = (id: string, content: string) => {
    const note = notesRef.current.find((item) => item.id === id)
    if (!note) return
    updateNotes((previous) => previous.map((item) => item.id === id ? {
      ...item, content, createdAt: '刚刚编辑', version: item.serverId ? (item.version || 0) + 1 : item.version,
      syncStatus: user ? 'pending' : undefined,
    } : note))
    if (user) {
      if (note.serverId) {
        enqueue({ id: createOperationId(), kind: 'note_update', clientId: id, serverId: note.serverId, content, expectedVersion: note.version || 1 })
      } else {
        updatePending((previous) => previous.map((operation) => operation.kind === 'note_create' && operation.note.id === id ? { ...operation, note: { ...operation.note, content } } : operation))
      }
    }
    showToast(user ? '修改已保存，正在同步' : '笔记修改已保存在本机')
  }

  const deleteNote = (id: string) => {
    const note = notesRef.current.find((item) => item.id === id)
    updateNotes((previous) => previous.filter((item) => item.id !== id))
    if (user && note) {
      if (note.serverId) {
        enqueue({ id: createOperationId(), kind: 'note_delete', clientId: id, serverId: note.serverId, expectedVersion: note.version || 1 })
      } else {
        updatePending((previous) => previous.filter((operation) => !(operation.kind === 'note_create' && operation.note.id === id)))
      }
    }
    showToast('笔记已删除')
  }

  const setReadingProgress = (bookId: string, value: number) => {
    setReadingProgressState((previous) => ({ ...previous, [bookId]: Math.max(previous[bookId] || 0, value) }))
    setFurthestProgress((previous) => ({ ...previous, [bookId]: Math.max(previous[bookId] || 0, value) }))
  }

  const saveReadingPosition = (bookId: string, anchor: ReadingAnchor, intent: 'primary' | 'continue_here' = 'primary') => {
    const now = new Date().toISOString()
    const expectedVersion = readingPositionsRef.current[bookId]?.version || 0
    const chapterCount = chapterListFor(bookId).length
    const percent = Math.round(((anchor.chapterIndex + 0.1) / chapterCount) * 100)
    updateReadingPositions((previous) => ({ ...previous, [bookId]: { anchor, version: expectedVersion + 1, updatedAt: now } }))
    setReadingProgressState((previous) => ({ ...previous, [bookId]: percent }))
    readingProgressRef.current = { ...readingProgressRef.current, [bookId]: percent }
    setFurthestProgress((previous) => ({ ...previous, [bookId]: Math.max(previous[bookId] || 0, percent) }))
    setLastActivity({ kind: 'reading', bookId, label: anchor.label, path: `/reader/${bookId}?chapter=${anchor.chapterIndex}&block=${encodeURIComponent(anchor.blockId)}&offset=${anchor.offset}`, updatedAt: now })
    if (user) {
      const expectedActivityVersion = activityVersionRef.current
      updateActivityVersion(expectedActivityVersion + 1)
      enqueue({ id: createOperationId(), kind: 'reading', bookId, anchor, intent, operationId: createOperationId(), sequence: nextSequence(), expectedVersion, expectedActivityVersion })
    }
    if (intent === 'continue_here') showToast('已设为原文续读起点，精读位置保持不变')
  }

  const saveInsightPosition = (bookId: string, index: number) => {
    const now = new Date().toISOString()
    const expectedVersion = insightPositionsRef.current[bookId]?.version || 0
    updateInsightPositions((previous) => ({ ...previous, [bookId]: { index, version: expectedVersion + 1, updatedAt: now } }))
    setLastActivity({ kind: 'insights', bookId, label: `第 ${index + 1} 个观点`, path: `/insights/${bookId}?point=${index + 1}`, updatedAt: now })
    if (user) {
      const expectedActivityVersion = activityVersionRef.current
      updateActivityVersion(expectedActivityVersion + 1)
      enqueue({ id: createOperationId(), kind: 'insight', bookId, index, operationId: createOperationId(), sequence: nextSequence(), expectedVersion, expectedActivityVersion })
    }
  }

  const toggleInsightFavorite = (insightId: string) => {
    setFavoriteInsights((previous) => previous.includes(insightId) ? previous.filter((id) => id !== insightId) : [...previous, insightId])
  }

  const toggleCompleteNode = (nodeId: string) => {
    setCompletedNodes((previous) => previous.includes(nodeId) ? previous.filter((id) => id !== nodeId) : [...previous, nodeId])
    showToast(completedNodes.includes(nodeId) ? '已取消完成标记' : '已标记完成，又前进了一小步')
  }

  const toggleBookmark = (chapterId: string) => {
    setBookmarks((previous) => previous.includes(chapterId) ? previous.filter((id) => id !== chapterId) : [...previous, chapterId])
    showToast(bookmarks.includes(chapterId) ? '书签已移除' : '已添加书签')
  }

  const saveQuizScore = (quizId: string, score: number) => {
    setQuizBest((previous) => ({ ...previous, [quizId]: Math.max(previous[quizId] || 0, score) }))
    if (score >= 80 && !rewarded[quizId]) {
      setXp((previous) => previous + 10)
      setRewarded((previous) => ({ ...previous, [quizId]: true }))
    }
  }

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      audio.play().then(() => {
        setIsPlaying(true)
        setHasStartedAudio(true)
        setLastActivity({ kind: 'listening', bookId: 'awakening', label: '为什么我们总是焦虑？', path: '/lesson/awakening', updatedAt: new Date().toISOString() })
      }).catch(() => showToast('音频暂时无法播放，请重试'))
    } else {
      audio.pause()
      setIsPlaying(false)
    }
  }

  const seek = (value: number) => {
    if (!audioRef.current) return
    audioRef.current.currentTime = value
    setCurrentTime(value)
  }

  const skip = (seconds: number) => seek(Math.min(duration, Math.max(0, currentTime + seconds)))
  const changeRate = (rate: number) => {
    setPlaybackRate(rate)
    if (audioRef.current) audioRef.current.playbackRate = rate
  }

  return (
    <AppContext.Provider value={{
      user, syncStatus, syncMessage, pendingCount: pendingOperations.length,
      shelf, notes, readingProgress, furthestProgress, readingPositions, insightPositions, lastActivity,
      favoriteInsights, completedNodes, bookmarks, quizBest, xp, rewarded, toast,
      isPlaying, hasStartedAudio, currentTime, duration, playbackRate,
      showToast, signIn, signUp, signOut, syncNow,
      addToShelf, removeFromShelf, setShelfStatus, addNote, updateNote, deleteNote,
      setReadingProgress, saveReadingPosition, saveInsightPosition, toggleInsightFavorite,
      toggleCompleteNode, toggleBookmark, saveQuizScore, togglePlay, seek, skip, changeRate,
    }}>
      {children}
      <audio
        ref={audioRef}
        src="/audio/reading-sample.wav"
        preload="metadata"
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime
          setCurrentTime(time)
          try { localStorage.setItem(storageKey('iread-audio-position'), String(time)) } catch { /* Keep playback usable without storage. */ }
        }}
        onLoadedMetadata={(event) => {
          const audio = event.currentTarget
          setDuration(audio.duration || 72)
          const saved = Number(localStorage.getItem(storageKey('iread-audio-position')) || 0)
          if (saved > 0 && saved < audio.duration) {
            audio.currentTime = saved
            setCurrentTime(saved)
          }
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onEnded={() => setIsPlaying(false)}
      />
    </AppContext.Provider>
  )
}

// Provider and its consumer hook intentionally share the private context.
// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
