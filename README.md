# AgentRadar

**An AI-curated discovery hub for emerging GenAI tools, agent frameworks, and developer workflows.**

🔗 **Live:** [agentradarlive.vercel.app](https://agentradarlive.vercel.app)

---

## Background & Motivation

The AI landscape moves faster than any individual developer can track. Every day, new agent frameworks are open-sourced, new research findings are published, new model capabilities land, and new developer tools appear on Hacker News — most of which never trend long enough to reach traditional newsletters or social feeds.

I built AgentRadar because I kept feeling like I was falling behind. Not on the famous projects — those surface themselves — but on the *emerging* ones: the small framework that solves exactly the problem you're working on, the research paper that changes how you think about RAG, the two-week-old repo that will be everywhere in six months. By the time most discovery channels surface these things, the window to learn and build early is already closing.

AgentRadar's goal is to give AI developers and engineers a daily pulse on what's new and worth paying attention to — without the noise of mainstream tech news and without requiring you to monitor a dozen GitHub searches and RSS feeds yourself.

---

## Screenshots

### Homepage
![AgentRadar homepage](screenshots/01-homepage-en-dark.png)

### Search
![AgentRadar search](screenshots/04-search-en-dark.png)

### Weekly Digest
![AgentRadar digest](screenshots/06-digest-en-dark.png)

### Item Detail
![AgentRadar item detail](screenshots/08-item-detail-en-dark.png)

### Chinese Localization
![AgentRadar in Chinese](screenshots/02-homepage-zh-dark.png)

---

## How it works

AgentRadar ingests items from GitHub, Hacker News, and technical blogs each day. An LLM classifies and scores items in batches. The homepage features a daily guide to one emerging project.

---

## Key features

- **Multi-source ingestion** — GitHub Search API, Hacker News Algolia API, and RSS feeds from curated technical blogs
- **AI enrichment** — each item is summarized, categorized, tagged, scored for relevance, and assessed for maturity by an LLM (OpenAI or Anthropic, configurable)
- **Composite ranking** — a five-signal weighted formula ranks all enriched items, with an aggressive low-relevance penalty
- **Project spotlight** showcases an emerging tool with a bilingual explanation, workflow diagram, three-step exercise and dated growth chart. The [daily refresh](#daily-project-spotlight) chooses and publishes each guide.
- **Trending on GitHub** checks up to 12 recently active projects against public GitHub counts cached for 12 hours. It shows up to five projects with 500–4,999 stars that gained at least five stars over 2–14 days, sorted by average daily gain. The separate ranking signal on item cards tracks changes in AgentRadar scores.
- **AI News & Research** shows articles published and first indexed within seven days, with at most two per publisher. Technical RSS headlines can link directly to the publisher while awaiting a brief. Up to one third of the existing daily enrichment slots prioritize those stories.
- **Search** — keyword search with URL-persisted filters: source, category, maturity, minimum relevance threshold (≥5–9/10), date range (1d / 7d / 30d / 90d), and five sort modes (ranking, newest, relevance, stars, most discussed). Active filter chips show what's applied and support one-click removal.
- **Item detail pages** — full AI briefing, classification panel, and contextually related items
- **Weekly digest** — six editorial sections surfacing the best items per category, with a table of contents and AI-written section summaries
- **Chinese localization** — full UI translation plus AI-generated Chinese summaries for every item, with a one-click language toggle persisted to localStorage
- **ISR caching** — homepage, digest, and item detail pages use `revalidate = 300` (5-minute Vercel edge cache), delivering sub-100ms TTFB for most requests
- **"New today" signal** — items ingested in the last 24h get a NEW badge, and the homepage hero shows a live "+N new today" counter, so returning visitors can see the daily delta at a glance
- **Optional digest waitlist** — the future signup flow is preserved but disabled by default; `/digest` points readers to RSS until collection is explicitly enabled
- **RSS feed** — `/feed.xml` mirrors the weekly digest sections for feed readers, auto-discoverable via a `<link>` tag
- **Web analytics** — Vercel Web Analytics tracks page views and visitor counts to measure return-visit behavior
- **Title quality pipeline** — `normalizeTitle`, `deriveTitleFromUrl`, `deriveTitleFromDescription`, and `getDisplayTitle` resolve blank, null, or placeholder titles at render time; HN "Show HN / Ask HN / Tell HN" prefixes are surfaced as badges without mutating stored titles; a `cleanup-titles` script fixes DB rows retroactively
- **Data quality controls** — fork artifact cleanup, ingestion blocklist, Zod validation on all AI output, defensive UI fallbacks

---

## Architecture

```mermaid
graph TD
    subgraph Sources
        GH[GitHub Search API]
        HN[HN Algolia API]
        RSS[RSS Feeds]
    end

    subgraph Ingestion ["Ingestion (scripts or Vercel Cron)"]
        IG[ingest-github.ts]
        IH[ingest-hn.ts]
        IR[ingest-rss.ts]
        CR["/api/refresh/daily<br/>Vercel Cron 08:00 UTC"]
    end

    subgraph Pipeline ["Enrichment & Ranking"]
        TC[title-cleanup]
        EN["enrich-items<br/>OpenAI / Anthropic"]
        RK[rank-items]
    end

    subgraph DB [Supabase Postgres]
        IT[("items table<br/>status: new → enriched")]
    end

    subgraph App ["Next.js App Router (ISR, revalidate=300)"]
        HP["/ Homepage"]
        SP["/search (force-dynamic)"]
        DP["/digest"]
        IP["/items/[id]"]
    end

    GH --> IG --> IT
    HN --> IH --> IT
    RSS --> IR --> IT
    CR --> IT
    IT --> TC --> IT
    IT --> EN --> IT
    IT --> RK --> IT
    IT --> HP
    IT --> SP
    IT --> DP
    IT --> IP
```

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript strict) |
| Styling | Tailwind CSS + shadcn/ui |
| Database | Supabase (Postgres, service-role server-side) |
| AI enrichment | OpenAI API (`gpt-5.4-nano`) or Anthropic API (`claude-3-5-haiku`) |
| Validation | Zod — all external API responses and AI output |
| Deployment | Vercel (ISR edge caching, Cron jobs) |
| Runtime scripts | `tsx` (Node.js, no build step) |

---

## Data pipeline

### 1. Ingestion

Three independent scripts pull from external sources and upsert rows into the `items` table with `status = 'new'`:

| Script | Source | Method |
|---|---|---|
| `ingest-github.ts` | GitHub Search API | 8 configurable queries with `fork:false`, quality filters |
| `ingest-hn.ts` | HN Algolia API | Keyword queries filtered by minimum points |
| `ingest-rss.ts` | RSS feeds | Curated technical blogs (OpenAI, Hugging Face, GitHub, LangChain, Vercel, Simon Willison) |

Duplicate prevention uses `canonical_url` as a unique key — upserts are idempotent.

### 2. AI enrichment

`enrich-items.ts` processes items with `status = 'new'`. For each item, the LLM returns a structured JSON object, validated with Zod before any DB write:

```
{
  summary:         string     // 20–400 chars
  why_it_matters:  string     // 20–400 chars
  category:        enum       // 13 fixed values
  tags:            string[]   // 3–6 items
  audience:        string[]   // 1–3 items
  maturity:        enum       // experimental | promising | production-ready | unknown
  relevance_score: number     // 1–10 (divided by 10 before storing)
}
```

Categories: `AI Agents`, `Code Agents`, `RAG`, `LLM Frameworks`, `MCP / Tool Use`, `Developer Tools`, `AI Infrastructure`, `Open Source Models`, `Prompt Engineering`, `Workflow Automation`, `Research`, `Product Updates`, `Other`

Items that fail validation or AI calls are marked `status = 'failed'` and retried on the next run.

### 3. Ranking

`rank-items.ts` computes a composite `ranking_score` (0–100) for every enriched item:

```
ranking_score = weighted_sum × relevance_penalty

weighted_sum =
  ai_relevance_score   × 0.40   (AI-assigned relevance, 0–1 → 0–100)
  + recency_score      × 0.25   (exponential decay, half-life 14 days)
  + source_quality     × 0.10   (GitHub: 90, HN: 80, RSS: 65)
  + github_momentum    × 0.15   (log-scaled stars + forks, normalised)
  + hn_discussion      × 0.10   (log-scaled points + comments)

relevance_penalty =
  ai_relevance < 0.4  → ×0.35
  ai_relevance < 0.5  → ×0.65
  ai_relevance ≥ 0.5  → ×1.0
```

The script paginates in batches of 500 to avoid Supabase's implicit 1,000-row cap, and uses the maximum star count in the current corpus to normalise the GitHub momentum component.

---

## AI enrichment design

The enrichment prompt passes the item's title, URL, and description to the configured LLM and requests the structured JSON output above. Key design decisions:

- **Fixed category enum** — the LLM chooses from 13 predefined categories, preventing category sprawl and enabling reliable filtering
- **Relevance score 1–10** — the LLM rates AI/developer relevance; scores below 5 receive a ranking penalty, below 4 a severe penalty
- **Zod validation before any DB write** — invalid AI responses are logged and the item is marked `failed`, never silently discarded
- **Provider-agnostic** — `AI_PROVIDER=openai`, `anthropic`, or `mock`; defaults to the pinned `gpt-5.4-nano-2026-03-17` snapshot
- **Structured output** — both providers are called with JSON mode / structured output to reduce parsing errors

---

## Data quality controls

### GitHub fork artifacts

The GitHub Search API can return fork repos whose `stargazers_count` reflects the **upstream** repository's star count. Without mitigation, these dominate the top of the ranking.

**Controls applied:**

| Control | Where | Effect |
|---|---|---|
| `fork:false` in all search queries | `config/github-queries.ts` | Primary filter — excludes most forks |
| `repo.fork === true` guard | `lib/ingestion/github.ts` | Defence in depth for API edge cases |
| `GITHUB_INGESTION_BLOCKLIST` | `config/github-queries.ts` | Permanent exclusion of repos with untrustworthy star counts (e.g. repo transfers) |
| `archived` / `disabled` / no-description guards | `lib/ingestion/github.ts` | Removes unmaintained stub repos |
| `cleanup-github-artifacts.ts` | Scripts | Retroactive DB cleanup for items ingested before the fork filter was added |

### Low-relevance suppression

Items with `ai_relevance_score < 0.4` receive a `×0.35` ranking multiplier, ensuring they cannot surface via star count or recency alone. Items with `ai_relevance_score < 0.5` receive `×0.65`.

### Title quality pipeline

Raw ingested data often has null, empty, or placeholder titles (especially from RSS feeds and short-lived HN posts). A multi-step resolution chain recovers usable titles without DB mutation:

1. `normalizeTitle()` — trims whitespace, collapses newlines/tabs, rejects known placeholders (`"unknown"`, `"untitled"`, `"n/a"`, etc.)
2. `deriveTitleFromUrl()` — extracts and title-cases the last meaningful URL path segment (skips UUIDs and pure-numeric slugs)
3. `deriveTitleFromDescription()` — extracts the first sentence of the description (capped at 100 characters)
4. `getDisplayTitle()` — applies the chain at render time; returns `"Untitled article"` only when all sources are exhausted

HN prefix handling is display-only: "Show HN / Ask HN / Tell HN" prefixes are stripped from the displayed title and surfaced as an `HnPrefixBadge` component, while the stored title in the DB remains unchanged.

`scripts/cleanup-titles.ts` (`npm run cleanup:titles`) applies the same resolution chain retroactively to all rows with bad titles, with a `--dry-run` mode for safe previewing.

### Defensive UI fallbacks

- `getDisplayTitle()` — resolves null/empty/placeholder titles at render time; fallback is `"Untitled article"`
- Summary: falls back to raw `description`, then to a static message
- All optional fields guarded with `?.` and conditional rendering — no "undefined" text reaches the UI

### Zod validation

All external data is validated before touching the database:
- GitHub API responses → `GithubSearchResponseSchema`
- HN Algolia responses → `HnSearchResponseSchema`
- AI enrichment output → `EnrichmentSchema`

---

## Local setup

### Prerequisites

- Node.js 22+
- A Supabase project (free tier works)
- OpenAI or Anthropic API key
- A dedicated, least-privilege GitHub token (for Search API rate limits)

### Steps

```bash
git clone https://github.com/jrzh0714/agentradar
cd agentradar
npm install
cp .env.example .env.local   # fill in your keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment variables

Create `.env.local` with:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...

# AI provider (choose one)
AI_PROVIDER=openai                  # or: anthropic, mock
ANTHROPIC_API_KEY=sk-ant-...        # if using anthropic
OPENAI_API_KEY=sk-...               # if using openai

# GitHub ingestion
GITHUB_TOKEN=ghp_...

# Email waitlist (server-only; leave false until privacy and operations review)
WAITLIST_ENABLED=false
```

Optional:
```env
OPENAI_MODEL=gpt-5.4-nano-2026-03-17 # default; pin for repeatable output
AI_MODEL=claude-3-5-haiku-20241022  # default for anthropic

# Daily refresh (Vercel Cron)
CRON_SECRET=                        # required — protects /api/refresh/daily
DAILY_ENRICH_LIMIT=30               # optional — max items enriched per cron run (hard cap 50)
MAX_DAILY_AI_COST_USD=1.00          # cap the conservative full-run AI estimate
```

### Optional Ko-fi tips

Connect PayPal or Stripe in [Ko-fi payment settings](https://ko-fi.com/settings?tab=payment).
Verify that your public page shows the intended recipient and accepts one-time tips.
Set `KOFI_PAGE_URL` to that public page (`https://ko-fi.com/<username>`) in Vercel Production and redeploy.
Use only the public link, without tracking parameters. No payment credentials or webhooks are needed.

The header, homepage and weekly digest link directly to Ko-fi. A blank or malformed
setting hides the links. Check the destination in both languages before sharing.
To disable tips, remove the setting and redeploy.

---

## Commands

### Development

```bash
npm run dev         # start dev server at localhost:3000
npm run build       # production build
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm run test        # unit tests: ranking + title quality
```

### Data pipeline

```bash
# Ingestion — fetch new items from external sources
npm run ingest:github        # GitHub Search API (8 queries)
npm run ingest:rss           # RSS feeds
npm run ingest:hn            # HN Algolia API
npm run ingest:all           # all three in sequence

# Enrichment — call LLM on new/failed items
npm run enrich               # process up to 10 items
npm run enrich -- --limit 50 # process up to 50 items
npm run enrich -- --dry-run  # preview without writing
npm run enrich -- --mock     # mock LLM (no API key required)
npm run enrich -- --dry-run --eval --limit 3 # real-model quality check, no DB writes

# Ranking — recompute ranking_score for all enriched items
npm run rank                 # full corpus
npm run rank -- --dry-run    # preview top 20, no writes

# Data quality
npm run cleanup:github               # remove fork artifacts from DB
npm run cleanup:github -- --dry-run  # preview deletions
npm run cleanup:titles               # fix blank/placeholder titles in DB
npm run cleanup:titles -- --dry-run  # preview title fixes without writing
```

### Recommended pipeline order

```bash
npm run ingest:all
npm run enrich -- --limit 200
npm run rank
```

---

## Deployment (Vercel + Supabase)

1. Push to GitHub
2. Import into Vercel — framework preset: Next.js
3. Add all env vars from the table above in Vercel project settings
4. Prepare the database as described below
5. Deploy

For a **new, empty project**, run every file in `supabase/migrations/` in lexical
order. For an **existing project**, back it up, inventory the schema and recorded
migration history, reconcile the legacy migration filenames, and apply only the
missing changes. Do not rerun every migration against an existing database.

Run ingestion and enrichment scripts locally pointing at the production Supabase URL to seed the database before going live.

Vercel Web Analytics is enabled via `@vercel/analytics` — no extra setup needed beyond deploying; enable the Analytics tab in your Vercel project dashboard to see traffic data.

### Caching strategy

| Route | Mode | Why |
|---|---|---|
| `/` | ISR `revalidate=300` | Heavy parallel queries; data changes once daily |
| `/digest` | ISR `revalidate=300` | Digest content only updates on ingestion |
| `/items/[id]` | ISR `revalidate=300` | Per-item data is stable; cached per unique path |
| `/search` | `force-dynamic` | Infinite URL param combinations; already fast at ~2s P75 |

---

## Daily refresh (automated)

AgentRadar includes a protected API route that runs the full pipeline on a schedule.

### How it works

Vercel Cron calls `GET /api/refresh/daily` at **08:00 UTC every day**. The route:
1. Ingests from GitHub, HN, and RSS concurrently
2. Fixes blank or placeholder titles
3. Estimates the spotlight, enrichment retries, reclassification, translation
   and digest summaries, then aborts before paid AI work if the total exceeds
   `MAX_DAILY_AI_COST_USD`
4. Publishes the daily spotlight and enriches up to `DAILY_ENRICH_LIMIT` new items (default 30, hard cap 50)
5. Reclassifies, ranks, updates trends, translates, and generates digest summaries
6. Returns a structured run summary and records it for `/status`

### Daily project spotlight

The existing 08:00 UTC job runs `lib/workflows/spotlight.ts` under the pipeline lease. No additional scheduler, image API or database migration is needed.

- **Selection** uses the same 500–4,999 star range and minimum gain of five stars as Trending. It also requires at least ten forks, positive net fork growth, setup documentation and no appearance in the previous 30 UTC days. Known established products and repositories classified as production-ready are excluded.
- **Ranking** uses `log1p(stars gained per day) + 0.6 × log1p(forks gained per day)`. The importer preserves paired observations in `raw_data.growth_samples` for up to 14 days. The comparison prefers a seven-day interval and requires at least two days. Forks indicate developer interest and can include experiments.
- **Generation** reads up to four shortlisted READMEs and makes at most one bounded model request for English and Chinese copy. The UI draws the workflow and growth chart as SVG. Only a supported install command quoted in the README with a matching package name can get a copy button. AgentRadar never runs the commands.
- **Publication** inserts one validated edition per UTC date into the existing `digests` table. The refresh response reports `spotlight` as `ai`, `readme`, `already-published`, `no-candidate`, `failed` or `skipped`. A provider error or invalid output uses a category-based exercise with the original description when a translation is missing. With no eligible project, the page keeps the previous dated edition. Kordoc is the built-in example when no saved guide is available.

### Setup

1. Generate a secret: `openssl rand -hex 32`
2. Add `CRON_SECRET=<value>` to your Vercel project environment variables — Vercel automatically attaches it as `Authorization: Bearer <CRON_SECRET>` on cron requests
3. `vercel.json` already declares the `0 8 * * *` schedule — no further config needed

### Manual trigger

```bash
curl -X POST https://agentradarlive.vercel.app/api/refresh/daily \
  -H "Authorization: Bearer $CRON_SECRET"
```

Or locally:

```bash
curl -X POST http://localhost:3000/api/refresh/daily \
  -H "Authorization: Bearer $(grep CRON_SECRET .env.local | cut -d= -f2)"
```

### Cost estimate

Use `npm run estimate` before a paid run. Model pricing changes, so verify the
configured per-item rate and your OpenAI Platform balance before release. Reduce
`DAILY_ENRICH_LIMIT` or `MAX_DAILY_AI_COST_USD` to constrain exposure.

---

## Known limitations

- **HN corpus depth** — HN ingestion pulls recent AI-relevant stories filtered by minimum points. Corpus depth grows over time as the daily cron accumulates runs.
- **AI quota is account-wide** — eligible shared OpenAI traffic receives complimentary daily tokens, but overages are billed normally and another project can consume the same allowance. The dollar preflight remains enabled as a backstop.
- **Star count lag** — Trending and Spotlight compare dated observations with GitHub counts cached for up to 12 hours. A published guide keeps its original figures.
- **Category quality** — the AI categorizes items from a fixed 13-value enum. Some items are miscategorized (e.g., a repo with an MCP server but primarily an AR framework landing in `AI Infrastructure`).
- **No authentication** — all data is public read-only. No user accounts, saved searches, or personalization.
- **Digest email is disabled by default** — `WAITLIST_ENABLED=false` hides the form and makes the signup API fail closed. Keep collection and delivery off until double opt-in, unsubscribe handling, retention, deletion, abuse controls, and a reviewed privacy contact are in place.

---

## Release status

The local worktree contains a `v1.0.0` release candidate; it is not yet an official
public release. Promotion still requires every operational gate in
[docs/release-checklist.md](docs/release-checklist.md), especially credential rotation,
database migration reconciliation, RLS verification, and API billing controls.

---

## Future improvements

- [ ] Complete the privacy and operations gates, then explicitly enable waitlist collection and evaluate weekly digest delivery
- [ ] Re-enrichment job for items where `github_stars` has changed significantly
- [ ] Embedding-based semantic search (pgvector) as an alternative to keyword `ilike`
- [ ] RSS feed management UI — add/remove feeds without code changes
- [ ] Source credibility scoring beyond the fixed `source_quality` constants
- [ ] Personalized feed based on saved topics or viewed items

---

## Project structure

```
agentradar/
├── app/                    # Next.js App Router pages
│   ├── page.tsx            # Homepage (ISR)
│   ├── search/             # Search page + SearchControls client component
│   ├── digest/             # Weekly digest (ISR) + optional waitlist
│   ├── items/[id]/         # Item detail (ISR) + not-found
│   ├── feed.xml/           # RSS feed of the weekly digest
│   └── api/subscribe/      # Default-off waitlist endpoint
├── components/
│   ├── ItemCard.tsx        # Card used on homepage, search, detail related
│   ├── ItemSection.tsx     # Section wrapper with heading + grid
│   ├── TrendingSection.tsx # Trending Now strip
│   ├── LanguageToggle.tsx  # EN/ZH switcher
│   ├── TranslatedText.tsx  # Renders EN or ZH content based on language context
│   ├── SubscribeForm.tsx   # Opt-in digest waitlist form (client)
│   └── ui/                 # SourceBadge, CategoryBadge, ScorePill, MaturityBadge, NewBadge, TrendingBadge
├── config/
│   ├── github-queries.ts   # Search queries + ingestion blocklist
│   └── rss-feeds.ts        # RSS feed list
├── lib/
│   ├── ai/                 # LLM provider abstraction + Zod schemas
│   ├── db/                 # Data-fetching helpers (homepage, search, digest, detail)
│   ├── ingestion/          # Per-source fetch + normalize logic; title.ts quality utilities
│   ├── i18n/               # Translation keys and EN/ZH string map
│   ├── ranking/            # computeRankingScore + unit tests
│   ├── supabase/           # server.ts (service role) + client.ts (publishable key)
│   ├── validation/         # Zod schemas for external APIs
│   └── workflows/          # daily-refresh.ts — orchestrates ingestion → title cleanup → enrichment → ranking
├── scripts/                # CLI pipeline scripts (ingest, enrich, rank, cleanup-github, cleanup-titles)
├── screenshots/            # App screenshots used in README and social cards
└── supabase/               # DB migrations
```

---

## License

[MIT](LICENSE)
