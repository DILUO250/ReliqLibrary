/**
 * 素材审计入口（只读）——`npm run audit:art [-- 参数]`
 *
 * ```bash
 * npm run audit:art                 # 迎书楼 + 藏书阁全扫
 * npm run audit:art:turris          # 只看迎书楼（立绘/楼层/系统图）
 * npm run audit:art:armarium        # 只看藏书阁（报告插图/研究项目）
 * npm run audit:art -- --json       # 额外产出一份机器可读清单
 * npm run audit:art -- --out=/tmp   # 改报告目录（默认 backend/data/art-audit/）
 * ```
 *
 * 本脚本**只读**：不移动、不删除任何文件，孤儿由维护者照清单人工处置（CONVENTIONS §3.2）。
 * 引用判定与模块规则见 `artAudit/core.ts`、`artAudit/turris.ts`、`artAudit/armarium.ts`。
 */

import { closeDb } from '../db/index.js'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { ART_DIR, DATA_DIR } from '../config/index.js'
import {
  classify,
  collectDbArtRefs,
  collectDiskImages,
  countByStatus,
  findUnregisteredImageColumns,
  fmtSize,
  fmtTime,
  refsLabel,
  type ArtModule,
  type Verdict,
} from './artAudit/core.js'
import { turrisModule } from './artAudit/turris.js'
import { armariumModule } from './artAudit/armarium.js'

const ALL_MODULES: ArtModule[] = [turrisModule, armariumModule]

interface Options {
  modules: ArtModule[]
  json: boolean
  outDir: string
  /** 把孤儿移入模块回收站（默认只预演，配合 --apply 才真的移动） */
  trash: boolean
  apply: boolean
}

function parseArgs(argv: string[]): Options {
  let modules = ALL_MODULES
  let json = false
  let outDir = join(DATA_DIR, 'art-audit')
  let trash = false
  let apply = false

  for (const arg of argv) {
    if (arg.startsWith('--module=')) {
      const id = arg.slice('--module='.length)
      if (id === 'all') {
        modules = ALL_MODULES
        continue
      }
      const picked = ALL_MODULES.filter((m) => m.id === id)
      if (picked.length === 0) {
        throw new Error(`未知模块 "${id}"，可选：${ALL_MODULES.map((m) => m.id).join(' / ')} / all`)
      }
      modules = picked
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('--out=')) {
      outDir = arg.slice('--out='.length)
    } else if (arg === '--trash') {
      trash = true
    } else if (arg === '--apply') {
      apply = true
    }
  }
  if (apply && !trash) throw new Error('--apply 必须与 --trash 一起使用（预演 → 确认 → 执行）')
  return { modules, json, outDir, trash, apply }
}

function moduleSection(mod: ArtModule, verdicts: Verdict[]): string[] {
  const lines: string[] = []
  const counts = countByStatus(verdicts)
  lines.push(`## ${mod.zh} · \`${mod.prefix}\``)
  lines.push('')
  lines.push(
    `文件 ${verdicts.length} = DB 引用 ${counts.db} + 结构引用 ${counts.structural} + 代码常量 ${counts.code} + **孤儿 ${counts.orphan}**`,
  )
  lines.push('')

  for (const block of mod.extraSection?.(verdicts) ?? []) lines.push(block)

  const used = verdicts.filter((v) => v.status !== 'orphan')
  if (used.length) {
    lines.push(`### 在用文件明细（${used.length}）`)
    lines.push('')
    lines.push('| 文件 | 依据 |')
    lines.push('|---|---|')
    for (const v of used.slice().sort((a, b) => a.file.rel.localeCompare(b.file.rel))) {
      const basis =
        v.status === 'db'
          ? refsLabel(v.refs)
          : v.status === 'structural'
            ? `结构引用：${v.reason ?? ''}`
            : `代码常量：${v.reason ?? ''}`
      lines.push(`| \`${v.file.rel}\` | ${basis} |`)
    }
    lines.push('')
  }

  const orphans = verdicts.filter((v) => v.status === 'orphan')
  lines.push(`### 孤儿（${orphans.length}）`)
  lines.push('')
  if (orphans.length === 0) {
    lines.push('无。')
    lines.push('')
  } else {
    lines.push('> 只读清单：本脚本未移动或删除任何文件。按「建议」逐个人工处置（保留 / 移入 `_trash`）。')
    lines.push('')
    lines.push('| 文件 | 大小 | 上传日 | 建议 | 理由 |')
    lines.push('|---|---|---|---|---|')
    for (const v of orphans.slice().sort((a, b) => a.file.rel.localeCompare(b.file.rel))) {
      lines.push(
        `| \`${v.file.rel}\` | ${fmtSize(v.file.size)} | ${fmtTime(v.file.mtimeMs)} | ${
          v.suggestion?.action ?? '人工核对'
        } | ${v.suggestion?.reason ?? ''} |`,
      )
    }
    lines.push('')
  }
  return lines
}

