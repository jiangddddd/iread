import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, Award, BookOpen, Check, CheckCircle2, ChevronRight, Circle, RefreshCw, Share2, Target, Trophy, X } from 'lucide-react'
import { books, questions } from '../data'
import { sampleQuestions } from '../v2Data'
import { ShareDialog } from '../components/Common'
import { useApp } from '../store'

export default function ChallengePage() {
  const { id = 'awakening' } = useParams()
  const navigate = useNavigate()
  const { quizBest, saveQuizScore, xp } = useApp()
  const book = books.find((item) => item.id === id) || books[0]
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const submitLock = useRef(false)
  const quizQuestions = id === 'sunk-cost' ? sampleQuestions : questions
  const score = (quizQuestions.filter((question) => answers[question.id] === question.answer).length / quizQuestions.length) * 100
  const displayScore = Math.round(score)
  const passed = score >= 80

  const submit = () => {
    if (submitLock.current) return
    if (Object.keys(answers).length < quizQuestions.length) {
      setError(`还有 ${quizQuestions.length - Object.keys(answers).length} 题未完成`)
      return
    }
    submitLock.current = true
    setError('')
    setSubmitted(true)
    saveQuizScore(id, score)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const retry = () => {
    submitLock.current = false
    setAnswers({})
    setSubmitted(false)
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="mx-auto max-w-4xl">
      <button onClick={() => navigate(`/map/${id}`)} className="mb-5 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] transition hover:bg-[#e9eee6] focus-visible:outline-2 focus-visible:outline-[#245746]"><ArrowLeft size={17} />返回阅读地图</button>
      <section className="rounded-[28px] bg-[#f0eadf] p-6 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div><div className="mb-3 flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-[#866238]"><Trophy size={16} />阅读小挑战</div><h2 className="font-serif text-3xl font-semibold text-[#463722]">{id === 'sunk-cost' ? '重新看清你的选择' : '看见真实的自己'}</h2><p className="mt-3 text-sm leading-6 text-[#75654d]">{book.title} · 第一单元 · 3 道题 · 80 分通过</p></div>
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#cbb994] bg-[#f8f4ec] text-[#9a7037]"><Target size={28} /></div>
        </div>
        {!submitted && <div className="mt-6 flex items-center gap-4 border-t border-[#ddd1bd] pt-5 text-xs text-[#796a52]"><span>答题不影响继续阅读</span><span>·</span><span>答错可查看解析并重试</span>{quizBest[id] > 0 && <span className="ml-auto font-medium">历史最高 {Math.round(quizBest[id])} 分</span>}</div>}
      </section>

      {submitted && <section className={`mt-6 overflow-hidden rounded-[28px] border p-6 text-center sm:p-9 ${passed ? 'border-[#bfd2bd] bg-[#eaf1e7]' : 'border-[#e1d2bd] bg-[#f7f0e4]'}`}>
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${passed ? 'bg-[#d4e5cc] text-[#38674b]' : 'bg-[#eadcc4] text-[#9a6e34]'}`}>{passed ? <Award size={31} /> : <RefreshCw size={28} />}</div>
        <p className={`mt-5 font-serif text-5xl font-semibold ${passed ? 'text-[#2e5e42]' : 'text-[#825b2e]'}`}>{displayScore}<span className="text-lg font-normal"> 分</span></p>
        <h3 className="mt-3 font-serif text-2xl font-semibold">{passed ? '恭喜通过，理解又清晰了一点' : '再试一次，答案会更清楚'}</h3>
        <p className="mt-2 text-sm text-[#667269]">{passed ? '首次通过本关已获得 10 经验值，重复通关不会重复奖励。' : '看看下面的解析，带着新的理解再挑战一次吧。'}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><button onClick={retry} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#245746] px-6 font-medium text-white transition hover:bg-[#1c493a]"><RefreshCw size={17} />再挑战一次</button><ShareDialog title={`我在《${book.title}》挑战中获得 ${displayScore} 分`} description="邀你一起阅读，并完成自己的独立挑战。" trigger={<button className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-[#bdccba] px-5 font-medium text-[#365e48] transition hover:bg-[#f4f7f1]"><Share2 size={17} />分享成绩</button>} /></div>
        <p className="mt-4 text-xs text-[#748178]">当前经验值 {xp}</p>
      </section>}

      <form onSubmit={(event) => { event.preventDefault(); submit() }} className="mt-8 space-y-5">
        {quizQuestions.map((question, questionIndex) => {
          const chosen = answers[question.id]
          const correct = chosen === question.answer
          const sourceInsightIndex = id === 'sunk-cost' ? sampleQuestions[questionIndex].insightIndex : null
          return <fieldset key={question.id} className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5 sm:p-7">
            <legend className="sr-only">第 {questionIndex + 1} 题</legend>
            <div className="flex gap-4"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#edf1e9] font-serif text-sm font-semibold text-[#496452]">{questionIndex + 1}</span><div><span className="text-xs text-[#7b8780]">{question.type === 'single' ? '单选题' : '判断题'}</span><h3 className="mt-2 font-serif text-lg font-semibold leading-7 text-[#2b4136]">{question.text}</h3></div></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => {
                const selected = chosen === optionIndex
                const isAnswer = submitted && optionIndex === question.answer
                const isWrong = submitted && selected && !isAnswer
                return <button type="button" key={option} disabled={submitted} onClick={() => { setAnswers((previous) => ({ ...previous, [question.id]: optionIndex })); setError('') }} aria-pressed={selected} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-4 text-left text-sm leading-6 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] disabled:cursor-default ${isAnswer ? 'border-[#6d9b78] bg-[#e7f1e3] text-[#28553b]' : isWrong ? 'border-[#ce8e7f] bg-[#f9eae5] text-[#8f4234]' : selected ? 'border-[#648a73] bg-[#eaf0e7] text-[#294d3c]' : 'border-[#dfe4dc] text-[#596b60] hover:border-[#a9bbaa] hover:bg-[#f3f5f0]'}`}>
                  {isAnswer ? <CheckCircle2 size={19} className="shrink-0" /> : isWrong ? <X size={19} className="shrink-0" /> : selected ? <Check size={18} className="shrink-0" /> : <Circle size={17} className="shrink-0 text-[#a6b0a9]" />}{option}
                </button>
              })}
            </div>
            {submitted && <div className={`mt-5 rounded-xl p-4 text-sm leading-7 ${correct ? 'bg-[#edf4e9] text-[#49634f]' : 'bg-[#f5efe5] text-[#6d5e46]'}`}><strong className="mb-1 block">{correct ? '回答正确' : '看看解析'}</strong>{question.explanation}<button type="button" onClick={() => navigate(sourceInsightIndex !== null ? `/insights/${id}?point=${sourceInsightIndex + 1}` : `/reader/${id}`)} className="mt-2 flex min-h-9 cursor-pointer items-center gap-1 font-medium underline underline-offset-4">查看关联观点与依据<ChevronRight size={14} /></button></div>}
          </fieldset>
        })}
        {!submitted && <div className="sticky bottom-20 rounded-2xl border border-[#dfe4dc] bg-[#fbfcf9]/95 p-4 shadow-lg backdrop-blur lg:bottom-5"><div className="flex items-center gap-4"><div className="min-w-0 flex-1"><p className="text-sm font-medium text-[#42594b]">已完成 {Object.keys(answers).length} / {quizQuestions.length} 题</p>{error && <p className="mt-1 text-xs text-[#a34c3d]" role="alert">{error}</p>}</div><button type="submit" className="min-h-12 cursor-pointer rounded-xl bg-[#245746] px-7 font-medium text-white transition hover:bg-[#1c493a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] active:scale-[0.98]">提交答案</button></div></div>}
      </form>
      {submitted && <div className="mt-8 flex justify-center"><button onClick={() => navigate(`/reader/${id}`)} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-5 text-sm font-medium text-[#3d6752] transition hover:bg-[#e9eee6]"><BookOpen size={17} />带着收获继续阅读</button></div>}
    </div>
  )
}
