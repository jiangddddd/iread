import { useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { BookOpen, Bookmark, Compass, Headphones, Library, Pause, Play, Search, Sparkles, Trophy, UserRound, X } from 'lucide-react'
import { useApp } from '../store'

const navigation = [
  { to: '/shelf', label: '书架', icon: Library },
  { to: '/', label: '发现', icon: Compass },
  { to: '/challenges', label: '挑战', icon: Trophy },
  { to: '/profile', label: '我的', icon: UserRound },
]

const pageTitles: Record<string, string> = {
  '/': '发现好书',
  '/shelf': '我的书架',
  '/challenges': '阅读挑战',
  '/profile': '个人中心',
  '/notes': '我的笔记',
}

export function MiniPlayer() {
  const location = useLocation()
  const navigate = useNavigate()
  const { isPlaying, hasStartedAudio, currentTime, duration, togglePlay, seek } = useApp()
  if (!hasStartedAudio || location.pathname.startsWith('/lesson')) return null

  return (
    <aside className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-[#dce3dc] bg-[#fbfcf9]/95 p-3 shadow-[0_12px_40px_rgba(30,54,44,0.14)] backdrop-blur-xl lg:left-auto lg:right-6 lg:bottom-6 lg:w-[390px]" aria-label="迷你播放器">
      <button onClick={() => navigate('/lesson/awakening')} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#245746] text-[#eff5eb] transition hover:bg-[#1c493a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746]" aria-label="打开声音精读">
        <Headphones size={20} />
      </button>
      <button onClick={() => navigate('/lesson/awakening')} className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#245746]">
        <p className="truncate text-sm font-semibold text-[#213c32]">为什么我们总是焦虑？</p>
        <div className="mt-1.5 flex items-center gap-2">
          <input aria-label="播放进度" type="range" min={0} max={duration || 72} step={1} value={currentTime} onChange={(event) => seek(Number(event.target.value))} onClick={(event) => event.stopPropagation()} className="audio-range mini-range" />
          <span className="shrink-0 text-[10px] tabular-nums text-[#718078]">{Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')}</span>
        </div>
      </button>
      <button onClick={togglePlay} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#e4ece5] text-[#245746] transition hover:bg-[#d8e5da] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746]" aria-label={isPlaying ? '暂停' : '播放'}>
        {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
      </button>
    </aside>
  )
}

export default function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const { toast, notes, xp, user } = useApp()
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const isReading = location.pathname.startsWith('/reader')

  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    navigate(`/?search=${encodeURIComponent(search.trim())}`)
    setSearchOpen(false)
  }

  return (
    <div className="min-h-screen bg-[#f7f8f5] text-[#21352d]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-[#e1e5df] bg-[#fbfcf9] px-5 py-7 lg:flex">
        <NavLink to="/" className="mb-10 flex items-center gap-3 rounded-lg px-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245746]">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#245746] text-[#edf3e9]"><BookOpen size={22} /></span>
          <span><span className="block font-serif text-lg font-bold tracking-wide">我爱阅读</span><span className="block text-[10px] tracking-[0.3em] text-[#76847c]">读万卷书</span></span>
        </NavLink>
        <nav className="space-y-2" aria-label="主导航">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-12 items-center gap-3 rounded-xl px-4 text-[15px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] ${isActive ? 'bg-[#e7eee8] text-[#204f3e]' : 'text-[#69766f] hover:bg-[#f0f2ed] hover:text-[#294b3d]'}`}>
              <Icon size={19} strokeWidth={1.8} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="my-6 h-px bg-[#e6e9e3]" />
        <NavLink to="/notes" className={({ isActive }) => `-mt-2 flex min-h-12 items-center gap-3 rounded-xl px-4 text-[15px] font-medium transition focus-visible:outline-2 focus-visible:outline-[#245746] ${isActive ? 'bg-[#e7eee8] text-[#204f3e]' : 'text-[#69766f] hover:bg-[#f0f2ed]'}`}>
          <Bookmark size={19} strokeWidth={1.8} />我的笔记<span className="ml-auto text-xs">{notes.length}</span>
        </NavLink>
        <div className="mt-auto rounded-2xl bg-[#edf1e9] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#355345]"><Sparkles size={16} />本周阅读</div>
          <p className="font-serif text-2xl font-bold text-[#244839]">4 <span className="text-sm font-normal">天</span></p>
          <p className="mt-1 text-xs leading-5 text-[#69766f]">累计 186 分钟，比上周多读 32 分钟。</p>
        </div>
        <NavLink to="/profile" className="mt-5 flex min-h-12 items-center gap-3 rounded-xl px-2 transition hover:bg-[#f0f2ed] focus-visible:outline-2 focus-visible:outline-[#245746]">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d9b775] font-serif font-bold text-[#513e22]">{user?.nickname.slice(0, 1) || '阅'}</span>
          <span className="text-sm"><span className="block font-medium">{user?.nickname || '林阅'}</span><span className="text-xs text-[#7c8781]">{xp} 经验值</span></span>
        </NavLink>
      </aside>

      {!isReading && (
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#e3e7e1] bg-[#f7f8f5]/90 px-4 backdrop-blur-lg sm:px-6 lg:ml-60 lg:h-[72px] lg:px-10">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#245746] text-white"><BookOpen size={19} /></span>
            <span className="font-serif text-lg font-bold">我爱阅读</span>
          </div>
          <h1 className="hidden text-sm font-medium text-[#5e6e65] lg:block">{pageTitles[location.pathname] || '读万卷书'}</h1>
          <div className="flex items-center gap-2">
            <form onSubmit={submitSearch} className="relative hidden md:block" role="search">
              <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#7d8982]" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 w-60 rounded-full border border-[#dfe4dd] bg-[#fbfcf9] pl-11 pr-4 text-sm outline-none transition placeholder:text-[#89938d] focus:border-[#71917f] focus:ring-2 focus:ring-[#71917f]/10" placeholder="搜索书名或作者" aria-label="搜索书名或作者" />
            </form>
            <button onClick={() => setSearchOpen((value) => !value)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#52665b] transition hover:bg-[#e9ede7] focus-visible:outline-2 focus-visible:outline-[#245746] md:hidden" aria-label={searchOpen ? '关闭搜索' : '搜索'}>
              {searchOpen ? <X size={20} /> : <Search size={20} />}
            </button>
            <NavLink to="/profile" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#d9b775] font-serif font-bold text-[#513e22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245746] lg:hidden" aria-label="个人中心">{user?.nickname.slice(0, 1) || '阅'}</NavLink>
          </div>
          {searchOpen && (
            <form onSubmit={submitSearch} className="absolute inset-x-4 top-[68px] flex gap-2 rounded-2xl border border-[#dfe4dd] bg-[#fbfcf9] p-3 shadow-lg md:hidden" role="search">
              <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 rounded-xl bg-[#f0f2ed] px-4 text-base outline-none focus:ring-2 focus:ring-[#71917f]" placeholder="搜索书名或作者" aria-label="搜索书名或作者" />
              <button type="submit" className="min-h-11 cursor-pointer rounded-xl bg-[#245746] px-4 text-white">搜索</button>
            </form>
          )}
        </header>
      )}

      <main className={`pb-32 lg:ml-60 lg:pb-12 ${isReading ? '' : 'px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8'}`}>
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[72px] items-start justify-around border-t border-[#dfe4dc] bg-[#fbfcf9]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-2 backdrop-blur-xl lg:hidden" aria-label="手机导航">
        {navigation.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-12 min-w-16 flex-col items-center justify-center gap-1 rounded-xl px-3 text-[11px] transition focus-visible:outline-2 focus-visible:outline-[#245746] ${isActive ? 'text-[#245746]' : 'text-[#78847d]'}`}>
            <Icon size={21} strokeWidth={1.8} />{label}
          </NavLink>
        ))}
      </nav>
      <MiniPlayer />
      {toast && <div className="fixed left-1/2 top-5 z-50 w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-full bg-[#203e33] px-5 py-3 text-center text-sm text-[#f5f8f2] shadow-xl" role="status">{toast}</div>}
    </div>
  )
}
