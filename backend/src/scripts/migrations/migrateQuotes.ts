/**
 * 一次性迁移：把用反了方向的中文双引号 `”词条“` 扶正为 `“词条”`。
 *
 * 背景：渲染器（terms/renderer.ts 的切分器）为了兜底，`“X”` 与 `”X“` 都认；
 * 但反向写法本质是排错用的容错分支，不应在数据里成规模存在——它会让导出、
 * 搜索、复制粘贴、第三方编辑器（Word / 版本 diff）里出现肉眼可见的错字。
 *
 * 默认 dry-run（只统计、出清单、不写库）：
 *   npm run migrate:quotes
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:quotes -- --apply
 * 只跑其中一部分：
 *   npm run migrate:quotes -- --scope librarians
 *   npm run migrate:quotes -- --scope terms --apply
 *
 * 迁移规则（纯字形操作，不增删字符、不猜语义）：
 *   1. 半角 `"` 出现在「已开引号」状态时，补正为 `”`（`“流血状态增强"` → `“流血状态增强”`）；
 *   2. 全角引号按**出现顺序**交替重排：第 1 个必开、第 2 个必闭…… 忽略原方向；
 *   3. 修复后仍有未闭合引号的字段**不写库**，单独列进清单待人工处置。
 *
 * 安全闸门（任一不满足即跳过该字段，绝不半改）：
 *   - 去引号后的字符序列必须完全一致（证明只动了方向）；
 *   - 引号配对出的内容序列必须完全一致（证明词条包裹范围没变）；
 *   - sheet 必须是规范化 JSON（JSON.stringify(parse) === 原串），否则放弃该行。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'

const APPLY = process.argv.includes('--apply')
const L = '\u201C' // “
const R = '\u201D' // ”
const HALF = '"'

/** --scope librarians,terms （默认两者） */
function readScope(): Set<string> {
  const i = process.argv.indexOf('--scope')
  const raw = i >= 0 ? (process.argv[i + 1] ?? '') : 'librarians,terms'
  const set = new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  if (set.size === 0) return new Set(['librarians', 'terms'])
  return set
}

interface Fixed {
  text: string
  /** 修复后仍未闭合 */
  unclosed: boolean
  /** 扶正的反向对数 */
  reversed: number
  /** 补正的半角引号数 */
  halfFixed: number
}

/** 核心：重排引号方向。见文件头「迁移规则」。 */
function fixQuotes(src: string): Fixed {
  const out: string[] = []
  let inQuote = false
  let reversed = 0
  let halfFixed = 0
  for (const ch of src) {
    if (ch === HALF) {
      if (inQuote) {
        out.push(R)
        inQuote = false
        halfFixed += 1
      } else {
        out.push(ch)
      }
      continue
    }
    if (ch !== L && ch !== R) {
      out.push(ch)
      continue
    }
    if (!inQuote) {
      if (ch === R) reversed += 1
      out.push(L)
      inQuote = true
    } else {
      if (ch === L) reversed += 1
      out.push(R)
      inQuote = false
    }
  }
  return { text: out.join(''), unclosed: inQuote, reversed, halfFixed }
}

/** 去引号后的骨架，用于「只动了方向」的断言。 */
function skeleton(s: string): string {
  return s.replace(/[\u201C\u201D"]/g, '')
}

/** 按交替配对取出引号包裹的内容序列，用于「包裹范围没变」的断言。
 *  半角 `"` 也参与配对——它会被补正成全角，若不参与，前后序列不可比。 */
function quotedContents(s: string): string[] {
  const res: string[] = []
  let open = -1
  let inQuote = false
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i]
    if (ch !== L && ch !== R && ch !== HALF) continue
    if (!inQuote) {
      open = i
      inQuote = true
    } else {
      res.push(s.slice(open + 1, i))
      inQuote = false
    }
  }
  return res
}

interface AreaHit {
  path: string
  before: string
  after: string
  reversed: number
  halfFixed: number
}

