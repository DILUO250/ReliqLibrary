/**
 * 一次性迁移：馆员正文里的风味文本 `'''…'''` → 长文本 `/* … *\/`。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:flavor-block
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:flavor-block -- --apply
 *
 * 搜索范围仍然只覆盖风味文本会出现的三个区域（其余字段一律不碰）：
 *   1. 被动能力  passives[].effect / passives[].variants[].effect
 *   2. 特殊机制  mechanisms[].desc（兼容历史的 mechanisms[].effect）
 *   3. 卡牌效果  forms[].cards.<zone>[].effects[]
 *
 * 规则：把每个 `'''…'''` 就地改写成 `/* … *\/`（内容 trim，内部换行原样保留）。
 * 单行与多行一并改写 —— 由维护者之后手工把该是「短文本」的改回 `'''…'''`。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'
import { FLAVOR_BLOCK_MARK, FLAVOR_MARK } from '@rtl/shared'

const APPLY = process.argv.includes('--apply')

type Sheet = Record<string, unknown>

interface Area {
  label: string
  text: string
  set: (next: string) => void
}

interface ChangedArea {
  label: string
  before: string
  after: string
  blocks: number
  lines: number
}

interface RowChange {
  table: 'librarians' | 'anomaly_entities'
  id: number
  name: string
  sheet: string
  areas: ChangedArea[]
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const FLAVOR_RE = new RegExp(`${escapeRe(FLAVOR_MARK.open)}([\\s\\S]*?)${escapeRe(FLAVOR_MARK.close)}`, 'g')

function migrateText(text: string): { text: string; blocks: number; lines: number; hazards: string[] } {
  let blocks = 0
  let lines = 0
  const hazards: string[] = []
  const out = text.replace(FLAVOR_RE, (_m, inner: string) => {
    blocks += 1
    const body = inner.trim()
    lines += body.split('\n').length
    // 长文本内容里若已有闭合记号，会提前截断块
    if (body.includes(FLAVOR_BLOCK_MARK.close) || body.includes(FLAVOR_BLOCK_MARK.open)) {
      hazards.push(body.slice(0, 60))
    }
    return `${FLAVOR_BLOCK_MARK.open} ${body} ${FLAVOR_BLOCK_MARK.close}`
  })
  return { text: out, blocks, lines, hazards }
}

function asSheet(raw: string | null): Sheet | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as Sheet
  } catch {
    return null
  }
}

function collectAreas(sheet: Sheet): Area[] {
  const areas: Area[] = []
  const arr = (v: unknown): Array<Record<string, unknown>> =>
    Array.isArray(v) ? (v as Array<Record<string, unknown>>) : []

  for (const p of arr(sheet.passives)) {
    const name = String(p.name ?? '未命名')
    if (typeof p.effect === 'string') {
      const target = p
      areas.push({ label: `被动能力「${name}」`, text: p.effect, set: (v) => (target.effect = v) })
    }
    for (const v of arr(p.variants)) {
      if (typeof v.effect !== 'string') continue
      const target = v
      areas.push({
        label: `被动能力「${name}」·变体「${String(v.name ?? '未命名')}」`,
        text: v.effect,
        set: (x) => (target.effect = x),
      })
    }
  }

  for (const m of arr(sheet.mechanisms)) {
    const name = String(m.name ?? '未命名')
    if (typeof m.desc === 'string') {
      const target = m
      areas.push({ label: `特殊机制「${name}」`, text: m.desc, set: (v) => (target.desc = v) })
    }
    if (typeof m.effect === 'string') {
      const target = m
      areas.push({ label: `特殊机制「${name}」`, text: m.effect, set: (v) => (target.effect = v) })
    }
  }

  for (const f of arr(sheet.forms)) {
    const formName = String(f.name ?? '').trim() || '默认形态'
    for (const [zone, list] of Object.entries((f.cards ?? {}) as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      for (const c of list as Array<Record<string, unknown>>) {
        const cardName = String(c.name ?? '未命名')
        const effects = c.effects
        if (!Array.isArray(effects)) continue
        effects.forEach((eff, index) => {
          if (typeof eff !== 'string') return
          areas.push({
            label: `卡牌效果「${cardName}」（${formName} · ${zone}）`,
            text: eff,
            set: (v) => {
              ;(c.effects as string[])[index] = v
            },
          })
        })
      }
    }
  }

  return areas
}

async function main(): Promise<void> {
  const db = getDb()
  const rows = [
    ...(db.prepare('SELECT id, name, sheet FROM librarians').all() as Array<{ id: number; name: string; sheet: string | null }>).map((r) => ({
      ...r,
      table: 'librarians' as const,
    })),
    ...(db.prepare('SELECT id, name, sheet FROM anomaly_entities').all() as Array<{ id: number; name: string; sheet: string | null }>).map((r) => ({
      ...r,
      table: 'anomaly_entities' as const,
    })),
  ]

  const changes: RowChange[] = []
  const hazards: string[] = []
  let areasScanned = 0
  let blockTotal = 0
  let lineTotal = 0

  for (const row of rows) {
    const sheet = asSheet(row.sheet)
    if (!sheet) continue
    const changedAreas: ChangedArea[] = []
    for (const area of collectAreas(sheet)) {
      areasScanned += 1
      if (!area.text.includes(FLAVOR_MARK.open)) continue
      const res = migrateText(area.text)
      if (res.text === area.text) continue
      area.set(res.text)
      blockTotal += res.blocks
      lineTotal += res.lines
      for (const h of res.hazards) hazards.push(`#${row.id} ${row.name} ${area.label}：${h}`)
      changedAreas.push({ label: area.label, before: area.text, after: res.text, blocks: res.blocks, lines: res.lines })
    }
    if (changedAreas.length) {
      changes.push({ table: row.table, id: row.id, name: row.name, sheet: JSON.stringify(sheet), areas: changedAreas })
    }
  }

  const md: string[] = [
    '# 风味文本迁移清单（\'\'\'…\'\'\' → /* … */）',
    '',
    `生成时间：${new Date().toISOString()}`,
    `模式：${APPLY ? '已写库' : 'dry-run（未写库）'}`,
    '',
    `- 扫描区域：**${areasScanned}** 段`,
    `- 变更馆员：**${changes.length}** 名`,
    `- 改写风味块：**${blockTotal}** 个（覆盖 **${lineTotal}** 行）`,
    '',
    '> 说明：本次统一改成长文本语法；之后由维护者手工把该是短文本的改回 `\'\'\'…\'\'\'`。',
    '',
    '---',
    '',
  ]
  for (const row of changes) {
    md.push(`## #${row.id} ${row.name}（${row.table}）`, '')
    for (const area of row.areas) {
      md.push(`### ${area.label}（${area.blocks} 块 / ${area.lines} 行）`, '')
      md.push('**改前**', '', '```text', area.before, '```', '')
      md.push('**改后**', '', '```text', area.after, '```', '')
    }
    md.push('---', '')
  }
  if (hazards.length) {
    md.push('## 需要人工确认（内容里含块记号）', '', ...hazards.map((h) => `- ${h}`), '')
  }

  const reviewPath = path.join(DATA_DIR, 'migrate-flavor-block-review.md')
  fs.writeFileSync(reviewPath, md.join('\n'), 'utf8')
  const reportPath = path.join(DATA_DIR, 'migrate-flavor-block-report.json')
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        at: new Date().toISOString(),
        apply: APPLY,
        areasScanned,
        rowsChanged: changes.length,
        blocks: blockTotal,
        lines: lineTotal,
        hazards,
        rows: changes.map((c) => ({
          table: c.table,
          id: c.id,
          name: c.name,
          areas: c.areas.map((a) => ({ label: a.label, blocks: a.blocks, lines: a.lines })),
        })),
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(`扫描区域 ${areasScanned} 段；变更馆员 ${changes.length} 名；改写风味块 ${blockTotal} 个（${lineTotal} 行）`)
  console.log(`清单 → ${reviewPath}`)
  console.log(`报告 → ${reportPath}`)
  if (hazards.length) console.log(`注意：${hazards.length} 处内容含块记号，见清单末尾`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:flavor-block -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  await db.backup(backup)
  console.log(`已备份 → ${backup}`)
  const tx = db.transaction(() => {
    const stmt = (table: string) => db.prepare(`UPDATE ${table} SET sheet = ? WHERE id = ?`)
    for (const c of changes) stmt(c.table).run(c.sheet, c.id)
  })
  tx()
  console.log(`已写入 ${changes.length} 行 sheet`)
  exportSnapshot()
  closeDb()
}

await main()
