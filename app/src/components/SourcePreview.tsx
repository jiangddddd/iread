import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'

const pages = [
  { index: 11, src: '/source/s03-page-12.svg', box: { left: '12%', top: '87%', width: '74%', height: '6%' } },
  { index: 12, src: '/source/s03-page-13.svg', box: { left: '12%', top: '9%', width: '72%', height: '6%' } },
]

export default function SourcePreview({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0)
  const [zoom, setZoom] = useState(1)
  const closeRef = useRef<HTMLButtonElement>(null)
  const current = pages[page]

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') setPage((value) => Math.max(0, value - 1))
      if (event.key === 'ArrowRight') setPage((value) => Math.min(pages.length - 1, value + 1))
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previous?.focus()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#15231d]/65 sm:items-center sm:p-6" onClick={onClose} role="presentation">
      <section className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-[#f4f5f1] shadow-2xl sm:rounded-3xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="source-preview-title">
        <header className="flex items-center gap-3 border-b border-[#dce1da] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 id="source-preview-title" className="font-serif text-lg font-semibold text-[#243b31]">核对 PDF 原页</h2>
            <p className="mt-0.5 text-xs text-[#6c7971]">跨页引文 · 已标出对应来源区域</p>
          </div>
          <button ref={closeRef} onClick={onClose} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#40594c] transition hover:bg-[#e3e8e1]" aria-label="关闭原页预览"><X size={21} /></button>
        </header>

        <div className="flex items-center justify-between gap-2 border-b border-[#e0e4de] px-4 py-2">
          <div className="flex items-center gap-1">
            <button onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-30" aria-label="上一原页"><ChevronLeft size={19} /></button>
            <span className="min-w-28 text-center text-sm font-medium tabular-nums text-[#41584b]" aria-live="polite">PDF 第 {current.index + 1} 页</span>
            <button onClick={() => setPage((value) => Math.min(pages.length - 1, value + 1))} disabled={page === pages.length - 1} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-30" aria-label="下一原页"><ChevronRight size={19} /></button>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setZoom((value) => Math.max(1, Number((value - 0.2).toFixed(1))))} disabled={zoom <= 1} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-30" aria-label="缩小原页"><Minus size={18} /></button>
            <span className="w-12 text-center text-xs tabular-nums text-[#65736b]">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((value) => Math.min(1.8, Number((value + 0.2).toFixed(1))))} disabled={zoom >= 1.8} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-30" aria-label="放大原页"><Plus size={18} /></button>
          </div>
        </div>

        <div className="overflow-auto p-4 sm:p-6">
          <div className="relative mx-auto bg-white shadow-md" style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 300}px` : undefined }}>
            <img src={current.src} alt={`PDF 第 ${current.index + 1} 页测试页图`} className="block h-auto w-full select-none" draggable={false} />
            <span className="pointer-events-none absolute rounded-sm border-2 border-[#ba7838] bg-[#e7bc63]/25" style={current.box} aria-label="引文对应区域" />
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dce1da] px-4 py-3 text-xs text-[#66746c] sm:px-5">
          <span>测试页图 · 坐标按旋转校正后的物理页计算</span>
          <button onClick={onClose} className="min-h-11 cursor-pointer rounded-xl bg-[#245746] px-5 font-medium text-white">回到原段</button>
        </footer>
      </section>
    </div>
  )
}
