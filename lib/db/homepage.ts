/**
 * Homepage data-fetching helpers.
 * All functions use the service-role server client — never import from client components.
 *
 * Deduplication strategy: each section fetches more items than displayed (headroom).
 * app/page.tsx filters duplicates in-memory after all queries resolve in parallel.
 */
import { createServerClient } from '@/lib/supabase/server'
import type { Item } from '@/lib/db/types'
import { DAY, MIN_STARS, MAX_STARS, isDiscoveryRepo, NEWS_CATEGORIES, NEWS_MIN_RELEVANCE } from '@/lib/product/discovery'
import { recentWindow } from '@/lib/product/content-policy'

// ── Shared item shape for all homepage queries ───────────────────────────────

export type HomepageItem = Pick<
  Item,
  | 'id'
  | 'title'
  | 'url'
  | 'source'
  | 'description'
  | 'published_at'
  | 'github_stars'
  | 'github_forks'
  | 'github_language'
  | 'hn_points'
  | 'hn_comments'
  | 'ai_summary'
  | 'ai_why_it_matters'
  | 'ai_category'
  | 'ai_tags'
  | 'ai_maturity'
  | 'ai_relevance_score'
  | 'ranking_score'
  | 'trending'
  | 'ai_summary_zh'
  | 'ai_why_it_matters_zh'
  | 'created_at'
>

const ITEM_SELECT = [
  'id', 'title', 'url', 'source', 'description', 'published_at',
  'github_stars', 'github_forks', 'github_language',
  'hn_points', 'hn_comments',
  'ai_summary', 'ai_why_it_matters', 'ai_category', 'ai_tags', 'ai_maturity',
  'ai_relevance_score', 'ranking_score', 'trending',
  'ai_summary_zh', 'ai_why_it_matters_zh', 'created_at',
].join(', ')

/** True when the item was ingested within the last 24 hours. */
export function isNewToday(item: Pick<HomepageItem, 'created_at'>): boolean {
  if (!item.created_at) return false
  return Date.now() - new Date(item.created_at).getTime() < 24 * 60 * 60 * 1000
}

// ── Query helper ─────────────────────────────────────────────────────────────

async function safeQuery<T>(
  fn: (sb: ReturnType<typeof createServerClient>) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  try {
    const supabase = createServerClient()
    const { data, error } = await fn(supabase)
    if (error) {
      console.error('[homepage] query error:', error.message)
      return []
    }
    return (data as T[]) ?? []
  } catch (err) {
    console.error('[homepage] unexpected error:', err)
    return []
  }
}

// Use the same eligibility limits before ranking and before truncating each shelf.
function discoveryRepos(sb: ReturnType<typeof createServerClient>) {
  return sb.from('items').select(ITEM_SELECT)
    .eq('status', 'enriched').eq('source', 'github')
    .in('ai_maturity', ['promising', 'experimental'])
    .gte('github_stars', MIN_STARS).lt('github_stars', MAX_STARS)
    .gte('ai_relevance_score', 0.6)
    .gte('published_at', new Date(Date.now() - 30 * DAY).toISOString())
    .lte('published_at', new Date().toISOString())
}

export async function getTopPicks(): Promise<HomepageItem[]> {
  const items = await safeQuery<HomepageItem>((sb) =>
    discoveryRepos(sb).order('ranking_score', { ascending: false }).limit(16),
  )
  return items.filter(item => isDiscoveryRepo(item.title))
}

export type NewsItem = Pick<Item, 'id' | 'title' | 'url' | 'source' | 'status' | 'published_at'
  | 'ai_relevance_score' | 'ai_category' | 'description' | 'ai_summary' | 'ai_summary_zh'>

export async function getAiNews(): Promise<NewsItem[]> {
  const window = recentWindow()
  return safeQuery<NewsItem>((sb) =>
    sb.from('items')
      .select('id,title,url,source,status,published_at,ai_relevance_score,ai_category,description,ai_summary,ai_summary_zh')
      .or('and(status.eq.new,source.eq.rss),and(status.eq.enriched,source.in.(rss,hackernews))')
      .gte('published_at', window.since).lte('published_at', window.until)
      // Some feeds bump publication timestamps when old articles are edited.
      .gte('created_at', window.since)
      .order('published_at', { ascending: false }).order('id').limit(100),
  )
}

