import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, FileSearch, Lightbulb, ListTree, NotebookPen, Share2, Trophy } from 'lucide-react'
import { books } from '../data'
import { sampleInsights } from '../v2Data'
import { NoteDialog, ShareDialog } from '../components/Common'
import { useApp } from '../store'

export default function InsightsPage() {
  const { id = 'sunk-cost' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { insightPositions, readingPositions, saveInsightPosition, favoriteInsights, toggleInsightFavorite, showToast } = useApp()
  const book = books.find((item) => item.id === id)
  const savedIndex = insightPositions[id]?.index || 0
  const initialIndex = Math.min(sampleInsights.length - 1, Math.max(0, Number(searchParams.get('point') || savedIndex + 1) - 1))
  const [index, setIndex] = useState(initialIndex)
  const [ended, setEnded] = useState(false)
  const viewedRef = useRef(new Set<number>())
  const [viewedCount, setViewedCount] = useState(0)

  useEffect(() => {
    const next = Math.min(sampleInsights.length - 1, Math.max(0, Number(searchParams.get('point') || savedIndex + 1) - 1))
    setIndex(next)
    viewedRef.current.add(next)
    setViewedCount(viewedRef.current.size)
    window.scrollTo({ top: 0, behavior: 'auto' })
    // A shared link opens its target without silently replacing another saved target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, id])

  if (id !== 'sunk-cost' || !book) {
    return <div className="py-24 text-center"><Lightbulb size={36} className="mx-auto text-[#698273]" /><h2 className="mt-5 font-serif text-2xl">这本书暂未发布精读</h2><button onClick={() => navigate(`/book/${id}`)} className="mt-6 min-h-11 cursor-pointer rounded-xl bg-[#245746] px-5 text-white">返回书籍详情</button></div>
  }

  const insight = sampleInsights[index]
  const favorite = favoriteInsights.includes(insight.id)
  const readingPosition = readingPositions[id]

  const goTo = (next: number) => {
    const target = Math.min(sampleInsights.length - 1, Math.max(0, next))
    saveInsightPosition(id, target)
    const params = new URLSearchParams(searchParams)
    params.set('point', String(target + 1))
    setSearchParams(params)
    setEnded(false)
  }

  const lookupSource = () => {
    const source = insight.source
    const params = new URLSearchParams({
      chapter: String(source.chapterIndex),
      block: source.blockId,
      mode: 'lookup',
      from: 'insights',
      point: String(index + 1),
      start: String(source.start),
      end: String(source.end),
      offset: String(source.start),
    })
    navigate(`/reader/${id}?${params.toString()}`)
  }

  const finish = () => {
    setEnded(true)
    showToast('本次精读已结束，原文进度保持不变')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <button onClick={() => navigate(`/book/${id}`)} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] transition hover:bg-[#e9eee6]"><ArrowLeft size={17} />返回书籍</button>
        <ShareDialog title={insight.question} description={`${insight.judgment}——《${book.title}》`} trigger={<button className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm text-[#496553] hover:bg-[#e9eee6]" aria-label="分享当前观点"><Share2 size={17} /><span className="hidden sm:inline">分享观点</span></button>} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-4 lg:sticky lg:top-28 lg:block">
          <div className="flex items-center gap-2 px-2 pb-3 text-xs font-medium text-[#708078]"><ListTree size={15} />5 个阅读问题</div>
          <nav aria-label="观点目录" className="space-y-1">{sampleInsights.map((item, itemIndex) => <button key={item.id} onClick={() => goTo(itemIndex)} className={`flex min-h-12 w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-3 text-left text-sm leading-5 transition ${itemIndex === index ? 'bg-[#e7eee6] font-medium text-[#275341]' : 'text-[#68776e] hover:bg-[#f0f3ed]'}`}><span className="shrink-0 font-serif text-xs opacity-60">{String(itemIndex + 1).padStart(2, '0')}</span><span>{item.question}</span></button>)}</nav>
        </aside>

        <main>
          {ended ? <section className="rounded-[28px] border border-[#dbe3d8] bg-[#edf2e9] px-6 py-10 text-center sm:px-12 sm:py-14">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#d8e5d2] text-[#38624d]"><Check size={27} /></span>
            <p className="mt-6 text-sm font-medium text-[#5b7264]">本次精读已结束</p>
            <h1 className="mt-3 font-serif text-3xl font-semibold text-[#233f32]">你实际看了 {viewedCount} 个观点</h1>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-[#627269]">原文进度独立保留。可以写一句收获、试试情境题，也可以直接离开，不需要完成所有任务。</p>
            <div className="mx-auto mt-8 grid max-w-xl gap-3 sm:grid-cols-2">
              {readingPosition ? <button onClick={() => navigate(`/reader/${id}?chapter=${readingPosition.anchor.chapterIndex}&block=${readingPosition.anchor.blockId}&offset=${readingPosition.anchor.offset}`)} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-5 font-medium text-white"><BookOpen size={17} />继续读原文</button> : <button onClick={() => navigate('/shelf')} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-5 font-medium text-white"><BookOpen size={17} />回到书架</button>}
              <button onClick={() => navigate(`/challenge/${id}`)} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#b9c9ba] px-5 font-medium text-[#355d49]"><Trophy size={17} />试试 3 道情境题</button>
              <NoteDialog bookId={id} chapter="精读收获" type="讲解心得" trigger={<button className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#b9c9ba] px-5 font-medium text-[#355d49]"><NotebookPen size={17} />写一句收获</button>} />
              <button onClick={() => setEnded(false)} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 font-medium text-[#496553] hover:bg-[#e2eadf]"><Lightbulb size={17} />回顾观点</button>
            </div>
          </section> : <>
            <article className="overflow-hidden rounded-[28px] border border-[#e0e5dd] bg-[#fbfcf9]">
              <header className="border-b border-[#e3e7e0] px-6 py-7 sm:px-10 sm:py-9">
                <div className="flex items-center justify-between gap-4 text-xs text-[#728078]"><span>第 {index + 1} / {sampleInsights.length} 个观点</span><span>《{book.title}》</span></div>
                <h1 className="mt-5 max-w-3xl font-serif text-[30px] font-semibold leading-snug text-[#213c30] sm:text-[38px]">{insight.question}</h1>
                <p className="mt-5 max-w-3xl font-serif text-xl leading-9 text-[#375d49]">{insight.judgment}</p>
              </header>
              <div className="px-6 py-8 sm:px-10 sm:py-10">
                <section aria-labelledby="insight-explanation"><h2 id="insight-explanation" className="text-sm font-semibold text-[#6a7a70]">怎样理解</h2><p className="mt-3 max-w-[70ch] font-serif text-[17px] leading-8 text-[#40564a]">{insight.explanation}</p></section>
                <section className="mt-8 rounded-2xl bg-[#eef2ea] p-5" aria-labelledby="insight-example"><h2 id="insight-example" className="text-sm font-semibold text-[#536d5b]">编辑举例</h2><p className="mt-3 font-serif text-base leading-8 text-[#465e50]">{insight.example}</p></section>
                <section className="mt-8" aria-labelledby="insight-boundary"><h2 id="insight-boundary" className="text-sm font-semibold text-[#6a7a70]">适用边界</h2><p className="mt-3 max-w-[70ch] text-sm leading-7 text-[#69786f]">{insight.boundary}</p></section>
                <div className="mt-9 flex flex-wrap items-center gap-3 border-t border-[#e3e7e0] pt-6">
                  <button onClick={lookupSource} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#245746] px-5 font-medium text-white transition hover:bg-[#1c493a]"><FileSearch size={17} />看原文 · {sampleChaptersLabel(insight.source.chapterIndex)}</button>
                  <button onClick={() => toggleInsightFavorite(insight.id)} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-5 font-medium ${favorite ? 'border-[#a8bcae] bg-[#eaf0e7] text-[#315b49]' : 'border-[#cbd6ca] text-[#496553] hover:bg-[#edf1e9]'}`} aria-pressed={favorite}><Bookmark size={17} fill={favorite ? 'currentColor' : 'none'} />{favorite ? '已收藏 · 撤销' : '收藏'}</button>
                </div>
                <p className="mt-3 text-xs leading-5 text-[#7b8780]">看原文属于临时查证，不会改变已保存的原文续读位置。</p>
              </div>
            </article>

            {index === sampleInsights.length - 1 && <section className="mt-5 rounded-2xl border border-[#dbe3d8] bg-[#edf2e9] p-5 text-center sm:p-6"><p className="text-sm font-medium text-[#536e5d]">已到最后一个观点</p><p className="mt-1 text-xs text-[#6d7d72]">本次实际浏览 {viewedCount} 个观点，不必强制答题或写笔记。</p><button onClick={finish} className="mt-4 min-h-12 cursor-pointer rounded-xl bg-[#245746] px-6 font-medium text-white">结束本次精读</button></section>}

            <nav className="mt-6 flex items-center justify-between gap-3" aria-label="切换观点">
              <button onClick={() => goTo(index - 1)} disabled={index === 0} className="flex min-h-12 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm text-[#526b5b] hover:bg-[#e9eee6] disabled:cursor-not-allowed disabled:opacity-30 sm:px-4"><ChevronLeft size={17} />上一个观点</button>
              {index < sampleInsights.length - 1 ? <button onClick={() => goTo(index + 1)} className="flex min-h-12 cursor-pointer items-center gap-1 rounded-xl px-3 text-right text-sm font-medium text-[#315b49] hover:bg-[#e9eee6] sm:px-4"><span><span className="block text-xs font-normal text-[#7a867e]">下一个观点</span>{sampleInsights[index + 1].question}</span><ChevronRight size={17} /></button> : <button onClick={finish} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#315b49] hover:bg-[#e9eee6]">结束精读<ArrowRight size={16} /></button>}
            </nav>
          </>}
        </main>
      </div>
    </div>
  )
}

function sampleChaptersLabel(chapterIndex: number) {
  return ['第一章', '第二章', '第三章'][chapterIndex] || '原文'
}
