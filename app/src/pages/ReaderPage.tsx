import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, Bookmark, Check, CheckCircle2, ChevronLeft, ChevronRight, FileSearch, FileText, Headphones, Lightbulb, List, Map, NotebookPen, RotateCcw, Settings2, Share2, X } from 'lucide-react'
import { books, chapters, readerParagraphs } from '../data'
import { sampleChapters, type ReaderBlock } from '../v2Data'
import { NoteDialog, ShareDialog } from '../components/Common'
import SourcePreview from '../components/SourcePreview'
import { useApp } from '../store'

type ReaderTheme = 'light' | 'eye' | 'dark'

const defaultSettings = { fontSize: 18, lineHeight: 1.8, theme: 'light' as ReaderTheme }

function codePointSlice(text: string, start?: number, end?: number) {
  return Array.from(text).slice(start, end).join('')
}

export default function ReaderPage() {
  const { id = 'awakening' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const {
    readingPositions, saveReadingPosition, completedNodes, toggleCompleteNode,
    bookmarks, toggleBookmark, showToast, user,
  } = useApp()
  const isSample = id === 'sunk-cost'
  const savedPosition = readingPositions[id]
  const chapterList = isSample ? sampleChapters : chapters
  const initialChapter = Math.min(chapterList.length - 1, Math.max(0, Number(searchParams.get('chapter') ?? savedPosition?.anchor.chapterIndex ?? 0)))
  const [chapterIndex, setChapterIndex] = useState(initialChapter)
  const [settings, setSettings] = useState<typeof defaultSettings>(() => {
    try {
      const saved = localStorage.getItem('iread-reader-settings-v2')
      return saved ? { ...defaultSettings, ...(JSON.parse(saved) as Partial<typeof defaultSettings>) } : defaultSettings
    } catch {
      return defaultSettings
    }
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tocOpen, setTocOpen] = useState(false)
  const [selection, setSelection] = useState('')
  const [selectionBlock, setSelectionBlock] = useState('')
  const [sourceOpen, setSourceOpen] = useState(false)
  const [continued, setContinued] = useState(false)
  const articleRef = useRef<HTMLElement>(null)
  const restoringRef = useRef(true)
  const savePositionRef = useRef(saveReadingPosition)
  savePositionRef.current = saveReadingPosition

  const book = books.find((item) => item.id === id) || books[0]
  const chapter = chapterList[chapterIndex]
  const blocks: ReaderBlock[] = isSample
    ? sampleChapters[chapterIndex].blocks
    : readerParagraphs.map((text, index) => ({ id: `${chapter.id}-p${index}`, text }))
  const mode = searchParams.get('mode') === 'lookup' ? 'lookup' : 'primary'
  const fromInsights = searchParams.get('from') === 'insights'
  const sourcePoint = Number(searchParams.get('point') || 0)
  const targetBlock = searchParams.get('block') || ''
  const nodeId = chapterIndex < 3 ? 'n1' : chapterIndex < 5 ? 'n4' : 'n5'
  const completed = completedNodes.includes(nodeId)
  const isDark = settings.theme === 'dark'

  useEffect(() => {
    try { localStorage.setItem('iread-reader-settings-v2', JSON.stringify(settings)) } catch { /* Settings remain active for this session. */ }
  }, [settings])

  useEffect(() => {
    restoringRef.current = true
    const frame = requestAnimationFrame(() => {
      const block = searchParams.get('block')
      if (block) document.querySelector(`[data-block-id="${CSS.escape(block)}"]`)?.scrollIntoView({ block: 'center' })
      else window.scrollTo({ top: 0, behavior: 'auto' })
      window.setTimeout(() => { restoringRef.current = false }, 500)
    })
    return () => cancelAnimationFrame(frame)
    // Programmatic restoration must never write a new reading position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex, id])

  const captureVisibleBlock = useCallback(() => {
    const elements = articleRef.current?.querySelectorAll<HTMLElement>('[data-block-id]')
    if (!elements?.length) return ''
    const threshold = isDark ? 150 : 140
    for (const element of elements) {
      if (element.getBoundingClientRect().bottom > threshold) return element.dataset.blockId || ''
    }
    return elements[elements.length - 1].dataset.blockId || ''
  }, [isDark])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      if (mode !== 'primary' || restoringRef.current || sourceOpen) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        if (mode !== 'primary' || restoringRef.current || sourceOpen) return
        const blockId = captureVisibleBlock()
        if (!blockId) return
        savePositionRef.current(id, { chapterId: chapter.id, chapterIndex, blockId, offset: 0, label: chapter.title })
      }, 15000)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (timer) clearTimeout(timer)
    }
  }, [captureVisibleBlock, chapter.id, chapter.title, chapterIndex, id, mode, sourceOpen])

  const updateParams = (updates: Record<string, string>) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      Object.entries(updates).forEach(([key, value]) => next.set(key, value))
      return next
    })
  }

  const changeChapter = (index: number) => {
    const next = Math.min(chapterList.length - 1, Math.max(0, index))
    const targetChapter = chapterList[next]
    const firstBlock = isSample ? sampleChapters[next].blocks[0].id : `${targetChapter.id}-p0`
    if (mode === 'primary') {
      saveReadingPosition(id, { chapterId: targetChapter.id, chapterIndex: next, blockId: firstBlock, offset: 0, label: targetChapter.title })
    }
    setChapterIndex(next)
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      params.set('chapter', String(next))
      params.delete('block')
      params.delete('offset')
      params.delete('start')
      params.delete('end')
      return params
    })
    setTocOpen(false)
    setSelection('')
  }

  const captureSelection = () => {
    window.setTimeout(() => {
      const selectedObject = window.getSelection()
      const selected = selectedObject?.toString().trim() || ''
      if (selected.length > 1) {
        const node = selectedObject?.anchorNode
        const element = node instanceof HTMLElement ? node : node?.parentElement
        setSelectionBlock(element?.closest<HTMLElement>('[data-block-id]')?.dataset.blockId || '')
        setSelection(selected.slice(0, 240))
      }
    }, 0)
  }

  const continueHere = () => {
    const blockId = targetBlock || captureVisibleBlock() || blocks[0].id
    saveReadingPosition(id, {
      chapterId: chapter.id,
      chapterIndex,
      blockId,
      offset: Number(searchParams.get('offset') || searchParams.get('start') || 0),
      label: chapter.title,
    }, 'continue_here')
    setContinued(true)
    updateParams({ mode: 'primary' })
  }

  const returnFromHeader = () => {
    if (fromInsights) navigate(`/insights/${id}?point=${sourcePoint || 1}`)
    else navigate(`/book/${id}`)
  }

  const openSource = () => {
    const blockId = selectionBlock || targetBlock
    if (blockId !== 'S03') {
      showToast('暂时无法定位这一段，已保留当前阅读位置')
      return
    }
    setSourceOpen(true)
  }

  const closeSource = useCallback(() => setSourceOpen(false), [])

  const preserveSentence = (update: () => void) => {
    const visible = captureVisibleBlock()
    restoringRef.current = true
    update()
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (visible) document.querySelector(`[data-block-id="${CSS.escape(visible)}"]`)?.scrollIntoView({ block: 'center' })
        window.setTimeout(() => { restoringRef.current = false }, 400)
      })
    })
  }

  const renderBlock = (block: ReaderBlock) => {
    if (block.id !== targetBlock || !searchParams.has('start')) return block.text
    const start = Number(searchParams.get('start'))
    const end = Number(searchParams.get('end'))
    return <>{codePointSlice(block.text, 0, start)}<mark className="rounded bg-[#ead79d] px-0.5 text-inherit" data-quote-anchor>{codePointSlice(block.text, start, end)}</mark>{codePointSlice(block.text, end)}</>
  }

  const rootTheme = isDark ? 'bg-[#202923] text-[#d9e0d7]' : settings.theme === 'eye' ? 'bg-[#f0f4ea] text-[#293a32]' : 'bg-[#fbfcf9] text-[#293a32]'
  const muted = isDark ? 'text-[#a5b1a7]' : 'text-[#6f7e74]'

  return (
    <div className={`min-h-[calc(100dvh-72px)] transition-colors ${rootTheme}`}>
      <header className={`sticky top-0 z-30 flex h-16 items-center gap-1 border-b px-2 backdrop-blur-lg sm:px-4 ${isDark ? 'border-[#37443b] bg-[#202923]/95' : 'border-[#e1e5de] bg-[#fbfcf9]/95'}`}>
        <button onClick={returnFromHeader} className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition ${isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`} aria-label={fromInsights ? '返回原观点' : '返回书籍详情'}><ArrowLeft size={20} /></button>
        <button onClick={() => setTocOpen(true)} className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full xl:hidden ${isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`} aria-label="打开目录"><List size={19} /></button>
        <div className="min-w-0 flex-1 px-1 text-center sm:px-4"><h2 className="truncate font-serif text-sm font-semibold sm:text-base">{book.title}</h2><p className={`mt-0.5 hidden truncate text-xs sm:block ${muted}`}>{chapter.title}</p></div>
        <button onClick={() => toggleBookmark(chapter.id)} className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full ${bookmarks.includes(chapter.id) ? 'text-[#a56a39]' : isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`} aria-label={bookmarks.includes(chapter.id) ? '移除书签' : '添加书签'}><Bookmark size={19} fill={bookmarks.includes(chapter.id) ? 'currentColor' : 'none'} /></button>
        <ShareDialog title={`${book.title} · ${chapter.title}`} description="我正在读这一章，邀你一起读原文、写心得。" trigger={<button className={`hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full sm:flex ${isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`} aria-label="分享章节"><Share2 size={18} /></button>} />
        <div className="relative">
          <button onClick={() => setSettingsOpen((value) => !value)} className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full ${settingsOpen ? 'bg-[#dfe8dc] text-[#245746]' : isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`} aria-label="阅读设置" aria-expanded={settingsOpen}><Settings2 size={19} /></button>
          {settingsOpen && <div className={`absolute right-0 top-13 w-[min(330px,calc(100vw-24px))] rounded-2xl border p-5 shadow-xl ${isDark ? 'border-[#465248] bg-[#2b352e]' : 'border-[#dfe4dc] bg-[#fbfcf9] text-[#293a32]'}`} role="dialog" aria-label="阅读设置">
            <div className="flex items-center justify-between"><h3 className="font-serif font-semibold">阅读设置</h3><button onClick={() => setSettingsOpen(false)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[#e7ece5]" aria-label="关闭设置"><X size={17} /></button></div>
            <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm">字号</span><div className="flex items-center gap-2"><button onClick={() => preserveSentence(() => setSettings((value) => ({ ...value, fontSize: Math.max(16, value.fontSize - 1) })))} disabled={settings.fontSize <= 16} className="h-11 w-11 cursor-pointer rounded-lg border border-[#cfd8ce] disabled:cursor-not-allowed disabled:opacity-40" aria-label="减小字号">A−</button><span className="w-9 text-center text-sm tabular-nums">{settings.fontSize}</span><button onClick={() => preserveSentence(() => setSettings((value) => ({ ...value, fontSize: Math.min(36, value.fontSize + 1) })))} disabled={settings.fontSize >= 36} className="h-11 w-11 cursor-pointer rounded-lg border border-[#cfd8ce] disabled:cursor-not-allowed disabled:opacity-40" aria-label="增大字号">A+</button></div></div>
            <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm">行距</span><div className="flex gap-1 rounded-lg bg-[#e9ede6] p-1">{[{ value: 1.6, label: '紧凑' }, { value: 1.8, label: '舒适' }, { value: 2.1, label: '宽松' }].map((item) => <button key={item.value} onClick={() => preserveSentence(() => setSettings((value) => ({ ...value, lineHeight: item.value })))} className={`min-h-11 cursor-pointer rounded-md px-3 text-xs ${settings.lineHeight === item.value ? 'bg-[#fbfcf9] font-medium text-[#245746] shadow-sm' : 'text-[#52665a]'}`}>{item.label}</button>)}</div></div>
            <div className="mt-4"><span className="text-sm">阅读主题</span><div className="mt-2 grid grid-cols-3 gap-2">{[{ value: 'light' as const, label: '浅色' }, { value: 'eye' as const, label: '护眼' }, { value: 'dark' as const, label: '深色' }].map((item) => <button key={item.value} onClick={() => preserveSentence(() => setSettings((value) => ({ ...value, theme: item.value })))} className={`min-h-11 cursor-pointer rounded-lg border text-xs ${settings.theme === item.value ? 'border-[#4c7862] bg-[#e7eee6] text-[#245746]' : 'border-[#cfd8ce]'}`}>{item.label}</button>)}</div></div>
            <button onClick={() => preserveSentence(() => setSettings(defaultSettings))} className="mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm text-[#587063] hover:bg-[#e9ede6]"><RotateCcw size={15} />恢复默认</button>
          </div>}
        </div>
      </header>

      {fromInsights && <section className={`sticky top-16 z-20 border-b px-4 py-3 ${isDark ? 'border-[#3c493f] bg-[#29362e]' : 'border-[#dbe4d7] bg-[#eaf0e5]'}`} aria-label="查证状态">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center gap-2 text-sm">
          <FileSearch size={17} className="shrink-0 text-[#52715e]" />
          <div className="min-w-0 flex-1"><strong>{mode === 'lookup' ? '临时查证' : continued ? '已从这里继续读' : '正在阅读'}</strong><p className={`mt-0.5 text-xs ${muted}`}>{mode === 'lookup' ? '停留、滚动或查看原页都不会改变原文续读位置。' : '原文位置已更新，精读仍停留在原观点。'}</p></div>
          {mode === 'lookup' && <button onClick={continueHere} className="min-h-11 cursor-pointer rounded-xl bg-[#245746] px-4 text-sm font-medium text-white">从这里继续读</button>}
          <button onClick={returnFromHeader} className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-medium text-[#365f4c] hover:bg-[#dce6d8]">返回第 {sourcePoint || 1} 个观点</button>
        </div>
      </section>}

      <div className="mx-auto flex max-w-[1320px]">
        <aside className={`sticky top-[136px] hidden h-[calc(100dvh-160px)] w-64 shrink-0 overflow-y-auto border-r px-5 py-7 xl:block ${isDark ? 'border-[#37443b]' : 'border-[#e6e9e3]'}`}>
          <p className={`mb-4 text-xs font-medium tracking-wider ${muted}`}>本书目录</p>
          <div className="space-y-1">{chapterList.map((item, index) => <button key={item.id} onClick={() => changeChapter(index)} className={`min-h-11 w-full cursor-pointer rounded-xl px-3 py-3 text-left text-sm leading-5 transition ${index === chapterIndex ? isDark ? 'bg-[#35433a] text-[#edf2e9]' : 'bg-[#e8eee6] font-medium text-[#245746]' : isDark ? 'text-[#a9b4ab] hover:bg-[#2c362f]' : 'text-[#6b7970] hover:bg-[#f0f2ed]'}`}><span className="mr-2 text-xs opacity-60">{String(index + 1).padStart(2, '0')}</span>{item.title.replace(/^第.章 /, '')}</button>)}</div>
          <button onClick={() => navigate(`/map/${id}`)} className={`mt-6 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-sm ${isDark ? 'text-[#a9b4ab] hover:bg-[#2c362f]' : 'text-[#5f7166] hover:bg-[#edf1e9]'}`}><Map size={16} />返回阅读地图</button>
        </aside>

        <article ref={articleRef} className="min-w-0 flex-1 px-5 py-8 sm:px-10 sm:py-12 lg:px-16">
          <div className="mx-auto max-w-[760px]">
            <div className={`mb-8 flex items-center gap-3 text-xs ${muted}`}><span>{chapter.unit}</span><span>·</span><span>{chapter.duration}</span><span className="ml-auto shrink-0">第 {chapterIndex + 1} / {chapterList.length} 章</span></div>
            <h1 className="font-serif text-[30px] font-semibold leading-snug sm:text-[38px]">{chapter.title}</h1>
            <p className={`mt-5 border-b pb-8 font-serif text-base leading-8 ${isDark ? 'border-[#3b473e]' : 'border-[#e3e7e0]'} ${muted}`}>{isSample ? '把已经发生的选择和仍然拥有的时间分开，看看下一步可以怎样安排。' : '本章导读：从理解自己的运行规律开始，找到可以轻松启动、持续实践的改变方式。'}</p>
            <div className="reader-content mt-9 font-serif" onMouseUp={captureSelection} onPointerUp={captureSelection} style={{ fontSize: `${settings.fontSize}px`, lineHeight: settings.lineHeight }}>
              {blocks.map((block) => <p key={block.id} data-block-id={block.id} className="mb-[1.4em] scroll-mt-40 last:mb-0">{renderBlock(block)}</p>)}
            </div>
            {isSample && chapterIndex === 1 && <div className={`mt-8 flex flex-wrap items-center gap-3 rounded-2xl p-4 ${isDark ? 'bg-[#2a352d]' : 'bg-[#edf1e9]'}`}><FileSearch size={19} className="text-[#4b6f5b]" /><div className="min-w-0 flex-1 text-sm"><strong>这一段的来源跨越两页</strong><p className={`mt-1 text-xs ${muted}`}>可核对 PDF 第 12、13 页的对应区域。</p></div><button onClick={() => { setSelectionBlock('S03'); setSourceOpen(true) }} className="min-h-11 cursor-pointer rounded-xl border border-[#b8c8b9] px-4 text-sm font-medium text-[#315b49]">查看原页</button></div>}
            <div className={`mt-12 rounded-2xl p-5 ${isDark ? 'bg-[#2a352d]' : 'bg-[#edf1e9]'}`}>
              <div className="flex items-start gap-3"><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${isDark ? 'bg-[#b3cbaa]' : 'bg-[#4c755f]'}`} /><div><h3 className="font-serif font-semibold">停下来，想一想</h3><p className={`mt-2 text-sm leading-7 ${muted}`}>{isSample ? '如果不考虑已经付过的钱，你最想把下一个周六交给哪一件事？' : '今天有哪些“看似忙碌”的事情，其实是在帮助你逃避真正重要的任务？可以写下一句最真实的观察。'}</p></div></div>
              <NoteDialog bookId={id} chapter={chapter.title} type="原文心得" trigger={<button className={`mt-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-medium ${isDark ? 'bg-[#3b493e] text-[#e1e9de]' : 'bg-[#fbfcf9] text-[#315c49] hover:bg-white'}`}><NotebookPen size={16} />写下我的想法</button>} />
            </div>
            <div className={`mt-10 flex flex-col items-center border-t pt-8 ${isDark ? 'border-[#3b473e]' : 'border-[#e1e6df]'}`}>
              <button onClick={() => toggleCompleteNode(nodeId)} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl px-6 font-medium ${completed ? 'bg-[#dfeade] text-[#32624c]' : 'bg-[#245746] text-white hover:bg-[#1c493a]'}`}>{completed ? <CheckCircle2 size={19} /> : <Check size={19} />}{completed ? '已标记读完' : '我读完了这一章'}</button>
              <p className={`mt-3 text-xs ${muted}`}>完成状态由你主动标记{user ? '，阅读位置会同步到账号' : '，当前记录仅保存在本机'}</p>
            </div>
            <div className="mt-10 flex items-center justify-between gap-3">
              <button onClick={() => changeChapter(chapterIndex - 1)} disabled={chapterIndex === 0} className={`flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm disabled:cursor-not-allowed disabled:opacity-35 sm:px-4 ${isDark ? 'hover:bg-[#303b33]' : 'hover:bg-[#edf1e9]'}`}><ChevronLeft size={17} />上一章</button>
              <button onClick={() => changeChapter(chapterIndex + 1)} disabled={chapterIndex === chapterList.length - 1} className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm font-medium text-[#3a6a54] hover:bg-[#edf1e9] disabled:cursor-not-allowed disabled:opacity-35 sm:px-4">下一章<ChevronRight size={17} /></button>
            </div>
          </div>
        </article>

        <aside className={`sticky top-[136px] hidden h-[calc(100dvh-160px)] w-60 shrink-0 overflow-y-auto border-l px-5 py-8 2xl:block ${isDark ? 'border-[#37443b]' : 'border-[#e6e9e3]'}`}>
          <p className={`text-xs font-medium tracking-wider ${muted}`}>本章大纲</p>
          <ol className={`mt-4 space-y-4 border-l pl-4 text-sm leading-6 ${isDark ? 'border-[#526056] text-[#b0bcb1]' : 'border-[#d8e0d6] text-[#5f7166]'}`}>{isSample ? <><li>看见收据之外的选择</li><li>写出可行的替代方案</li><li>用一次试拍获得反馈</li></> : <><li>理解大脑的省力偏好</li><li>降低行动的启动阻力</li><li>建立专注与休息的节奏</li><li>让知识进入真实生活</li></>}</ol>
          {isSample ? <button onClick={() => navigate(`/insights/${id}?point=${sourcePoint || 1}`)} className={`mt-8 w-full cursor-pointer rounded-2xl p-4 text-left ${isDark ? 'bg-[#303c33]' : 'bg-[#edf1e9] hover:bg-[#e5ece2]'}`}><Lightbulb size={19} className="text-[#47725b]" /><h3 className="mt-3 font-serif text-sm font-semibold">回到精读</h3><p className={`mt-1 text-xs leading-5 ${muted}`}>5 个问题，重新看清你的选择</p><span className="mt-3 flex items-center gap-1 text-xs font-medium text-[#3d6d55]">查看观点<ArrowRight size={13} /></span></button> : <button onClick={() => navigate(`/lesson/${id}`)} className={`mt-8 w-full cursor-pointer rounded-2xl p-4 text-left ${isDark ? 'bg-[#303c33]' : 'bg-[#edf1e9] hover:bg-[#e5ece2]'}`}><Headphones size={19} className="text-[#47725b]" /><h3 className="mt-3 font-serif text-sm font-semibold">相关讲解</h3><p className={`mt-1 text-xs leading-5 ${muted}`}>认识大脑：为什么知易行难</p><span className="mt-3 flex items-center gap-1 text-xs font-medium text-[#3d6d55]">现在收听<ArrowRight size={13} /></span></button>}
        </aside>
      </div>

      {tocOpen && <div className="fixed inset-0 z-50 bg-[#17251e]/45" onClick={() => setTocOpen(false)} role="presentation"><aside className={`h-full w-[min(340px,88vw)] overflow-y-auto p-5 shadow-2xl ${isDark ? 'bg-[#202923]' : 'bg-[#fbfcf9]'}`} onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="章节目录"><div className="mb-5 flex items-center justify-between"><h2 className="font-serif text-xl font-semibold">本书目录</h2><button onClick={() => setTocOpen(false)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[#edf1e9]" aria-label="关闭目录"><X size={20} /></button></div>{chapterList.map((item, index) => <button key={item.id} onClick={() => changeChapter(index)} className={`mb-1 min-h-14 w-full cursor-pointer rounded-xl px-4 py-3 text-left text-sm ${index === chapterIndex ? 'bg-[#e8eee6] font-medium text-[#245746]' : isDark ? 'text-[#b0bcb1]' : 'text-[#5f7166]'}`}>{item.title}</button>)}<button onClick={() => navigate(`/map/${id}`)} className="mt-4 flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-xl px-4 text-sm"><Map size={16} />返回阅读地图</button></aside></div>}

      {selection && <div className={`fixed bottom-24 left-1/2 z-40 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-2xl border p-2 shadow-2xl lg:bottom-8 ${isDark ? 'border-[#536258] bg-[#303b33]' : 'border-[#d9e1d7] bg-[#fbfcf9]'}`}><span className={`hidden max-w-40 truncate px-3 text-xs sm:block ${muted}`}>已选：“{selection}”</span>{isSample && <button onClick={openSource} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm text-[#365f4c] hover:bg-[#e9ede6]"><FileSearch size={16} />查看原页</button>}<NoteDialog bookId={id} chapter={chapter.title} quote={selection} type="原文划线" trigger={<button className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#245746] px-4 text-sm text-white"><FileText size={16} />写想法</button>} /><button onClick={() => { setSelection(''); window.getSelection()?.removeAllRanges() }} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[#e9ede6]" aria-label="取消选中"><X size={17} /></button></div>}
      {sourceOpen && <SourcePreview onClose={closeSource} />}
    </div>
  )
}
