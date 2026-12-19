'use client'

import type { Spotlight } from '@/lib/product/spotlight'
import { WorkflowDiagram, GrowthChart } from '@/components/SpotlightGraphics'
import Image from 'next/image'
import { useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Copy, Download, FileText, Telescope, Terminal } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'

export function ProjectSpotlight({ edition, fallbackRepo }: { edition: Spotlight | null; fallbackRepo: string }) {
  const repository = edition?.repository ?? fallbackRepo
  const [owner, name] = repository.split('/')
  const zh = useLanguage().lang === 'zh'
  const copy = edition?.guide[zh ? 'zh' : 'en']
  const [open, setOpen] = useState(false)

  return (
    <section id="spotlight" aria-labelledby="spotlight-name" className="scroll-mt-32 overflow-hidden rounded-2xl border border-indigo-200 bg-zinc-900 dark:border-indigo-400/25">
      <div className="relative grid items-center gap-5 p-5 sm:p-8 lg:grid-cols-2 lg:gap-x-0 lg:gap-y-6 lg:px-10">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_50%,#dddfff,transparent_73%)] dark:bg-[radial-gradient(ellipse_at_78%_50%,#262050,#121222_65%,#11111a)]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(#8484cf_0.8px,transparent_1px)] bg-size-[16px_16px] mask-l-from-20% opacity-25" />
        <div className="relative">
          <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-indigo-700 uppercase dark:text-indigo-300">
            <Telescope size={17} aria-hidden="true" />
            {zh ? '项目聚焦' : 'Project spotlight'}
            {edition && <time dateTime={edition.date} className="font-mono font-normal tracking-normal">{edition.date}</time>}
          </p>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="spotlight-name" className="wrap-anywhere text-3xl font-semibold tracking-[-0.04em] text-zinc-100 sm:text-4xl">{edition ? name : 'Kordoc'}</h2>
            <span className="text-sm wrap-anywhere text-zinc-500">{zh ? '作者' : 'by'} {owner}</span>
          </div>
          <p className="mt-3 max-w-md wrap-anywhere font-description text-base leading-relaxed text-zinc-200">
            {copy?.summary ?? (zh ? '用一条命令将韩文 HWP 文件、PDF 和 Office 文档转换成 Markdown。'
              : 'Turn Korean HWP files, PDFs and Office documents into Markdown with one command.')}
          </p>
          <p className="mt-2 max-w-md wrap-anywhere font-description text-sm leading-relaxed text-zinc-400">
            {copy?.benefit ?? (zh ? '为多语言团队开发搜索工具时，你可以批量处理韩文公文和 Word 报告，按章节建立索引，省去手动复制和整理的工作。'
              : 'Teams building multilingual search can index Korean public records alongside Word reports, section by section, without copying text by hand.')}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-indigo-700 dark:text-indigo-300">
            {edition ? (
              <>
                <span>★ {edition.stars.toLocaleString('en-US')}</span>
                <span>+{edition.gain} {zh ? '星' : 'stars'}</span>
                <span>+{edition.forkGain} {zh ? '分叉' : 'forks'}</span>
                <span>{edition.start.slice(5)} → {edition.end.slice(5)}</span>
              </>
            ) : <>
            <span>★ 3,357</span>
            <span>{zh ? '+70 星 · 2026/12/9–18' : '+70 stars · Dec 9–18, 2026'}</span>
            <a className="underline decoration-dotted underline-offset-4 hover:decoration-solid"
              href="https://api.npmjs.org/downloads/point/2026-12-11:2026-12-17/kordoc" target="_blank" rel="noopener noreferrer">
              {zh ? 'npm 下载量 104,610 次 · 12 月 11–17 日' : '104,610 npm downloads · Dec 11–17'}
            </a>
            </>}
          </div>
        </div>
        <div className="relative min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {edition ? <WorkflowDiagram edition={edition} /> : <Image
          className="mx-auto w-full max-w-lg"
          src="/spotlight/kordoc.svg" width={560} height={310} loading="eager"
          alt={zh ? 'Kordoc 将 PDF、DOCX 和 XLSX 文件转换为 .md 文件。' : 'Kordoc converts PDF, DOCX and XLSX files to .md files.'}
          />}
        </div>
        <div className="relative flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-5">
          <button
            type="button" aria-expanded={open} aria-controls="spotlight-guide"
            onClick={(event) => {
              if (!open) event.currentTarget.scrollIntoView({ block: 'start' })
              setOpen(!open)
            }}
            className="inline-flex min-h-11 scroll-mt-32 cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3 text-sm sm:px-4 font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-300 dark:text-indigo-950 dark:hover:bg-indigo-200"
          >
            {zh ? '快速上手' : 'Quick start'}
            <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} />
          </button>
          <a href={`https://github.com/${repository}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-zinc-200 underline-offset-4 hover:underline">
            {zh ? '查看 GitHub' : 'GitHub'} <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div id="spotlight-guide" hidden={!open}>
        {open && (edition ? <DailyGuide edition={edition} /> : <QuickStart />)}
      </div>
    </section>
  )
}

function InstallCommand({ command }: { command: string }) {
  const zh = useLanguage().lang === 'zh'
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 px-3 pb-3">
      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
        <Terminal size={15} aria-hidden="true" />
        <button type="button" onClick={copyCommand} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 hover:text-zinc-100">
          {status === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span role="status">{status === 'copied' ? (zh ? '已复制' : 'Copied') : (zh ? '复制命令' : 'Copy command')}</span>
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-6 text-zinc-200"><code>{command}</code></pre>
      {status === 'manual' && <p role="status" className="mt-2 text-xs">{zh ? '请手动选择并复制上方命令。' : 'Select the command above and copy it manually.'}</p>}
    </div>
  )
}

function DailyGuide({ edition }: { edition: Spotlight }) {
  const { lang } = useLanguage()
  const zh = lang === 'zh'
  const headings = zh ? ['准备环境', '尝试任务', '检查结果'] : ['Get set up', 'Try a first task', 'Check the result']
  return (
    <div className="grid items-center gap-7 border-t border-zinc-800 p-5 sm:p-8 lg:grid-cols-2 lg:gap-10 lg:px-10">
      <div className="min-w-0">
        <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed wrap-anywhere text-zinc-400 marker:font-semibold marker:text-indigo-700 dark:marker:text-indigo-300">
          {edition.guide[lang].steps.map((step, i) => (
            <li key={i}>
              <h3 className="mb-1 font-semibold text-zinc-100">{headings[i]}</h3>
              {step}
              {i === 0 && edition.command && <InstallCommand command={edition.command} />}
            </li>
          ))}
        </ol>
        <p className="mt-5 text-xs leading-relaxed text-zinc-500">
          {edition.generatedBy === 'ai' ? (zh ? 'AI 根据项目文档生成。' : 'AI guide based on project documentation. ') : (zh ? '根据项目描述和文档整理。' : 'Suggested exercise based on the project description. ')}
          <a className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300" target="_blank" rel="noopener noreferrer"
            href={`https://github.com/${edition.repository}#readme`}>{zh ? '查看官方 README' : 'Check the official README'} ↗</a>
        </p>
      </div>
      <GrowthChart edition={edition} />
    </div>
  )
}

