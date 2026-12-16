import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, BookOpen, Check, ChevronRight, Clock3, Headphones, Map, Plus, Search, Star, TrendingUp } from 'lucide-react'
import { books, categories } from '../data'
import { sampleChapters, sampleInsights } from '../v2Data'
import { BookCover } from '../components/BookCover'
import { ProgressBar } from '../components/Common'
import { useApp } from '../store'

function BookCard({ book }: { book: typeof books[number] }) {
  const navigate = useNavigate()
  const { shelf, addToShelf } = useApp()
  const inShelf = Boolean(shelf[book.id])

  return (
    <article className="group min-w-0">
      <div className="relative mb-4 cursor-pointer overflow-hidden rounded-[4px_14px_14px_4px]" onClick={() => navigate(`/book/${book.id}`)} onKeyDown={(event) => { if (event.key === 'Enter') navigate(`/book/${book.id}`) }} role="link" tabIndex={0} aria-label={`查看${book.title}`}>
        <BookCover book={book} className="transition-transform duration-200 group-hover:-translate-y-1" />
        {book.new && <span className="absolute left-3 top-3 rounded-full bg-[#f7f8f3]/95 px-2.5 py-1 text-[10px] font-semibold text-[#355748] shadow-sm">新书上架</span>}
        <button
          onClick={(event) => { event.stopPropagation(); if (!inShelf) addToShelf(book.id) }}
          className={`absolute bottom-3 right-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full shadow-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] ${inShelf ? 'bg-[#e7eee8] text-[#2f6652]' : 'bg-[#fbfcf9] text-[#2b5947] hover:scale-105'}`}
          aria-label={inShelf ? `${book.title}已在书架` : `将${book.title}加入书架`}
          disabled={inShelf}
        >
          {inShelf ? <Check size={17} /> : <Plus size={18} />}
        </button>
      </div>
      <button onClick={() => navigate(`/book/${book.id}`)} className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#245746]">
        <h3 className="truncate font-serif text-[17px] font-semibold text-[#20382e] transition group-hover:text-[#32705a]">{book.title}</h3>
        <p className="mt-1 truncate text-sm text-[#758078]">{book.author}</p>
      </button>
      <div className="mt-2 flex items-center gap-2 text-xs text-[#7c8780]">
        {book.rating !== '—' && <><span className="flex items-center gap-1 font-medium text-[#9b6b35]"><Star size={12} fill="currentColor" />{book.rating}</span><span>·</span></>}
        <span>{book.category}</span>
        {book.lessons > 0 && <><span>·</span><Headphones size={12} /></>}
      </div>
    </article>
  )
}

