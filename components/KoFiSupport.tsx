import { ArrowUpRight, Heart } from 'lucide-react'
import { koFiPage } from '@/lib/kofi'
import { TranslatedText } from '@/components/TranslatedText'

export function KoFiSupport({ compact = false }: { compact?: boolean }) {
  const href = koFiPage()
  if (!href) return null

  const link = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500 ${compact
        ? 'size-10 border border-emerald-600/30 text-emerald-800 hover:bg-emerald-100 lg:w-auto lg:px-3 lg:text-sm dark:text-emerald-300 dark:hover:bg-emerald-400/10'
        : 'min-h-11 bg-emerald-800 px-4 text-sm text-white hover:bg-emerald-900 dark:bg-emerald-300 dark:text-emerald-950 dark:hover:bg-emerald-200'}`}
    >
      <Heart aria-hidden="true" size={16} fill="currentColor" />
      {compact ? (
        <>
          <TranslatedText className="sr-only lg:not-sr-only" en="Support" zh="支持" />
          <TranslatedText className="sr-only" en=" AgentRadar on Ko-fi" zh=" AgentRadar（Ko-fi）" />
        </>
      ) : (
        <>
          <TranslatedText en="Leave a tip on Ko-fi" zh="通过 Ko-fi 打赏" />
          <ArrowUpRight size={16} aria-hidden="true" />
        </>
      )}
      <TranslatedText className="sr-only" en=" (opens in a new tab)" zh="（在新标签页打开）" />
    </a>
  )
  if (compact) return link

  return (
    <aside className="mb-12 flex flex-col items-start gap-5 rounded-2xl border border-emerald-600/20 bg-linear-to-r from-emerald-500/10 to-transparent p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
          <TranslatedText en="Found a tool worth keeping?" zh="发现了值得常用的工具？" />
        </h2>
        <TranslatedText as="p" className="mt-1 max-w-lg text-sm leading-relaxed text-zinc-400"
          en="Tips help pay for AgentRadar’s hosting and daily AI summaries."
          zh="你的打赏将帮助支付 AgentRadar 的托管费用和每日 AI 摘要的生成成本。" />
      </div>
      {link}
    </aside>
  )
}
