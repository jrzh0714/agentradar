import { z } from 'zod'
import type { RisingRepo } from '@/lib/db/rising'
import { DAY, isDiscoveryRepo, MAX_STARS, MIN_STARS } from './discovery'

// Generated prose is plain text. Neither links nor commands come from the model.
const plainText = z.string().trim().refine(text =>
  !/[<>\r\n`]|https?:|www\.|\b(?:curl|wget|sudo|powershell|bash -c|npm install|pip install|brew install)\b/i.test(text))
export const prose = plainText.min(3).max(320)
const copySchema = z.object({
  summary: prose,
  benefit: prose,
  workflow: z.array(plainText.min(1).max(24)).length(3),
  steps: z.array(prose).length(3),
})

export const GuideSchema = z.object({
  en: copySchema,
  zh: copySchema,
  kind: z.enum(['browser', 'code', 'data', 'documents', 'agents', 'tools']),
})

// Restrict optional copy buttons to simple package installs quoted by the
// project. Never turn a generated shell command or a script URL into a button.
const packageInstall = /^(?:brew install(?: --cask)? (?:[\w][\w.-]*\/[\w][\w.-]*\/)?|npm (?:i|install)(?: -g)? (?:@[\w][\w.-]*\/)?|(?:pip install|pipx install|uv tool install|cargo install) )[\w][\w.-]*$/

export const SpotlightSchema = z.object({
  date: z.iso.date(),
  repository: z.string().refine(isDiscoveryRepo),
  stars: z.number().int().min(MIN_STARS).lt(MAX_STARS),
  gain: z.number().int().min(5),
  forks: z.number().int().min(10),
  forkGain: z.number().int().positive(),
  start: z.iso.date(),
  end: z.iso.date(),
  command: z.string().max(120).regex(packageInstall).nullable(),
  generatedBy: z.enum(['ai', 'readme']),
  guide: GuideSchema,
}).refine(entry => entry.start < entry.end && entry.end <= entry.date
  && entry.stars - entry.gain >= MIN_STARS && entry.forks >= entry.forkGain
  && (!entry.command || documentedInstall(entry.command, entry.repository.split('/')[1]) === entry.command))

export type Spotlight = z.infer<typeof SpotlightSchema>

export function documentedInstall(readme: string, name: string) {
  const snippets = [...readme.matchAll(/`([^`\n]+)`/g)].map(match => match[1])
  for (const source of [...readme.split('\n'), ...snippets]) {
    const line = source.trim().replace(/^\$ /, '')
    if (line.length > 120 || !packageInstall.test(line)) continue
    const pkg = line.split(' ').at(-1)!
    if (pkg.split('/').at(-1)?.toLowerCase() === name.toLowerCase()) return line
  }
  return null
}

// Daily net gains are comparable even when sample windows differ. Log scaling
// keeps one very large star count from drowning out new forks.
function adoptionScore(repo: RisingRepo) {
  const days = (Date.parse(repo.end) - Date.parse(repo.start)) / DAY
  return Math.log1p(repo.perDay) + 0.6 * Math.log1p((repo.forkGain ?? 0) / days)
}

export function rankSpotlightCandidates(repos: RisingRepo[], excluded: Set<string>) {
  return repos.filter(repo => isDiscoveryRepo(repo.title) && !excluded.has(repo.title.toLowerCase())
    && repo.stars >= MIN_STARS && repo.stars < MAX_STARS && repo.gain >= 5
    && repo.forks >= 10 && repo.forkGain !== null && repo.forkGain > 0)
    .sort((a, b) => adoptionScore(b) - adoptionScore(a) || a.title.localeCompare(b.title))
}
