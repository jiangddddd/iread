import { useState, type ReactNode } from 'react'
import { Check, Copy, FileText, Link as LinkIcon, Share2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { Note } from '../data'
import { useApp } from '../store'

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-[#e5e8e2] ${className}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-[#2e6654] transition-all duration-200" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function ShareDialog({ title, description, trigger }: { title: string; description: string; trigger: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const { showToast } = useApp()
  const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${window.location.search ? '&' : '?'}from=share`

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
    } catch {
      const text = document.createElement('textarea')
      text.value = shareUrl
      document.body.appendChild(text)
      text.select()
      document.execCommand('copy')
      text.remove()
    }
    setCopied(true)
    showToast('分享链接已复制')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-[calc(100%-32px)] rounded-3xl border-[#e2e5de] bg-[#fbfcf9] p-6 sm:max-w-md sm:p-8">
        <DialogHeader>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7eee8] text-[#285b4a]">
            <Share2 size={22} />
          </div>
          <DialogTitle className="font-serif text-2xl text-[#1c3029]">把这份收获分享出去</DialogTitle>
          <DialogDescription className="pt-2 text-left leading-relaxed text-[#64716b]">
            朋友打开链接后即可查看分享内容，不会获得你的账号、进度或私人笔记。
          </DialogDescription>
        </DialogHeader>
        <div className="my-5 rounded-2xl border border-[#e0e5de] bg-white p-5 text-left">
          <p className="mb-2 text-xs font-medium tracking-wider text-[#748079]">我爱阅读-读万卷书</p>
          <h3 className="font-serif text-lg font-semibold text-[#1c3029]">{title}</h3>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#64716b]">{description}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-[#f0f2ed] px-4 py-3 text-left text-xs text-[#64716b]">
          <LinkIcon size={15} className="shrink-0" />
          <span className="truncate">{shareUrl}</span>
        </div>
        <button onClick={copyLink} className="mt-5 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-5 font-medium text-[#f8faf6] transition hover:bg-[#1c493a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] active:scale-[0.98]">
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? '已复制链接' : '复制分享链接'}
        </button>
      </DialogContent>
    </Dialog>
  )
}

export function NoteDialog({ bookId, chapter, quote, trigger, type = '自由笔记' }: {
  bookId: string
  chapter: string
  quote?: string
  trigger: ReactNode
  type?: Note['type']
}) {
  const [open, setOpen] = useState(false)
  const { addNote, showToast, user } = useApp()
  const draftKey = `iread-note-draft:${user?.id || 'guest'}:${bookId}:${chapter}:${type}:${quote || ''}`
  const [content, setContent] = useState(() => {
    try { return localStorage.getItem(draftKey) || '' } catch { return '' }
  })
  const [error, setError] = useState('')

  const updateContent = (value: string) => {
    setContent(value)
    setError('')
    try { localStorage.setItem(draftKey, value) } catch { /* The draft remains visible in the editor. */ }
  }

  const discardDraft = () => {
    if (!window.confirm('确定放弃这条本机草稿吗？')) return
    try { localStorage.removeItem(draftKey) } catch { /* No further action is required. */ }
    setContent('')
    setOpen(false)
    showToast('本机草稿已放弃')
  }

  const save = () => {
    if (!content.trim()) {
      setError('写下一点想法再保存吧')
      return
    }
    addNote({ bookId, chapter, quote, content: content.trim(), type })
    try { localStorage.removeItem(draftKey) } catch { /* The saved note is already available. */ }
    setContent('')
    setError('')
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-[calc(100%-32px)] rounded-3xl border-[#e2e5de] bg-[#fbfcf9] p-6 sm:max-w-lg sm:p-8">
        <DialogHeader>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7eee8] text-[#285b4a]">
            <FileText size={22} />
          </div>
          <DialogTitle className="text-left font-serif text-2xl text-[#1c3029]">记下此刻的想法</DialogTitle>
          <DialogDescription className="text-left text-[#64716b]">{chapter} · 默认仅自己可见</DialogDescription>
        </DialogHeader>
        {quote && <blockquote className="my-5 border-l-2 border-[#91a99c] bg-[#f0f3ee] px-4 py-3 text-left font-serif text-sm leading-7 text-[#53635b]">{quote}</blockquote>}
        <label htmlFor="note-content" className="mb-2 mt-5 block text-left text-sm font-medium text-[#33483f]">我的笔记</label>
        <textarea
          id="note-content"
          value={content}
          onChange={(event) => updateContent(event.target.value)}
          placeholder="记录一个观点、一个问题，或准备付诸行动的改变……"
          className="min-h-36 w-full resize-none rounded-2xl border border-[#dce2da] bg-white p-4 text-base leading-7 text-[#253c33] outline-none transition placeholder:text-[#929b95] focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15"
          autoFocus
        />
        {error && <p className="mt-2 text-left text-sm text-[#a44536]" role="alert">{error}</p>}
        {content.trim() && <p className="mt-2 text-left text-xs text-[#718078]">草稿仅保存在本机，关闭后仍可继续编辑。</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {content.trim() && <button onClick={discardDraft} className="mr-auto min-h-11 cursor-pointer rounded-xl px-3 text-[#9a5748] hover:bg-[#f7eae5]">放弃草稿</button>}
          <button onClick={() => { setOpen(false); if (content.trim()) showToast('草稿已保留在本机') }} className="min-h-11 cursor-pointer rounded-xl px-5 text-[#5c6a63] transition hover:bg-[#eef1ec]">保留并关闭</button>
          <button onClick={save} className="min-h-11 cursor-pointer rounded-xl bg-[#245746] px-6 font-medium text-white transition hover:bg-[#1c493a] active:scale-[0.98]">保存笔记</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
