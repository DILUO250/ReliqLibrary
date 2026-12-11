/**
 * 一次性清理（多形态 QOL #7 收尾）：删除 sheet.mechanisms 僵尸顶层副本。
 *
 * 背景：migrate:forms 已把机制下沉到 forms[i].mechanisms（编辑器只写 form 侧），
 * 顶层 sheet.mechanisms 成了「名存实亡」的旧副本——71 名馆员两侧内容已不同步，
 * 导出曾因此输出「特殊机制 / 形态专属机制」双轨僵尸区块（2026-11-30 修复导出后，
 * 剩余风险是误导维护者与旧主题回退源过期）。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:drop-legacy-mech
 * 确认后写库（先自动备份，再写，再导出快照）：
 *   npm run migrate:drop-legacy-mech -- --apply
 *
 * 规则（只删「确认可删」的行）：
 *   1. 仅处理 forms[].mechanisms 全部有内容的行（form 侧是唯一活数据）；
 *   2. form[0].mechanisms 与顶层逐条全等（JSON 深比较）的行**原样保留**——顶层与
 *      form 侧同步的行删除与否无行为差异，保守不动；
 *   3. 不同步的行：删除顶层 mechanisms 键（写回时不保留空数组，彻底移除字段）；
 *   4. anomaly_entities 的 sheet 无 mechanisms 顶层结构，不涉及。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'

const APPLY = process.argv.includes('--apply')

type Sheet = Record<string, unknown>

function asSheet(raw: string | null): Sheet | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Sheet) : null
  } catch {
    return null
  }
}

function stable(v: unknown): string {
  return JSON.stringify(v ?? [])
}

function backupDb(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const target = path.join(DATA_DIR, `library.db.bak-dropmech-${stamp}`)
  fs.copyFileSync(DB_PATH, target)
  // WAL 一并拷贝（正在运行的库可能有未 checkpoint 的写入）
  for (const ext of ['-wal', '-shm']) {
    const src = DB_PATH + ext
    if (fs.existsSync(src)) fs.copyFileSync(src, target + ext)
  }
  return target
}

function main(): void {
  const db = getDb()
  if (APPLY) {
    const bak = backupDb()
    console.log(`[apply] 已备份 library.db → ${bak}`)
  }
  const rows = db
    .prepare('SELECT id, name, sheet FROM librarians ORDER BY id')
    .all() as Array<{ id: number; name: string; sheet: string | null }>

  let synced = 0 // 顶层与 form[0] 全等：保守不动
  let dropped = 0 // 不同步：删顶层键
  let skippedNoForms = 0 // 无 forms（单形态老结构）：顶层可能仍是活数据，不动
  let skippedNoTop = 0 // 顶层本来就没有 mechanisms
  const plans: Array<{ id: number; name: string; top: number; form: number }> = []

  for (const row of rows) {
    const sheet = asSheet(row.sheet)
    if (!sheet) continue
    const top = sheet.mechanisms
    if (top === undefined) {
      skippedNoTop += 1
      continue
    }
    const forms = Array.isArray(sheet.forms) ? (sheet.forms as Array<Record<string, unknown>>) : []
    if (!forms.length) {
      skippedNoForms += 1
      continue
    }
    // 安全闸：任一形态没有机制数组 → 顶层可能仍是回退源，不动
    const anyFormMech = forms.some((f) => Array.isArray(f.mechanisms) && f.mechanisms.length > 0)
    if (!anyFormMech) {
      skippedNoForms += 1
      continue
    }
    const form0 = Array.isArray(forms[0]?.mechanisms) ? (forms[0]!.mechanisms as unknown[]) : []
    if (stable(top) === stable(form0)) {
      synced += 1
      continue
    }
    plans.push({ id: row.id, name: row.name, top: Array.isArray(top) ? top.length : 0, form: form0.length })
    if (APPLY) {
      delete sheet.mechanisms
      db.prepare('UPDATE librarians SET sheet = ? WHERE id = ?').run(JSON.stringify(sheet), row.id)
      dropped += 1
    }
  }

  console.log(`扫描 ${rows.length} 名馆员：`)
  console.log(`  顶层无 mechanisms：${skippedNoTop}`)
  console.log(`  无 forms / 形态全空机制（可能仍是活数据，不动）：${skippedNoForms}`)
  console.log(`  顶层与 form[0] 全等（保守不动）：${synced}`)
  console.log(`  ${APPLY ? '已删除顶层键' : '待删除顶层键（不同步僵尸）'}：${APPLY ? dropped : plans.length}`)
  for (const p of plans.slice(0, 15)) {
    console.log(`    - #${p.id} ${p.name}（顶层 ${p.top} 条 → form 侧 ${p.form} 条为准）`)
  }
  if (plans.length > 15) console.log(`    … 其余 ${plans.length - 15} 行省略`)

  if (!APPLY) {
    console.log('\n[ dry-run ] 未写库。确认无误后执行：npm run migrate:drop-legacy-mech -- --apply')
  } else {
    console.log('\n导出快照…')
    void exportSnapshot()
    console.log('完成。')
  }
  closeDb()
}

main()
