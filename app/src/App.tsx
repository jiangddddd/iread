import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router'
import { BookOpen } from 'lucide-react'
import { AppProvider } from './store'
import Shell from './components/Shell'
import './App.css'

const DiscoverPage = lazy(() => import('./pages/DiscoverPage'))
const BookDetailPage = lazy(() => import('./pages/BookDetailPage'))
const ShelfPage = lazy(() => import('./pages/ShelfPage'))
const ReaderPage = lazy(() => import('./pages/ReaderPage'))
const MapPage = lazy(() => import('./pages/MapPage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))
const InsightsPage = lazy(() => import('./pages/InsightsPage'))
const ChallengePage = lazy(() => import('./pages/ChallengePage'))
const ChallengesPage = lazy(() => import('./pages/ChallengesPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const NotesPage = lazy(() => import('./pages/NotesPage'))

function NotFoundPage() {
  const navigate = useNavigate()
  return <div className="flex min-h-[60vh] flex-col items-center justify-center text-center"><BookOpen size={38} className="text-[#698273]" /><h2 className="mt-5 font-serif text-3xl font-semibold">这一页还没有内容</h2><p className="mt-2 text-sm text-[#718078]">回到书库，继续你的阅读旅程。</p><button onClick={() => navigate('/')} className="mt-6 min-h-12 cursor-pointer rounded-xl bg-[#245746] px-6 text-white">返回发现页</button></div>
}

export default function App() {
  return (
    <AppProvider>
      <Suspense fallback={<div className="flex min-h-[50dvh] items-center justify-center text-sm text-[#68786e]" role="status">正在打开页面…</div>}>
        <Routes>
        <Route element={<Shell />}>
          <Route path="/" element={<DiscoverPage />} />
          <Route path="/book/:id" element={<BookDetailPage />} />
          <Route path="/shelf" element={<ShelfPage />} />
          <Route path="/reader/:id" element={<ReaderPage />} />
          <Route path="/map/:id" element={<MapPage />} />
          <Route path="/lesson/:id" element={<LessonPage />} />
          <Route path="/insights/:id" element={<InsightsPage />} />
          <Route path="/challenges" element={<ChallengesPage />} />
          <Route path="/challenge/:id" element={<ChallengePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        </Routes>
      </Suspense>
    </AppProvider>
  )
}