export async function getLatestHighSignal(): Promise<HomepageItem[]> {
  const window = recentWindow()
  return safeQuery<HomepageItem>((sb) =>
    sb.from('items').select(ITEM_SELECT)
      .eq('status', 'enriched').in('source', ['rss', 'hackernews'])
      .gte('ai_relevance_score', NEWS_MIN_RELEVANCE)
      .gte('published_at', window.since).lte('published_at', window.until)
      .gte('created_at', window.since)
      .order('published_at', { ascending: false }).limit(24),
  )
}

export const AGENT_CATEGORIES = ['AI Agents', 'MCP / Tool Use', 'Code Agents', 'Workflow Automation']

export async function getAgentTools(limit = 28): Promise<HomepageItem[]> {
  const items = await safeQuery<HomepageItem>((sb) =>
    discoveryRepos(sb).in('ai_category', AGENT_CATEGORIES)
      .order('ranking_score', { ascending: false }).limit(limit),
  )
  return items.filter(item => isDiscoveryRepo(item.title))
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export interface HomepageStats {
  total: number
  github: number
  hackernews: number
  rss: number
  /** ISO timestamp of the most recently enriched item, or null if none. */
  lastUpdatedAt: string | null
  /** Items ingested in the last 24 hours. */
  newToday: number
}

/** The digest uses a wider range than the homepage. */
export const MAX_EMERGING_STARS = 10_000

export async function getWeeklyHighlights(): Promise<HomepageItem[]> {
  const window = recentWindow()
  const items = await safeQuery<HomepageItem>((sb) =>
    sb.from('items').select(ITEM_SELECT)
      .eq('status', 'enriched')
      .in('ai_category', [...NEWS_CATEGORIES, 'Workflow Automation'])
      .gte('ai_relevance_score', 0.6)
      .gte('published_at', window.since).lte('published_at', window.until)
      .or(`and(source.eq.github,github_stars.gte.${MIN_STARS},github_stars.lt.${MAX_STARS},ai_maturity.in.(experimental,promising)),and(source.neq.github,created_at.gte.${window.since})`)
      .order('ranking_score', { ascending: false }).limit(20),
  )
  return items.filter(item => item.source === 'github' ? isDiscoveryRepo(item.title) : !/^https?:\/\/(www\.)?github\.com\//i.test(item.url))
}

export async function getHomepageStats(): Promise<HomepageStats> {
  const supabase = createServerClient()
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const [
    { count: total },
    { count: github },
    { count: hackernews },
    { count: rss },
    { data: latestRow },
    { count: newToday },
  ] = await Promise.all([
    supabase.from('items').select('*', { count: 'exact', head: true }).eq('status', 'enriched'),
    supabase.from('items').select('*', { count: 'exact', head: true }).eq('status', 'enriched').eq('source', 'github'),
    supabase.from('items').select('*', { count: 'exact', head: true }).eq('status', 'enriched').eq('source', 'hackernews'),
    supabase.from('items').select('*', { count: 'exact', head: true }).eq('status', 'enriched').eq('source', 'rss'),
    supabase.from('items').select('updated_at').eq('status', 'enriched').order('updated_at', { ascending: false }).limit(1),
    supabase.from('items').select('*', { count: 'exact', head: true }).eq('status', 'enriched').gte('created_at', since24h),
  ])
  const lastUpdatedAt = (latestRow as Array<{ updated_at: string }> | null)?.[0]?.updated_at ?? null
  return {
    total:         total      ?? 0,
    github:        github     ?? 0,
    hackernews:    hackernews ?? 0,
    rss:           rss        ?? 0,
    lastUpdatedAt,
    newToday:      newToday   ?? 0,
  }
}
