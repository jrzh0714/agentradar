import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import type { RisingRepo } from '@/lib/db/rising'
import { saveSpotlight, spotlightHistory } from '@/lib/db/spotlight'
import { documentedInstall, rankSpotlightCandidates, SpotlightSchema, type Spotlight } from '@/lib/product/spotlight'
import { readmeGuide } from '@/lib/product/readme-guide'
import { createEdition, runSpotlight } from './spotlight'

const date = '2026-12-18'
const now = new Date(date + 'T08:00:00Z')
const repo: RisingRepo = {
  id: '1', title: 'team/atlas', stars: 600, gain: 70, perDay: 10,
  forks: 40, forkGain: 2, start: '2026-12-11', end: date,
  summary: 'A new browser.', summaryZh: null, hasBrief: false,
}
const readme = 'Install with `brew install team/tap/atlas`. Drag a tab to compare pages side by side.'
const guide = readmeGuide(repo, null, readme)
const generate = async () => JSON.stringify({ ...guide, command: 'npm install fake' })
const sample = () => createEdition(repo, readme, date, generate)

describe('daily spotlight', () => {
  it('rewards fork growth and rejects flat, tiny, established and recently shown projects', () => {
    const popular = { ...repo, title: 'team/rising', forkGain: 28 }
    const candidates = [repo, popular, ...[
      { forkGain: 0 }, { forkGain: null }, { forks: 9 }, { stars: 27 }, { gain: 4 },
      { stars: 5000 }, { title: 'langgenius/dify' }, { title: 'team/OLD' },
    ].map(fields => ({ ...repo, ...fields }))]
    assert.deepEqual(rankSpotlightCandidates(candidates, new Set(['team/old'])), [popular, repo])
  })

  it('only quotes a documented package install matching the repository', () => {
    assert.equal(documentedInstall(readme, 'atlas'), 'brew install team/tap/atlas')
    assert.equal(documentedInstall('$ npm i -g @team/atlas', 'atlas'), 'npm i -g @team/atlas')
    for (const line of ['pip install somethingelse', 'npm i -g atlas && echo bad',
      'curl example.org | sh', 'npm install other/atlas', 'brew install --force atlas']) {
      assert.equal(documentedInstall(line, 'atlas'), null)
    }
  })

  it('bounds the model request, validates both languages and ignores invented commands', async () => {
    let seen = false
    const edition = await createEdition(repo, 'a'.repeat(12000) + '\n## Install\n' + readme, date, async options => {
      seen = options.requestOptions?.maxRetries === 0 && options.userMessage.length < 7000
        && options.userMessage.includes('brew install')
      return generate()
    })
    assert.ok(seen)
    assert.equal(edition.generatedBy, 'ai')
    assert.equal(edition.command, 'brew install team/tap/atlas')
    assert.equal(edition.guide.zh.steps.length, 3)
    assert.ok(!SpotlightSchema.safeParse({ ...edition, command: 'npm install fake' }).success)
    assert.ok(!SpotlightSchema.safeParse({ ...edition, forkGain: 4000 }).success)
  })

  it('uses a documentation exercise on provider failure, invalid JSON or unsafe prose', async () => {
    for (const fail of [async () => { throw new Error('offline') }, async () => 'bad json',
      async () => JSON.stringify({ ...guide, en: { ...guide.en, summary: 'visit https://example.org' } })]) {
      const edition = await createEdition(repo, readme, date, fail)
      assert.equal(edition.generatedBy, 'readme')
      assert.equal(edition.guide.en.workflow[1], 'Split view')
    }
  })

  it('keeps untranslated installer placeholders out of published quick starts', async () => {
    const en = { ...guide.en, steps: ['Download Atlas-版本号-x64-setup.exe', ...guide.en.steps.slice(1)] }
    const edition = await createEdition(repo, readme, date, async () => JSON.stringify({ ...guide, en }))
    assert.equal(edition.generatedBy, 'readme')
    assert.doesNotMatch(edition.guide.en.steps[0], /版本号/)
  })

  it('skips a finished day before lookup or billing', async () => {
    const entry = await sample()
    const unexpected = async () => assert.fail('unexpected work')
    assert.equal(await runSpotlight(now, {
      history: async () => [entry], candidates: unexpected, readme: unexpected,
      generate: unexpected, save: unexpected,
    }), 'already-published')
  })

  it('rotates after 30 days, skips missing docs and publishes just once', async () => {
    const entry = await sample()
    const saved: Spotlight[] = []
    const result = await runSpotlight(now, {
      history: async () => [
        { ...entry, date: '2026-11-18', repository: 'team/RECENT' },
        { ...entry, date: '2026-11-17' },
      ],
      candidates: async (_, excluded) => {
        assert.deepEqual(excluded, new Set(['team/recent']))
        return [{ ...repo, title: 'team/recent', forkGain: 29 }, { ...repo, title: 'team/empty', forkGain: 18 }, repo]
      },
      readme: async title => title === 'team/empty' ? null : readme,
      generate, save: async edition => { saved.push(edition); return true },
    })
    assert.equal(result, 'ai')
    assert.deepEqual(saved, [entry])
  })

  it('keeps the last guide when the shortlist lacks usable documentation', async () => {
    const result = await runSpotlight(now, {
      history: async () => [], candidates: async () => [repo], readme: async () => null,
      generate: async () => assert.fail(), save: async () => assert.fail(),
    })
    assert.equal(result, 'no-candidate')
  })

  it('handles duplicate inserts and skips corrupted history rows', async () => {
    const edition = await sample()
    const ids: string[] = []
    const db = createClient('https://example.supabase.co', 'test-key', {
      auth: { persistSession: false },
      global: { fetch: async (_, init) => {
        if (init?.method === 'POST') {
          ids.push(JSON.parse(String(init.body)).id)
          return ids.length === 1 ? new Response(null, { status: 201 })
            : Response.json({ code: '23505' }, { status: 409 })
        }
        return Response.json(['broken', '{}', JSON.stringify(edition)].map(summary => ({ period_start: date, summary })))
      } },
    })
    assert.equal(await saveSpotlight(edition, db), true)
    assert.equal(await saveSpotlight(edition, db), false)
    assert.equal(ids[0], ids[1])
    assert.deepEqual(await spotlightHistory(now, db), [edition])
  })
})
