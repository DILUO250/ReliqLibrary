/**
 * 一次性迁移（多形态 QOL #7）：把「特殊机制」与「元素属性」从 sheet 级下沉到每个形态。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:forms
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:forms -- --apply
 *
 * 规则（策略 a：零丢失）：
 *   1. 每个 `forms[i]` 若没有 `mechanisms`，就从 `sheet.mechanisms` 深拷贝一份**独立副本**；
 *   2. 每个 `forms[i]` 若没有 `attributes`，就从 `systemData.attributes` 复制一份；
 *   3. `sheet.mechanisms` / `systemData.attributes` **原样保留**（旧主题回退用），不删不改。
 *
 * 迁移后各形态内容与迁移前完全一致（视觉等价），之后由维护者按形态删减/复制。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'

const APPLY = process.argv.includes('--apply')

type Sheet = Record<string, unknown>
interface FormLike {
  name?: string
  mechanisms?: unknown[]
  attributes?: unknown[]
  [k: string]: unknown
}

interface RowPlan {
  id: number
  name: string
  sheet: string
  formCount: number
  legacyMech: number
  legacyAttrs: string[]
  filledMech: number
  filledAttrs: number
  forms: Array<{ idx: number; name: string; mech: number; attrs: string; hadMech: boolean; hadAttrs: boolean }>
}

function asSheet(raw: string | null): Sheet | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as Sheet
  } catch {
    return null
  }
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

function attrText(a: unknown): string {
  const list = Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x) : []
  return list.length ? list.join(' / ') : '（空）'
}

async function main(): Promise<void> {
  const db = getDb()
  const rows = db.prepare('SELECT id, name, sheet FROM librarians ORDER BY id').all() as Array<{
    id: number
    name: string
    sheet: string | null
  }>

  const plans: RowPlan[] = []
  let skipped = 0
  let mechCopies = 0
  let attrCopies = 0

  for (const row of rows) {
    const sheet = asSheet(row.sheet)
    if (!sheet) {
      skipped += 1
      continue
    }
    const forms = Array.isArray(sheet.forms) ? (sheet.forms as FormLike[]) : []
    if (!forms.length) {
      skipped += 1
      continue
    }
    const legacyMech = Array.isArray(sheet.mechanisms) ? (sheet.mechanisms as unknown[]) : []
    const sysData = (sheet.systemData ?? {}) as Record<string, unknown>
    const legacyAttrs = Array.isArray(sysData.attributes) ? (sysData.attributes as unknown[]) : []

    let filledMech = 0
    let filledAttrs = 0
    const formReport: RowPlan['forms'] = []

    for (let i = 0; i < forms.length; i++) {
      const f = forms[i]!
      const hadMech = Array.isArray(f.mechanisms)
      const hadAttrs = Array.isArray(f.attributes)
      if (!hadMech) {
        f.mechanisms = clone(legacyMech)
        filledMech += 1
        mechCopies += 1
      }
      if (!hadAttrs) {
        f.attributes = clone(legacyAttrs)
        filledAttrs += 1
        attrCopies += 1
      }
      formReport.push({
        idx: i + 1,
        name: typeof f.name === 'string' && f.name ? f.name : `形态 ${i + 1}`,
        mech: Array.isArray(f.mechanisms) ? f.mechanisms.length : 0,
        attrs: attrText(f.attributes),
        hadMech,
        hadAttrs,
      })
    }

    if (!filledMech && !filledAttrs) continue

    plans.push({
      id: row.id,
      name: row.name,
      sheet: JSON.stringify(sheet),
      formCount: forms.length,
      legacyMech: legacyMech.length,
      legacyAttrs: legacyAttrs as string[],
      filledMech,
      filledAttrs,
      forms: formReport,
    })
  }

  const multi = plans.filter((p) => p.formCount >= 2)
  const md: string[] = [
    '# 多形态迁移清单（机制 / 元素属性下沉到形态）',
    '',
    `生成时间：${new Date().toISOString()}`,
    `模式：${APPLY ? '已写库' : 'dry-run（未写库）'}`,
    '',
    `- 扫描馆员：**${rows.length}** 名（跳过 ${skipped}）`,
    `- 待迁移：**${plans.length}** 名（其中多形态 ${multi.length} 名）`,
    `- 机制副本写入：**${mechCopies}** 个形态`,
    `- 属性副本写入：**${attrCopies}** 个形态`,
    '',
    '> 策略 a：每个形态各拿一份**独立深拷贝**，迁移后视觉与迁移前完全一致；之后在编辑器里按形态删减。',
    '',
    '## 多形态馆员（重点核对）',
    '',
  ]
  for (const p of multi) {
    md.push(`### #${p.id} ${p.name}（${p.formCount} 形态）`, '')
    md.push(`- sheet.mechanisms 原 ${p.legacyMech} 条；systemData.attributes = ${attrText(p.legacyAttrs)}`, '')
    md.push('', '| 形态 | 名称 | 机制数 | 属性 | 本次写入 |', '|---|---|---|---|---|')
    for (const f of p.forms) {
      const wrote = [f.hadMech ? '' : '机制', f.hadAttrs ? '' : '属性'].filter(Boolean).join(' + ') || '（已有，跳过）'
      md.push(`| ${f.idx} | ${f.name} | ${f.mech} | ${f.attrs} | ${wrote} |`)
    }
    md.push('')
  }
  md.push('## 单形态馆员（统一下沉，体积不变）', '')
  md.push('| # | 名称 | 机制数 | 属性 |', '|---|---|---|---|')
  for (const p of plans.filter((x) => x.formCount < 2)) {
    md.push(`| ${p.id} | ${p.name} | ${p.legacyMech} | ${attrText(p.legacyAttrs)} |`)
  }
  md.push('')

  const reviewPath = path.join(DATA_DIR, 'migrate-forms-review.md')
  fs.writeFileSync(reviewPath, md.join('\n'), 'utf8')
  const reportPath = path.join(DATA_DIR, 'migrate-forms-report.json')
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        at: new Date().toISOString(),
        apply: APPLY,
        scanned: rows.length,
        skipped,
        rowsChanged: plans.length,
        multiForm: multi.length,
        mechCopies,
        attrCopies,
        rows: plans.map((p) => ({
          id: p.id,
          name: p.name,
          forms: p.formCount,
          legacyMech: p.legacyMech,
          legacyAttrs: p.legacyAttrs,
          filledMech: p.filledMech,
          filledAttrs: p.filledAttrs,
        })),
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(
    `扫描 ${rows.length} 名（跳过 ${skipped}）；待迁移 ${plans.length} 名（多形态 ${multi.length}）；机制副本 ${mechCopies}，属性副本 ${attrCopies}`,
  )
  console.log(`清单 → ${reviewPath}`)
  console.log(`报告 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:forms -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  await db.backup(backup)
  console.log(`已备份 → ${backup}`)
  const stmt = db.prepare('UPDATE librarians SET sheet = ? WHERE id = ?')
  const tx = db.transaction(() => {
    for (const p of plans) stmt.run(p.sheet, p.id)
  })
  tx()
  console.log(`已写入 ${plans.length} 行 sheet`)
  exportSnapshot()
  console.log('已导出快照')
  closeDb()
}

await main()
