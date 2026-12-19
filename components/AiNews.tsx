import Link from 'next/link'
import { ArrowUpRight, Newspaper } from 'lucide-react'
import { T } from '@/components/T'
import { TranslatedText } from '@/components/TranslatedText'
import type { NewsItem } from '@/lib/db/homepage'

function Story({ item, lead = false }: { item: NewsItem; lead?: boolean }) {
  const host = new URL(item.url).hostname.replace(/^www\./, '')
  if (!item.published_at) return null
  const date = new Date(item.published_at)
  const options = { month: 'short', day: 'numeric', timeZone: 'UTC' } as const

  return (
    <article className={lead ? 'flex flex-col rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8' : 'py-4 first:pt-0 last:pb-0'}>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 font-mono text-xs text-zinc-500">
        <span className="wrap-anywhere text-(--discovery-accent)">{host}</span>
        <time dateTime={date.toISOString()}>
          <TranslatedText en={date.toLocaleDateString('en-US', options)} zh={date.toLocaleDateString('zh-CN', options)} />
        </time>
      </div>
      <h3 className={lead ? 'mt-4 text-2xl leading-tight font-semibold tracking-tight sm:text-3xl' : 'text-base leading-snug font-medium'}>
        <a href={item.url} target="_blank" rel="noopener noreferrer"
          className="wrap-anywhere text-zinc-100 underline-offset-4 hover:underline">
          {item.title} <ArrowUpRight className="inline text-zinc-500" size={lead ? 20 : 16} aria-hidden="true" />
        </a>
      </h3>
      {lead && <TranslatedText as="p" className="mt-4 line-clamp-5 font-description text-sm leading-relaxed wrap-anywhere text-zinc-400"
        en={item.ai_summary || item.description} zh={item.ai_summary_zh} />}
      {lead && item.status === 'new' && (
        <div className="mt-auto pt-6">
          <a href={item.url} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-(--discovery-accent) underline-offset-4 hover:underline">
            <TranslatedText en="Read original article" zh="阅读原文" />
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      )}
      {item.status === 'enriched' && <Link href={`/items/${item.id}`}
        className="mt-2 inline-block text-xs text-indigo-700 underline-offset-4 hover:underline dark:text-indigo-300">
        <TranslatedText en="Read brief" zh="阅读简报" /> →
      </Link>}
    </article>
  )
}

export function AiNews({ items }: { items: NewsItem[] }) {
  // Reserve the lead for a story with context whenever possible.
  const lead = items.find(item => item.ai_summary || item.description) ?? items[0]
  const others = items.filter(item => item !== lead)
  return (
    <section id="news" aria-labelledby="news-title" className="scroll-mt-32 border-t border-zinc-800 py-8">
      <h2 id="news-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-100">
        <Newspaper size={20} className="text-(--discovery-accent)" aria-hidden="true" />
        <T k="section.ai_news" />
      </h2>
      <p className="mt-2 mb-6 text-sm text-zinc-500"><T k="section.ai_news_desc" /></p>
      {lead ? (
        <div className={others.length ? 'grid gap-6 lg:grid-cols-2 lg:gap-10' : ''}>
          <Story item={lead} lead />
          {!!others.length && <div className="divide-y divide-zinc-800">
            {others.slice(0, 4).map(item => <Story key={item.id} item={item} />)}
          </div>}
        </div>
      ) : <p className="text-sm text-zinc-500"><T k="section.empty_news" /></p>}
      {others.length > 4 && <details className="mt-4 text-sm">
        <summary className="w-fit cursor-pointer py-3 text-zinc-400 hover:text-zinc-100">
          <TranslatedText en="More stories" zh="更多报道" /> ({others.length - 4})
        </summary>
        <div className="divide-y divide-zinc-800 pt-2">
          {others.slice(4).map(item => <Story key={item.id} item={item} />)}
        </div>
      </details>}
    </section>
  )
}