interface RowChange {
  table: 'librarians' | 'term_entries'
  id: number
  name: string
  areas: AreaHit[]
  /** 整行更新语句的参数（librarians = sheet，term_entries = description） */
  set: { column: string; value: string }
}

interface Skipped {
  table: string
  id: number
  name: string
  path: string
  reason: string
  snippet: string
}

const skipped: Skipped[] = []

/** 递归遍历 sheet 的每个字符串叶子，回调返回值即为替换后的文本。 */
function walkStrings(node: unknown, at: string, fn: (text: string, at: string) => string | undefined): void {
  if (typeof node === 'string') return
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      const v = node[i]
      if (typeof v === 'string') {
        const next = fn(v, `${at}[${i}]`)
        if (next !== undefined) node[i] = next
      } else {
        walkStrings(v, `${at}[${i}]`, fn)
      }
    }
    return
  }
  if (node && typeof node === 'object') {
    const obj = node as Record<string, unknown>
    for (const key of Object.keys(obj)) {
      const v = obj[key]
      const at2 = at ? `${at}.${key}` : key
      if (typeof v === 'string') {
        const next = fn(v, at2)
        if (next !== undefined) obj[key] = next
      } else {
        walkStrings(v, at2, fn)
      }
    }
  }
}

/** 单段文本：修复 + 三重断言，失败返回 null 并记账。 */
function fixField(text: string, ctx: { table: string; id: number; name: string; path: string }): AreaHit | null {
  if (text.indexOf(L) < 0 && text.indexOf(R) < 0) return null
  const res = fixQuotes(text)
  if (res.text === text) return null
  if (res.unclosed) {
    skipped.push({ ...ctx, reason: '修复后仍有未闭合引号', snippet: res.text.slice(0, 120) })
    return null
  }
  if (skeleton(res.text) !== skeleton(text)) {
    skipped.push({ ...ctx, reason: '非引号字符发生漂移（拒绝半改）', snippet: text.slice(0, 120) })
    return null
  }
  const a = quotedContents(text)
  const b = quotedContents(res.text)
  if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
    skipped.push({ ...ctx, reason: '引号包裹范围变化（拒绝改动词条边界）', snippet: text.slice(0, 120) })
    return null
  }
  return { path: ctx.path, before: text, after: res.text, reversed: res.reversed, halfFixed: res.halfFixed }
}

