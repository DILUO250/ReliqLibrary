/**
 * 一次性迁移：馆员正文里的旧风味引注 `‘…’` → 三重单引号 `'''…'''`。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:flavor
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:flavor -- --apply
 *
 * 搜索范围**只**覆盖风味文本会出现的三个区域（其余字段一律不碰，避免误判）：
 *   1. 被动能力  passives[].effect / passives[].variants[].effect
 *   2. 特殊机制  mechanisms[].desc（兼容历史的 mechanisms[].effect）
 *   3. 卡牌效果  forms[].cards.<zone>[].effects[]
 *
 * 迁移规则：只有「整行就是一对 ‘…’」的行才会被合并成风味块；
 * 连续多行合并为**一个**块（内部换行原样保留 = 诗行）；句中的 ‘…’ 不动，进清单待人工确认。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'
import { FLAVOR_MARK } from '@rtl/shared'

const APPLY = process.argv.includes('--apply')

type Sheet = Record<string, unknown>

interface Area {
  /** 人读标签，例如 被动能力「飞吧，我的翅膀」 */
  label: string
  text: string
  set: (next: string) => void
}

interface BlockRecord {
  lines: string[]
  /** 块前后是否还有其它内容（用于清单里定位） */
  after: string
}

interface ChangedArea {
  label: string
  before: string
  after: string
  blocks: BlockRecord[]
}

interface RowChange {
  table: 'librarians' | 'anomaly_entities'
  id: number
  name: string
  sheet: string
  areas: ChangedArea[]
}

interface OutOfScopeHit {
  table: string
  id: number
  name: string
  where: string
  snippet: string
}

/** 整行是否恰好是一对单引号风味行（且行内只有这一对）。 */
function flavorLine(line: string): string | null {
  const t = line.trim()
  if (t.length < 2) return null
  if (!t.startsWith('‘') || !t.endsWith('’')) return null
  const opens = (t.match(/‘/g) ?? []).length
  const closes = (t.match(/’/g) ?? []).length
  if (opens !== 1 || closes !== 1) return null
  return t.slice(1, -1)
}

