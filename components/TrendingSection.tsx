import Link from 'next/link'
import { ArrowUpRight, TrendingUp } from 'lucide-react'
import { TranslatedText } from '@/components/TranslatedText'
import { T } from '@/components/T'
import type { RisingRepo } from '@/lib/db/rising'

function shortDate(value: string) {
  const date = new Date(value)
  const options = { month: 'short', day: 'numeric', timeZone: 'UTC' } as const
  return <time dateTime={date.toISOString()}>
    <TranslatedText en={date.toLocaleDateString('en-US', options)} zh={date.toLocaleDateString('zh-CN', options)} />
  </time>
}

export function TrendingSection({ items }: { items: RisingRepo[] }) {
  return (
    <section className="border-t border-zinc-800 py-8" aria-labelledby="rising-title">
      <h2 id="rising-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-100">
        <TrendingUp size={20} className="text-(--discovery-accent)" aria-hidden="true" />
        <T k="home.trending_now" />
      </h2>
      <p className="mt-2 mb-5 text-sm text-zinc-500"><T k="home.trending_desc" /></p>
      {!items.length && <p className="text-sm text-zinc-500"><T k="home.no_trending" /></p>}
      <ol className="divide-y divide-zinc-800">
        {items.map((item, i) => (
          <li key={item.id} className="flex min-w-0 flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
            <span className="hidden font-mono text-xs text-zinc-500 sm:inline">{String(i + 1).padStart(2, '0')}</span>
            <div className="min-w-0 flex-1">
              <a href={`https://github.com/${item.title}`} target="_blank" rel="noopener noreferrer"
                className="font-mono text-sm font-semibold wrap-anywhere text-zinc-100 underline-offset-4 hover:underline">
                {item.title} <ArrowUpRight className="inline" size={14} aria-hidden="true" />
              </a>
              <TranslatedText as="p" className="mt-1 line-clamp-2 font-description text-sm leading-relaxed wrap-anywhere text-zinc-400"
                en={item.summary} zh={item.summaryZh} />
              {item.hasBrief && <Link className="text-xs text-indigo-700 hover:underline dark:text-indigo-300" href={`/items/${item.id}`}>
                <TranslatedText en="Read brief" zh="阅读简报" /> →
              </Link>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-zinc-500 sm:flex-col sm:items-end">
              <div className="flex items-center gap-3">
                <span>★ {item.stars.toLocaleString('en-US')}</span>
                <strong className="font-mono text-sm text-(--discovery-accent)">+{item.gain}</strong>
              </div>
              <span>{shortDate(item.start)} – {shortDate(item.end)}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
