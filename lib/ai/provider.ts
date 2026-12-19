import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { CATEGORIES, MATURITY_VALUES } from '@/lib/ai/schemas'

// Extend this union when adding a new provider.
export type Provider = 'anthropic' | 'openai' | 'mock'

const SECRET_PATTERNS = [
  /sk-(?:proj-)?[A-Za-z0-9_*-]{8,}/g,
  /\b(?:gh[opusr]_|github_pat_|sb_secret_)[A-Za-z0-9_*-]{8,}/g,
]

/** Remove credentials and control characters before errors reach logs or the database. */
export function sanitizeProviderErrorDetail(detail: string): string {
  let sanitized = detail
  for (const pattern of SECRET_PATTERNS) sanitized = sanitized.replace(pattern, '[REDACTED]')
  return sanitized.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 500)
}

/**
 * Thrown when the provider cannot process a request. Callers should stop the
 * batch rather than misclassify an account/network failure as bad item data.
 */
export class ProviderRequestError extends Error {
  constructor(provider: string, detail: string) {
    super(`[${provider}] Provider request failed — ${sanitizeProviderErrorDetail(detail)}`)
    this.name = 'ProviderRequestError'
  }
}

export class ProviderBillingError extends ProviderRequestError {
  constructor(provider: string, detail: string) {
    super(provider, `billing/quota error — ${detail}`)
    this.name = 'ProviderBillingError'
  }
}

export class ProviderAuthenticationError extends ProviderRequestError {
  constructor(provider: string) {
    super(provider, 'Authentication rejected (401). Replace the API key in this environment and redeploy production.')
    this.name = 'ProviderAuthenticationError'
  }
}

export interface AiCallOptions {
  systemPrompt: string
  userMessage: string
  maxTokens?: number
  requestOptions?: { timeout: number; maxRetries: number }
}

// ── Mock provider ─────────────────────────────────────────────────────────────

/** djb2-style hash — deterministic, no dependencies. */
function hashString(s: string): number {
  let h = 5381
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h) ^ s.charCodeAt(i)
    h = h >>> 0 // keep unsigned 32-bit
  }
  return h
}

/**
 * Deterministic mock provider — no network calls, always schema-valid.
 * Output is derived from the item title so results are stable across runs.
 */
function callMock(options: AiCallOptions): string {
  const titleMatch = options.userMessage.match(/^Title:\s*(.+)$/m)
  const title = titleMatch?.[1]?.trim() ?? 'Unknown Project'
  const h = hashString(title)

  // Use unsigned right-shift (>>>) so indices and score are always non-negative.
  const category = CATEGORIES[h % CATEGORIES.length]
  const maturity = MATURITY_VALUES[(h >>> 4) % MATURITY_VALUES.length]
  const score = 4 + ((h >>> 8) % 5) // 4–8

  // Build 3–5 tags from sanitised title words
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
  const tagSet = [...new Set(words)].slice(0, 4)
  const fallbacks = ['open-source', 'developer-tool', 'ai-tooling', 'automation', 'genai']
  while (tagSet.length < 3) tagSet.push(fallbacks[tagSet.length])

  return JSON.stringify({
    summary: `${title} is a project in the GenAI and developer-tooling ecosystem.`,
    why_it_matters:
      'It offers capabilities relevant to engineers building AI-powered applications.',
    category,
    tags: tagSet.slice(0, 5),
    audience: ['ml-engineer', 'backend-dev'],
    maturity,
    relevance_score: score,
  })
}

// ── Anthropic provider ────────────────────────────────────────────────────────

let _anthropic: Anthropic | null = null

function getAnthropicClient(): Anthropic {
  if (!_anthropic) {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
    if (!apiKey) throw new Error('Missing ANTHROPIC_API_KEY')
    if (/\s/.test(apiKey)) throw new Error('ANTHROPIC_API_KEY contains whitespace')
    _anthropic = new Anthropic({ apiKey })
  }
  return _anthropic
}