/** 把一段文本里的「整行风味」合并成 `'''…'''` 块。 */
function migrateText(text: string): { text: string; blocks: BlockRecord[]; leftInline: string[] } {
  const lines = text.split('\n')
  const out: string[] = []
  const blocks: BlockRecord[] = []
  const leftInline: string[] = []
  let i = 0
  while (i < lines.length) {
    const content = flavorLine(lines[i] ?? '')
    if (content === null) {
      if (/[‘’]/.test(lines[i] ?? '')) leftInline.push(lines[i] ?? '')
      out.push(lines[i] ?? '')
      i += 1
      continue
    }
    const run: string[] = [content]
    let j = i + 1
    while (j < lines.length) {
      const next = flavorLine(lines[j] ?? '')
      if (next === null) break
      run.push(next)
      j += 1
    }
    out.push(FLAVOR_MARK.open + run.join('\n') + FLAVOR_MARK.close)
    blocks.push({ lines: run, after: lines[j] ?? '' })
    i = j
  }
  return { text: out.join('\n'), blocks, leftInline }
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
  const arr = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? (v as Array<Record<string, unknown>>) : [])

  for (const p of arr(sheet.passives)) {
    const name = String(p.name ?? '未命名')
    if (typeof p.effect === 'string') {
      const target = p
      areas.push({ label: `被动能力「${name}」`, text: p.effect, set: (v) => (target.effect = v) })
    }
    for (const v of arr(p.variants)) {
      if (typeof v.effect !== 'string') continue
      const target = v
      areas.push({ label: `被动能力「${name}」·变体「${String(v.name ?? '未命名')}」`, text: v.effect, set: (x) => (target.effect = x) })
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
    const cards = (f.cards ?? {}) as Record<string, unknown>
    for (const [zone, list] of Object.entries(cards)) {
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

/** 范围外（骰子效果等）出现的单引号：只统计，不动。 */
function scanOutOfScope(sheet: Sheet, table: string, id: number, name: string, hits: OutOfScopeHit[]): void {
  const arr = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? (v as Array<Record<string, unknown>>) : [])
  const push = (where: string, text: string): void => {
    if (!/[‘’]/.test(text)) return
    hits.push({ table, id, name, where, snippet: text.slice(0, 160) })
  }
  for (const f of arr(sheet.forms)) {
    for (const [zone, list] of Object.entries((f.cards ?? {}) as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      for (const c of list as Array<Record<string, unknown>>) {
        const cardName = String(c.name ?? '未命名')
        for (const d of arr(c.dice)) {
          const effects = d.effects
          if (Array.isArray(effects)) effects.forEach((e) => typeof e === 'string' && push(`骰子效果「${cardName}」（${zone}）`, e))
          if (typeof d.effect === 'string') push(`骰子效果「${cardName}」（${zone}）`, d.effect)
        }
        if (Array.isArray(c.tags)) c.tags.forEach((t) => typeof t === 'string' && push(`卡牌标签「${cardName}」`, t))
      }
    }
  }
  const system = sheet.systemData as Record<string, unknown> | undefined
  if (system) {
    for (const [k, v] of Object.entries(system)) {
      if (typeof v === 'string') push(`systemData.${k}`, v)
      if (v && typeof v === 'object') {
        for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) {
          if (typeof v2 === 'string') push(`systemData.${k}.${k2}`, v2)
        }
      }
    }
  }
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
  const outOfScope: OutOfScopeHit[] = []
  let areasScanned = 0
  let blockTotal = 0
  let lineTotal = 0

  for (const row of rows) {
    const sheet = asSheet(row.sheet)
    if (!sheet) continue
    scanOutOfScope(sheet, row.table, row.id, row.name, outOfScope)
    const changedAreas: ChangedArea[] = []
    for (const area of collectAreas(sheet)) {
      areasScanned += 1
      if (!/[‘’]/.test(area.text)) continue
      const res = migrateText(area.text)
      // 句内单引号无论是否产生风味块都要进清单（它们是「不迁移」的决定，必须让人看到）
      for (const line of res.leftInline) {
        outOfScope.push({ table: row.table, id: row.id, name: row.name, where: `${area.label}（句内单引号，未迁移）`, snippet: line.slice(0, 160) })
      }
      if (res.text === area.text) continue
      area.set(res.text)
      blockTotal += res.blocks.length
      lineTotal += res.blocks.reduce((n, b) => n + b.lines.length, 0)
      changedAreas.push({ label: area.label, before: area.text, after: res.text, blocks: res.blocks })
    }
    if (changedAreas.length) {
      changes.push({ table: row.table, id: row.id, name: row.name, sheet: JSON.stringify(sheet), areas: changedAreas })
    }
  }

  // ---- 清单：人读 markdown ----
  const md: string[] = [
    '# 风味文本迁移清单（‘…’ → \'\'\'…\'\'\'）',
    '',
    `生成时间：${new Date().toISOString()}`,
    `模式：${APPLY ? '已写库' : 'dry-run（未写库）'}`,
    '',
    `- 扫描区域（被动能力 / 特殊机制 / 卡牌效果）：**${areasScanned}** 段`,
    `- 变更馆员：**${changes.length}** 名`,
    `- 合并风味块：**${blockTotal}** 个（覆盖 **${lineTotal}** 行原文）`,
    `- 句内单引号（未迁移，待人工确认）：**${outOfScope.length}** 处`,
    '',
    '---',
    '',
  ]
  for (const row of changes) {
    md.push(`## #${row.id} ${row.name}（${row.table}）`, '')
    for (const area of row.areas) {
      md.push(`### ${area.label}`, '')
      md.push('**迁移前**', '', '```text', area.before, '```', '')
      md.push(`**迁移后**（${area.blocks.length} 个风味块）`, '', '```text', area.after, '```', '')
    }
    md.push('---', '')
  }
  if (outOfScope.length) {
    md.push('## 未迁移：句内 / 范围外单引号', '', '| 馆员 | 位置 | 片段 |', '|---|---|---|')
    for (const hit of outOfScope) md.push(`| #${hit.id} ${hit.name} | ${hit.where} | ${hit.snippet.replace(/\|/g, '\\|')} |`)
    md.push('')
  }

  const reviewPath = path.join(DATA_DIR, 'migrate-flavor-review.md')
  fs.writeFileSync(reviewPath, md.join('\n'), 'utf8')
  const reportPath = path.join(DATA_DIR, 'migrate-flavor-report.json')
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
        outOfScope,
        rows: changes.map((c) => ({
          table: c.table,
          id: c.id,
          name: c.name,
          areas: c.areas.map((a) => ({ label: a.label, blocks: a.blocks.length, lines: a.blocks.reduce((n, b) => n + b.lines.length, 0) })),
        })),
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(`扫描区域 ${areasScanned} 段；变更馆员 ${changes.length} 名；风味块 ${blockTotal} 个（${lineTotal} 行）`)
  console.log(`句内/范围外单引号 ${outOfScope.length} 处（未迁移，见清单）`)
  console.log(`清单 → ${reviewPath}`)
  console.log(`报告 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:flavor -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  // better-sqlite3 的 backup 是异步的：必须 await，否则 closeDb() 会先关连接，
  // 备份 promise 以「The database connection is not open」收场、备份文件根本不落地。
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