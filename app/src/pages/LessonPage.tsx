import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, FileText, Gauge, Headphones, ListTree, NotebookPen, Pause, Play, RotateCcw, RotateCw, Share2, Volume2 } from 'lucide-react'
import { books } from '../data'
import { NoteDialog, ProgressBar, ShareDialog } from '../components/Common'
import { useApp } from '../store'

const lessonTitles = ['认识大脑：为什么知易行难', '为什么我们总是焦虑？', '耐心：让时间成为朋友']
const waveform = [18, 32, 26, 48, 38, 60, 44, 70, 54, 36, 62, 78, 48, 58, 36, 72, 52, 30, 42, 66, 56, 80, 46, 34, 60, 42, 74, 52, 64, 30, 46, 68, 40, 56, 74, 36, 58, 44, 66, 48, 28, 52, 70, 38, 60, 44, 30, 56]

function formatTime(value: number) {
  if (!Number.isFinite(value)) return '0:00'
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}

export default function LessonPage() {
  const { id = 'awakening' } = useParams()
  const navigate = useNavigate()
  const { isPlaying, currentTime, duration, playbackRate, togglePlay, seek, skip, changeRate, showToast } = useApp()
  const [lessonIndex, setLessonIndex] = useState(1)
  const [tab, setTab] = useState<'transcript' | 'outline'>('transcript')
  const book = books.find((item) => item.id === id) || books[0]
  const listened = Math.min(100, Math.round((currentTime / (duration || 72)) * 100))

  const changeLesson = (index: number) => {
    if (index < 0 || index >= lessonTitles.length) return
    setLessonIndex(index)
    seek(0)
    showToast(`已切换到第 ${index + 1} 讲`)
  }

  return (
    <div className="mx-auto max-w-6xl">
      <button onClick={() => navigate(`/book/${id}`)} className="mb-5 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] transition hover:bg-[#e9eee6] focus-visible:outline-2 focus-visible:outline-[#245746]"><ArrowLeft size={17} />返回书籍</button>
      <section className="relative overflow-hidden rounded-[28px] bg-[#253d33] px-5 py-7 text-[#eef4eb] sm:px-10 sm:py-10">
        <div className="sound-rings" aria-hidden="true" />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-4">
            <div><div className="mb-4 flex items-center gap-2 text-xs tracking-[0.15em] text-[#b4c6b8]"><Headphones size={16} />声音精读 · 第 {lessonIndex + 1} 讲</div><h2 className="max-w-2xl font-serif text-3xl font-semibold leading-snug sm:text-4xl">{lessonTitles[lessonIndex]}</h2><p className="mt-3 text-sm text-[#b8c8bd]">{book.title} · 讲解人：知夏 · 样例音频</p></div>
            <ShareDialog title={lessonTitles[lessonIndex]} description={`《${book.title}》声音精读，含完整讲解稿与章节大纲。`} trigger={<button className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#61756a] text-[#d4dfd5] transition hover:bg-[#354d41] focus-visible:outline-2 focus-visible:outline-[#c3d3c5]" aria-label="分享精读"><Share2 size={18} /></button>} />
          </div>

          <div className="mt-9 flex h-20 items-center gap-[3px] overflow-hidden" aria-hidden="true">
            {waveform.map((height, index) => <span key={index} className="flex h-full min-w-0 flex-1 items-center"><span className={`block w-full rounded-full transition-colors ${index / waveform.length <= currentTime / duration ? 'bg-[#b9d09e]' : 'bg-[#597064]'}`} style={{ height: `${height}%` }} /></span>)}
          </div>
          <input type="range" aria-label="音频播放进度" min={0} max={duration || 72} step={0.1} value={Math.min(currentTime, duration || 72)} onChange={(event) => seek(Number(event.target.value))} className="audio-range lesson-range" />
          <div className="mt-2 flex justify-between text-xs tabular-nums text-[#b3c3b7]"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-5">
            <button onClick={() => skip(-15)} className="relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-[#d8e3d8] transition hover:bg-[#354d41] focus-visible:outline-2 focus-visible:outline-[#c3d3c5]" aria-label="后退 15 秒"><RotateCcw size={23} /><span className="absolute inset-0 flex items-center justify-center pt-0.5 text-[8px] font-bold">15</span></button>
            <button onClick={togglePlay} className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-[#d8e6b8] text-[#234737] shadow-lg transition hover:scale-105 hover:bg-[#e3edcb] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d8e6b8] active:scale-95" aria-label={isPlaying ? '暂停精读' : '播放精读'}>{isPlaying ? <Pause size={27} fill="currentColor" /> : <Play size={27} fill="currentColor" className="ml-1" />}</button>
            <button onClick={() => skip(15)} className="relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-[#d8e3d8] transition hover:bg-[#354d41] focus-visible:outline-2 focus-visible:outline-[#c3d3c5]" aria-label="前进 15 秒"><RotateCw size={23} /><span className="absolute inset-0 flex items-center justify-center pt-0.5 text-[8px] font-bold">15</span></button>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#50665a] pt-5">
            <div className="flex items-center gap-2"><Volume2 size={16} className="text-[#a9bbae]" /><span className="text-xs text-[#a9bbae]">已听 {listened}%</span><ProgressBar value={listened} className="w-20 bg-[#53685c]" /></div>
            <div className="flex items-center gap-1 rounded-xl bg-[#314a3e] p-1" aria-label="播放倍速"><Gauge size={15} className="mx-2 text-[#a9bbae]" />{[0.75, 1, 1.25, 1.5, 2].map((rate) => <button key={rate} onClick={() => changeRate(rate)} className={`min-h-9 cursor-pointer rounded-lg px-2.5 text-xs transition focus-visible:outline-2 focus-visible:outline-[#c3d3c5] ${playbackRate === rate ? 'bg-[#d8e6b8] font-semibold text-[#254838]' : 'text-[#b8c8bd] hover:bg-[#40584b]'}`}>{rate}x</button>)}</div>
          </div>
        </div>
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_280px]">
        <section className="overflow-hidden rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9]">
          <div className="flex items-center justify-between border-b border-[#e3e7e0] px-5 sm:px-7">
            <div className="flex gap-6"><button onClick={() => setTab('transcript')} className={`relative min-h-14 cursor-pointer text-sm font-medium ${tab === 'transcript' ? 'text-[#245746] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#245746]' : 'text-[#77837c]'}`}><FileText size={15} className="mr-1.5 inline" />讲解稿</button><button onClick={() => setTab('outline')} className={`relative min-h-14 cursor-pointer text-sm font-medium ${tab === 'outline' ? 'text-[#245746] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#245746]' : 'text-[#77837c]'}`}><ListTree size={15} className="mr-1.5 inline" />本讲大纲</button></div>
            <NoteDialog bookId={id} chapter={lessonTitles[lessonIndex]} type="讲解心得" trigger={<button className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#3b6752] transition hover:bg-[#edf1e9]"><NotebookPen size={16} /><span className="hidden sm:inline">记笔记</span></button>} />
          </div>
          {tab === 'transcript' ? <div className="px-5 py-7 sm:px-8 sm:py-9">
            <button onClick={() => seek(8)} className="mb-5 min-h-8 cursor-pointer rounded-full bg-[#e8eee6] px-3 text-xs font-medium text-[#3e6954] transition hover:bg-[#dfe8dc]">00:08 焦虑并不是敌人</button>
            <h3 className="font-serif text-xl font-semibold text-[#294236]">焦虑并不是敌人</h3>
            <p className="mt-4 font-serif text-[17px] leading-8 text-[#465c50]">我们常常把焦虑看作需要立刻消灭的问题。但焦虑更像一个提醒：想要的很多，眼前能确定的却很少。当目标模糊、反馈遥远时，大脑就会不断预演可能的风险。</p>
            <div className="my-7 rounded-2xl bg-[#edf1e9] p-5"><p className="text-xs font-semibold tracking-wider text-[#597060]">讲解补充</p><p className="mt-2 text-sm leading-7 text-[#53695b]">可以试着把担忧分成两类：我现在能行动的，和我暂时无法控制的。为前者写下一个最小动作，为后者练习允许不确定存在。</p></div>
            <button onClick={() => seek(30)} className="mb-5 min-h-8 cursor-pointer rounded-full bg-[#e8eee6] px-3 text-xs font-medium text-[#3e6954] transition hover:bg-[#dfe8dc]">00:30 把模糊变成具体</button>
            <h3 className="font-serif text-xl font-semibold text-[#294236]">把模糊变成具体</h3>
            <p className="mt-4 font-serif text-[17px] leading-8 text-[#465c50]">“我要变得更好”会让人无从下手，“今晚读十页并写下一个问题”却能马上开始。具体的目标让行动有了边界，也让完成之后的反馈变得清楚。</p>
            <p className="mt-5 font-serif text-[17px] leading-8 text-[#465c50]">耐心不是什么都不做，而是愿意让那些暂时看不见结果的小行动，在时间中慢慢累积。</p>
          </div> : <div className="px-5 py-8 sm:px-8"><ol className="space-y-7">{[{ time: 8, title: '焦虑并不是敌人', text: '理解焦虑出现的条件：目标模糊、反馈遥远、不确定性增加。' }, { time: 30, title: '把模糊变成具体', text: '将宏大的愿望改写为当下可以执行的小动作。' }, { time: 52, title: '用耐心积累反馈', text: '不急于评价一天的结果，观察一段时间内行动带来的变化。' }].map((item, index) => <li key={item.title} className="flex gap-4"><button onClick={() => seek(item.time)} className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#e7eee6] font-serif text-sm font-semibold text-[#3e6954]">{index + 1}</button><div><button onClick={() => seek(item.time)} className="cursor-pointer text-left font-serif text-lg font-semibold text-[#304b3d]">{item.title}</button><p className="mt-2 text-sm leading-7 text-[#64766a]">{item.text}</p></div></li>)}</ol></div>}
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5"><h3 className="font-serif text-lg font-semibold">边听边读</h3><p className="mt-2 text-sm leading-6 text-[#6c7c71]">这一讲关联原文第一章与第二章，可回到对应段落细读。</p><button onClick={() => navigate(`/reader/${id}`)} className="mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#cbd6ca] text-sm font-medium text-[#315b49] transition hover:bg-[#edf1e9]"><BookOpen size={16} />查看关联原文</button></div>
          <div className="rounded-2xl bg-[#edf1e9] p-5"><div className="flex items-center gap-2 text-sm font-semibold text-[#3b5b49]"><Check size={16} />学习提示</div><p className="mt-2 text-xs leading-6 text-[#667a6d]">已听区间按实际音频时间记录。拖到最后不会自动标记理解完成。</p></div>
          <div className="flex justify-between rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-2"><button onClick={() => changeLesson(lessonIndex - 1)} disabled={lessonIndex === 0} className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm text-[#536c5d] disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft size={16} />上一讲</button><button onClick={() => changeLesson(lessonIndex + 1)} disabled={lessonIndex === lessonTitles.length - 1} className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm text-[#536c5d] disabled:cursor-not-allowed disabled:opacity-30">下一讲<ChevronRight size={16} /></button></div>
        </aside>
      </div>
    </div>
  )
}
