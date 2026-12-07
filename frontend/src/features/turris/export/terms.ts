/**
 * 术语词典导出（2026-12 可读性重做）。
 *
 * 两个产物同一份数据：
 * - Markdown：`---【 术语词典 】---` → `【分区】` → `- 词条 X层：标签 描述`；
 * - HTML：分区卡 + 三栏行（名称 / 属性标签 / 描述），带颜色与字号层级。
 *
 * 隐藏分区（`visible = 0`，基础数值 / 体系数值）**不导出**——它们是合成词的内部零件，
 * 面向前端渲染管线，不面向人读。
 */
import type { TermEntry, TermSection } from '@rtl/shared'
import { formatMultiline, s, splitFlavor } from './md'
import { esc, renderCollectionHtml } from './render-html'

export interface TermDocOptions {
  /** 只导这一个分区（传 slug 或 id）；省略 = 全部可见分区。 */
  section?: string | number | null
  /** 文件头时间戳文案，省略则不写。 */
  stamp?: string
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((t) => s(t)).filter(Boolean)
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.map((t) => s(t)).filter(Boolean) : []
  } catch {
    return []
  }
}

/** 词典可见分区：`visible !== 0`，按 sortOrder 升序（同序按 id）。 */
export function visibleSections(sections: readonly TermSection[]): TermSection[] {
  return sections
    .filter((sec) => Number(sec.visible ?? 1) !== 0)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id)
}

function sectionEntries(entries: readonly TermEntry[], sectionId: number): TermEntry[] {
  return entries
    .filter((e) => e.sectionId === sectionId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id)
}

/** 参数位：词条名里通常已经写好「X层」（158/480 条 hasParam），只有名字不含 X 时才补。 */
function paramSuffix(entry: TermEntry): string {
  const name = s(entry.name)
  return Number(entry.hasParam ?? 0) && !name.includes('X') ? ' X层' : ''
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

function formatEntry(entry: TermEntry): string {
  const name = s(entry.name) || '未命名词条'
  const param = paramSuffix(entry)
  const tags = parseTags(entry.tags)
  const desc = formatMultiline(splitFlavor(s(entry.description)).body, '  ')
  const head = `- ${name}${param}：`
  const tagStr = tags.join(' ')
  if (desc && tagStr) return `${head}${tagStr} ${desc}`
  if (desc) return `${head}${desc}`
  if (tagStr) return `${head}${tagStr}`
  return `- ${name}${param}`
}

function renderSectionMd(lines: string[], section: TermSection, entries: readonly TermEntry[]): void {
  const list = sectionEntries(entries, section.id)
  if (!list.length) return
  lines.push('', `【${s(section.title) || s(section.slug) || `分区${section.id}`}】`, '')
  let currentGroup: string | null = null
  for (const entry of list) {
    const group = s(entry.groupTitle)
    if (group && group !== currentGroup) {
      currentGroup = group
      lines.push(`**${group}**`, '')
    } else if (!group) {
      currentGroup = null
    }
    lines.push(formatEntry(entry))
  }
}

export function renderTermDictionary(
  sections: readonly TermSection[],
  entries: readonly TermEntry[],
  opts: TermDocOptions = {},
): string {
  const visible = visibleSections(sections)
  const target = opts.section == null
    ? visible
    : visible.filter((sec) => sec.id === opts.section || sec.slug === opts.section)

  const lines: string[] = ['---【 术语词典 】---', '']
  const meta: string[] = []
  if (opts.stamp) meta.push(`生成时间：${opts.stamp}`)
  const count = target.reduce((n, sec) => n + sectionEntries(entries, sec.id).length, 0)
  meta.push(`分区：${target.length}`, `词条：${count}`)
  meta.push(`隐藏分区（${sections.filter((sec) => Number(sec.visible ?? 1) === 0).length} 个）不导出`)
  lines.push(`> ${meta.join(' · ')}`)

  for (const section of target) renderSectionMd(lines, section, entries)

  if (target.length && count === 0) lines.push('', '- *(该分区暂无词条)*')
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

function renderSectionHtml(section: TermSection, entries: readonly TermEntry[], anchor: string): { label: string; html: string } | null {
  const list = sectionEntries(entries, section.id)
  if (!list.length) return null
  const title = s(section.title) || s(section.slug) || `分区${section.id}`

  const rows: string[] = []
  let currentGroup: string | null = null
  for (const entry of list) {
    const group = s(entry.groupTitle)
    if (group && group !== currentGroup) {
      currentGroup = group
      rows.push(`<div class="dict-group">${esc(group)}</div>`)
    } else if (!group) {
      currentGroup = null
    }
    const tags = parseTags(entry.tags)
    const desc = splitFlavor(s(entry.description)).body
    rows.push(
      `<div class="term-row">` +
        `<span class="term-name">${esc(s(entry.name) || '未命名词条')}${esc(paramSuffix(entry))}</span>` +
        `<span class="term-tags">${esc(tags.join(' · '))}</span>` +
        `<span class="term-desc">${esc(desc).replace(/\n/g, '<br>')}</span>` +
      `</div>`,
    )
  }

  return {
    label: title,
    html: `<section class="dict-sec" id="${esc(anchor)}"><h2>${esc(title)}<span class="count">${list.length} 条</span></h2>\n${rows.join('\n')}\n</section>`,
  }
}

/** 术语词典 → HTML 文档。`section` 指定时只输出该分区。 */
export function renderTermHtml(
  sections: readonly TermSection[],
  entries: readonly TermEntry[],
  opts: TermDocOptions & { title?: string } = {},
): string {
  const visible = visibleSections(sections)
  const target = opts.section == null
    ? visible
    : visible.filter((sec) => sec.id === opts.section || sec.slug === opts.section)

  const entriesHtml = target
    .map((sec, i) => renderSectionHtml(sec, entries, `s${i + 1}`))
    .filter((x): x is { label: string; html: string } => !!x)

  const count = target.reduce((n, sec) => n + sectionEntries(entries, sec.id).length, 0)
  const title = opts.title ?? (target.length === 1 ? s(target[0]!.title) : '术语词典')
  const meta = [
    opts.stamp ? `生成 ${opts.stamp}` : '',
    `${target.length} 个分区`,
    `${count} 条词条`,
    `隐藏分区 ${sections.filter((sec) => Number(sec.visible ?? 1) === 0).length} 个未导出`,
  ].filter(Boolean).join(' · ')

  return renderCollectionHtml({
    title,
    subtitle: 'RELIQUIARUM · TURRIS · THESAURUS VERBORUM',
    meta,
    entries: entriesHtml.map((e, i) => ({ anchor: `s${i + 1}`, label: e.label, html: e.html })),
    indexLimit: 20,
  })
}

export function termSectionFilename(title: string): string {
  return `术语词典-${s(title) || '未命名分区'}`
}