function main(): void {
  const scope = readScope()
  const db = getDb()
  const changes: RowChange[] = []
  let fieldsScanned = 0

  // ---- 司书 sheet ----
  if (scope.has('librarians')) {
    const rows = db.prepare('SELECT id, name, sheet FROM librarians').all() as Array<{
      id: number
      name: string
      sheet: string | null
    }>
    for (const row of rows) {
      if (!row.sheet) continue
      let sheet: unknown
      try {
        sheet = JSON.parse(row.sheet)
      } catch {
        skipped.push({ table: 'librarians', id: row.id, name: row.name, path: '(sheet)', reason: 'JSON 解析失败', snippet: '' })
        continue
      }
      // 格式闸门：只接受规范化 JSON，否则 stringify 会带来无关 diff
      if (JSON.stringify(sheet) !== row.sheet) {
        skipped.push({
          table: 'librarians',
          id: row.id,
          name: row.name,
          path: '(sheet)',
          reason: '非规范化 JSON（跳过以免整行格式漂移）',
          snippet: '',
        })
        continue
      }
      const areas: AreaHit[] = []
      walkStrings(sheet, '', (text, at) => {
        fieldsScanned += 1
        const hit = fixField(text, { table: 'librarians', id: row.id, name: row.name, path: at })
        if (hit) {
          areas.push(hit)
          return hit.after
        }
        return undefined
      })
      if (areas.length) {
        changes.push({ table: 'librarians', id: row.id, name: row.name, areas, set: { column: 'sheet', value: JSON.stringify(sheet) } })
      }
    }
  }

  // ---- 词条库 description ----
  if (scope.has('terms')) {
    const rows = db.prepare('SELECT id, name, description FROM term_entries').all() as Array<{
      id: number
      name: string
      description: string | null
    }>
    for (const row of rows) {
      const text = row.description ?? ''
      if (!text) continue
      fieldsScanned += 1
      const hit = fixField(text, { table: 'term_entries', id: row.id, name: row.name, path: 'description' })
      if (hit) {
        changes.push({ table: 'term_entries', id: row.id, name: row.name, areas: [hit], set: { column: 'description', value: hit.after } })
      }
    }
  }

  const totalReversed = changes.reduce((n, c) => n + c.areas.reduce((m, a) => m + a.reversed, 0), 0)
  const totalHalf = changes.reduce((n, c) => n + c.areas.reduce((m, a) => m + a.halfFixed, 0), 0)

  // ---- 人读清单 ----
  const md: string[] = [
    '# 双引号方向迁移清单（”词条“ → “词条”）',
    '',
    `生成时间：${new Date().toISOString()}`,
    `模式：${APPLY ? '已写库' : 'dry-run（未写库）'}`,
    `范围：${[...scope].join('、')}`,
    '',
    `- 扫描字段：**${fieldsScanned}** 段`,
    `- 变更记录：**${changes.length}** 条`,
    `- 扶正反向引号：**${totalReversed}** 对`,
    `- 补正半角引号：**${totalHalf}** 处`,
    `- 跳过（拒绝半改）：**${skipped.length}** 处`,
    '',
    '---',
    '',
  ]
  for (const row of changes) {
    md.push(`## #${row.id} ${row.name}（${row.table}）`, '')
    for (const area of row.areas) {
      md.push(`### \`${area.path}\`（反向 ${area.reversed} 对${area.halfFixed ? `，半角 ${area.halfFixed} 处` : ''}）`, '')
      md.push('**修复前**', '', '```text', area.before, '```', '')
      md.push('**修复后**', '', '```text', area.after, '```', '')
    }
    md.push('---', '')
  }
  if (skipped.length) {
    md.push('## 跳过项（未写库，需人工处置）', '', '| 记录 | 位置 | 原因 | 片段 |', '|---|---|---|---|')
    for (const s of skipped) {
      md.push(`| #${s.id} ${s.name}（${s.table}） | \`${s.path}\` | ${s.reason} | ${s.snippet.replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`)
    }
    md.push('')
  }

  const reviewPath = path.join(DATA_DIR, 'migrate-quotes-review.md')
  fs.writeFileSync(reviewPath, md.join('\n'), 'utf8')
  const reportPath = path.join(DATA_DIR, 'migrate-quotes-report.json')
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        at: new Date().toISOString(),
        apply: APPLY,
        scope: [...scope],
        fieldsScanned,
        rowsChanged: changes.length,
        reversed: totalReversed,
        halfFixed: totalHalf,
        skipped,
        rows: changes.map((c) => ({
          table: c.table,
          id: c.id,
          name: c.name,
          areas: c.areas.map((a) => ({ path: a.path, reversed: a.reversed, halfFixed: a.halfFixed })),
        })),
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(`扫描字段 ${fieldsScanned} 段；变更 ${changes.length} 条；扶正 ${totalReversed} 对；半角补正 ${totalHalf} 处；跳过 ${skipped.length}`)
  console.log(`清单 → ${reviewPath}`)
  console.log(`报告 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:quotes -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  // better-sqlite3 的 backup 是异步的：必须 await，否则 closeDb() 先关连接，备份不落地
  const backupDone = db.backup(backup) as unknown as Promise<unknown>
  void backupDone.then(() => {
    const tx = db.transaction(() => {
      for (const c of changes) {
        db.prepare(`UPDATE ${c.table} SET ${c.set.column} = ? WHERE id = ?`).run(c.set.value, c.id)
      }
    })
    tx()
    console.log(`已备份 → ${backup}`)
    console.log(`已写入 ${changes.length} 条记录`)
    exportSnapshot()
    closeDb()
  })
}

main()
