/**
 * 一次性术语迁移：司书 → 馆员、接待 → 剧目、执勤 → 值勤（2026-12 术语大更新）。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:terms
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:terms -- --apply
 *
 * 口径（用户逐条确认）：
 *   - 改：规则 / 机制 / 叙事正文里的「司书→馆员」「接待→剧目」「执勤→值勤」
 *   - 不改：名称类字段（书页名 / 卡牌名 / 被动能力名 / 特殊机制名 / 报告来源署名）、
 *           floors.description（楼层简介，人工优化）
 *
 * 名称类字段（值本身是专有名词，一律不动）：
 *   sheet:  .name .title .passives[].name .passives[].variants[].name
 *           .forms[].name .forms[].cards.*[].name .forms[].mechanisms[].name
 *           .pages[].name .pages[].cards[].name .pages[].mechanisms[].name
 *           .egoCards[].name .egoCards[].egoPassive.name
 *           .systemData.mind.name .systemData.distortionName
 *   report: .appendices[].source .files[].source .files[].quoted
 *           .figures[].caption .entityDistribution[].name .phenomena[].name
 *           .output.floorLabel
 */
import fs from 'node:fs'
import path from 'node:path'
import { DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'

const APPLY = process.argv.includes('--apply')

/** 词 → 替换串。按顺序执行。 */
const RULES: Array<[string, string]> = [
  ['司书', '馆员'],
  ['接待', '剧目'],
  ['执勤', '值勤'],
]

/** 名称类字段路径后缀（相对 JSON 根，数组已用 `[]` 归一）。 */
const NAME_FIELD_SUFFIXES = [
  '.name',
  '.title',
  '.source',
  '.quoted',
  '.caption',
  '.distortionName',
  '.floorLabel',
]

/** 整列排除：楼层简介由人工优化。 */
const SKIP_COLUMNS = new Set(['floors.description'])

interface Hit {
  table: string
  col: string
  rowId: number
  jsonPath: string
  before: string
  after: string
}

interface Skipped {
  table: string
  col: string
  rowId: number
  jsonPath: string
  value: string
}

interface Update {
  table: string
  col: string
  id: number
  value: string
}

const hits: Hit[] = []
const skipped: Skipped[] = []
const updates: Update[] = []

function isNameField(jsonPath: string): boolean {
  return NAME_FIELD_SUFFIXES.some((s) => jsonPath.endsWith(s))
}

function applyRules(s: string): string {
  let out = s
  for (const [from, to] of RULES) out = out.split(from).join(to)
  return out
}

function hasTarget(s: string): boolean {
  return RULES.some(([from]) => s.includes(from))
}

/** 递归遍历 JSON，收集命中并原地替换（名称类字段跳过）。 */
function walk(node: unknown, jsonPath: string, ctx: { table: string; col: string; rowId: number }): unknown {
  if (typeof node === 'string') {
    if (!hasTarget(node)) return node
    if (isNameField(jsonPath)) {
      skipped.push({ ...ctx, jsonPath, value: node })
      return node
    }
    const after = applyRules(node)
    if (after !== node) hits.push({ ...ctx, jsonPath, before: node, after })
    return after
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) node[i] = walk(node[i], `${jsonPath}[]`, ctx)
    return node
  }
  if (node && typeof node === 'object') {
    const rec = node as Record<string, unknown>
    for (const k of Object.keys(rec)) rec[k] = walk(rec[k], `${jsonPath}.${k}`, ctx)
    return node
  }
  return node
}

async function main(): Promise<void> {
  const db = getDb()

  /** 目标：(表, 列, 是否 JSON) */
  const TARGETS: Array<[string, string, boolean]> = [
    ['librarians', 'sheet', true],
    ['anomaly_entities', 'sheet', true],
    ['anomalies', 'report', true],
    ['supernatural_spaces', 'report', true],
    ['term_entries', 'description', false],
    ['field_entries', 'summary', false],
    ['field_entries', 'rule', false],
  ]

  for (const [table, col, isJson] of TARGETS) {
    if (SKIP_COLUMNS.has(`${table}.${col}`)) continue
    const rows = db.prepare(`SELECT id, "${col}" AS v FROM "${table}" WHERE "${col}" IS NOT NULL`).all() as Array<{
      id: number
      v: string
    }>
    for (const row of rows) {
      if (!hasTarget(row.v)) continue
      const ctx = { table, col, rowId: row.id }
      if (isJson) {
        let parsed: unknown
        try {
          parsed = JSON.parse(row.v)
        } catch {
          // JSON 解析失败则退化为纯文本替换，避免静默丢数据
          const after = applyRules(row.v)
          if (after !== row.v) {
            hits.push({ ...ctx, jsonPath: '(整列文本，JSON 解析失败)', before: row.v, after })
            updates.push({ table, col, id: row.id, value: after })
          }
          continue
        }
        const out = walk(parsed, '', ctx)
        const serialized = JSON.stringify(out)
        if (serialized !== row.v) updates.push({ table, col, id: row.id, value: serialized })
      } else {
        const after = applyRules(row.v)
        if (after !== row.v) {
          hits.push({ ...ctx, jsonPath: '(整列文本)', before: row.v, after })
          updates.push({ table, col, id: row.id, value: after })
        }
      }
    }
  }

  /* ---------- 报告 ---------- */

  const byTarget = new Map<string, number>()
  for (const h of hits) {
    const k = `${h.table}.${h.col}`
    byTarget.set(k, (byTarget.get(k) ?? 0) + 1)
  }

  console.log(`=== 术语迁移 ${APPLY ? 'APPLY' : 'dry-run'} 清单 ===`)
  console.log(`命中值总数：${hits.length}`)
  console.log(`待更新行数：${updates.length}`)
  console.log('')
  console.log('--- 按 表.列 分布 ---')
  for (const [k, n] of [...byTarget].sort()) console.log(`  ${k}  ${n}`)
  console.log('')
  console.log(`--- 跳过的名称类字段（专有名词，不改）：${skipped.length} ---`)
  for (const s of skipped) console.log(`  ${s.table}.${s.col} id=${s.rowId} ${s.jsonPath} | ${s.value}`)

  const reportDir = path.resolve(DB_PATH, '../../../_scan/term-rename')
  fs.mkdirSync(reportDir, { recursive: true })
  const reportPath = path.join(reportDir, APPLY ? 'db-apply-report.json' : 'db-dryrun-report.json')
  fs.writeFileSync(reportPath, JSON.stringify({ mode: APPLY ? 'apply' : 'dry-run', hits, skipped, updates }, null, 1), 'utf8')
  console.log('')
  console.log(`清单 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:terms -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-terms-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  await db.backup(backup)
  console.log(`已备份 → ${backup}`)

  const tx = db.transaction(() => {
    for (const u of updates) {
      db.prepare(`UPDATE "${u.table}" SET "${u.col}" = ? WHERE id = ?`).run(u.value, u.id)
    }
  })
  tx()
  console.log(`已写入 ${updates.length} 行`)
  exportSnapshot()
  console.log('已导出快照')
  closeDb()
}

await main()
