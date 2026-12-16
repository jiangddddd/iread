import { useState, type FormEvent, type ReactNode } from 'react'
import { Cloud, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ApiError, apiConfigured } from '../api'
import { useApp } from '../store'

export default function AuthDialog({ trigger }: { trigger: ReactNode }) {
  const { signIn, signUp, showToast } = useApp()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError('')
    setPassword('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const cleanName = username.trim()
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(cleanName)) {
      setError('用户名需为 3–32 位字母、数字、下划线或连字符')
      return
    }
    if (mode === 'register' && !nickname.trim()) {
      setError('请填写昵称')
      return
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('密码至少 8 位，且需同时包含字母和数字')
      return
    }
    setSubmitting(true)
    try {
      if (mode === 'login') await signIn({ username: cleanName, password })
      else await signUp({ username: cleanName, password, nickname: nickname.trim() })
      setPassword('')
      setOpen(false)
      showToast(mode === 'login' ? '登录成功，正在同步账号数据' : '账号已创建，欢迎来到我爱阅读')
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : '操作失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-[calc(100%-32px)] rounded-3xl border-[#e0e5dd] bg-[#fbfcf9] p-6 sm:max-w-md sm:p-8">
        <DialogHeader>
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7eee8] text-[#285b4a]"><Cloud size={23} /></span>
          <DialogTitle className="text-left font-serif text-2xl text-[#1c3029]">{mode === 'login' ? '登录后继续阅读' : '创建你的阅读账号'}</DialogTitle>
          <DialogDescription className="text-left leading-6 text-[#64716b]">书架、笔记、原文和精读进度会保存在账号下。游客草稿仍单独保留在本机。</DialogDescription>
        </DialogHeader>

        <div className="mt-2 grid grid-cols-2 rounded-xl bg-[#edf1e9] p-1" role="tablist" aria-label="账号操作">
          <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => switchMode('login')} className={`min-h-11 cursor-pointer rounded-lg text-sm transition ${mode === 'login' ? 'bg-[#fbfcf9] font-medium text-[#245746] shadow-sm' : 'text-[#66776d]'}`}>登录</button>
          <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => switchMode('register')} className={`min-h-11 cursor-pointer rounded-lg text-sm transition ${mode === 'register' ? 'bg-[#fbfcf9] font-medium text-[#245746] shadow-sm' : 'text-[#66776d]'}`}>注册</button>
        </div>

        <form onSubmit={submit} className="mt-3 space-y-4">
          {mode === 'register' && <div>
            <label htmlFor="auth-nickname" className="mb-2 block text-left text-sm font-medium text-[#33483f]">昵称</label>
            <div className="relative"><UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#819087]" /><input id="auth-nickname" value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={30} autoComplete="nickname" className="min-h-12 w-full rounded-xl border border-[#dce2da] bg-white pl-11 pr-4 text-base outline-none focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15" placeholder="怎样称呼你" /></div>
          </div>}
          <div>
            <label htmlFor="auth-username" className="mb-2 block text-left text-sm font-medium text-[#33483f]">用户名</label>
            <input id="auth-username" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={32} autoComplete="username" className="min-h-12 w-full rounded-xl border border-[#dce2da] bg-white px-4 text-base outline-none focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15" placeholder="3–32 位字母或数字" />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-2 block text-left text-sm font-medium text-[#33483f]">密码</label>
            <div className="relative"><LockKeyhole size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#819087]" /><input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="min-h-12 w-full rounded-xl border border-[#dce2da] bg-white pl-11 pr-4 text-base outline-none focus:border-[#56816e] focus:ring-2 focus:ring-[#56816e]/15" placeholder="至少 8 位，包含字母和数字" /></div>
          </div>
          {!apiConfigured && <p className="rounded-xl bg-[#f7eee8] p-3 text-left text-sm text-[#9a5748]" role="alert">当前预览未配置云端地址，请使用联调环境启动。</p>}
          {error && <p className="rounded-xl bg-[#f7eae5] p-3 text-left text-sm text-[#a44536]" role="alert">{error}</p>}
          <button type="submit" disabled={submitting || !apiConfigured} className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#245746] font-medium text-white transition hover:bg-[#1c493a] disabled:cursor-not-allowed disabled:opacity-55">
            {submitting && <LoaderCircle size={18} className="animate-spin" />}
            {submitting ? '请稍候…' : mode === 'login' ? '登录并同步' : '注册并开始'}
          </button>
        </form>
        <p className="text-left text-xs leading-5 text-[#7a877f]">登录只用于同步你的阅读数据，不会公开私人笔记。</p>
      </DialogContent>
    </Dialog>
  )
}
