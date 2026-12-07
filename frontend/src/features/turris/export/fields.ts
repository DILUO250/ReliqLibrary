/**
 * 字段词典导出（2026-12 可读性重做）。
 *
 * Markdown：`---【 字段 】---` → `【字段列表-CT】` → `字段名 ::` → `> 简介：/ > 规律：`。
 * HTML：分组卡 + 字段条目（名称 / 代号 / 简介 / 规律各自成行，带色条）。
 * 分组标题用代号（FUN / SORT / CCTV / CT / KV），与文档一致。
 */
import type { FieldSeed } from '@rtl/shared'
import { formatMultiline, s, splitFlavor } from './md'
import { esc, renderCollectionHtml } from './render-html'

export interface FieldDocOptions {
  /** 只导这一组（grp 代号，如 `CT`）；省略 = 全部。 */
  group?: string | null
  /** 文件头时间戳文案。 */
  stamp?: string
}

/** 字段按 grp 分组，组顺序 = sortOrder 首次出现顺序（不在代码里硬编码分组顺序）。 */
export function groupFields(fields: readonly FieldSeed[]): Array<[string, FieldSeed[]]> {
  const sorted = [...fields].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const order: string[] = []
  const bucket = new Map<string, FieldSeed[]>()
  for (const f of sorted) {
    const grp = s(f.grp) || '未分组'
    if (!bucket.has(grp)) {
      bucket.set(grp, [])
      order.push(grp)
    }
    bucket.get(grp)!.push(f)
  }
  return order.map((g) => [g, bucket.get(g)!])
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

function renderFieldMd(lines: string[], field: FieldSeed): void {
  const name = s(field.name) || s(field.key) || '未命名字段'
  lines.push('', `${name} ::`, '')
  const summary = formatMultiline(splitFlavor(s(field.summary)).body)
  const rule = formatMultiline(splitFlavor(s(field.rule)).body)
  if (summary) lines.push(`> 简介：${summary}`, '')
  if (rule) lines.push(`> 规律：${rule}`, '')
  if (!summary && !rule) lines.push('> *(暂未填写简介与规律)*', '')
}

export function renderFieldDictionary(fields: readonly FieldSeed[], opts: FieldDocOptions = {}): string {
  const groups = groupFields(fields)
  const target = opts.group ? groups.filter(([g]) => g === opts.group) : groups
  const title = opts.group ? `字段 · ${opts.group}` : '字段'
  const lines: string[] = [`---【 ${title} 】---`, '']

  const meta: string[] = []
  if (opts.stamp) meta.push(`生成时间：${opts.stamp}`)
  const count = target.reduce((n, [, list]) => n + list.length, 0)
  meta.push(`分组：${target.length}`, `字段：${count}`)
  lines.push(`> ${meta.join(' · ')}`)

  if (!target.length) {
    lines.push('', '- *(该分组暂无字段)*')
    return lines.join('\n').trim() + '\n'
  }

  for (const [grp, list] of target) {
    lines.push('', `【字段列表-${grp}】`, '')
    for (const field of list) renderFieldMd(lines, field)
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

/** 分组中文名（与 `fields/registry.ts` 的 FIELD_GROUP_LABEL 对齐，仅用于展示副标题）。 */
const GROUP_LABEL: Record<string, string> = {
  FUN: '功能性字段',
  SORT: '分类字段',
  CCTV: '棋局可能性字段',
  CT: '核心书页字段',
  KV: '神明诠释字段',
}

function fieldRowHtml(field: FieldSeed): string {
  const name = s(field.name) || s(field.key) || '未命名字段'
  const summary = splitFlavor(s(field.summary)).body
  const rule = splitFlavor(s(field.rule)).body
  const key = s(field.key)
  return `<div class="field-row">
<div class="field-name">${esc(name)}<small>${esc(key)} :: 实例</small></div>
${summary ? `<p class="field-note"><b>简介</b>${esc(summary)}</p>` : ''}
${rule ? `<p class="field-note"><b>规律</b>${esc(rule)}</p>` : ''}
</div>`
}

export function renderFieldHtml(fields: readonly FieldSeed[], opts: FieldDocOptions & { title?: string } = {}): string {
  const groups = groupFields(fields)
  const target = opts.group ? groups.filter(([g]) => g === opts.group) : groups
  const count = target.reduce((n, [, list]) => n + list.length, 0)
  const title = opts.title ?? (opts.group ? `字段 · ${opts.group}` : '字段词典')
  const meta = [
    opts.stamp ? `生成 ${opts.stamp}` : '',
    `${target.length} 组`,
    `${count} 个字段`,
  ].filter(Boolean).join(' · ')

  const entries = target.map(([grp, list], i) => ({
    anchor: `g${i + 1}`,
    label: `${grp} ${GROUP_LABEL[grp] ?? ''}`.trim(),
    html: `<section class="dict-sec" id="g${i + 1}"><h2>${esc(grp)}<span class="count">${esc(GROUP_LABEL[grp] ?? '')} · ${list.length} 个</span></h2>
${list.map(fieldRowHtml).join('\n')}
</section>`,
  }))

  return renderCollectionHtml({
    title,
    subtitle: 'RELIQUIARUM · TURRIS · FIELD INDEX',
    meta,
    entries,
    indexLimit: 10,
  })
}

export function fieldGroupFilename(group: string): string {
  return `字段词典-${s(group) || '未分组'}`
}
