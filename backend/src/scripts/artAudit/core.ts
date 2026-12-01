/**
 * 素材审计内核（只读）——被 `auditTurrisArt.ts` / `auditArmariumArt.ts` / `auditArt.ts` 共用。
 *
 * ## 为什么要有这一层（2026-12 重写）
 * 旧版 `auditArt.ts` 把三件事搅在一起：通用引用收集 + PVZ 研究项目约定 + 报告输出，
 * 结果：①只认 `IMAGE_COLUMNS` 白名单与 `anomalies.report`，漏掉 `supernatural_spaces.report`，
 * 10 张空间报告插图被判孤儿；②`turris/deck_icons`、`turris/element`、`turris/rarity`、
 * `turris/stars`、`armarium/report` 这些「代码常量引用」的目录没有豁免位，42 张被判孤儿；
 * ③PVZ（藏书阁某个研究项目）的资产约定硬编在通用逻辑里。
 *
 * ## 现行结构
 * - **内核（本文件）**：引用来源收集与判定，与"哪个模块"无关；
 * - **模块（turris.ts / armarium.ts）**：只声明自己那半边的代码常量引用、结构约定与处置建议；
 * - **入口（auditArt.ts）**：命令行、报告输出。
 *
 * ## 判定顺序（保守优先：宁判"在用"不判"孤儿"）
 * DB 引用 → 项目结构约定 → 代码常量 → 孤儿。
 */

import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { getDb } from '../../db/index.js'
import { TABLES } from '../../db/schema.js'
import { IMAGE_COLUMNS } from '../../routes/index.js'

export const ART_PREFIX = '/art/'

const IMAGE_EXT = /\.(?:png|jpe?g|webp|gif|avif|svg)$/i

export interface ArtRef {
  table: string
  id: number | string
  /** 命中列名；JSON 内部命中时记成 `report.figures[].url` 这种路径形态 */
  column: string
  /** db = 顶层图片列；json = 文本列里 JSON 结构内的 URL */
  via: 'db' | 'json'
}

export interface DiskFile {
  rel: string
  size: number
  mtimeMs: number
}

export interface Suggestion {
  action: '建议入回收站' | '人工核对' | '建议保留'
  reason: string
}

export type VerdictStatus = 'db' | 'structural' | 'code' | 'orphan'

export interface Verdict {
  file: DiskFile
  status: VerdictStatus
  refs: ArtRef[]
  /** status = structural / code 时的依据说明 */
  reason?: string
  /** status = orphan 时的处置建议 */
  suggestion?: Suggestion
}

/** 代码常量引用的静态资源（豁免清单）。每项必须写明引用位置与理由。 */
export interface CodeRefRule {
  match: (rel: string) => boolean
  reason: string
  /** 引用位置（文件:行 或常量名），报告里原样展示 */
  source: string
}

/** 项目结构约定（地址由代号推算、不入库的那类素材）。 */
export interface StructuralRule {
  match: (rel: string) => string | null
}

export interface ArtModule {
  id: string
  /** 模块中文名，报告标题用 */
  zh: string
  /** art/ 下的路径前缀（含结尾斜杠），如 `turris/` */
  prefix: string
  codeRefs: CodeRefRule[]
  structuralRules?: StructuralRule[]
  suggest: (rel: string) => Suggestion
  /**
   * 模块专属的报告区块（可选）。返回 markdown 行数组。
   * 典型用法：迎书楼的「立绘专项」（在用 / 未引用 分开看）。
   */
  extraSection?: (verdicts: Verdict[]) => string[]
}

// ---------------------------------------------------------------------------
// DB 引用收集：扫全部表 × 全部文本列（不再依赖白名单）
// ---------------------------------------------------------------------------

/** 从任意文本里捞出 `/art/...` 地址；JSON 列按结构递归取，坏 JSON 退回正则。 */
function extractArtUrls(value: string): string[] {
  if (!value.includes(ART_PREFIX)) return []
  const out = new Set<string>()
  const pushUrl = (candidate: string): void => {
    const m = /^\/art\/[^\s"'`,;)\]}]+/.exec(candidate)
    if (m) out.add(m[0])
  }

  const trimmed = value.trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const walk = (node: unknown): void => {
        if (typeof node === 'string') {
          if (node.includes(ART_PREFIX)) pushUrl(node)
          return
        }
        if (Array.isArray(node)) {
          for (const item of node) walk(item)
          return
        }
        if (node && typeof node === 'object') {
          for (const item of Object.values(node)) walk(item)
        }
      }
      walk(JSON.parse(trimmed))
      return [...out]
    } catch {
      // 坏 JSON / 混合文本：退化为正则（下面统一处理）
    }
  }

  const re = /\/art\/[^\s"'`,;)\]}]+/g
  for (const m of trimmed.match(re) ?? []) pushUrl(m)
  return [...out]
}

