/**
 * 一次性迁移：给「左大右小」的骰子打上特殊骰子类型「逆向」。
 *
 * 判定颗粒度 = **单颗骰子**（不是卡牌）：`rangeMin > rangeMax` 即逆向。
 * 「逆向」词条已存在于词典「特殊骰子」分区（term_entries #780），本脚本不建词条、不新增字段，
 * 只按编辑器口径（CardEditor.vue 的 syncDiceSpecials）写现有结构：
 *
 *   dice.specials = [逆向, ...原有].slice(0, DICE_SPECIAL_MAX)   ← 逆向强制占第 0 位
 *   dice.specialType = dice.specials[0].name                     ← 旧字段同步，导出/旧读取路径一致
 *   rangeMin / rangeMax 原样不动（逆向只是语义标记，不改数值）
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:reverse-dice
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:reverse-dice -- --apply
 *
 * 安全闸门：
 *   - 特殊类型已满 DICE_SPECIAL_MAX 的骰子**跳过**（不覆盖用户已填的类型），单独进清单；
 *   - 已带「逆向」的骰子跳过（幂等）；
 *   - sheet 必须是规范化 JSON，否则整行跳过；
 *   - 写库前断言：除 dice 外整份 sheet 骨架不变。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'
import { DICE_SPECIAL_MAX, diceSpecials } from '@rtl/shared'

const APPLY = process.argv.includes('--apply')
const REVERSE = '逆向'

interface DiceLike {
  baseType?: unknown
  specialType?: unknown
  specials?: Array<{ name?: unknown; param?: unknown }>
  rangeMin?: unknown
  rangeMax?: unknown
  effects?: unknown
}

interface Hit {
  form: number
  zone: string
  cardIndex: number
  cardName: string
  dieIndex: number
  base: string
  min: number
  max: number
  before: string[]
  after: string[]
}

interface RowChange {
  id: number
  name: string
  floorId: number | null
  hits: Hit[]
  sheet: string
}

interface Skipped {
  id: number
  name: string
  where: string
  reason: string
  detail: string
}

const skipped: Skipped[] = []
const already: string[] = []

function isReverse(d: DiceLike): boolean {
  const mn = Number(d.rangeMin)
  const mx = Number(d.rangeMax)
  if (d.rangeMin == null || d.rangeMax == null) return false
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) return false
  return mn > mx
}

/** 除 dice 之外的骨架（用于「只动了骰子」断言）。 */
function skeletonNoDice(sheet: unknown): string {
  return JSON.stringify(sheet, (key, value) => (key === 'dice' ? '#' : value))
}

