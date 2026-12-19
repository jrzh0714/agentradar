import { createServerClient } from '@/lib/supabase/server'
import type { ItemInsert } from '@/lib/db/types'
import { MAX_STARS, MIN_STARS, previousSamples } from '@/lib/product/discovery'

async function preserveGrowthSamples(db: ReturnType<typeof createServerClient>, items: ItemInsert[]) {
  const repos = items.filter(item => item.source === 'github' && item.source_id && item.raw_data?.stars_observed_at
    && item.github_stars != null && item.github_stars >= MIN_STARS && item.github_stars < MAX_STARS)
  if (!repos.length) return
  const { data, error } = await db.from('items')
    .select('source_id,samples:raw_data->growth_samples,at:raw_data->>stars_observed_at,stars:raw_data->stargazers_count,forks:raw_data->forks_count')
    .eq('source', 'github').in('source_id', repos.map(item => item.source_id!))
  if (error) {
    console.warn('[github] Previous growth samples unavailable')
    return
  }
  const previous = new Map(data.map(row => [row.source_id, row]))
  for (const item of repos) {
    const row = previous.get(item.source_id)
    if (!row || !item.raw_data) continue
    const history = Array.isArray(row.samples) ? row.samples : []
    item.raw_data.growth_samples = previousSamples(
      [...history, { at: row.at, stars: row.stars, forks: row.forks }],
      String(item.raw_data.stars_observed_at),
    )
  }
}

/**
 * Upsert a batch of items by canonical_url.
 * Existing rows are updated (e.g. refreshed star counts); new rows are inserted.
 * Items without a canonical_url are skipped to avoid uncontrolled duplicates.
 *
 * Returns { inserted, updated, skipped } counts.
 */
export async function upsertItems(items: ItemInsert[]): Promise<{
  inserted: number
  skipped: number
  error: string | null
}> {
  const valid = items.filter((i) => !!i.canonical_url)
  const skipped = items.length - valid.length

  if (skipped > 0) {
    console.warn(`  ⚠ Skipped ${skipped} items with no canonical_url`)
  }

  if (valid.length === 0) {
    return { inserted: 0, skipped, error: null }
  }

  const supabase = createServerClient()
  await preserveGrowthSamples(supabase, valid)

  const { error, count } = await supabase
    .from('items')
    .upsert(valid, {
      onConflict: 'canonical_url',
      ignoreDuplicates: false,   // update existing rows (refresh star counts etc.)
      count: 'exact',
    })

  if (error) {
    return { inserted: 0, skipped, error: error.message }
  }

  return { inserted: count ?? valid.length, skipped, error: null }
}