/**
 * 收集全库对 art/ 文件的引用。
 *
 * 走 `TABLES`（schema 白名单）→ `PRAGMA table_info` → 所有 TEXT 列，
 * 因此新增表、新增 JSON 列（如报告单 figures）、甚至旧列里的历史地址都会被认账——
 * 这正是旧版"白名单漏登记即误判孤儿"的根治办法。
 */
export function collectDbArtRefs(): Map<string, ArtRef[]> {
  const db = getDb()
  const map = new Map<string, ArtRef[]>()

  for (const table of TABLES) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; type: string }>
    // 只扫文本列：INTEGER/REAL/BLOB 不可能装 URL（BLOB 装图片本体，也不该扫）
    const textCols = cols
      .filter((c) => /TEXT|CHAR|CLOB|JSON/i.test(c.type) || c.type === '')
      .map((c) => c.name)
    if (textCols.length === 0) continue

    const rows = db.prepare(`SELECT id, ${textCols.join(', ')} FROM ${table}`).all() as Array<
      Record<string, unknown>
    >
    const imageCols = new Set(IMAGE_COLUMNS[table] ?? [])

    for (const row of rows) {
      for (const col of textCols) {
        const value = row[col]
        if (typeof value !== 'string') continue
        for (const url of extractArtUrls(value)) {
          const rel = url.slice(ART_PREFIX.length).replace(/\\/g, '/')
          const arr = map.get(rel) ?? []
          arr.push({
            table,
            id: row.id as number | string,
            column: col,
            via: imageCols.has(col) ? 'db' : 'json',
          })
          map.set(rel, arr)
        }
      }
    }
  }
  return map
}

/**
 * 漏登记告警：库里存了 `/art/` 地址、但该列既不在 IMAGE_COLUMNS（回收钩子）也不在
 * 报告 JSON 约定里 —— 说明这张表的新图片列忘了登记，迟早会攒孤儿。
 */
export function findUnregisteredImageColumns(refs: Map<string, ArtRef[]>): string[] {
  const warn = new Set<string>()
  for (const list of refs.values()) {
    for (const ref of list) {
      if (ref.via === 'db') continue
      // JSON 列里的图片属于"内容内嵌"（报告单 figures），由 collectReportJsonArt 集中回收，
      // 不要求登记 IMAGE_COLUMNS；这里只提示顶层裸列漏登记的情况。
      const hasMarker = /url|lurl|src|path|image|cover|artwork|portrait/i.test(ref.column)
      if (hasMarker) warn.add(`${ref.table}.${ref.column}`)
    }
  }
  return [...warn].sort()
}

// ---------------------------------------------------------------------------
// 磁盘扫描
// ---------------------------------------------------------------------------

/** 递归列出 art/ 下的图片文件；`_trash` 整棵跳过（回收站里本来就是废弃文件）。 */
export function collectDiskImages(root: string, prefix = ''): DiskFile[] {
  const out: DiskFile[] = []
  const start = prefix ? join(root, prefix) : root
  if (!existsSync(start)) return out

  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === '_trash') continue
      const abs = join(dir, name)
      const st = statSync(abs)
      if (st.isDirectory()) {
        walk(abs)
      } else if (IMAGE_EXT.test(name)) {
        out.push({
          rel: relative(root, abs).replace(/\\/g, '/'),
          size: st.size,
          mtimeMs: st.mtimeMs,
        })
      }
    }
  }
  walk(start)
  return out
}

// ---------------------------------------------------------------------------
// 判定
// ---------------------------------------------------------------------------

export function classify(
  files: DiskFile[],
  refs: Map<string, ArtRef[]>,
  mod: ArtModule,
): Verdict[] {
  return files.map((file) => {
    const dbRefs = refs.get(file.rel)
    if (dbRefs) return { file, status: 'db', refs: dbRefs }

    for (const rule of mod.structuralRules ?? []) {
      const why = rule.match(file.rel)
      if (why) return { file, status: 'structural', refs: [], reason: why }
    }

    const codeRule = mod.codeRefs.find((r) => r.match(file.rel))
    if (codeRule) {
      return { file, status: 'code', refs: [], reason: `${codeRule.reason}（${codeRule.source}）` }
    }

    return { file, status: 'orphan', refs: [], suggestion: mod.suggest(file.rel) }
  })
}

// ---------------------------------------------------------------------------
// 报告排版工具
// ---------------------------------------------------------------------------

export function fmtSize(n: number): string {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`
  return `${(n / 1024 / 1024).toFixed(2)}MB`
}

export function fmtTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function countByStatus(verdicts: Verdict[]): Record<VerdictStatus, number> {
  const out: Record<VerdictStatus, number> = { db: 0, structural: 0, code: 0, orphan: 0 }
  for (const v of verdicts) out[v.status] += 1
  return out
}

export function refsLabel(refs: ArtRef[]): string {
  return refs
    .map((r) => `${r.table}#${r.id}.${r.column}${r.via === 'json' ? '（JSON 内嵌）' : ''}`)
    .join(', ')
}