const ANTHROPIC_BILLING_PATTERNS = [
  'credit balance is too low',
  'insufficient_funds',
  'payment required',
]

async function callAnthropic(options: AiCallOptions): Promise<string> {
  const model = process.env.ANTHROPIC_MODEL ?? process.env.AI_MODEL ?? 'claude-3-5-haiku-20241022'

  try {
    const client = getAnthropicClient()
    const response = await client.messages.create({
      model,
      max_tokens: options.maxTokens ?? 1024,
      system: options.systemPrompt,
      messages: [{ role: 'user', content: options.userMessage }],
    }, options.requestOptions)
    const block = response.content[0]
    if (block.type !== 'text') throw new Error('Unexpected non-text response from Anthropic')
    return block.text
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (ANTHROPIC_BILLING_PATTERNS.some((p) => msg.toLowerCase().includes(p.toLowerCase()))) {
      throw new ProviderBillingError('anthropic', msg)
    }
    if (err instanceof ProviderRequestError) throw err
    throw new ProviderRequestError('anthropic', msg)
  }
}

// ── OpenAI provider ───────────────────────────────────────────────────────────

let _openai: OpenAI | null = null
let _openaiBaseURL: string | undefined

function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) throw new Error('Missing OPENAI_API_KEY')
  if (/\s/.test(apiKey)) throw new Error('OPENAI_API_KEY contains whitespace')
  const baseURL = process.env.OPENAI_BASE_URL
  // Respect rotated credentials even when the process keeps the cached client.
  if (!_openai || baseURL !== _openaiBaseURL || _openai.apiKey !== apiKey) {
    _openaiBaseURL = baseURL
    _openai = new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) })
  }
  return _openai
}

const OPENAI_BILLING_PATTERNS = [
  'insufficient_quota',
  'exceeded your current quota',
  'billing',
  'payment required',
]

async function callOpenAI(options: AiCallOptions): Promise<string> {
  const model = process.env.OPENAI_MODEL ?? 'gpt-5.4-nano-2026-03-17'

  try {
    const client = getOpenAIClient()
    const response = await client.chat.completions.create({
      model,
      max_completion_tokens: options.maxTokens ?? 600,
      // json_object mode guarantees valid JSON — no markdown fences in output.
      // Requires the word "json" to appear in the prompt (it does).
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.userMessage },
      ],
    }, options.requestOptions)
    const content = response.choices[0]?.message?.content
    if (!content) throw new Error('Empty response from OpenAI')
    return content
  } catch (err) {
    if (err instanceof OpenAI.AuthenticationError) throw new ProviderAuthenticationError('openai')
    const msg = err instanceof Error ? err.message : String(err)
    if (OPENAI_BILLING_PATTERNS.some((p) => msg.toLowerCase().includes(p.toLowerCase()))) {
      throw new ProviderBillingError('openai', msg)
    }
    if (err instanceof ProviderRequestError) throw err
    throw new ProviderRequestError('openai', msg)
  }
}

/** Returns the model name that will be used for the current provider. */
export function activeModel(): string {
  const provider = (process.env.AI_PROVIDER ?? 'openai') as Provider
  if (provider === 'openai') return process.env.OPENAI_MODEL ?? 'gpt-5.4-nano-2026-03-17'
  if (provider === 'anthropic')
    return process.env.ANTHROPIC_MODEL ?? process.env.AI_MODEL ?? 'claude-3-5-haiku-20241022'
  if (provider === 'mock') return 'mock'
  throw new Error(
    `Unsupported AI provider: "${provider}". Set AI_PROVIDER to anthropic, openai, or mock.`,
  )
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function callAi(options: AiCallOptions): Promise<string> {
  const provider = (process.env.AI_PROVIDER ?? 'openai') as Provider

  switch (provider) {
    case 'mock':
      return callMock(options)
    case 'anthropic':
      return callAnthropic(options)
    case 'openai':
      return callOpenAI(options)
    default:
      throw new Error(
        `Unsupported AI provider: "${provider}". Set AI_PROVIDER to anthropic, openai, or mock.`,
      )
  }
}
