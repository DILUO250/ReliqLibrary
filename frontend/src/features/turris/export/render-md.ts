/**
 * 文档模型 → Markdown 渲染（2026-12，**纯文本优先**）。
 *
 * 设计前提：这份文件的第一读者是「用记事本 / VS Code 直接打开的人」，
 * 其次才是渲染器。所以：
 * - **不依赖表格**——纯文本里 `| a | b |` 是一堆竖线，改回紧凑的「标签 值」行；
 * - **不依赖标题层级堆叠**——条目用粗体行，不用 `####`，纯文本下不出现一堆井号；
 * - 粗体只给「名称 / 标签」，斜体只给「风味引文」，其余保持正文，不滥用记号。
 *
 * 结构：`## I 书页名` → `### 分区` → `**① 条目名**` → 正文 / `- 子项` / `> 风味`
 */
import type { DocCard, DocEntry, DocPage, DocSection, LibDoc } from './model'

/** 紧凑统计行：`- **体力** 147　**混乱抗性** 73　**速度** 3~8` */
function statLine(page: DocPage): string {
  const { head, rows } = page.stats
  const row = rows[0]
  if (!head.length || !row) return ''
  const cells = head.map((h, i) => `**${h}** ${row[i] ?? '—'}`)
  return `- ${cells.join('　')}`
}

/** 抗性行：`- **物理抗性** 斩 一般 ｜ 突 耐性 ｜ 打 一般` */
function resistLines(page: DocPage): string[] {
  const { head, rows } = page.resist
  if (!head.length || !rows.length) return []
  const dims = head.slice(1)
  return rows.map((row) => {
    const cells = dims.map((d, i) => `${d} ${row[i + 1] ?? '—'}`)
    return `- **${row[0]}抗性** ${cells.join(' ｜ ')}`
  })
}

function metaLine(page: DocPage): string {
  if (!page.meta.length) return ''
  return `- ${page.meta.map((m) => `**${m.label}** ${m.value}`).join('　·　')}`
}

/** 条目：粗体名 + 冒号 + 首段同行（与文档一致的紧凑行），子项另起列表。 */
function entryLines(entry: DocEntry): string[] {
  const head = entry.name || '—'
  const meta = entry.meta ? `（${entry.meta}）` : ''
  const note = entry.note ? ` [${entry.note}]` : ''
  const lead = entry.lead ? `：${entry.lead}` : ''
  const lines: string[] = ['', `**${entry.badge} ${head}**${meta}${note}${lead}`]
  if (entry.subs.length) {
    for (const sub of entry.subs) lines.push(`- ${sub}`)
  }
  lines.push(...flavorBlock(entry.flavors))
  return lines
}

/** 风味：斜体引用块，整段连排，不插空行（避免一条风味撑开半屏）。 */
function flavorBlock(flavors: readonly string[]): string[] {
  const out: string[] = []
  for (const f of flavors) {
    const rows = f.split('\n').map((ln) => ln.trim()).filter(Boolean)
    if (!rows.length) continue
    out.push('')
    rows.forEach((row, i) => out.push(i === 0 ? `> *🗨️ ${row}*` : `> *${row}*`))
  }
  return out
}

/** 卡牌：粗体名 + 费用类型，效果逐条列，骰子用粗体标签，风味斜体。 */
function cardLines(card: DocCard): string[] {
  const bits = [card.cost, card.type].filter(Boolean).join(' · ')
  const lines: string[] = ['', `**${card.badge} ${card.name}**${bits ? `　${bits}` : ''}`]
  if (card.tags.length) lines.push('', card.tags.map((t) => `\`${t}\``).join(' '))
  if (card.hope) lines.push('', `**【望】** 上限 ${card.hope.count} ｜ 消耗 ${card.hope.cost} ｜ 效果 ${card.hope.effect}`)
  if (card.effects.length) {
    if (!card.tags.length) lines.push('')
    for (const eff of card.effects) {
      for (const ln of eff.split('\n').map((x) => x.trim()).filter(Boolean)) lines.push(ln)
    }
  }
  if (card.dice.length) {
    lines.push('')
    for (const die of card.dice) {
      // 结构化读取（QOL #17）：不再用正则反解字符串 —— 特殊骰子带 `×3` 会被误认成点数。
      const typeStr = [die.base, ...die.specials].filter(Boolean).join(' ')
      const label = [typeStr, die.range].filter(Boolean).join(' ')
      lines.push(`- **${label || '骰子'}**${die.effects ? `　${die.effects}` : ''}`)
    }
  }
  lines.push(...flavorBlock(card.flavors))
  return lines
}

function sectionLines(section: DocSection): string[] {
  const body = [...section.entries.flatMap(entryLines), ...section.cards.flatMap(cardLines)]
  if (!body.length) return []
  return ['', `### ${section.title}`, ...body]
}

/** 单个书页（一个形态）。 */
export function renderPage(page: DocPage, headingLevel: number): string[] {
  const h = '#'.repeat(Math.min(6, headingLevel))
  const out: string[] = [`${h} ${page.index} ${page.title}`]

  const head: string[] = []
  const stat = statLine(page)
  if (stat) head.push(stat)
  head.push(...resistLines(page))
  const meta = metaLine(page)
  if (meta) head.push(meta)
  if (head.length) out.push('', ...head)

  if (page.intro) out.push('', `**简介** ${page.intro}`)

  for (const section of page.sections) out.push(...sectionLines(section))
  return out
}

/** 馆员 → Markdown。 */
export function renderLibDocMarkdown(doc: LibDoc, opts: { headingLevel?: number } = {}): string {
  const hl = Math.max(1, Math.min(5, opts.headingLevel ?? 2))
  const out: string[] = []
  doc.pages.forEach((page, i) => {
    if (i > 0) out.push('', '---', '')
    out.push(...renderPage(page, hl))
  })
  if (doc.extras.length) {
    out.push('', '### 扩展字段', '')
    for (const e of doc.extras) out.push(`- \`${e.key}\`：${e.value}`)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}
