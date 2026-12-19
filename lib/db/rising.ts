import 'server-only'
import { createServerClient } from '@/lib/supabase/server'
import type { Item } from '@/lib/db/types'
import { DAY, isDiscoveryRepo, MAX_STARS, measureGrowth, MIN_STARS, previousSamples, type StarSample } from '@/lib/product/discovery'

type Candidate = Pick<Item, 'id' | 'title' | 'description' | 'published_at' | 'updated_at' | 'status'
  | 'github_stars' | 'ai_summary' | 'ai_summary_zh' | 'ai_relevance_score' | 'ai_maturity'> & {
    observed: string | null
    original_stars: number | null
    original_forks?: number | null
    samples?: StarSample[] | null
  }

export function baseline(item: Candidate, now = new Date()): StarSample | null {
  if (!isDiscoveryRepo(item.title) || !item.original_stars
    || item.ai_maturity === 'production-ready' || (item.ai_relevance_score ?? 1) < 0.6) return null
  // Weekly refreshes change github_stars without replacing the dated raw sample.
  if (Array.isArray(item.samples)) {
    const weekAgo = now.getTime() - 7 * DAY
    const before = previousSamples(item.samples, now.toISOString())
      .filter(sample => Date.parse(sample.at) <= now.getTime() - 2 * DAY)
      .sort((a, b) => Math.abs(weekAgo - Date.parse(a.at)) - Math.abs(weekAgo - Date.parse(b.at)))[0]
    if (before) return before
  }
  const forks = item.original_forks ?? undefined
  if (item.observed) return { at: item.observed, stars: item.original_stars, forks }

  // Before observations were timestamped, accept only untouched pending rows
  // updated on the push date. Ranking and enrichment also write updated_at.
  if (item.status !== 'new' || !item.published_at || item.github_stars !== item.original_stars
    || item.published_at.slice(0, 10) !== item.updated_at.slice(0, 10)) return null
  return { at: item.updated_at, stars: item.github_stars, forks }
}

async function checkGrowth(item: Candidate, before: StarSample) {
  try {
    const res = await fetch(`https://api.github.com/repos/${item.title}`, {
      next: { revalidate: 12 * 60 * 60 },
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return null
    const repo = await res.json()
    if (repo.full_name?.toLowerCase() !== item.title.toLowerCase() || repo.fork || repo.archived || repo.disabled || repo.private) return null
    const growth = measureGrowth(before, { stars: repo.stargazers_count, at: res.headers.get('date') ?? '' }, new Date())
    if (!growth || !Number.isInteger(repo.forks_count) || repo.forks_count < 0) return null
    return {
      ...growth,
      id: item.id,
      title: item.title,
      stars: Number(repo.stargazers_count),
      forks: Number(repo.forks_count),
      forkGain: before.forks == null ? null : repo.forks_count - before.forks,
      summary: item.ai_summary || item.description,
      summaryZh: item.ai_summary_zh,
      hasBrief: item.status === 'enriched',
    }
  } catch {
    return null
  }
}

export type RisingRepo = NonNullable<Awaited<ReturnType<typeof checkGrowth>>>

export async function getGrowingRepos(now = new Date(), excluded = new Set<string>()): Promise<RisingRepo[]> {
  // Sample a bounded set of recently active projects. A ranking delta alone
  // cannot establish adoption, and unverified repos never fill empty slots.
  const { data, error } = await createServerClient().from('items')
    .select('id,title,description,status,github_stars,ai_maturity,ai_relevance_score,ai_summary,ai_summary_zh,published_at,updated_at,observed:raw_data->>stars_observed_at,original_stars:raw_data->stargazers_count,original_forks:raw_data->forks_count,samples:raw_data->growth_samples')
    .eq('source', 'github').in('status', ['new', 'enriched'])
    .gte('github_stars', MIN_STARS).lt('github_stars', MAX_STARS)
    .gte('published_at', new Date(now.getTime() - 14 * DAY).toISOString())
    .lte('published_at', now.toISOString())
    .order('published_at', { ascending: false }).limit(200)
  if (error) {
    console.error('[rising]', error.message)
    return []
  }

  const candidates = (data as Candidate[]).flatMap(item => {
    if (excluded.has(item.title.toLowerCase())) return []
    const before = baseline(item, now)
    if (!before || Date.parse(before.at) > now.getTime() - 2 * DAY) return []
    return [{ item, before }]
  })
  const checked = await Promise.all(candidates.slice(0, 12).map(({ item, before }) => checkGrowth(item, before)))
  return checked.filter((item): item is RisingRepo => !!item)
    .sort((a, b) => b.perDay - a.perDay)
}
