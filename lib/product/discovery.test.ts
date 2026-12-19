import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { baseline } from '@/lib/db/rising'
import { fetchPendingItems } from '@/lib/workflows/daily-refresh'
import { DAY, isDiscoveryRepo, isNewsStory, measureGrowth, previousSamples, selectNews } from './discovery'

const now = new Date('2026-12-18T12:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString()

describe('emerging GitHub projects', () => {
  it('excludes familiar products, the spotlight and invalid repository names', () => {
    for (const repo of ['NousResearch/hermes-agent', 'LangChain-AI/langchain', 'langgenius/dify',
      'n8n-io/n8n-docs', 'chrisryugj/kordoc', 'a/b/c', '../repos', 'a/..']) {
      assert.equal(isDiscoveryRepo(repo), false, repo)
    }
    assert.ok(isDiscoveryRepo('team/agent-tools'))
  })

  it('measures recent net stars per day and rejects flat, tiny or established projects', () => {
    const before = { stars: 600, at: ago(7) }
    const after = { stars: 670, at: ago(0) }
    assert.equal(measureGrowth(before, after, now)?.perDay, 10)
    for (const stars of [450, 600, 604, 5000, NaN]) {
      assert.equal(measureGrowth(before, { ...after, stars }, now), null)
    }
    assert.equal(measureGrowth({ ...before, stars: 27 }, after, now), null)
    for (const at of [ago(15), ago(1), 'invalid']) {
      assert.equal(measureGrowth({ ...before, at }, after, now), null)
    }
    for (const at of [ago(-1), ago(2), 'invalid']) {
      assert.equal(measureGrowth(before, { ...after, at }, now), null)
    }
  })

  it('never mistakes ranking writes or standalone star refreshes for ingestion samples', () => {
    const row = {
      id: '1', title: 'owner/tool', github_stars: 720, original_stars: 720, status: 'enriched' as const,
      description: 'Example', published_at: ago(6), updated_at: ago(6), observed: null,
      ai_summary: null, ai_summary_zh: null, ai_maturity: 'promising', ai_relevance_score: 0.8,
    }
    assert.equal(baseline(row), null)
    assert.equal(baseline({ ...row, status: 'new' })?.at, ago(6))
    assert.equal(baseline({ ...row, status: 'new', updated_at: ago(3) }), null)
    assert.equal(baseline({ ...row, status: 'new', github_stars: 730 }), null)
    assert.equal(baseline({ ...row, observed: ago(5), github_stars: 730 })?.stars, 720)
    assert.equal(baseline({ ...row, observed: ago(5), ai_maturity: 'production-ready' }), null)
    assert.equal(baseline({ ...row, observed: ago(5) })?.at, ago(5))
  })

  it('retains paired readings across repeated imports and prefers a week of growth', () => {
    const samples = previousSamples([null, {}, ...[15, 10, 7, 7, 4, 1].map(days =>
      ({ at: ago(days), stars: 700 - days, forks: 50 - days }))], ago(0))
    assert.deepEqual(samples.map(s => s.at), [10, 7, 4, 1].map(ago))
    const before = baseline({
      id: '1', title: 'team/atlas', github_stars: 700, original_stars: 700, status: 'new',
      description: 'Example', published_at: ago(0), updated_at: ago(0), observed: ago(0),
      ai_summary: null, ai_summary_zh: null, ai_maturity: null, ai_relevance_score: null, samples,
    }, now)
    assert.deepEqual(before, { at: ago(7), stars: 693, forks: 43 })
  })
})

const story = {
  title: 'How to build evals for coding agents', source: 'rss' as const, status: 'new' as const,
  url: 'https://example.org/evaluations', ai_category: null, ai_relevance_score: null,
}

describe('news selection', () => {
  it('admits technical publisher headlines while awaiting enrichment, respecting existing scores', () => {
    assert.ok(isNewsStory(story))
    assert.ok(!isNewsStory({ ...story, title: 'The future of corporate events' }))
    assert.ok(!isNewsStory({ ...story, source: 'hackernews' }))
    assert.ok(!isNewsStory({ ...story, status: 'failed' }))
    assert.ok(!isNewsStory({ ...story, url: 'javascript:alert(0)' }))
    const enriched = { ...story, status: 'enriched' as const, ai_category: 'AI Agents', ai_relevance_score: 0.8 }
    assert.ok(isNewsStory(enriched))
    assert.ok(!isNewsStory({ ...enriched, ai_relevance_score: 0.5 }))
    assert.ok(!isNewsStory({ ...enriched, ai_category: 'Other' }))
  })

  it('deduplicates titles and tracking links, and limits each publisher to two stories', () => {
    const second = { ...story, title: story.title + ' II', url: 'https://example.org/2' }
    const third = { ...story, title: story.title + ' III', url: 'https://example.org/3' }
    const fourth = { ...third, url: 'https://different.org/3' }
    const list = [story, { ...second, url: story.url + '?ref=hn' }, second, third, fourth]
    assert.deepEqual(selectNews(list, 10), [story, second, fourth])
  })

  it('uses the existing daily limit and fills remaining slots from the backlog without duplicates', async () => {
    const db = createClient('https://example.supabase.co', 'test-key', {
      auth: { persistSession: false },
      global: { fetch: async input => {
        const params = new URL(String(input)).searchParams
        if (params.has('source')) {
          assert.equal(params.get('source'), 'eq.rss')
          assert.deepEqual(params.getAll('published_at'), ['gte.' + ago(7), 'lte.' + ago(0)])
          return Response.json([{ ...story, id: 'a' }, { ...story, id: 'b' }])
        }
        if (params.has('id')) {
          assert.equal(params.get('id'), 'in.(a)')
          return Response.json([{ id: 'a' }])
        }
        return Response.json([{ id: 'old' }, { id: 'a' }, { id: 'older' }])
      } },
    })
    const batch = await fetchPendingItems(3, db, now)
    assert.deepEqual(batch.map(item => item.id), ['a', 'old', 'older'])
  })
})
