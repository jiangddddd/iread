import { useNavigate } from 'react-router'
import { ArrowRight, Award, BookOpen, CheckCircle2, Clock3, Target, Trophy } from 'lucide-react'
import { books } from '../data'
import { BookCover } from '../components/BookCover'
import { useApp } from '../store'

export default function ChallengesPage() {
  const navigate = useNavigate()
  const { quizBest, xp } = useApp()
  const challengeBooks = books.filter((book) => ['awakening', 'how-to-read', 'thinking'].includes(book.id))

  return (
    <div className="mx-auto max-w-6xl">
      <section className="relative overflow-hidden rounded-[28px] bg-[#f0eadf] px-6 py-8 sm:px-10 sm:py-10">
        <div className="challenge-sun" aria-hidden="true" />
        <div className="relative z-10 flex items-center justify-between gap-5">
          <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-[#87623a]"><Trophy size={16} />学以致用</div><h2 className="font-serif text-3xl font-semibold text-[#463824] sm:text-4xl">一点挑战，<br className="sm:hidden" />让理解更扎实。</h2><p className="mt-4 max-w-lg text-sm leading-7 text-[#74654f]">不是为了考倒你，而是帮你发现：哪些已经读懂，哪些还值得回到书里。</p></div>
          <div className="hidden h-28 w-28 shrink-0 items-center justify-center rounded-full border border-[#cdbb99] bg-[#f7f2e8] text-[#9b7037] sm:flex"><Award size={46} strokeWidth={1.4} /></div>
        </div>
      </section>

      <section className="mt-6 grid grid-cols-3 rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9]">
        <div className="p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#315542] sm:text-3xl">{Object.values(quizBest).filter((score) => score >= 80).length}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">已通过关卡</p></div>
        <div className="border-l border-[#e4e8e1] p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#315542] sm:text-3xl">{xp}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">我的经验值</p></div>
        <div className="border-l border-[#e4e8e1] p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#315542] sm:text-3xl">{Object.keys(quizBest).length}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">完成挑战</p></div>
      </section>

      <section className="mt-10"><div className="mb-5"><h3 className="font-serif text-2xl font-semibold">待你挑战</h3><p className="mt-1 text-sm text-[#748078]">每关 3—5 题，答错可以看解析，也可以随时重试。</p></div>
        <div className="space-y-4">{challengeBooks.map((book, index) => {
          const best = quizBest[book.id] || 0
          return <article key={book.id} className="flex items-center gap-4 rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-4 transition hover:border-[#bccbbb] sm:gap-6 sm:p-5">
            <BookCover book={book} className="w-16 shrink-0 sm:w-20" />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="truncate font-serif text-lg font-semibold">{index === 0 ? '看见真实的自己' : index === 1 ? '成为主动的阅读者' : '识别你的思维惯性'}</h4>{best >= 80 && <span className="flex items-center gap-1 rounded-full bg-[#e5f0e2] px-2 py-1 text-[10px] font-medium text-[#3c6c4c]"><CheckCircle2 size={11} />已通过</span>}</div><p className="mt-1 truncate text-xs text-[#758178] sm:text-sm">《{book.title}》· {index === 0 ? '第一单元' : '入门挑战'}</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#7b8780]"><span className="flex items-center gap-1"><Target size={13} />3 道题</span><span className="flex items-center gap-1"><Clock3 size={13} />约 3 分钟</span>{best > 0 && <span className="font-medium text-[#956a35]">最高 {best} 分</span>}</div></div>
            <button onClick={() => navigate(`/challenge/${book.id}`)} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#e8eee6] px-3 text-sm font-medium text-[#315c49] transition hover:bg-[#dfe8dc] focus-visible:outline-2 focus-visible:outline-[#245746] sm:px-5">{best ? '再次挑战' : '开始挑战'}<ArrowRight size={15} /></button>
          </article>
        })}</div>
      </section>
      <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[#edf1e9] p-5 text-sm leading-6 text-[#5d7163]"><BookOpen size={18} className="mt-1 shrink-0" /><p>挑战不是阅读的门槛。即使暂未通过，也可以自由阅读后续章节；首次通过每关获得 10 经验值。</p></div>
    </div>
  )
}
