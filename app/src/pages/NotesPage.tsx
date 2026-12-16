import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, BookOpen, FileText, NotebookPen, Pencil, Plus, Quote, Share2, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { books, type Note } from '../data'
import { NoteDialog, ShareDialog } from '../components/Common'
import { useApp } from '../store'

function EditNoteDialog({ note }: { note: Note }) {
  const { updateNote } = useApp()
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState(note.content)
  const [error, setError] = useState('')
  const save = () => {
    if (!content.trim()) { setError('笔记内容不能为空'); return }
    updateNote(note.id, content.trim())
    setOpen(false)
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><button className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#6b7b70] transition hover:bg-[#e9eee6] focus-visible:outline-2 focus-visible:outline-[#245746]" aria-label="编辑笔记"><Pencil size={16} /></button></DialogTrigger><DialogContent className="max-w-[calc(100%-32px)] rounded-3xl bg-[#fbfcf9] p-6 sm:max-w-lg sm:p-8"><DialogHeader><DialogTitle className="font-serif text-2xl">编辑笔记</DialogTitle><DialogDescription>{note.chapter}</DialogDescription></DialogHeader>{note.quote && <blockquote className="my-4 border-l-2 border-[#91a99c] bg-[#f0f3ee] px-4 py-3 font-serif text-sm leading-7 text-[#53635b]">{note.quote}</blockquote>}<textarea value={content} onChange={(event) => { setContent(event.target.value); setError('') }} className="mt-4 min-h-40 w-full resize-none rounded-2xl border border-[#dce2da] bg-white p-4 text-base leading-7 outline-none focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15" aria-label="笔记内容" />{error && <p className="mt-2 text-sm text-[#a44536]">{error}</p>}<div className="mt-5 flex justify-end gap-3"><button onClick={() => setOpen(false)} className="min-h-11 cursor-pointer rounded-xl px-5 text-[#5c6a63] hover:bg-[#eef1ec]">取消</button><button onClick={save} className="min-h-11 cursor-pointer rounded-xl bg-[#245746] px-6 font-medium text-white">保存修改</button></div></DialogContent></Dialog>
}

export default function NotesPage() {
  const navigate = useNavigate()
  const { notes, deleteNote } = useApp()
  const [bookFilter, setBookFilter] = useState('all')
  const filtered = useMemo(() => notes.filter((note) => bookFilter === 'all' || note.bookId === bookFilter), [notes, bookFilter])

  return (
    <div className="mx-auto max-w-5xl">
      <button onClick={() => navigate(-1)} className="mb-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#68786e] hover:bg-[#e9eee6]"><ArrowLeft size={17} />返回</button>
      <section className="flex flex-wrap items-end justify-between gap-5"><div><p className="mb-2 text-sm text-[#738078]">让思考留下痕迹</p><h2 className="font-serif text-3xl font-semibold sm:text-4xl">我的笔记</h2><p className="mt-3 text-sm text-[#6c7a71]">共 {notes.length} 条思考，默认仅自己可见。</p></div><NoteDialog bookId="awakening" chapter="全书笔记" trigger={<button className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#245746] px-5 text-sm font-medium text-white transition hover:bg-[#1c493a]"><Plus size={17} />写一条笔记</button>} /></section>
      <div className="no-scrollbar -mx-4 mt-7 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"><button onClick={() => setBookFilter('all')} className={`min-h-10 shrink-0 cursor-pointer rounded-full border px-4 text-sm ${bookFilter === 'all' ? 'border-[#245746] bg-[#245746] text-white' : 'border-[#dfe4dc] bg-[#fbfcf9] text-[#63736a]'}`}>全部书籍</button>{books.filter((book) => notes.some((note) => note.bookId === book.id)).map((book) => <button key={book.id} onClick={() => setBookFilter(book.id)} className={`min-h-10 shrink-0 cursor-pointer rounded-full border px-4 text-sm ${bookFilter === book.id ? 'border-[#245746] bg-[#245746] text-white' : 'border-[#dfe4dc] bg-[#fbfcf9] text-[#63736a]'}`}>{book.title}</button>)}</div>
      {filtered.length ? <section className="mt-5 grid items-start gap-4 md:grid-cols-2">{filtered.map((note) => {
        const book = books.find((item) => item.id === note.bookId) || books[0]
        return <article key={note.id} className="flex min-h-[240px] flex-col rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5 transition hover:border-[#bdccbd] sm:p-6">
          <div className="flex items-center gap-2 text-xs"><span className="rounded-full bg-[#edf1e9] px-2.5 py-1 font-medium text-[#4f6b59]">{note.type}</span><span className="text-[#8a958e]">{note.syncStatus === 'pending' ? '已存本机，等待同步' : note.syncStatus === 'conflict' ? '待核对云端更新' : note.createdAt}</span><div className="ml-auto flex"><EditNoteDialog note={note} /><button onClick={() => { if (window.confirm('确定删除这条笔记吗？此操作无法撤销。')) deleteNote(note.id) }} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#9b6b5f] transition hover:bg-[#f7eae5]" aria-label="删除笔记"><Trash2 size={16} /></button></div></div>
          {note.quote && <blockquote className="mt-5 border-l-2 border-[#b0c0b2] pl-4 font-serif text-sm leading-7 text-[#6a786e]"><Quote size={14} className="mb-1 text-[#a3b1a5]" />{note.quote}</blockquote>}
          <p className="mt-5 flex-1 whitespace-pre-wrap font-serif text-[17px] leading-8 text-[#354c40]">{note.content}</p>
          <div className="mt-6 flex items-center border-t border-[#e6e9e3] pt-4"><button onClick={() => navigate(`/book/${book.id}`)} className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 truncate text-left text-xs text-[#6c7c71] hover:text-[#315c49]"><BookOpen size={14} className="shrink-0" /><span className="truncate">《{book.title}》· {note.chapter}</span></button><ShareDialog title={`关于《${book.title}》的阅读笔记`} description={note.content} trigger={<button className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#587363] transition hover:bg-[#e9eee6]" aria-label="分享笔记"><Share2 size={16} /></button>} /></div>
        </article>
      })}</section> : <div className="mt-8 rounded-3xl border border-dashed border-[#cad4c9] py-20 text-center"><FileText size={32} className="mx-auto text-[#87988b]" /><h3 className="mt-4 font-serif text-xl">这里还没有笔记</h3><p className="mt-2 text-sm text-[#718078]">读到一个触动你的句子时，记得停下来写两句。</p><button onClick={() => navigate('/')} className="mt-5 min-h-11 cursor-pointer rounded-xl bg-[#245746] px-5 text-white">去阅读</button></div>}
      <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[#edf1e9] p-5 text-xs leading-6 text-[#64776a]"><NotebookPen size={17} className="mt-1 shrink-0" /><p>分享笔记时会生成一份公开快照。之后修改私人笔记，不会自动改变已经分享的内容。</p></div>
    </div>
  )
}
