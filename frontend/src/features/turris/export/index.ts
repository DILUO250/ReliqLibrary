/**
 * 迎书楼导出编排（2026-12，**HTML + Markdown 双出口**）。
 *
 * 三层：解析（model.ts）→ 渲染（render-md / render-html）→ 打包下载。
 * 本文件只做纯函数：不读接口、不碰 Pinia，调用方把数据准备好传进来。
 *
 * 两种格式各有用处，都保留：
 * - `.md`：纯文本可读、能进版本管理；
 * - `.html`：单文件自带样式，双击即看、可打印、Word 可打开另存 docx。
 * 单件导出由 UI 的二级菜单让用户选；批量 zip 一次装两种，省得来回点。
 */
import type { FieldSeed, TermEntry, TermSection } from '@rtl/shared'
import { buildZip, type ZipInput } from './zip'
import { sanitizeFilename, roman, s } from './md'
import { renderLibrarian, renderLibrarianHtml, type LibrarianLike } from './librarian'
import { renderFloorHtml, renderFloorMarkdown, type AnomalyLike, type EmotionalPageEntity, type FloorExportInput } from './floor'
import { renderFieldDictionary, renderFieldHtml, fieldGroupFilename, groupFields } from './fields'
import { renderTermDictionary, renderTermHtml, termSectionFilename, visibleSections } from './terms'

export * from './md'
export { buildZip, type ZipInput } from './zip'
export { buildLibrarianDoc, type LibDoc, type DocPage, type DocEntry, type DocCard, type DocSection, type DocTable } from './model'
export { renderLibrarian, renderLibrarianHtml, renderLibrarianMarkdown, type LibrarianLike, type LibrarianRenderOpts } from './librarian'
export { renderEmotionalPagesHtml, renderEmotionalPagesMd, renderFloorHtml, renderFloorMarkdown, type AnomalyLike, type EmotionalPageEntity, type FloorExportInput } from './floor'
export { renderTermDictionary, renderTermHtml, visibleSections, termSectionFilename, type TermDocOptions } from './terms'
export { renderFieldDictionary, renderFieldHtml, groupFields, fieldGroupFilename, type FieldDocOptions } from './fields'

/** 单件导出的格式选择（UI 二级菜单用）。 */
export type ExportFormat = 'html' | 'md' | 'both'

// ---------------------------------------------------------------------------
// 数据包
// ---------------------------------------------------------------------------

export interface ExportFloor {
  id: number | string
  code?: string | null
  name?: string | null
  latinName?: string | null
  theme?: string | null
  battleSystem?: string | null
  description?: string | null
  attributes?: string[] | string | null
  sortOrder?: number | null
}