function main(): void {
  const db = getDb()
  const rows = db.prepare('SELECT id, name, floorId, sheet FROM librarians').all() as Array<{
    id: number
    name: string
    floorId: number | null
    sheet: string | null
  }>

  const changes: RowChange[] = []
  let diceScanned = 0

  for (const row of rows) {
    if (!row.sheet) continue
    let sheet: unknown
    try {
      sheet = JSON.parse(row.sheet)
    } catch {
      skipped.push({ id: row.id, name: row.name, where: '(sheet)', reason: 'JSON 解析失败', detail: '' })
      continue
    }
    if (JSON.stringify(sheet) !== row.sheet) {
      skipped.push({ id: row.id, name: row.name, where: '(sheet)', reason: '非规范化 JSON（跳过以免整行格式漂移）', detail: '' })
      continue
    }

    const sh = sheet as { forms?: Array<{ cards?: Record<string, unknown[]> }>; cards?: Record<string, unknown[]> }
    const forms = Array.isArray(sh.forms) && sh.forms.length ? sh.forms : [{ cards: sh.cards ?? {} }]
    const hits: Hit[] = []

    forms.forEach((form, fi) => {
      for (const [zone, cards] of Object.entries(form.cards ?? {})) {
        if (!Array.isArray(cards)) continue
        cards.forEach((card, ci) => {
          const c = card as { name?: string; dice?: DiceLike[] }
          if (!Array.isArray(c.dice)) return
          c.dice.forEach((d, di) => {
            diceScanned += 1
            if (!isReverse(d)) return
            const name = `${c.name ?? '(未命名)'}`
            const where = `${zone}#${ci} 骰${di}`
            const existing = diceSpecials(d as never).map((sp) => sp.name)
            if (existing.includes(REVERSE)) {
              already.push(`#${row.id} ${row.name} ${name} ${where}`)
              return
            }
            if (existing.length >= DICE_SPECIAL_MAX) {
              skipped.push({
                id: row.id,
                name: row.name,
                where: `${name} ${where}`,
                reason: `特殊类型已满 ${DICE_SPECIAL_MAX} 个，加逆向会超限`,
                detail: existing.join(' + '),
              })
              return
            }
            const after = [REVERSE, ...existing].slice(0, DICE_SPECIAL_MAX)
            // 写回：与 CardEditor.syncDiceSpecials 同一口径
            d.specials = after.map((n) => ({ name: n, param: '' }))
            d.specialType = after[0] ?? ''
            hits.push({
              form: fi,
              zone,
              cardIndex: ci,
              cardName: name,
              dieIndex: di,
              base: String(d.baseType ?? ''),
              min: Number(d.rangeMin),
              max: Number(d.rangeMax),
              before: existing,
              after,
            })
          })
        })
      }
    })

    if (!hits.length) continue
    const next = JSON.stringify(sheet)
    if (skeletonNoDice(JSON.parse(next)) !== skeletonNoDice(JSON.parse(row.sheet))) {
      skipped.push({ id: row.id, name: row.name, where: '(sheet)', reason: '除 dice 外骨架变化（拒绝写库）', detail: '' })
      continue
    }
    changes.push({ id: row.id, name: row.name, floorId: row.floorId, hits, sheet: next })
  }

  const diceChanged = changes.reduce((n, c) => n + c.hits.length, 0)
  const floors: Record<string, number> = {}
  for (const c of changes) {
    const k = String(c.floorId ?? 'null')
    floors[k] = (floors[k] ?? 0) + c.hits.length
  }

  const md: string[] = [
    '# 逆向骰子标记清单',
    '',
    `生成时间：${new Date().toISOString()}`,
    `模式：${APPLY ? '已写库' : 'dry-run（未写库）'}`,
    '',
    `- 扫描骰子：**${diceScanned}** 颗`,
    `- 判定为逆向（rangeMin > rangeMax）：**${diceChanged + skipped.length + already.length}** 颗`,
    `- 本次加入「逆向」：**${diceChanged}** 颗（${changes.length} 位司书）`,
    `- 已带逆向（跳过）：**${already.length}** 颗`,
    `- 满槽跳过：**${skipped.length}** 颗`,
    '',
    '写入口径：`specials = [逆向, ...原有]`，`specialType = 逆向`，数值区间不变。',
    '',
    '---',
    '',
  ]
  for (const row of changes) {
    md.push(`## #${row.id} ${row.name}（floor ${row.floorId ?? '-'}）`, '')
    md.push('| 卡牌 | 骰子 | 基础类型 | 区间 | 特殊类型 前 → 后 |', '|---|---|---|---|---|')
    for (const h of row.hits) {
      const b = h.before.length ? h.before.join(' + ') : '（无）'
      const a = h.after.join(' + ')
      md.push(`| ${h.cardName} | ${h.zone}#${h.cardIndex} 骰${h.dieIndex} | ${h.base} | ${h.min}~${h.max} | ${b} → ${a} |`)
    }
    md.push('')
  }
  if (skipped.length) {
    md.push('## 满槽跳过（需人工定夺）', '', '| 司书 | 位置 | 现有特殊类型 |', '|---|---|---|')
    for (const s of skipped) md.push(`| #${s.id} ${s.name} | ${s.where} | ${s.detail || s.reason} |`)
    md.push('')
  }

  const reviewPath = path.join(DATA_DIR, 'migrate-reverse-dice-review.md')
  fs.writeFileSync(reviewPath, md.join('\n'), 'utf8')
  const reportPath = path.join(DATA_DIR, 'migrate-reverse-dice-report.json')
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        at: new Date().toISOString(),
        apply: APPLY,
        diceScanned,
        diceChanged,
        rowsChanged: changes.length,
        alreadyReverse: already.length,
        skipped,
        floors,
        rows: changes.map((c) => ({ id: c.id, name: c.name, floorId: c.floorId, dice: c.hits.length })),
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(`扫描骰子 ${diceScanned} 颗；加入逆向 ${diceChanged} 颗（${changes.length} 位司书）；已带逆向 ${already.length}；满槽跳过 ${skipped.length}`)
  console.log(`清单 → ${reviewPath}`)
  console.log(`报告 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:reverse-dice -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  const backupDone = db.backup(backup) as unknown as Promise<unknown>
  void backupDone.then(() => {
    const tx = db.transaction(() => {
      const stmt = db.prepare('UPDATE librarians SET sheet = ? WHERE id = ?')
      for (const c of changes) stmt.run(c.sheet, c.id)
    })
    tx()
    console.log(`已备份 → ${backup}`)
    console.log(`已写入 ${changes.length} 位司书、${diceChanged} 颗骰子`)
    exportSnapshot()
    closeDb()
  })
}

main()
