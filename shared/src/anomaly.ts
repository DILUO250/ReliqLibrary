import type { AnomalyLevel, AnomalyStatus, AnomalySubLevel } from './primitives.js'

export interface Anomaly {
  id: number
  code: string
  name: string
  level: AnomalyLevel
  subLevel: AnomalySubLevel
  status: AnomalyStatus
  appearance: string
  containment: string
  appendix: string
  worldId: number | null
  note: string
  /** 异常实体报告单（AnomalyReport 的 JSON 字符串；空串 = 未编辑过）。 */
  report: string
}

/* ---------- 异常实体报告单（SCL 报告单） ----------
 * 格式权威依据：草稿/1.2-藏书阁异常实体报告单/03-异常实体报告单-格式规范.md。
 * 一切列表字段（描述/收容/附录/文件/图片/附件/书页/警告线）条数动态，不设死。 */

/* 警告线锚点（2026-09-18 区间覆盖制改造）：
 * - block:* = 区块级插入点（线渲染在整块之前）；
 * - entry:<区块>:<N> = 条目级插入点（线渲染在该区块第 N 条条目之前，N 从 1 起；
 *   entry:figure 仅 N≥2 有意义——图片1 之前即影像资料标题之后，不单独提供）。
 * - 警告线语义为"区间覆盖制"：每条警告线闭合上一个受限区、开启自己的区，
 *   区间 governed SL = 最新一条警告线；可用插入点由 anomalyWarningAnchors(report)
 *   按文档顺序动态生成（编辑器下拉与渲染器共用同一份）。 */

export type AnomalyWarningBlockKey = 'head' | 'desc' | 'contain' | 'output' | 'figure-main'
export type AnomalyWarningEntryBlockKey = 'appendix' | 'files' | 'figure' | 'attachment'
export type AnomalyWarningAnchor =
  | `block:${AnomalyWarningBlockKey}`
  | `entry:${AnomalyWarningEntryBlockKey}:${number}`

/** 权限警告线：分割线，该线之下直到下一条警告线（或报告结尾）的内容需 sl 等级权限。 */
export interface AnomalyWarning {
  sl: number
  anchor: AnomalyWarningAnchor
}

export interface AnomalyAppendix {
  source: string
  body: string[]
}

/** 引用文件：quoted = 直接引用（渲染为带边框引用框）。 */
export interface AnomalyFile {
  source: string
  body: string[]
  quoted: boolean
}

export interface AnomalyFigure {
  caption: string
  url: string
}

export interface AnomalyAttachment {
  body: string[]
}

export interface AnomalyReportOutput {
  /** 薰陆香产能效率 · 等级词（自由文本，空 = N/A）。 */
  incenseGrade: string
  /** 薰陆香产能效率 · 数值范围（如 "5~12单位/太阳日"）。 */
  incenseRate: string
  /** 异常实体书页 1~9 条（允许 "N/A"）。 */
  pages: string[]
  /** EGO卡牌名（【】内文本，空 = 【N/A】）。 */
  egoCard: string
  /** 分配地：floors 表联动 id；null = 用 floorLabel 快照（楼层被删时"留名不留链"）。 */
  floorId: number | null
  /** 分配地显示快照（"迎书楼 – 历史层"），落库即最终值，零翻译层。 */
  floorLabel: string
}

export interface AnomalyReport {
  /** 1 = 旧纯文本段落；2 = 受限富文本 HTML + data-anomaly-ref 数据点引用。 */
  version?: 1 | 2
  warnings: AnomalyWarning[]
  description: string[]
  containment: string[]
  output: AnomalyReportOutput
  appendices: AnomalyAppendix[]
  files: AnomalyFile[]
  figures: AnomalyFigure[]
  attachments: AnomalyAttachment[]
}

export const ANOMALY_PAGE_MAX = 9
export const ANOMALY_WARNING_MAX = 6