export interface ExportDataset {
  floors: readonly ExportFloor[]
  librarians: readonly LibrarianLike[]
  anomalies: readonly AnomalyLike[]
  /** 情感书页实体（anomaly_entities 行，带 sheet）。 */
  emotionalPages?: readonly EmotionalPageEntity[]
  termSections: readonly TermSection[]
  termEntries: readonly TermEntry[]
  fields: readonly FieldSeed[]
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** `2026-12-04 22:47` —— 文档头用。 */
export function stampText(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** `20261204-2247` —— 文件名用。 */
export function stampSlug(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

// ---------------------------------------------------------------------------
// 排序与归档
// ---------------------------------------------------------------------------

function sortedFloors(floors: readonly ExportFloor[]): ExportFloor[] {
  return [...floors].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || Number(a.id) - Number(b.id))
}

function floorUnits(librarians: readonly LibrarianLike[], floorId: unknown): LibrarianLike[] {
  return librarians
    .filter((l) => String(l.floorId ?? '') === String(floorId))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || Number(a.id) - Number(b.id))
}

function floorAnomalies(anomalies: readonly AnomalyLike[], floor: ExportFloor): AnomalyLike[] {
  return anomalies.filter((a) => String((a as { floorId?: unknown }).floorId ?? '') === String(floor.id))
}

/** 楼层归档目录名：`CT-1_历史层`。 */
export function floorFolderName(floor: ExportFloor): string {
  const code = s(floor.code) || `F${floor.id}`
  return sanitizeFilename(`${code}_${s(floor.name) || '未命名楼层'}`)
}

/** 司书名归档文件名：`Ⅰ_书页名`。 */
function librarianFileName(lib: LibrarianLike, index: number): string {
  const name = s(lib.name) || s(lib.title) || '未命名'
  return sanitizeFilename(`${roman(index)}_${name}`)
}

function floorInput(dataset: ExportDataset, floor: ExportFloor): FloorExportInput {
  return {
    code: s(floor.code) || `F${floor.id}`,
    name: s(floor.name) || '未命名楼层',
    latinName: floor.latinName,
    battleSystem: floor.battleSystem,
    theme: floor.theme,
    attributes: floor.attributes,
    description: floor.description,
    librarians: floorUnits(dataset.librarians, floor.id),
    anomalies: floorAnomalies(dataset.anomalies, floor),
    emotionalPages: (dataset.emotionalPages ?? []).filter(
      (e) => String(e.floorId ?? '') === String(floor.id),
    ),
  }
}

// ---------------------------------------------------------------------------
// 单件产物
// ---------------------------------------------------------------------------

export function librarianMarkdown(dataset: ExportDataset, lib: LibrarianLike): string {
  return renderLibrarian(lib, { index: 1, allLibrarians: dataset.librarians })
}

export function librarianHtml(dataset: ExportDataset, lib: LibrarianLike, stamp?: string): string {
  return renderLibrarianHtml(lib, {
    index: 1,
    allLibrarians: dataset.librarians,
    subtitle: [s(lib.name), s(lib.rarity)].filter(Boolean).join(' · ') || 'RELIQUIARUM · TURRIS',
    meta: stamp ? `导出 ${stamp}` : undefined,
  })
}

export function floorMarkdownOf(dataset: ExportDataset, floor: ExportFloor): string {
  return renderFloorMarkdown(floorInput(dataset, floor))
}

export function floorHtmlOf(dataset: ExportDataset, floor: ExportFloor, stamp?: string): string {
  return renderFloorHtml(floorInput(dataset, floor), { stamp })
}

export function termMarkdown(dataset: ExportDataset, opts: { section?: string | number | null; stamp?: string } = {}): string {
  return renderTermDictionary(dataset.termSections, dataset.termEntries, opts)
}

export function termHtml(dataset: ExportDataset, opts: { section?: string | number | null; stamp?: string } = {}): string {
  return renderTermHtml(dataset.termSections, dataset.termEntries, opts)
}

export function fieldMarkdown(dataset: ExportDataset, opts: { group?: string | null; stamp?: string } = {}): string {
  return renderFieldDictionary(dataset.fields, opts)
}

export function fieldHtml(dataset: ExportDataset, opts: { group?: string | null; stamp?: string } = {}): string {
  return renderFieldHtml(dataset.fields, opts)
}

// ---------------------------------------------------------------------------
// 批量产物（zip 条目）：每个条目同时出 md + html
// ---------------------------------------------------------------------------

export function buildFloorEntries(dataset: ExportDataset, stamp?: string): ZipInput[] {
  const out: ZipInput[] = []
  for (const floor of sortedFloors(dataset.floors)) {
    const base = `楼层/${floorFolderName(floor)}`
    out.push({ name: `${base}.md`, content: floorMarkdownOf(dataset, floor) })
    out.push({ name: `${base}.html`, content: floorHtmlOf(dataset, floor, stamp) })
  }
  return out
}

export function buildLibrarianEntries(dataset: ExportDataset, stamp?: string): ZipInput[] {
  const out: ZipInput[] = []
  for (const floor of sortedFloors(dataset.floors)) {
    const units = floorUnits(dataset.librarians, floor.id)
    if (!units.length) continue
    const folder = floorFolderName(floor)
    const primary = units.filter((l) => !l.rarity && l.hostLibrarianId == null)
    const secondary = units.filter((l) => l.rarity || l.hostLibrarianId != null)

    const push = (lib: LibrarianLike, index: number, sub: string): void => {
      const base = `司书/${folder}${sub}/${librarianFileName(lib, index)}`
      out.push({ name: `${base}.md`, content: renderLibrarian(lib, { index: 1, allLibrarians: dataset.librarians }) })
      out.push({
        name: `${base}.html`,
        content: renderLibrarianHtml(lib, {
          index: 1,
          allLibrarians: dataset.librarians,
          subtitle: [s(lib.name), s(lib.rarity)].filter(Boolean).join(' · ') || 'RELIQUIARUM · TURRIS',
          meta: stamp ? `导出 ${stamp}` : undefined,
        }),
      })
    }

    primary.forEach((lib, i) => push(lib, i + 1, ''))
    secondary.forEach((lib, i) => push(lib, i + 1, '/附加单位'))
  }
  return out
}

export function buildTermEntries(dataset: ExportDataset, stamp?: string): ZipInput[] {
  const visible = visibleSections(dataset.termSections)
  const files: ZipInput[] = [
    { name: '术语词典/术语词典-全部.md', content: renderTermDictionary(dataset.termSections, dataset.termEntries, { stamp }) },
    { name: '术语词典/术语词典-全部.html', content: renderTermHtml(dataset.termSections, dataset.termEntries, { stamp }) },
  ]
  for (const section of visible) {
    const label = sanitizeFilename(termSectionFilename(s(section.title) || s(section.slug)))
    files.push({
      name: `术语词典/${label}.md`,
      content: renderTermDictionary(dataset.termSections, dataset.termEntries, { section: section.id, stamp }),
    })
    files.push({
      name: `术语词典/${label}.html`,
      content: renderTermHtml(dataset.termSections, dataset.termEntries, { section: section.id, stamp }),
    })
  }
  return files
}

export function buildFieldEntries(dataset: ExportDataset, stamp?: string): ZipInput[] {
  const files: ZipInput[] = [
    { name: '字段词典/字段词典-全部.md', content: renderFieldDictionary(dataset.fields, { stamp }) },
    { name: '字段词典/字段词典-全部.html', content: renderFieldHtml(dataset.fields, { stamp }) },
  ]
  for (const [grp] of groupFields(dataset.fields)) {
    const label = sanitizeFilename(fieldGroupFilename(grp))
    files.push({
      name: `字段词典/${label}.md`,
      content: renderFieldDictionary(dataset.fields, { group: grp, stamp }),
    })
    files.push({
      name: `字段词典/${label}.html`,
      content: renderFieldHtml(dataset.fields, { group: grp, stamp }),
    })
  }
  return files
}

export function buildIndexEntry(dataset: ExportDataset, stamp: string, files: readonly ZipInput[]): ZipInput {
  const sections = visibleSections(dataset.termSections)
  const termCount = sections.reduce(
    (n, sec) => n + dataset.termEntries.filter((e) => e.sectionId === sec.id).length,
    0,
  )
  const html = files.filter((f) => f.name.endsWith('.html')).length
  const lines = [
    '# 迎书楼 · 全量导出',
    '',
    `- 导出时间：${stamp}`,
    `- 楼层：${dataset.floors.length}`,
    `- 司书 / 单位：${dataset.librarians.length}`,
    `- 情感书页实体：${(dataset.emotionalPages ?? []).length}`,
    `- 术语：${termCount} 条（${sections.length} 个可见分区；隐藏分区不导出）`,
    `- 字段：${dataset.fields.length} 条`,
    `- 文件：${files.length + 1} 个（${html} 份 HTML + ${files.length + 1 - html} 份 Markdown）`,
    '',
    '## 两种格式怎么选',
    '',
    '| 格式 | 用途 | 打开方式 |',
    '| :--- | :--- | :--- |',
    '| `.html` | 传阅、审稿、打印 | 双击用浏览器打开；`Ctrl+P` 出 PDF；Word 可直接打开另存 docx |',
    '| `.md` | 版本管理、纯文本检索 | 任意编辑器；GitHub / VS Code 有排版预览 |',
    '',
    '> HTML 是单文件自包含（样式内嵌、无外链字体），断网也能正常显示。',
    '',
    '## 目录结构',
    '',
    '```',
    'README.md',
    '楼层/            每个楼层一份（含本层单位与异常实体清单）',
    '司书/            按楼层分目录，每位单位一份；附加单位在 附加单位/ 子目录',
    '术语词典/        全部 + 逐分区',
    '字段词典/        全部 + 逐分组',
    '```',
    '',
    '## 文件清单',
    '',
    ...files.map((f) => `- ${f.name}`),
  ]
  return { name: 'README.md', content: lines.join('\n') + '\n' }
}

export function buildFullEntries(dataset: ExportDataset, stamp: string): ZipInput[] {
  const files = [
    ...buildFloorEntries(dataset, stamp),
    ...buildLibrarianEntries(dataset, stamp),
    ...buildTermEntries(dataset, stamp),
    ...buildFieldEntries(dataset, stamp),
  ]
  return [buildIndexEntry(dataset, stamp, files), ...files]
}

// ---------------------------------------------------------------------------
// 浏览器下载
// ---------------------------------------------------------------------------

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** 下载单个 .md。 */
export function downloadMarkdown(filename: string, content: string): void {
  triggerDownload(new Blob([content], { type: 'text/markdown;charset=utf-8' }), `${sanitizeFilename(filename)}.md`)
}

/** 下载单个 .html（单文件自包含，双击即看）。 */
export function downloadHtml(filename: string, content: string): void {
  triggerDownload(new Blob([content], { type: 'text/html;charset=utf-8' }), `${sanitizeFilename(filename)}.html`)
}

/** 按格式下发单件产物：`both` 会连下两个文件（浏览器可能提示允许多文件下载）。 */
export function downloadBoth(
  filename: string,
  payload: { md: string; html: string },
  format: ExportFormat,
): void {
  if (format === 'md') downloadMarkdown(filename, payload.md)
  else if (format === 'html') downloadHtml(filename, payload.html)
  else {
    downloadHtml(filename, payload.html)
    // 稍微错开，避免同一 tick 内的多次 blob 下载被浏览器合并/拦截
    setTimeout(() => downloadMarkdown(filename, payload.md), 120)
  }
}

/** 下载 zip 包。 */
export function downloadZip(filename: string, files: readonly ZipInput[], stamp = new Date()): void {
  triggerDownload(buildZip(files, stamp), `${sanitizeFilename(filename)}.zip`)
}
