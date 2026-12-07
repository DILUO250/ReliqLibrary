/**
 * 导出层通用工具（2026-12 导出功能大更新）。
 *
 * 这里只放「与领域无关」的纯函数：文本清洗、风味抽取、编号、缩进、文件名、JSON 兜底。
 * 领域渲染在 librarian.ts / floor.ts / terms.ts / fields.ts，编排在 index.ts。
 *
 * 口径说明：导出产物是「给人读的纯文本」，不是可回灌的存档——
 * 风味文本从正文抽出、单独用引用块呈现，绝不再混在规则句里破坏条目编号。
 */
import { FLAVOR_BLOCK_MARK, FLAVOR_MARK } from '@rtl/shared'

export const FLAVOR_MARK_STR = FLAVOR_MARK.open
export const FLAVOR_BLOCK_OPEN = FLAVOR_BLOCK_MARK.open
export const FLAVOR_BLOCK_CLOSE = FLAVOR_BLOCK_MARK.close

const FLAVOR_COLOR_NAMES: Record<string, string> = {
  '#c00000': '血红',
  '#ffd700': '金黄',
  '#ffc0cb': '粉色',
  '#f5f5f5': '灰白',
  '#007fff': '蔚蓝',
  '#9400d3': '紫罗兰',
}
const FLAVOR_COLOR_RE = /^\{#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}/

export type Json = Record<string, unknown>

/** 安全取字符串（null/undefined → 空串，其余转义为 trim 后的文本）。 */
export function s(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim()
}

export function jsonDump(v: unknown): string {
  return JSON.stringify(v, null, 0)
}

/** 只接受「非数组对象」，其余一律 null（sheet / report 这类 JSON 列的通用解析）。 */
export function parseJson(text: unknown): Json | null {
  if (typeof text !== 'string' || !text) return null
  try {
    const v = JSON.parse(text)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null
  } catch {
    return null
  }
}

/** `{#hex}` → 【色名】；非预设色保留原值标注。只吃开头第一个参数段。 */
function colorToMarkdown(inner: string): string {
  const m = FLAVOR_COLOR_RE.exec(inner)
  if (!m) return inner
  const key = `#${m[1]!.toLowerCase()}`
  const label = FLAVOR_COLOR_NAMES[key] ?? `#${m[1]}`
  return `【${label}】${inner.slice(m[0].length)}`
}

function stripPairs(text: string, mark: string, close: string | null): string {
  const out: string[] = []
  let i = 0
  for (;;) {
    const j = text.indexOf(mark, i)
    if (j < 0) {
      out.push(text.slice(i))
      break
    }
    const k = close === null ? text.indexOf(mark, j + mark.length) : text.indexOf(close, j + mark.length)
    if (k < 0) {
      out.push(text.slice(i))
      break
    }
    const end = k + (close === null ? mark.length : close.length)
    let inner = text.slice(j + mark.length, k)
    if (FLAVOR_COLOR_RE.exec(inner)) inner = colorToMarkdown(inner)
    out.push(text.slice(i, j), inner)
    i = end
  }
  return out.join('')
}

/** 剥风味记号；`{#hex}` 转【色名】保留颜色信息。未闭合的原样保留（绝不吞正文）。 */
export function stripFlavor(text: string): string {
  if (!text) return text
  const t = text.trim()
  if (t.startsWith(FLAVOR_MARK_STR) && t.endsWith(FLAVOR_MARK_STR) && t.length >= FLAVOR_MARK_STR.length * 2) {
    const inner = t.slice(FLAVOR_MARK_STR.length, -FLAVOR_MARK_STR.length)
    if (!inner.includes(FLAVOR_MARK_STR)) return colorToMarkdown(inner)
  }
  if (t.startsWith(FLAVOR_BLOCK_OPEN) && t.endsWith(FLAVOR_BLOCK_CLOSE)) {
    const inner = t.slice(FLAVOR_BLOCK_OPEN.length, -FLAVOR_BLOCK_CLOSE.length).trim()
    if (!inner.includes(FLAVOR_BLOCK_OPEN) && !inner.includes(FLAVOR_BLOCK_CLOSE)) return colorToMarkdown(inner)
  }
  return stripPairs(stripPairs(t, FLAVOR_MARK_STR, null), FLAVOR_BLOCK_OPEN, FLAVOR_BLOCK_CLOSE)
}

function cleanFlavorBody(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((ln) => {
      const t = ln.trim()
      if (!t) return ''
      return colorToMarkdown(t)
    })
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/**
 * 把一段文本拆成「规则正文 + 风味段」。
 *
 * 风味两种记号：块级 `/* … *\/`（可跨行）、短文本 `'''…'''`（必须同行闭合）。
 * 正文里只留规则句，风味按出现顺序收集，交给调用方用引用块单独呈现——
 * 这样条目编号与效果行永远是连续的，不会被大段引文打断。
 */
export function splitFlavor(text: string): { body: string; flavors: string[] } {
  if (!text) return { body: '', flavors: [] }
  const flavors: string[] = []
  let body = String(text).replace(/\r\n?/g, '\n')

  body = body.replace(/\/\*([\s\S]*?)\*\//g, (_m, inner: string) => {
    const cleaned = cleanFlavorBody(inner)
    if (cleaned) flavors.push(cleaned)
    return '\n'
  })
  body = body.replace(/'''([^\n]*?)'''/g, (_m, inner: string) => {
    const cleaned = cleanFlavorBody(inner)
    if (cleaned) flavors.push(cleaned)
    return ''
  })

  return {
    body: body
      .split('\n')
      .map((ln) => ln.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    flavors,
  }
}

/** 风味段 → 引用块行（多行时每行都加 `> `，保证 markdown 渲染不断段）。 */
export function flavorLines(flavors: readonly string[], icon = '🗨️'): string[] {
  const out: string[] = []
  for (const f of flavors) {
    const rows = f.split('\n').map((ln) => ln.trim()).filter(Boolean)
    if (!rows.length) continue
    out.push(`> ${icon} ${rows[0]}`)
    for (const row of rows.slice(1)) out.push(`> ${row}`)
    out.push('')
  }
  return out
}

/** 整行是否纯风味（闭合后无尾随字符，口径同卡面脚注）。 */
export function wholeFlavorLine(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (t.startsWith(FLAVOR_MARK_STR)) {
    const end = t.indexOf(FLAVOR_MARK_STR, FLAVOR_MARK_STR.length)
    return end >= 0 && end + FLAVOR_MARK_STR.length === t.length && !/[\n\r]/.test(t.slice(FLAVOR_MARK_STR.length, end))
  }
  if (t.startsWith(FLAVOR_BLOCK_OPEN)) {
    const end = t.lastIndexOf(FLAVOR_BLOCK_CLOSE)
    return end >= 0 && end + FLAVOR_BLOCK_CLOSE.length === t.length
  }
  return false
}

/**
 * 多行文本：首行原样，续行加 indent（默认不缩进——文档体例里效果行是顶格的）。
 * 空行保留，避免多段效果被压成一行。
 */
export function formatMultiline(text: string, indent = ''): string {
  if (!text) return ''
  const lines = String(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((ln) => ln.replace(/\s+$/, ''))
  if (lines.length <= 1) return lines[0] ?? ''
  return lines
    .map((ln, i) => (i === 0 || !ln ? ln : indent + ln))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'

/** 条目编号：1→①，21 起回退 `(21)`（圈号只有 20 个，别硬造）。 */
export function numBadge(i: number): string {
  return i >= 1 && i <= CIRCLED.length ? CIRCLED[i - 1]! : `(${i})`
}

const ROMAN_TABLE: ReadonlyArray<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
]

/**
 * 形态/书页序号：1→I、11→XI、28→XXVIII。
 * 之前只硬编码到 10，第 11 名开始掉成阿拉伯数字（`## 11`），而楼层单位动辄 20+。
 */
export function roman(n: number): string {
  if (!Number.isFinite(n) || n < 1) return String(n)
  if (n >= 4000) return String(n)
  let rest = Math.floor(n)
  let out = ''
  for (const [value, symbol] of ROMAN_TABLE) {
    while (rest >= value) {
      out += symbol
      rest -= value
    }
  }
  return out
}

/** 文件名清洗：去掉 Windows 非法字符，压空白，限长 80。 */
export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return (cleaned || '未命名').slice(0, 80)
}

/** 布尔转「是/否」。 */
export function yesNo(v: unknown): string {
  return v ? '是' : '否'
}
