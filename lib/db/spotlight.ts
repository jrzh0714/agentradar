import 'server-only'
import { createServerClient } from '@/lib/supabase/server'
import { SpotlightSchema, type Spotlight } from '@/lib/product/spotlight'

const TITLE = 'AgentRadar Project Spotlight'

// A one-day edition of the existing periodic digest. Only validated, public
// fields reach the page. A damaged edition can't hide the last good one.
export async function spotlightHistory(now: Date, db = createServerClient()) {
  const { data, error } = await db.from('digests')
    .select('period_start,summary').eq('title', TITLE)
    .lte('period_start', now.toISOString().slice(0, 10))
    .order('period_start', { ascending: false }).limit(31)
  if (error) throw new Error('Could not read spotlight history')
  const history: Spotlight[] = []
  for (const row of data ?? []) {
    try {
      const entry = SpotlightSchema.safeParse(JSON.parse(row.summary))
      if (entry.success && row.period_start === entry.data.date) history.push(entry.data)
    } catch {
      continue
    }
  }
  return history
}

export async function getSpotlight() {
  try {
    return (await spotlightHistory(new Date()))[0] ?? null
  } catch {
    console.error('[spotlight] Could not read daily editions')
    return null
  }
}

export async function saveSpotlight(edition: Spotlight, db = createServerClient()) {
  // The daily pipeline lease prevents duplicate paid work. A stable primary
  // key also makes publication first-writer-wins across retries or lease expiry.
  const id = '7090ba3c-0742-4c31-bdad-0000' + edition.date.replaceAll('-', '')
  const { error } = await db.from('digests').insert({
    id, title: TITLE, period_start: edition.date, period_end: edition.date,
    summary: JSON.stringify(SpotlightSchema.parse(edition)),
  })
  if (error && error.code !== '23505') throw new Error('Could not save spotlight')
  return !error
}
