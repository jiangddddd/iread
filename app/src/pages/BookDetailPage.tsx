import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Clock3, Headphones, Lightbulb, List, Map, Play, Plus, Share2, Star, Trophy } from 'lucide-react'
import { books, chapters } from '../data'
import { sampleChapters, sampleInsights } from '../v2Data'
import { BookCover } from '../components/BookCover'
import { ProgressBar, ShareDialog } from '../components/Common'
import { useApp } from '../store'

export default function BookDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { shelf, addToShelf, readingProgress, insightPositions, readingPositions } = useApp()
  const [tab, setTab] = useState<'intro' | 'chapters' | 'lessons' | 'insights'>('intro')
  const book = books.find((item) => item.id === id)

  if (!book) return <div className="py-24 text-center"><h2 className="font-serif text-2xl">没有找到这本书</h2><button onClick={() => navigate('/')} className="mt-5 min-h-11 rounded-xl bg-[#245746] px-5 text-white">返回书库</button></div>
  const inShelf = Boolean(shelf[book.id])
  const progress = readingProgress[book.id] || 0
  const chapterList = book.id === 'sunk-cost' ? sampleChapters : chapters
  const hasInsights = Boolean(book.insights)
  const insightPosition = insightPositions[book.id]
  const readingPosition = readingPositions[book.id]
  const readingPath = readingPosition
    ? `/reader/${book.id}?chapter=${readingPosition.anchor.chapterIndex}&block=${readingPosition.anchor.blockId}&offset=${readingPosition.anchor.offset}`
    : `/reader/${book.id}`

  return (
    <div className="mx-auto max-w-6xl">
      <button onClick={() => navigate(-1)} className="mb-6 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] transition hover:bg-[#ebeee8] hover:text-[#2b5947] focus-visible:outline-2 focus-visible:outline-[#245746]"><ArrowLeft size={17} />返回</button>
      <section className="overflow-hidden rounded-[28px] border border-[#e0e5dd] bg-[#fbfcf9]">
        <div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[190px_1fr] lg:grid-cols-[220px_1fr] lg:gap-12 lg:p-12">
          <div className="mx-auto w-40 md:w-full"><BookCover book={book} className="shadow-[10px_18px_35px_rgba(32,50,40,0.18)]" /></div>
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap gap-2">{book.tags.map((tag) => <span key={tag} className="rounded-full bg-[#edf1e9] px-3 py-1 text-xs text-[#4e6a59]">{tag}</span>)}</div>
            <h2 className="mt-5 font-serif text-3xl font-semibold leading-tight text-[#1d382d] sm:text-4xl">{book.title}</h2>
            <p className="mt-3 text-base text-[#65746b]">{book.author} <span className="mx-2 text-[#b0b8b2]">/</span> {book.category}</p>
            <p className="mt-5 max-w-2xl text-base leading-7 text-[#53675b]">{book.description}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[#68786e]">
              {book.rating !== '—' && <span className="flex items-center gap-1.5 text-[#966a38]"><Star size={16} fill="currentColor" /><strong>{book.rating}</strong> 评分</span>}
              <span className="flex items-center gap-1.5"><BookOpen size={16} />{book.chapters} 个章节</span>
              {hasInsights && <span>{book.insights} 个观点 · 预计阅读 {book.readingMinutes} 分钟</span>}
              {book.lessons > 0 && <span className="flex items-center gap-1.5"><Headphones size={16} />{book.lessons} 节音频</span>}
              <span>{book.readers === '验收样书' ? book.readers : `${book.readers} 人读过`}</span>
            </div>
            {progress > 0 && <div className="mt-6 max-w-md"><div className="mb-2 flex justify-between text-xs text-[#6a796f]"><span>你的阅读进度</span><span>{progress}%</span></div><ProgressBar value={progress} /></div>}
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              {hasInsights ? <>
                <button onClick={() => navigate(`/insights/${book.id}?point=${(insightPosition?.index || 0) + 1}`)} className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-6 font-medium text-white transition hover:bg-[#1c493a] active:scale-[0.98] sm:flex-none"><Lightbulb size={18} />{insightPosition ? '继续精读' : '开始精读'}</button>
                <button onClick={() => navigate(readingPath)} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#cbd6ca] px-5 font-medium text-[#315b49] transition hover:bg-[#edf1e9]"><BookOpen size={18} />{progress ? '继续读原文' : '读原文'}</button>
              </> : <button onClick={() => navigate(readingPath)} className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-6 font-medium text-white transition hover:bg-[#1c493a] active:scale-[0.98] sm:flex-none"><BookOpen size={18} />{progress ? '继续阅读' : '开始阅读'}</button>}
              {!inShelf ? <button onClick={() => addToShelf(book.id)} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#cbd6ca] px-5 font-medium text-[#315b49] transition hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-[#245746]"><Plus size={18} />加入书架</button> : <button onClick={() => navigate('/shelf')} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#cbd6ca] px-5 font-medium text-[#315b49] transition hover:bg-[#edf1e9]"><Check size={18} />已在书架</button>}
              <ShareDialog title={book.title} description={book.description} trigger={<button className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-[#cbd6ca] text-[#426252] transition hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-[#245746]" aria-label="分享图书"><Share2 size={18} /></button>} />
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <button onClick={() => navigate(`/map/${book.id}`)} className="group flex cursor-pointer items-center gap-4 rounded-2xl bg-[#e9eee6] p-5 text-left transition hover:bg-[#e2e9df] focus-visible:outline-2 focus-visible:outline-[#245746]"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#fbfcf9] text-[#315b49]"><Map size={22} /></span><div className="min-w-0 flex-1"><h3 className="font-serif text-lg font-semibold">阅读地图</h3><p className="mt-1 text-sm text-[#66776c]">2 个单元 · 5 个学习节点</p></div><ArrowRight size={18} className="text-[#648070] transition group-hover:translate-x-1" /></button>
        {book.lessons > 0 ? <button onClick={() => navigate(`/lesson/${book.id}`)} className="group flex cursor-pointer items-center gap-4 rounded-2xl bg-[#293f36] p-5 text-left text-[#eef4ec] transition hover:bg-[#21372e] focus-visible:outline-2 focus-visible:outline-[#245746]"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#5e7568]"><Headphones size={22} /></span><div className="min-w-0 flex-1"><h3 className="font-serif text-lg font-semibold">声音精读</h3><p className="mt-1 text-sm text-[#b8c8be]">{book.lessons} 节讲解 · 随时续听</p></div><Play size={18} className="text-[#c8d6cb] transition group-hover:scale-110" /></button> : hasInsights ? <button onClick={() => navigate(`/challenge/${book.id}`)} className="group flex cursor-pointer items-center gap-4 rounded-2xl bg-[#293f36] p-5 text-left text-[#eef4ec] transition hover:bg-[#21372e]"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#5e7568]"><Trophy size={22} /></span><div className="min-w-0 flex-1"><h3 className="font-serif text-lg font-semibold">情境自测</h3><p className="mt-1 text-sm text-[#b8c8be]">3 道题 · 80 分通过 · 可独立离开</p></div><ArrowRight size={18} className="text-[#c8d6cb]" /></button> : <div className="flex items-center gap-4 rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf1e9] text-[#668071]"><BookOpen size={22} /></span><div><h3 className="font-serif text-lg font-semibold">纯阅读书目</h3><p className="mt-1 text-sm text-[#718078]">静下心来，慢慢读完这本书。</p></div></div>}
      </section>

      <section className="mt-10">
        <div className="flex gap-6 border-b border-[#dfe4dc]">
          {[{ key: 'intro', label: '内容简介' }, { key: 'chapters', label: `目录 ${book.chapters}` }, ...(hasInsights ? [{ key: 'insights' as const, label: `观点 ${book.insights}` }] : []), ...(book.lessons > 0 ? [{ key: 'lessons' as const, label: `音频 ${book.lessons}` }] : [])].map((item) => <button key={item.key} onClick={() => setTab(item.key as typeof tab)} className={`relative min-h-12 cursor-pointer text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-[#245746] ${tab === item.key ? 'text-[#245746] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#245746]' : 'text-[#77837c] hover:text-[#365748]'}`}>{item.label}</button>)}
        </div>
        {tab === 'intro' && <div className="grid gap-8 py-8 lg:grid-cols-[1fr_280px]"><div><h3 className="font-serif text-xl font-semibold">关于这本书</h3><p className="mt-4 max-w-[70ch] text-base leading-8 text-[#4f6257]">{book.longDescription}</p><h3 className="mt-8 font-serif text-xl font-semibold">你将收获</h3><ul className="mt-4 space-y-3 text-base leading-7 text-[#53675b]">{['理解书中核心概念，不再只记住零散金句', '通过地图和大纲，建立完整的知识结构', '留下自己的笔记，并用小挑战检验理解'].map((item) => <li key={item} className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-[#42705a]" />{item}</li>)}</ul></div><aside className="h-fit rounded-2xl bg-[#edf1e9] p-5"><h3 className="flex items-center gap-2 font-serif font-semibold"><List size={17} />官方大纲</h3><p className="mt-3 text-sm leading-6 text-[#66776c]">从核心问题到实践方法，快速查看全书脉络。</p><button onClick={() => navigate(`/map/${book.id}`)} className="mt-4 flex min-h-10 cursor-pointer items-center gap-1 text-sm font-medium text-[#2b5c49]">查看大纲<ChevronRight size={15} /></button></aside></div>}
        {tab === 'chapters' && <div className="divide-y divide-[#e5e8e2] py-3">{chapterList.map((chapter, index) => <button key={chapter.id} onClick={() => navigate(`/reader/${book.id}?chapter=${index}`)} className="group flex min-h-[72px] w-full cursor-pointer items-center gap-4 px-2 text-left transition hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-[#245746] sm:px-4"><span className="w-6 text-center font-serif text-sm text-[#8a958e]">{String(index + 1).padStart(2, '0')}</span><div className="flex-1"><h3 className="font-serif text-base font-medium text-[#314b3e]">{chapter.title}</h3><p className="mt-1 text-xs text-[#7b8780]">{chapter.unit}</p></div><span className="hidden items-center gap-1 text-xs text-[#7b8780] sm:flex"><Clock3 size={13} />{chapter.duration}</span><ChevronRight size={16} className="text-[#8b968f] transition group-hover:translate-x-1" /></button>)}</div>}
        {tab === 'insights' && <div className="divide-y divide-[#e5e8e2] py-3">{sampleInsights.map((insight, index) => <button key={insight.id} onClick={() => navigate(`/insights/${book.id}?point=${index + 1}`)} className="group flex min-h-[76px] w-full cursor-pointer items-center gap-4 px-2 text-left transition hover:bg-[#edf1e9] sm:px-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6eee6] font-serif text-sm text-[#2e614d]">{index + 1}</span><div className="flex-1"><h3 className="font-serif text-base font-medium">{insight.question}</h3><p className="mt-1 line-clamp-1 text-xs text-[#7b8780]">{insight.judgment}</p></div><ChevronRight size={16} className="shrink-0 text-[#8b968f] transition group-hover:translate-x-1" /></button>)}</div>}
        {tab === 'lessons' && <div className="divide-y divide-[#e5e8e2] py-3">{['认识大脑：为什么知易行难', '为什么我们总是焦虑？', '耐心：让时间成为朋友'].slice(0, Math.min(3, book.lessons)).map((title, index) => <button key={title} onClick={() => navigate(`/lesson/${book.id}`)} className="group flex min-h-[76px] w-full cursor-pointer items-center gap-4 px-2 text-left transition hover:bg-[#edf1e9] sm:px-4"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e6eee6] text-[#2e614d]"><Play size={15} fill="currentColor" /></span><div className="flex-1"><h3 className="font-serif text-base font-medium">{title}</h3><p className="mt-1 text-xs text-[#7b8780]">第 {index + 1} 讲 · 含讲解稿与大纲</p></div><ChevronRight size={16} className="text-[#8b968f] transition group-hover:translate-x-1" /></button>)}</div>}
      </section>
    </div>
  )
}