export default function DiscoverPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('search') || ''
  const [category, setCategory] = useState('全部')
  const [sort, setSort] = useState<'recommend' | 'latest'>('recommend')
  const { readingProgress, readingPositions, insightPositions, lastActivity, currentTime, duration } = useApp()
  const featured = books.find((book) => book.id === 'awakening') || books[0]
  const resume = lastActivity || { kind: 'reading' as const, bookId: 'awakening', label: '第一章 · 重新认识你自己', path: '/reader/awakening', updatedAt: '' }
  const resumeBook = books.find((book) => book.id === resume.bookId) || featured
  const resumePercent = resume.kind === 'insights'
    ? Math.round((((insightPositions[resume.bookId]?.index || 0) + 1) / sampleInsights.length) * 100)
    : readingProgress[resume.bookId] || 0
  const sampleReading = readingPositions['sunk-cost']
  const sampleInsight = insightPositions['sunk-cost']

  const filteredBooks = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return books.filter((book) => {
      const matchesCategory = category === '全部' || book.categories.includes(category)
      const matchesQuery = !normalized || `${book.title}${book.author}`.toLowerCase().includes(normalized)
      return matchesCategory && matchesQuery
    }).sort((a, b) => sort === 'latest' ? Number(Boolean(b.new)) - Number(Boolean(a.new)) : (Number(b.rating) || 0) - (Number(a.rating) || 0))
  }, [category, query, sort])

  return (
    <div className="mx-auto max-w-[1240px]">
      <section className="relative overflow-hidden rounded-[28px] bg-[#e8eee6] px-6 py-8 sm:px-10 sm:py-10 lg:min-h-[360px] lg:px-14 lg:py-12">
        <div className="hero-orbit" aria-hidden="true" />
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="max-w-xl">
            <div className="mb-5 flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#527061]"><span className="h-px w-7 bg-[#6d8b7b]" />今日宜读书</div>
            <h2 className="font-serif text-[34px] font-semibold leading-[1.3] tracking-tight text-[#193c30] sm:text-[44px]">把读过的书，<br />变成自己的东西。</h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-[#566d61]">读原文、听精读、画地图、写笔记。让每一次阅读，都留下理解与行动的痕迹。</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button onClick={() => navigate(resume.path)} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#245746] px-6 font-medium text-[#f5f8f2] transition hover:bg-[#1b4738] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] active:scale-[0.98]">{resume.kind === 'insights' ? '继续精读' : resume.kind === 'listening' ? '继续听' : '继续读原文'}<ArrowRight size={17} /></button>
              <button onClick={() => navigate('/map/awakening')} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-[#b8c8bb] bg-transparent px-5 font-medium text-[#355a48] transition hover:bg-[#dfe8dc] focus-visible:outline-2 focus-visible:outline-[#245746]"><Map size={17} />查看阅读地图</button>
            </div>
          </div>
          <div className="hidden items-center justify-center gap-7 sm:flex lg:justify-end">
            <div className="relative w-[190px] rotate-[-4deg] xl:w-[210px]">
              <div className="absolute -inset-4 rotate-6 rounded-2xl border border-[#9bafa0]/50" />
              <BookCover book={featured} className="shadow-[12px_20px_35px_rgba(37,63,49,0.2)]" />
            </div>
            <div className="hidden w-36 xl:block">
              <p className="font-serif text-sm leading-7 text-[#4c6659]">“真正的成长，不是知道更多，而是开始用新的方式理解自己。”</p>
              <p className="mt-4 text-xs text-[#6b7f73]">本周编辑推荐</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-[1.4fr_1fr]" aria-label="继续学习">
        <button onClick={() => navigate(resume.path)} className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-[#e1e5de] bg-[#fbfcf9] p-4 text-left transition hover:border-[#b9cabd] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#245746] sm:p-5">
          <BookCover book={resumeBook} className="w-14 shrink-0 rounded-[2px_6px_6px_2px] sm:w-16" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2 text-xs text-[#6d7c73]"><BookOpen size={13} />{resume.kind === 'insights' ? '上次精读' : resume.kind === 'listening' ? '上次听讲' : '上次读到'}</div>
            <h3 className="truncate font-serif text-lg font-semibold">{resumeBook.title}</h3>
            <p className="mt-1 truncate text-xs text-[#718078] sm:text-sm">{resume.label}</p>
            <div className="mt-3 flex items-center gap-3"><ProgressBar value={resumePercent} className="flex-1" /><span className="text-xs font-medium text-[#567063]">{resumePercent}%</span></div>
          </div>
          <ChevronRight size={19} className="shrink-0 text-[#8a958e] transition group-hover:translate-x-1" />
        </button>
        <button onClick={() => navigate('/lesson/awakening')} className="group flex cursor-pointer items-center gap-4 rounded-2xl bg-[#273d35] p-5 text-left text-[#eff4ed] transition hover:bg-[#20372f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#71847a]"><Headphones size={21} /></span>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2 text-xs text-[#b9c8bf]"><Clock3 size={13} />声音精读 · 第 2 讲</div>
            <h3 className="truncate font-serif text-lg font-semibold">为什么我们总是焦虑？</h3>
            <p className="mt-1 text-xs text-[#b9c8bf]">已听 {Math.floor(currentTime / 60)} 分钟 · 共 {Math.ceil(duration / 60)} 分钟</p>
          </div>
          <ChevronRight size={19} className="shrink-0 text-[#b9c8bf] transition group-hover:translate-x-1" />
        </button>
      </section>

      {(sampleReading || sampleInsight) && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#edf1e9] px-4 py-3 text-xs text-[#5f7166]" aria-label="其他进度"><span className="mr-1 font-medium">样书的其他进度</span>{sampleReading && <button onClick={() => navigate(`/reader/sunk-cost?chapter=${sampleReading.anchor.chapterIndex}&block=${sampleReading.anchor.blockId}&offset=${sampleReading.anchor.offset}`)} className="min-h-11 cursor-pointer rounded-xl bg-[#fbfcf9] px-3 text-[#315b49]">原文 · {sampleChapters[sampleReading.anchor.chapterIndex]?.title}</button>}{sampleInsight && <button onClick={() => navigate(`/insights/sunk-cost?point=${sampleInsight.index + 1}`)} className="min-h-11 cursor-pointer rounded-xl bg-[#fbfcf9] px-3 text-[#315b49]">精读 · 第 {sampleInsight.index + 1} 个观点</button>}</div>}

      <section className="mt-12" aria-labelledby="library-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 id="library-title" className="font-serif text-[28px] font-semibold text-[#20382e]">发现一本好书</h2><p className="mt-1 text-sm text-[#748078]">精选值得花时间的内容，慢慢读，认真懂。</p></div>
          <div className="flex rounded-xl bg-[#ebeee8] p-1">
            <button onClick={() => setSort('recommend')} className={`min-h-9 cursor-pointer rounded-lg px-3 text-sm transition focus-visible:outline-2 focus-visible:outline-[#245746] ${sort === 'recommend' ? 'bg-[#fbfcf9] font-medium text-[#294d3e] shadow-sm' : 'text-[#718078]'}`}><TrendingUp size={14} className="mr-1 inline" />推荐</button>
            <button onClick={() => setSort('latest')} className={`min-h-9 cursor-pointer rounded-lg px-3 text-sm transition focus-visible:outline-2 focus-visible:outline-[#245746] ${sort === 'latest' ? 'bg-[#fbfcf9] font-medium text-[#294d3e] shadow-sm' : 'text-[#718078]'}`}>最近上架</button>
          </div>
        </div>

        <div className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          {categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`min-h-10 shrink-0 cursor-pointer rounded-full border px-4 text-sm transition focus-visible:outline-2 focus-visible:outline-[#245746] ${category === item ? 'border-[#2b5c49] bg-[#2b5c49] text-white' : 'border-[#dfe4dc] bg-[#fbfcf9] text-[#63736a] hover:border-[#a9bbaa]'}`}>{item}</button>)}
        </div>

        {query && <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#ebf0e9] px-4 py-3 text-sm text-[#52675b]"><Search size={16} />“{query}”的搜索结果，共 {filteredBooks.length} 本<button onClick={() => setSearchParams({})} className="ml-auto min-h-8 cursor-pointer rounded-lg px-2 font-medium text-[#2e624e] hover:bg-[#dfe8dc]">清除</button></div>}

        {filteredBooks.length > 0 ? (
          <div className="mt-7 grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 sm:gap-x-7 xl:grid-cols-4">
            {filteredBooks.map((book) => <BookCard key={book.id} book={book} />)}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-[#cad4c9] py-16 text-center">
            <BookOpen size={30} className="mx-auto text-[#8b9b90]" /><h3 className="mt-4 font-serif text-xl">暂时没有找到这本书</h3><p className="mt-2 text-sm text-[#718078]">试试其他书名、作者或分类。</p>
            <button onClick={() => { setCategory('全部'); setSearchParams({}) }} className="mt-5 min-h-11 cursor-pointer rounded-xl bg-[#245746] px-5 text-white">查看全部书目</button>
          </div>
        )}
      </section>
      <footer className="mt-16 border-t border-[#e0e5dd] py-8 text-center text-xs leading-6 text-[#849087]"><p>我爱阅读-读万卷书</p><p>读原文 · 听精读 · 写笔记 · 有所得</p></footer>
    </div>
  )
}