function buildReport(opts: Options, results: Array<{ mod: ArtModule; verdicts: Verdict[] }>, warnings: string[]): string[] {
  const ts = new Date().toLocaleString('zh-CN')
  const lines: string[] = []
  lines.push(`# 素材审计报告 · ${ts}`)
  lines.push('')
  lines.push(`目录：\`${ART_DIR}\`（` + '`_trash` 整棵跳过）')
  lines.push('')
  lines.push('> 判定顺序：DB 引用 → 项目结构约定 → 代码常量 → 孤儿。宁判「在用」不判「孤儿」。')
  lines.push('> DB 引用走全表文本列扫描（含 JSON 内 `figures[].url`），不再依赖白名单，新表/新列自动覆盖。')
  lines.push('')

  lines.push('## 总览')
  lines.push('')
  lines.push('| 模块 | 文件 | DB 引用 | 结构引用 | 代码常量 | 孤儿 |')
  lines.push('|---|---|---|---|---|---|')
  let total = 0
  let totalBytes = 0
  let totalOrphan = 0
  for (const { mod, verdicts } of results) {
    const c = countByStatus(verdicts)
    total += verdicts.length
    totalBytes += verdicts.reduce((n, v) => n + v.file.size, 0)
    totalOrphan += c.orphan
    lines.push(
      `| ${mod.zh} | ${verdicts.length} | ${c.db} | ${c.structural} | ${c.code} | **${c.orphan}** |`,
    )
  }
  lines.push(`| **合计** | **${total}** | — | — | — | **${totalOrphan}** |`)
  lines.push('')
  lines.push(`总体积：${(totalBytes / 1024 / 1024).toFixed(2)}MB`)
  lines.push('')

  if (warnings.length) {
    lines.push('## ⚠ 图片列漏登记告警')
    lines.push('')
    lines.push('> 库里存了 `/art/` 地址、但没有登记进 `IMAGE_COLUMNS`（routes/index.ts）的列。')
    lines.push('> 这些列在替换/删行时不会回收旧文件 —— 迟早攒孤儿，请补登记或确认属于报告 JSON 内嵌。')
    lines.push('')
    for (const w of warnings) lines.push(`- \`${w}\``)
    lines.push('')
  }

  for (const { mod, verdicts } of results) lines.push(...moduleSection(mod, verdicts))
  return lines
}

interface TrashRecord {
  module: string
  from: string
  to: string
  size: number
}

/** 目标同名时加 -2/-3 后缀，绝不覆盖回收站里的旧文件。 */
function uniquePath(dir: string, name: string): string {
  const first = join(dir, name)
  if (!existsSync(first)) return first
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length)
  for (let i = 2; ; i += 1) {
    const candidate = join(dir, `${stem}-${i}${ext}`)
    if (!existsSync(candidate)) return candidate
  }
}

/**
 * 把孤儿移入**所属模块**的 `_trash/`（`art/turris/_trash`、`art/armarium/_trash`）。
 *
 * - 只移动，不删除：符合 CONVENTIONS §3.1「替换即回收，_trash 由人工定期清理」；
 * - 默认预演（`--trash`），只有 `--apply` 才动手；
 * - 每次执行写回滚清单 `art-audit/trash-<ts>.json`（from → to），反悔可照着搬回去。
 */
