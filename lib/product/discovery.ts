import type { Item } from '@/lib/db/types'
import { z } from 'zod'
import { normalizeTitle } from '@/lib/ingestion/title'
import { HttpUrlSchema } from '@/lib/validation/url'

export const MIN_STARS = 500
export const MAX_STARS = 5_000
export const FALLBACK_REPO = 'chrisryugj/kordoc'
export const DAY = 86_400_000

// A small companion repo can still belong to a well-established product.
export function isDiscoveryRepo(name: string) {
  return /^[a-z0-9-]+\/[\w-][\w.-]*$/i.test(name)
    && name.toLowerCase() !== FALLBACK_REPO
    && !/^(?:langchain-ai|langgenius|n8n-io)\/|\/(?:hermes-agent|langchain|dify)(?:$|-)/i.test(name)
}

export interface StarSample {
  stars: number
  at: string
  forks?: number
}

// Preserve a daily reading across upserts so frequently pushed projects can
// qualify. Keep at most one sample per UTC date in the same 14-day window.
const sampleSchema = z.object({
  at: z.iso.datetime(), stars: z.number().int().min(MIN_STARS), forks: z.number().int().nonnegative(),
})

export function previousSamples(previous: unknown[], observedAt: string) {
  const since = Date.parse(observedAt) - 14 * DAY
  const dates = new Map<string, StarSample>()
  for (const entry of previous) {
    const sample = sampleSchema.safeParse(entry).data
    if (!sample || Date.parse(sample.at) < since || sample.at >= observedAt) continue
    const date = sample.at.slice(0, 10)
    if (!dates.has(date)) dates.set(date, sample)
  }
  return [...dates.values()].slice(-14)
}

export function measureGrowth(before: StarSample, after: StarSample, now: Date) {
  const start = Date.parse(before.at)
  const end = Date.parse(after.at)
  const days = (end - start) / DAY
  const gain = after.stars - before.stars
  if (!Number.isFinite(days) || days < 2 || start < now.getTime() - 14 * DAY
    || end > now.getTime() || end < now.getTime() - DAY
    || !Number.isInteger(before.stars) || !Number.isInteger(after.stars)
    || before.stars < MIN_STARS || after.stars >= MAX_STARS || gain < 5) return null
  return { gain, perDay: gain / days, start: before.at, end: after.at }
}

export const NEWS_CATEGORIES = [
  'Research', 'Product Updates', 'AI Infrastructure', 'LLM Frameworks', 'Open Source Models',
  'AI Agents', 'Code Agents', 'MCP / Tool Use', 'RAG', 'Prompt Engineering',
]
export const NEWS_MIN_RELEVANCE = 0.7

type Story = Pick<Item, 'source' | 'title' | 'url' | 'status' | 'ai_category' | 'ai_relevance_score'>

// Publisher headlines can arrive before their AI briefs. Only allow explicit
// technical topics in that case, and never override an existing low score.
const TECHNICAL_TOPIC = /\b(?:agents?|agentic|llms?|vllm|mcp|rag|inference|embeddings?|fine[- ]?tuning|transformers?|multimodal|language models?|asr|copilot|codex|claude|gpt-?\d[\w.]*|gemini|ai gateway|evals?)\b/i

export function isNewsStory(item: Story) {
  const title = normalizeTitle(item.title)
  if (!title || !HttpUrlSchema.safeParse(item.url).success) return false
  if (/^https?:\/\/(www\.)?github\.com\//i.test(item.url)) return false
  if (/^(?:(?:ask|show|tell|launch) hn:|quoting )|\b(?:sponsored|webinar|hiring|fundraising)\b/i.test(title)) return false
  if (item.status === 'new') {
    return item.source === 'rss' && title.length >= 28 && TECHNICAL_TOPIC.test(title)
  }
  return item.status === 'enriched' && (item.source === 'rss' || item.source === 'hackernews')
    && (item.ai_relevance_score ?? 0) >= NEWS_MIN_RELEVANCE
    && NEWS_CATEGORIES.includes(item.ai_category ?? '')
}

export function selectNews<T extends Story>(stories: T[], limit: number) {
  const seen = new Set<string>()
  const counts = new Map<string, number>()
  const result: T[] = []
  for (const story of stories) {
    if (!isNewsStory(story)) continue
    const url = new URL(story.url)
    const host = url.hostname.replace(/^www\./, '')
    const key = host + url.pathname.replace(/\/$/, '')
    const title = story.title.trim().toLowerCase()
    const count = counts.get(host) ?? 0
    if (count >= 2 || seen.has(key) || seen.has(title)) continue
    seen.add(key)
    seen.add(title)
    counts.set(host, count + 1)
    result.push(story)
    if (result.length === limit) break
  }
  return result
}