const ANOMALY_BLOCK_ANCHORS: ReadonlySet<string> = new Set<string>([
  'head', 'desc', 'contain', 'output', 'figure-main',
])
const ANOMALY_ENTRY_BLOCK_RE = /^entry:(appendix|files|figure|attachment):([1-9]\d*)$/

/** 旧 `after`（区块键，before 语义）→ 新 anchor 的软映射（2026-09-18 前的数据零迁移）。 */
function legacyWarningAnchor(after: unknown): AnomalyWarningAnchor {
  switch (after) {
    case 'head': return 'block:head'
    case 'desc': return 'block:desc'
    case 'contain': return 'block:contain'
    case 'output': return 'block:output'
    case 'appendix': return 'entry:appendix:1'
    case 'files': return 'entry:files:1'
    case 'figure-main': return 'block:figure-main'
    case 'figures-rest': return 'entry:figure:2'
    case 'attachments': return 'entry:attachment:1'
    default: return 'block:figure-main' // 脏数据兜底（模板默认）
  }
}

function parseWarningAnchor(anchor: unknown, legacyAfter: unknown): AnomalyWarningAnchor {
  if (typeof anchor === 'string') {
    if (anchor.startsWith('block:') && ANOMALY_BLOCK_ANCHORS.has(anchor.slice(6))) {
      return anchor as AnomalyWarningAnchor
    }
    if (ANOMALY_ENTRY_BLOCK_RE.test(anchor)) return anchor as AnomalyWarningAnchor
  }
  return legacyWarningAnchor(legacyAfter)
}

function normalizeWarning(w: unknown): AnomalyWarning {
  const w0 = (w ?? {}) as Partial<AnomalyWarning> & { after?: unknown }
  const sl = Math.max(1, Math.min(99, Math.trunc(Number(w0.sl)) || 1))
  return { sl, anchor: parseWarningAnchor(w0.anchor, w0.after) }
}

export function emptyAnomalyReport(): AnomalyReport {
  return {
    version: 2,
    warnings: [],
    description: [],
    containment: [],
    output: {
      incenseGrade: '',
      incenseRate: '',
      pages: [],
      egoCard: '',
      floorId: null,
      floorLabel: '',
    },
    appendices: [],
    files: [],
    figures: [],
    attachments: [],
  }
}

