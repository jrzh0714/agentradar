import { Bot, CodeXml, Database, FileText, Globe, MousePointer2, PanelTop, Terminal, Wrench, ListChecks, Workflow, FileOutput, Braces, Table2, ScrollText, Sparkles } from 'lucide-react'
import type { Spotlight } from '@/lib/product/spotlight'
import { useLanguage } from '@/components/LanguageProvider'

const symbols = {
  browser: [Globe, PanelTop, MousePointer2],
  agents: [ScrollText, Bot, ListChecks],
  code: [Braces, Terminal, CodeXml],
  data: [Table2, Database, ListChecks],
  documents: [FileText, Workflow, FileOutput],
  tools: [Terminal, Wrench, Sparkles],
}

// All artwork comes from fixed drawing primitives. Repository strings only
// appear in React text nodes, never as SVG markup, hrefs, or CSS.
export function WorkflowDiagram({ edition }: { edition: Spotlight }) {
  const { lang } = useLanguage()
  const { kind } = edition.guide
  const labels = edition.guide[lang].workflow

  return (
    <figure className="relative mx-auto w-full max-w-lg" aria-label={lang === 'zh' ? '工作流程' : 'Workflow'}>
      <svg viewBox="0 0 480 200" className="w-full" role="img" aria-label={labels.join(' → ')}>
        <defs>
          <radialGradient id="glow">
            <stop stopColor="#9181ff" stopOpacity=".65" />
            <stop offset="1" stopColor="#6550ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="tile" x2=".9" y2="1">
            <stop stopColor="#cec4ff" /><stop offset=".5" stopColor="#8272fa" /><stop offset="1" stopColor="#4a3dc7" />
          </linearGradient>
          <linearGradient id="side" x2=".8" y2="1">
            <stop stopColor="#3c3868" /><stop offset="1" stopColor="#191630" />
          </linearGradient>
        </defs>
        <ellipse cx="240" cy="100" rx="230" ry="100" fill="url(#glow)" />
        <g stroke="#a99cff" fill="none">
          <ellipse cx="240" cy="100" rx="114" ry="84" strokeDasharray="3 6" opacity=".6" />
          <circle cx="240" cy="100" r="71" opacity=".45" />
          <path d="M80 100H400" strokeWidth="3" />
          <path d="M147 93l7 7-7 7m176-14 7 7-7 7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {symbols[kind].map((Icon, i) => (
          <g key={i} transform={`translate(${80 + i * 160} 100) scale(${i === 1 ? 1.25 : 1})`}>
            <rect x="-42" y="-30" width="84" height="84" rx="20" stroke="#ab9dff" fill="#7867ee" opacity=".25" />
            <rect x="-42" y="-36" width="84" height="84" rx="20" stroke="#ab9dff" fill="#6051c5" />
            <rect x="-42" y="-42" width="84" height="84" rx="20" stroke="#cfc7ff" strokeWidth="1.5" fill={i === 1 ? 'url(#tile)' : 'url(#side)'} />
            <Icon x={-21} y={-21} size={42} color={i === 1 ? '#fff' : '#9cf3d9'} strokeWidth={1.7} />
          </g>
        ))}
        <g fill="#c6bdff">
          <path d="M159 25q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10M350 147q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8" />
          <circle cx="309" cy="34" r="3" /><circle cx="136" cy="152" r="3" />
        </g>
      </svg>
      <figcaption className="grid grid-cols-3 text-center text-xs font-medium text-zinc-300 sm:text-sm">
        {labels.map((label, i) => <span className="px-1 wrap-anywhere" key={i}>{label}</span>)}
      </figcaption>
    </figure>
  )
}

export function GrowthChart({ edition }: { edition: Spotlight }) {
  const zh = useLanguage().lang === 'zh'
  const { start, end, stars, gain, forks, forkGain } = edition
  const format = (n: number) => n.toLocaleString('en-US')
  const rows = [
    { label: zh ? '星标' : 'Stars', count: stars, delta: gain, color: '#ab9bff' },
    { label: zh ? '分叉' : 'Forks', count: forks, delta: forkGain, color: '#6ee7b7' },
  ]
  return (
    <figure className="rounded-xl border border-indigo-400/30 bg-[#121222] p-5 text-indigo-50 sm:p-6">
      <figcaption className="mb-5 text-sm font-semibold">{zh ? '入选原因' : 'Why it caught our eye'}</figcaption>
      {rows.map(({ label, count, delta, color }) => (
        <div className="mb-5" key={label}>
          <p className="mb-1 flex justify-between text-xs font-semibold">{label}<span style={{ color }}>+{format(delta)}</span></p>
          {[count - delta, count].map((value, index) => (
            <div key={value} className="flex items-center gap-3 font-mono text-xs tabular-nums">
              <time className="text-indigo-200" dateTime={index ? end : start}>{(index ? end : start).slice(5)}</time>
              <svg width="100%" height="22" className="min-w-0 flex-1" aria-hidden="true">
                <rect y="7" width={`${100 * value / count}%`} height="8" rx="4" fill={index ? color : '#625f85'} />
              </svg>
              <span className="w-12 text-right">{format(value)}</span>
            </div>
          ))}
        </div>
      ))}
      <p className="text-xs leading-relaxed text-indigo-200">{zh ? '数据来自两次 GitHub 采样。分叉数只能反映部分采用情况，不能代表活跃用户数。' : 'Two GitHub snapshots. Forks suggest developer interest and can include experiments.'}</p>
    </figure>
  )
}
