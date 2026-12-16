import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BookOpen, ChevronRight, MoreHorizontal, Trash2 } from 'lucide-react'
import { books, type ShelfStatus } from '../data'
import { BookCover } from '../components/BookCover'
import { ProgressBar } from '../components/Common'
import { useApp } from '../store'

const tabs: { key: 'all' | ShelfStatus; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'reading', label: '在读' },
  { key: 'want', label: '想读' },
  { key: 'done', label: '已完成' },
]

const statusLabels: Record<ShelfStatus, string> = { want: '想读', reading: '在读', done: '已完成' }

export default function ShelfPage() {
  const navigate = useNavigate()
  const { shelf, readingProgress, setShelfStatus, removeFromShelf } = useApp()
  const [tab, setTab] = useState<'all' | ShelfStatus>('all')
  const [menu, setMenu] = useState<string | null>(null)
  const shelfBooks = books.filter((book) => shelf[book.id] && (tab === 'all' || shelf[book.id] === tab))
  const completed = Object.values(shelf).filter((status) => status === 'done').length

  return (
    <div className="mx-auto max-w-6xl">
      <section className="flex flex-wrap items-end justify-between gap-5">
        <div><p className="mb-2 text-sm text-[#738078]">我的阅读角落</p><h2 className="font-serif text-3xl font-semibold text-[#20382e] sm:text-4xl">书架上的每一本，<br className="sm:hidden" />都有新的开始。</h2></div>
        <button onClick={() => navigate('/')} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#cfd8ce] bg-[#fbfcf9] px-4 text-sm font-medium text-[#315c49] transition hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-[#245746]"><BookOpen size={17} />去找本书</button>
      </section>

      <section className="mt-8 grid grid-cols-3 overflow-hidden rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9]" aria-label="书架统计">
        <div className="p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#285241] sm:text-3xl">{Object.keys(shelf).length}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">全部藏书</p></div>
        <div className="border-l border-[#e4e8e1] p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#285241] sm:text-3xl">{Object.values(shelf).filter((s) => s === 'reading').length}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">正在阅读</p></div>
        <div className="border-l border-[#e4e8e1] p-4 sm:p-6"><p className="font-serif text-2xl font-semibold text-[#285241] sm:text-3xl">{completed}</p><p className="mt-1 text-xs text-[#758178] sm:text-sm">已经读完</p></div>
      </section>

      <div className="mt-8 flex gap-2 border-b border-[#dfe4dc]">
        {tabs.map((item) => <button key={item.key} onClick={() => setTab(item.key)} className={`relative min-h-12 cursor-pointer px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-[#245746] ${tab === item.key ? 'text-[#245746] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-[#245746]' : 'text-[#77837c] hover:text-[#365748]'}`}>{item.label}<span className="ml-1.5 text-xs">{item.key === 'all' ? Object.keys(shelf).length : Object.values(shelf).filter((s) => s === item.key).length}</span></button>)}
      </div>

      {shelfBooks.length ? <section className="mt-5 space-y-3" aria-label="书架书目">
        {shelfBooks.map((book) => {
          const progress = readingProgress[book.id] || 0
          return (
            <article key={book.id} className="relative flex gap-4 rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-4 transition hover:border-[#c2d0c2] sm:items-center sm:gap-6 sm:p-5">
              <button onClick={() => navigate(`/book/${book.id}`)} className="shrink-0 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245746]"><BookCover book={book} className="w-[72px] sm:w-20" /></button>
              <div className="min-w-0 flex-1 self-center">
                <div className="flex items-start gap-2"><button onClick={() => navigate(`/book/${book.id}`)} className="min-w-0 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#245746]"><h3 className="truncate font-serif text-lg font-semibold text-[#233d32] sm:text-xl">{book.title}</h3><p className="mt-1 truncate text-xs text-[#758178] sm:text-sm">{book.author} · {book.category}</p></button></div>
                <div className="mt-4 max-w-md"><div className="mb-2 flex items-center justify-between text-xs text-[#758178]"><span>{progress ? `已读至 ${progress}%` : '还未开始阅读'}</span><span>{statusLabels[shelf[book.id]]}</span></div><ProgressBar value={progress} /></div>
              </div>
              <button onClick={() => navigate(progress ? `/reader/${book.id}` : `/book/${book.id}`)} className="hidden min-h-11 cursor-pointer items-center gap-1 rounded-xl bg-[#e8eee6] px-4 text-sm font-medium text-[#2b5b48] transition hover:bg-[#dfe8dc] focus-visible:outline-2 focus-visible:outline-[#245746] sm:flex">{progress ? '继续阅读' : '查看详情'}<ChevronRight size={16} /></button>
              <div className="absolute right-2 top-2 sm:static">
                <button onClick={() => setMenu(menu === book.id ? null : book.id)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#718078] transition hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-[#245746]" aria-label={`${book.title}更多操作`} aria-expanded={menu === book.id}><MoreHorizontal size={20} /></button>
                {menu === book.id && <div className="absolute right-0 top-11 z-20 w-44 rounded-xl border border-[#dfe4dc] bg-[#fbfcf9] p-2 shadow-xl">
                  {(['want', 'reading', 'done'] as ShelfStatus[]).filter((status) => status !== shelf[book.id]).map((status) => <button key={status} onClick={() => { setShelfStatus(book.id, status); setMenu(null) }} className="flex min-h-10 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm text-[#4e6257] hover:bg-[#edf1e9]">标记为{statusLabels[status]}</button>)}
                  <button onClick={() => { removeFromShelf(book.id); setMenu(null) }} className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm text-[#a1483b] hover:bg-[#f8ece9]"><Trash2 size={15} />移出书架</button>
                </div>}
              </div>
              <button onClick={() => navigate(progress ? `/reader/${book.id}` : `/book/${book.id}`)} className="absolute bottom-4 right-4 min-h-9 cursor-pointer rounded-lg px-2 text-xs font-medium text-[#2c604c] sm:hidden">{progress ? '继续阅读' : '查看详情'}<ChevronRight size={13} className="inline" /></button>
            </article>
          )
        })}
      </section> : <div className="mt-8 rounded-3xl border border-dashed border-[#c9d3c8] py-20 text-center"><BookOpen size={32} className="mx-auto text-[#84988a]" /><h3 className="mt-4 font-serif text-xl">这一格还空着</h3><p className="mt-2 text-sm text-[#718078]">去发现页挑一本想读的书吧。</p><button onClick={() => navigate('/')} className="mt-5 min-h-11 cursor-pointer rounded-xl bg-[#245746] px-5 text-white">发现好书</button></div>}
      <p className="mt-6 text-center text-xs leading-5 text-[#87918b]">移出书架不会删除你的笔记与历史进度。</p>
    </div>
  )
}