/** 容错解析 anomalies.report JSON；空/坏数据返回空报告（永不抛错）。 */
export function parseAnomalyReport(raw?: string | null): AnomalyReport {
  if (!raw) return emptyAnomalyReport()
  try {
    const s = JSON.parse(raw) as Partial<AnomalyReport>
    const strArr = (v: unknown): string[] =>
      (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string')
    const o = s.output
    return {
      version: s.version === 2 ? 2 : 1,
      warnings: (Array.isArray(s.warnings) ? s.warnings : [])
        .slice(0, ANOMALY_WARNING_MAX)
        .map(normalizeWarning),
      description: strArr(s.description),
      containment: strArr(s.containment),
      output: {
        incenseGrade: o?.incenseGrade ?? '',
        incenseRate: o?.incenseRate ?? '',
        pages: strArr(o?.pages).slice(0, ANOMALY_PAGE_MAX),
        egoCard: o?.egoCard ?? '',
        floorId: typeof o?.floorId === 'number' ? o.floorId : null,
        floorLabel: o?.floorLabel ?? '',
      },
      appendices: (Array.isArray(s.appendices) ? s.appendices : []).map((a): AnomalyAppendix => ({
        source: a?.source ?? '',
        body: strArr(a?.body),
      })),
      files: (Array.isArray(s.files) ? s.files : []).map((f): AnomalyFile => ({
        source: f?.source ?? '',
        body: strArr(f?.body),
        quoted: !!f?.quoted,
      })),
      figures: (Array.isArray(s.figures) ? s.figures : [])
        .filter((f): f is AnomalyFigure => !!f && typeof f?.url === 'string')
        .map((f) => ({ caption: f.caption ?? '', url: f.url })),
      attachments: (Array.isArray(s.attachments) ? s.attachments : []).map((a): AnomalyAttachment => ({
        body: strArr(a?.body),
      })),
    }
  } catch {
    return emptyAnomalyReport()
  }
}

/** 文件条目次标：a..z → aa, ab…（>26 条不越界出怪字符）。编号行与图注同用。 */
export function anomalyFileIndexLabel(i: number): string {
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
  let label = ''
  let n = i
  do {
    label = LETTERS[n % 26] + label
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return label
}

/**
 * 警告线可用插入点：按文档顺序动态生成（随附录/文件/图片/附件条目增减自动变化）。
 * 编辑器下拉直接消费 {value,label}；渲染器（buildReportRows 的 landmark 表）按同一
 * 文档序建表——两处顺序必须一致（单一权威 = 本函数）。
 * 图片1 之前即影像资料标题之后，不单独提供（entry:figure 仅 N≥2）。
 */
export function anomalyWarningAnchors(report: AnomalyReport): Array<{ value: AnomalyWarningAnchor; label: string }> {
  const list: Array<{ value: AnomalyWarningAnchor; label: string }> = [
    { value: 'block:head', label: '报告最前（标题之前）' },
    { value: 'block:desc', label: '描述区之前' },
    { value: 'block:contain', label: '特殊收容措施之前' },
    { value: 'block:output', label: '产出区之前' },
  ]
  report.appendices.forEach((_, i) => list.push({ value: `entry:appendix:${i + 1}`, label: `附录#${i + 1} 之前` }))
  report.files.forEach((_, i) => list.push({ value: `entry:files:${i + 1}`, label: `文件#${anomalyFileIndexLabel(i)} 之前` }))
  list.push({ value: 'block:figure-main', label: '实体影像资料区之前' })
  report.figures.forEach((_, i) => {
    if (i > 0) list.push({ value: `entry:figure:${i + 1}`, label: `图片${i + 1} 之前` })
  })
  report.attachments.forEach((_, i) => list.push({ value: `entry:attachment:${i + 1}`, label: `附件#${i + 1} 之前` }))
  return list
}

const ANOMALY_LOBOTOMY_SUBS = new Set(['zayin', 'teth', 'he', 'waw', 'aleph'])

/** 主等级 + 子等级拼装显示（"keter" + "keter-teth" → "Keter-TETH"）。 */
export function anomalyLevelText(level: string, subLevel: string): string {
  const main = level ? level.charAt(0).toUpperCase() + level.slice(1) : 'Safe'
  const sub = subLevel.split('-').slice(1).join('-')
  if (!sub) return main
  if (ANOMALY_LOBOTOMY_SUBS.has(sub)) return `${main}-${sub.toUpperCase()}`
  return `${main}-${sub.charAt(0).toUpperCase() + sub.slice(1)}`
}

/** 编号全写：SCL- 前缀 + 数字（位数不限，空编号占位 XXXX）。 */
export function anomalyFullCode(a: Pick<Anomaly, 'code'>): string {
  const digits = (a.code || '').replace(/\D/g, '')
  return `SCL-${digits || 'XXXX'}`
}

/** 报告单标题：SCL-XXXX 名称。 */
export function anomalyReportTitle(a: Pick<Anomaly, 'code' | 'name'>): string {
  return `${anomalyFullCode(a)}${a.name ? `　${a.name}` : ''}`
}

/** 导出 PDF 文件名：SCL-XXXX_名称_异常实体报告（清洗 Windows 非法文件名字符）。 */
export function anomalyExportFilename(a: Pick<Anomaly, 'code' | 'name'>): string {
  const safeName = (a.name || '未命名').replace(/[\\/:*?"<>|]/g, '')
  return `${anomalyFullCode(a)}_${safeName}_异常实体报告`
}
