import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Circle, Headphones, ListTree, Map as MapIcon, Target, Trophy } from 'lucide-react'
import { books, mapUnits } from '../data'
import { useApp } from '../store'

export default function MapPage() {
  const { id = 'awakening' } = useParams()
  const navigate = useNavigate()
  const { completedNodes, toggleCompleteNode, quizBest } = useApp()
  const book = books.find((item) => item.id === id) || books[0]

  const openNode = (type: string) => {
    if (type === '精读') navigate(`/lesson/${id}`)
    else if (type === '闯关') navigate(`/challenge/${id}`)
    else navigate(`/reader/${id}`)
  }

  return (
    <div className="mx-auto max-w-6xl">
      <button onClick={() => navigate(`/book/${id}`)} className="mb-5 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] transition hover:bg-[#e9eee6] focus-visible:outline-2 focus-visible:outline-[#245746]"><ArrowLeft size={17} />返回书籍</button>
      <section className="relative overflow-hidden rounded-[28px] bg-[#293f36] px-6 py-8 text-[#eef4eb] sm:px-10 sm:py-10">
        <div className="map-contours" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
          <div><div className="mb-3 flex items-center gap-2 text-xs tracking-[0.16em] text-[#b5c7b9]"><MapIcon size={15} />阅读地图</div><h2 className="font-serif text-3xl font-semibold sm:text-4xl">{book.title}</h2><p className="mt-3 max-w-xl text-sm leading-6 text-[#bdcbc0]">不急着赶进度。沿着自己的问题前进，也可以随时跳转到感兴趣的一站。</p></div>
          <div className="flex gap-6 border-l border-[#596b60] pl-6"><div><p className="font-serif text-3xl font-semibold">{completedNodes.length}<span className="text-base font-normal text-[#b7c6ba]"> / 5</span></p><p className="mt-1 text-xs text-[#b7c6ba]">已标记完成</p></div><div><p className="font-serif text-3xl font-semibold">{quizBest[id] || 0}</p><p className="mt-1 text-xs text-[#b7c6ba]">挑战最高分</p></div></div>
        </div>
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_280px]">
        <div className="space-y-8">
          {mapUnits.map((unit, unitIndex) => <section key={unit.title}>
            <div className="mb-5 flex items-end gap-4"><span className="font-serif text-4xl font-semibold text-[#c3cec3]">0{unitIndex + 1}</span><div><h3 className="font-serif text-xl font-semibold text-[#263f33]">{unit.title.split(' · ')[1]}</h3><p className="mt-1 text-sm text-[#738078]">{unit.subtitle}</p></div></div>
            <div className="relative ml-5 space-y-4 border-l border-dashed border-[#afc0b1] pl-6 sm:ml-7 sm:pl-9">
              {unit.nodes.map((node) => {
                const completed = completedNodes.includes(node.id)
                const score = node.type === '闯关' ? quizBest[id] : undefined
                return <article key={node.id} className={`relative rounded-2xl border bg-[#fbfcf9] p-4 transition sm:p-5 ${completed ? 'border-[#b9cdbb]' : 'border-[#dfe5dc] hover:border-[#b8c8b9]'}`}>
                  <span className={`absolute -left-[31px] top-7 h-3 w-3 rounded-full border-2 border-[#f7f8f5] sm:-left-[43px] ${completed ? 'bg-[#3d7258]' : 'bg-[#a7b5a9]'}`} />
                  <div className="flex items-start gap-3">
                    <button onClick={() => openNode(node.type)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-4 text-left focus-visible:outline-2 focus-visible:outline-[#245746]">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${node.type === '阅读' ? 'bg-[#e7eee7] text-[#38634f]' : node.type === '精读' ? 'bg-[#e7edf0] text-[#3d6070]' : 'bg-[#f2eadd] text-[#93652f]'}`}>{node.type === '阅读' ? <BookOpen size={20} /> : node.type === '精读' ? <Headphones size={20} /> : <Trophy size={20} />}</span>
                      <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="font-serif text-lg font-semibold text-[#2a4437]">{node.title}</span><span className="rounded-full bg-[#f0f2ed] px-2 py-0.5 text-[10px] text-[#718078]">{node.type}</span>{score !== undefined && score > 0 && <span className="text-xs font-medium text-[#9a6a34]">{score} 分</span>}</span><span className="mt-2 block text-sm leading-6 text-[#697970]">{node.description}</span></span>
                      <ChevronRight size={17} className="mt-3 shrink-0 text-[#8a958e]" />
                    </button>
                    {node.type !== '闯关' && <button onClick={() => toggleCompleteNode(node.id)} className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-[#245746] ${completed ? 'text-[#397054] hover:bg-[#e4eee3]' : 'text-[#a0aba3] hover:bg-[#edf1e9] hover:text-[#4b6f5a]'}`} aria-label={completed ? `取消完成${node.title}` : `标记完成${node.title}`}>{completed ? <CheckCircle2 size={21} /> : <Circle size={20} />}</button>}
                  </div>
                </article>
              })}
            </div>
          </section>)}
        </div>

        <aside className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5 lg:sticky lg:top-24">
          <h3 className="flex items-center gap-2 font-serif text-lg font-semibold"><ListTree size={18} className="text-[#47715a]" />全书大纲</h3>
          <div className="mt-5 space-y-5">
            <div><h4 className="text-sm font-semibold text-[#3c5548]">一、理解自己</h4><ul className="mt-2 space-y-2 border-l border-[#d8e1d6] pl-4 text-sm leading-6 text-[#6b7b70]"><li>大脑的三重角色</li><li>焦虑与耐心</li><li>元认知：观察自己的思考</li></ul></div>
            <div><h4 className="text-sm font-semibold text-[#3c5548]">二、建立方法</h4><ul className="mt-2 space-y-2 border-l border-[#d8e1d6] pl-4 text-sm leading-6 text-[#6b7b70]"><li>专注力与深度学习</li><li>行动力与反馈</li><li>形成自己的成长回路</li></ul></div>
          </div>
          <div className="mt-6 rounded-xl bg-[#edf1e9] p-4"><div className="flex items-center gap-2 text-sm font-medium text-[#405e4c]"><Target size={16} />自由学习，不必闯关解锁</div><p className="mt-2 text-xs leading-5 text-[#6e7f73]">阅读、听讲和挑战分别记录。你可以按自己的节奏选择路径。</p></div>
          <button onClick={() => navigate(`/reader/${id}`)} className="mt-5 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] text-sm font-medium text-white transition hover:bg-[#1c493a]"><BookOpen size={16} />从第一站开始</button>
        </aside>
      </div>
    </div>
  )
}
