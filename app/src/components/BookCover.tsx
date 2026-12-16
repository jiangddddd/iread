import type { Book } from '../data'

export function BookCover({ book, className = '' }: { book: Book; className?: string }) {
  return (
    <div
      className={`book-cover group/cover ${className.includes('w-') ? '' : 'w-full'} ${className}`}
      style={{ backgroundColor: book.color, color: book.accent }}
      aria-label={`${book.title}封面`}
    >
      <div className="cover-grain" />
      <div className="relative z-10 flex h-full flex-col p-[9%]">
        <div className="flex items-center justify-between text-[8px] font-medium tracking-[0.18em] opacity-75 sm:text-[9px]">
          <span>我爱阅读</span>
          <span className="h-px w-6 bg-current opacity-50" />
        </div>
        <div className="my-auto flex items-center justify-between gap-2">
          <div>
            <div className="mb-[8%] h-px w-8 bg-current opacity-60" />
            <h3 className="cover-title font-serif font-semibold leading-[1.3] tracking-[0.08em]">{book.title}</h3>
            <p className="mt-[10%] text-[9px] tracking-wide opacity-80 sm:text-[11px]">{book.author} · 著</p>
          </div>
          <span className="cover-mark font-serif opacity-[0.14]">{book.mark}</span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <p className="max-w-[80%] text-[8px] leading-relaxed opacity-65 sm:text-[9px]">读万卷书，让思想有迹可循</p>
          <span className="h-5 w-5 rounded-full border border-current opacity-50" />
        </div>
      </div>
    </div>
  )
}
