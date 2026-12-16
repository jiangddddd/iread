import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Award, BookOpen, ChevronRight, Clock3, Cloud, CloudOff, FileText, Headphones, Leaf, LogOut, MessageSquareText, RefreshCw, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import AuthDialog from '../components/AuthDialog'
import { useApp } from '../store'

const week = [
  { day: '一', value: 30 }, { day: '二', value: 48 }, { day: '三', value: 22 }, { day: '四', value: 66 },
  { day: '五', value: 42 }, { day: '六', value: 78 }, { day: '日', value: 34 },
]

export default function ProfilePage() {
  const navigate = useNavigate()
  const { notes, shelf, xp, quizBest, showToast, user, syncStatus, syncMessage, pendingCount, syncNow, signOut } = useApp()
  const [feedback, setFeedback] = useState('')
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [error, setError] = useState('')

  const submitFeedback = () => {
    if (feedback.trim().length < 4) { setError('请至少写下 4 个字，让我们了解你的想法'); return }
    localStorage.setItem('iread-last-feedback', feedback.trim())
    setFeedback('')
    setFeedbackOpen(false)
    showToast('反馈已保存，感谢你的建议')
  }

  return (
    <div className="mx-auto max-w-5xl">
      <section className="relative overflow-hidden rounded-[28px] bg-[#293f36] p-6 text-[#eef4eb] sm:p-9">
        <div className="profile-leaf" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-center gap-5"><span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#d9b775] font-serif text-3xl font-bold text-[#513e22] ring-4 ring-[#ffffff]/10">{user?.nickname.slice(0, 1) || '阅'}</span><div className="min-w-0 flex-1"><h2 className="font-serif text-3xl font-semibold">{user?.nickname || '林阅'}</h2><p className="mt-2 text-sm text-[#b8c8bd]">{user ? `@${user.username} · 账号数据独立保存` : '本地体验账号 · 今天也读一点'}</p></div><div className="rounded-2xl border border-[#5c7164] px-5 py-3 text-center"><p className="font-serif text-2xl font-semibold">{xp}</p><p className="mt-1 text-xs text-[#b8c8bd]">经验值</p></div></div>
        <div className="relative z-10 mt-8 grid grid-cols-3 gap-3 border-t border-[#51665a] pt-6"><div><p className="font-serif text-2xl font-semibold">{Object.keys(shelf).length}</p><p className="mt-1 text-xs text-[#b8c8bd]">书架藏书</p></div><div><p className="font-serif text-2xl font-semibold">{notes.length}</p><p className="mt-1 text-xs text-[#b8c8bd]">我的笔记</p></div><div><p className="font-serif text-2xl font-semibold">{Object.values(quizBest).filter((score) => score >= 80).length}</p><p className="mt-1 text-xs text-[#b8c8bd]">通过关卡</p></div></div>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5 sm:p-7"><div className="flex items-start justify-between"><div><h3 className="font-serif text-xl font-semibold">本周阅读</h3><p className="mt-1 text-sm text-[#748078]">一点点积累，也算数。</p></div><div className="text-right"><p className="font-serif text-2xl font-semibold text-[#315a47]">186 <span className="text-xs font-normal">分钟</span></p><p className="mt-1 text-xs text-[#4f765e]">比上周 +32 分钟</p></div></div><div className="mt-7 flex h-36 items-end justify-between gap-3">{week.map((item, index) => <div key={item.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="text-[10px] tabular-nums text-[#839087]">{item.value}m</span><div className={`w-full max-w-7 rounded-t-md transition-all ${index === 5 ? 'bg-[#2e6654]' : 'bg-[#cbd9cc]'}`} style={{ height: `${item.value}%` }} /><span className="text-xs text-[#758178]">{item.day}</span></div>)}</div></section>

          <section className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5 sm:p-7"><h3 className="font-serif text-xl font-semibold">学习足迹</h3><p className="mt-1 text-sm text-[#748078]">三种进度，各自记录你的真实投入。</p><div className="mt-6 space-y-5"><div><div className="mb-2 flex items-center gap-2 text-sm"><BookOpen size={17} className="text-[#43705a]" /><span className="font-medium">原文阅读</span><span className="ml-auto text-xs text-[#6d7d72]">2 本书在读 · 36%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#e7ebe4]"><div className="h-full w-[36%] rounded-full bg-[#3b7259]" /></div></div><div><div className="mb-2 flex items-center gap-2 text-sm"><Headphones size={17} className="text-[#547488]" /><span className="font-medium">声音精读</span><span className="ml-auto text-xs text-[#6d7d72]">1 节在听 · 已听 18 分钟</span></div><div className="h-2 overflow-hidden rounded-full bg-[#e7ebe4]"><div className="h-full w-[24%] rounded-full bg-[#668899]" /></div></div><div><div className="mb-2 flex items-center gap-2 text-sm"><Trophy size={17} className="text-[#9c743e]" /><span className="font-medium">阅读挑战</span><span className="ml-auto text-xs text-[#6d7d72]">最高 {Math.max(0, ...Object.values(quizBest))} 分</span></div><div className="h-2 overflow-hidden rounded-full bg-[#e7ebe4]"><div className="h-full rounded-full bg-[#b08a51]" style={{ width: `${Math.max(0, ...Object.values(quizBest))}%` }} /></div></div></div></section>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9] p-5"><h3 className="font-serif text-lg font-semibold">我的成就</h3><div className="mt-5 grid grid-cols-3 gap-2 text-center"><div><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#e3eddf] text-[#477052]"><Leaf size={21} /></span><p className="mt-2 text-xs text-[#596e5f]">阅读新芽</p></div><div><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f1e7d6] text-[#9c743e]"><Clock3 size={21} /></span><p className="mt-2 text-xs text-[#596e5f]">坚持 4 天</p></div><div className={quizBest.awakening >= 80 ? '' : 'opacity-35'}><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#e4e9ee] text-[#577286]"><Award size={21} /></span><p className="mt-2 text-xs text-[#596e5f]">学以致用</p></div></div></section>

          <section className="overflow-hidden rounded-2xl border border-[#e0e5dd] bg-[#fbfcf9]"><button onClick={() => navigate('/notes')} className="flex min-h-16 w-full cursor-pointer items-center gap-3 border-b border-[#e6e9e3] px-5 text-left text-sm transition hover:bg-[#f0f3ed]"><FileText size={18} className="text-[#5a7463]" /><span>我的笔记</span><span className="ml-auto text-xs text-[#859087]">{notes.length} 条</span><ChevronRight size={16} className="text-[#8b968f]" /></button><button onClick={() => navigate('/shelf')} className="flex min-h-16 w-full cursor-pointer items-center gap-3 border-b border-[#e6e9e3] px-5 text-left text-sm transition hover:bg-[#f0f3ed]"><BookOpen size={18} className="text-[#5a7463]" /><span>管理书架</span><ChevronRight size={16} className="ml-auto text-[#8b968f]" /></button><Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}><DialogTrigger asChild><button className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-5 text-left text-sm transition hover:bg-[#f0f3ed]"><MessageSquareText size={18} className="text-[#5a7463]" /><span>意见反馈</span><ChevronRight size={16} className="ml-auto text-[#8b968f]" /></button></DialogTrigger><DialogContent className="max-w-[calc(100%-32px)] rounded-3xl bg-[#fbfcf9] p-6 sm:max-w-md"><DialogHeader><DialogTitle className="font-serif text-2xl">告诉我们你的想法</DialogTitle><DialogDescription>你的建议会帮助我们改进阅读体验。</DialogDescription></DialogHeader><textarea value={feedback} onChange={(event) => { setFeedback(event.target.value); setError('') }} className="mt-5 min-h-36 w-full rounded-2xl border border-[#dce2da] bg-white p-4 text-base leading-7 outline-none focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15" placeholder="哪里好用，哪里还可以更好？" aria-label="反馈内容" />{error && <p className="mt-2 text-sm text-[#a44536]">{error}</p>}<button onClick={submitFeedback} className="mt-5 min-h-12 w-full cursor-pointer rounded-xl bg-[#245746] font-medium text-white">提交反馈</button></DialogContent></Dialog></section>

          <div className="rounded-2xl bg-[#edf1e9] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#425e4c]">{user ? syncStatus === 'pending' || syncStatus === 'conflict' ? <CloudOff size={17} /> : <Cloud size={17} /> : <ShieldCheck size={17} />}{user ? syncStatus === 'synced' ? '账号数据已同步' : syncStatus === 'syncing' ? '正在同步' : syncStatus === 'conflict' ? '等待核对云端更新' : '本机修改等待同步' : '记录保存在本机'}</div>
            <p className="mt-2 text-xs leading-6 text-[#687b6d]">{user ? syncMessage : '游客的书架、笔记、进度与挑战成绩使用浏览器本地存储；登录后使用独立账号空间，不会覆盖这些草稿。'}</p>
            {user && pendingCount > 0 && <p className="mt-2 text-xs font-medium text-[#8a6841]">{pendingCount} 项修改等待同步，退出登录后仍会保留在此账号下。</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {user ? <><button onClick={() => void syncNow()} disabled={syncStatus === 'syncing'} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={16} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />立即同步</button><button onClick={() => void signOut()} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#bdcbbf] px-4 text-sm text-[#526b5b]"><LogOut size={16} />退出登录</button></> : <AuthDialog trigger={<button className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] px-4 text-sm font-medium text-white"><Cloud size={16} />登录 / 注册并同步</button>} />}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-10 flex items-center justify-center gap-2 text-center text-xs text-[#87918b]"><Sparkles size={13} />我爱阅读-读万卷书 · 让每一次阅读有所得</p>
    </div>
  )
}
