import type { RisingRepo } from '@/lib/db/rising'
import { prose, type Spotlight } from './spotlight'

// A small, offline first-use exercise for each type of tool. Keep the original
// project description and avoid guessing CLI flags when a model is unavailable.
const exercises = {
  browser: {
    en: ['A web page', 'Open & inspect', 'Page details', 'Teams evaluating browser tools can try a familiar web task before switching their daily browser.', 'Open a public documentation page in a test profile and locate its installation section.', 'Check that the heading and links match the original page.'],
    zh: ['网页', '打开并查看', '页面详情', '团队可以先用熟悉的网页测试浏览体验，再决定是否更换日常浏览器。', '用测试配置打开公开文档页面，找到安装章节。', '核对章节标题和链接是否与原页面一致。'],
  },
  code: {
    en: ['Sample project', 'Explore code', 'Entry point', 'Developers onboarding to an unfamiliar project can trace a small example before navigating the whole codebase.', 'Open a sample project and locate the file that starts the application.', 'Compare the entry point with the start command in the project documentation.'],
    zh: ['示例项目', '浏览代码', '程序入口', '开发者接手陌生项目时，可以从小型示例入手，减少逐个查找文件的时间。', '打开示例项目，找到启动应用的文件。', '对照项目文档中的启动命令，核实程序入口。'],
  },
  agents: {
    en: ['Small task', 'Agent run', 'Checked result', 'Agent builders can compare a single automated task with their usual manual process before delegating a full workflow.', 'Use the simplest agent example in the README with sample data and a task you can check by hand.', 'Compare the result with your manual answer and review the actions taken.'],
    zh: ['小任务', '运行智能体', '核对结果', '智能体开发者可以先用自动化任务对照手动操作，再决定是否委托整个流程。', '用示例数据运行 README 中最简单的智能体示例，选择可以手工核对的任务。', '将输出与手动结果比较，复查执行过程。'],
  },
  tools: {
    en: ['Example input', 'Run example', 'Review output', 'Developers can test the documented example against their current workflow before integrating another tool.', 'Follow the first usage example in the README with the supplied sample input.', 'Compare your output with the documented example before trying your own data.'],
    zh: ['示例输入', '运行示例', '检查输出', '开发者可以先用文档中的示例对照现有流程，再决定是否接入新工具。', '按 README 中的第一个用法示例操作，使用示例输入。', '对照文档核实输出，再换用自己的数据。'],
  },
}

export function readmeGuide(repo: RisingRepo, command: string | null, readme: string): Spotlight['guide'] {
  const name = repo.title.split('/')[1]
  const cleaned = (repo.summary || repo.title).replace(/[<>`\r\n]/g, ' ').replace(/https?:\S+|www\.\S+/gi, '').trim().slice(0, 270)
  const summary = prose.safeParse(cleaned).data ?? repo.title
  const translated = prose.safeParse(repo.summaryZh).data
  const text = repo.title + ' ' + summary
  const kind = /browser|chromium/i.test(text) ? 'browser'
    : /coding|codex|\bide\b|code editor/i.test(text) ? 'code'
    : /agent|智能体/i.test(text) ? 'agents' : 'tools'
  const copy = (lang: 'en' | 'zh') => {
    const splitView = kind === 'browser' && /drag a tab/i.test(readme) && /side.by.side/i.test(readme)
    const comparison = {
      en: ['Two tabs', 'Split view', 'Compare pages', 'Developers comparing documentation with a running app can keep both pages visible without switching tabs.', 'Open the docs and a demo in separate tabs. Drag one tab onto the other page.', 'Check that you can read the instructions and interact with the demo side by side.'],
      zh: ['两个标签页', '分屏', '对照页面', '开发者可以同时查看文档和应用，边阅读边操作，无须来回切换标签页。', '分别打开文档和演示页面，然后将一个标签页拖到另一个页面上。', '确认可以并排阅读文档和操作演示页面。'],
    }
    const [input, action, output, benefit, task, check] = (splitView ? comparison : exercises[kind])[lang]
    const install = command?.startsWith('brew ') ? 'Homebrew' : command?.split(' ')[0]
    const setup = lang === 'en'
      ? `Check the prerequisites for ${name} in the README, then follow ${install ? 'the ' + install : 'your platform’s'} installation instructions.`
      : `查看 ${name} 的 README，确认运行环境并按${install ?? '对应平台的'}说明安装。`
    return { summary: lang === 'zh' && translated ? translated : summary, benefit, workflow: [input, action, output], steps: [setup, task, check] }
  }
  return { kind, en: copy('en'), zh: copy('zh') }
}