function trashOrphans(
  results: Array<{ mod: ArtModule; verdicts: Verdict[] }>,
  opts: Options,
  stamp: string,
): { records: TrashRecord[]; bytes: number; manifest: string } {
  const records: TrashRecord[] = []
  let bytes = 0

  for (const { mod, verdicts } of results) {
    const orphans = verdicts.filter((v) => v.status === 'orphan')
    if (orphans.length === 0) continue
    const trashDir = join(ART_DIR, mod.id, '_trash')
    if (opts.apply) mkdirSync(trashDir, { recursive: true })

    for (const v of orphans) {
      const name = basename(v.file.rel)
      if (!opts.apply) {
        records.push({ module: mod.id, from: v.file.rel, to: `${mod.id}/_trash/${name}`, size: v.file.size })
        bytes += v.file.size
        continue
      }
      const src = join(ART_DIR, v.file.rel)
      if (!existsSync(src)) continue
      const dest = uniquePath(trashDir, name)
      renameSync(src, dest)
      records.push({
        module: mod.id,
        from: v.file.rel,
        to: `${mod.id}/_trash/${basename(dest)}`,
        size: v.file.size,
      })
      bytes += v.file.size
    }
  }

  const manifest = join(opts.outDir, `trash-${stamp}.json`)
  if (opts.apply && records.length) {
    writeFileSync(manifest, JSON.stringify({ generatedAt: new Date().toISOString(), records }, null, 2), 'utf8')
  }
  return { records, bytes, manifest }
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2))
  const refs = collectDbArtRefs()
  const warnings = findUnregisteredImageColumns(refs)

  const results: Array<{ mod: ArtModule; verdicts: Verdict[] }> = []
  for (const mod of opts.modules) {
    const files = collectDiskImages(ART_DIR, mod.prefix)
    results.push({ mod, verdicts: classify(files, refs, mod) })
  }

  mkdirSync(opts.outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const base = join(opts.outDir, `art-audit-${stamp}`)

  const lines = buildReport(opts, results, warnings)
  writeFileSync(`${base}.md`, lines.join('\n'), 'utf8')

  if (opts.json) {
    const payload = {
      generatedAt: new Date().toISOString(),
      artDir: ART_DIR,
      warnings,
      modules: results.map(({ mod, verdicts }) => {
        const c = countByStatus(verdicts)
        return {
          id: mod.id,
          zh: mod.zh,
          prefix: mod.prefix,
          counts: { files: verdicts.length, ...c },
          items: verdicts.map((v) => ({
            rel: v.file.rel,
            size: v.file.size,
            mtime: new Date(v.file.mtimeMs).toISOString(),
            status: v.status,
            refs: v.refs.map((r) => `${r.table}#${r.id}.${r.column}`),
            reason: v.reason,
            suggestion: v.suggestion,
          })),
        }
      }),
    }
    writeFileSync(`${base}.json`, JSON.stringify(payload, null, 2), 'utf8')
  }

  const trashResult = opts.trash ? trashOrphans(results, opts, stamp) : null

  closeDb()

  for (const { mod, verdicts } of results) {
    const c = countByStatus(verdicts)
    console.log(
      `${mod.zh}：文件 ${verdicts.length} · DB ${c.db} · 结构 ${c.structural} · 代码常量 ${c.code} · 孤儿 ${c.orphan}`,
    )
  }
  if (warnings.length) console.log(`⚠ 未登记图片列 ${warnings.length} 个：${warnings.join(', ')}`)
  console.log(`报告已写入：${base}.md${opts.json ? ` / ${base}.json` : ''}`)

  if (trashResult) {
    if (trashResult.records.length === 0) {
      console.log('回收：没有可移动的孤儿。')
    } else if (!opts.apply) {
      console.log('')
      console.log(`【预演】将移动 ${trashResult.records.length} 个孤儿（${fmtSize(trashResult.bytes)}）到各模块 _trash/：`)
      for (const r of trashResult.records.slice(0, 20)) {
        console.log(`  ${r.from} → ${r.to}`)
      }
      if (trashResult.records.length > 20) console.log(`  …另有 ${trashResult.records.length - 20} 个`)
      console.log('确认无误后加 --apply 真正执行（移动到 _trash，不删除）。')
    } else {
      console.log('')
      console.log(`回收完成：${trashResult.records.length} 个（${fmtSize(trashResult.bytes)}）已移入各模块 _trash/。`)
      console.log(`回滚清单：${trashResult.manifest}`)
      console.log('复核后可整批清空回收站（磁盘占用才会真正释放）。')
    }
  }
}

main()