function QuickStart() {
  const zh = useLanguage().lang === 'zh'
  return (
    <div className="grid items-center gap-7 border-t border-zinc-800 p-5 sm:p-8 lg:grid-cols-2 lg:gap-10 lg:px-10">
      <ol className="min-w-0 list-decimal space-y-5 pl-5 text-sm leading-relaxed text-zinc-400 marker:font-semibold marker:text-indigo-700 dark:marker:text-indigo-300">
        <li>
          <h3 className="mb-1 font-semibold text-zinc-100">{zh ? '下载示例文档' : 'Get the sample launch plan'}</h3>
          <a href="/spotlight/launch.docx" download className="inline-flex items-center gap-1.5 text-indigo-700 underline underline-offset-4 dark:text-indigo-300">
            <Download size={15} aria-hidden="true" /> {zh ? '下载 launch.docx' : 'Download launch.docx'}
          </a>
        </li>
        <li>
          <h3 className="mb-1 font-semibold text-zinc-100">{zh ? '转换文件' : 'Convert the file with Kordoc'}</h3>
          {zh ? '安装 Node.js 20 或更高版本后，在下载目录打开终端并运行以下命令。首次运行时，npx 会提示安装 Kordoc。'
            : 'With Node.js 20+ installed, run this in the download folder. Accept the npx prompt to install Kordoc if asked.'}
          <InstallCommand command="npx kordoc@4.25.106 launch.docx -o launch.md" />
        </li>
        <li>
          <h3 className="mb-1 font-semibold text-zinc-100">{zh ? '测试你的助手' : 'Test your assistant'}</h3>
          {zh ? '将 launch.md 交给你的 AI 助手，问“谁负责测试搜索功能？”核对答案是否为 Leo，并确认依据来自 Tasks 小节。'
            : 'Give launch.md to your AI assistant and ask “Who tests search?” Check that it names Leo and cites the Tasks section.'}
        </li>
      </ol>
      <figure className="min-w-0">
        <div className="grid overflow-hidden rounded-xl border border-zinc-800 sm:grid-cols-2">
          <div className="bg-white">
            <div className="flex items-center gap-2 bg-blue-50 px-4 py-3 font-mono text-xs text-blue-900">
              <FileText size={15} aria-hidden="true" /> launch.docx
            </div>
            <Image src="/spotlight/launch.png" alt={zh ? '原始 Word 文档中的发布计划，包含发布日期和两项任务。' : 'Original Word document with a launch date and two tasks in a bulleted list.'}
              width={490} height={490} unoptimized className="w-full max-w-64" />
          </div>
          <div className="bg-[#121222] text-indigo-50">
            <div className="flex items-center gap-2 bg-indigo-400/15 px-4 py-3 font-mono text-xs text-indigo-200">
              <FileText size={15} aria-hidden="true" /> launch.md
            </div>
            <pre lang="en" className="p-4 font-mono text-xs leading-5 whitespace-pre-wrap"><code><span className="text-indigo-300"># Launch plan</span>{`

We ship on May 14.


`}<span className="text-indigo-300">## Tasks</span>{`

- Maya writes docs.
- Leo tests search.`}</code></pre>
          </div>
        </div>
        <figcaption className="mt-3 text-sm leading-relaxed text-zinc-500">
          {zh ? '标题层级和项目符号得以保留，字体和页面布局则会丢失。批量建立索引前，请对照原文核查表格。'
            : 'The heading levels and bullets carry over. Check tables against the original before indexing a whole folder.'}
        </figcaption>
      </figure>
    </div>
  )
}
