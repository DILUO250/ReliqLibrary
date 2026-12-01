#!/usr/bin/env node
/**
 * 环境守卫（node:check）
 *
 * 背景：后端 better-sqlite3 / sharp 等是**原生模块**，编译产物绑定 Node 的
 * NODE_MODULE_VERSION。把 node_modules 整包从旧设备迁移过来后，只要新设备的
 * 默认 Node 主版本与旧设备不同，dlopen 就会失败——表现是后端进程能起来、/api/health
 * 也回 200，但任何读库接口都 500 `ERR_DLOPEN_FAILED`，前端首页显示「本机服务未连接」。
 *
 * 本项目要求 Node 22.x（AGENTS.md / wiki 里写死的前提，better-sqlite3 的
 * 原生二进制也是按 Node 22 的 ABI 编译的）。
 *
 * 用法：
 *   node scripts/node-guard.mjs           # 检查，不通过则 exit 1
 *   node scripts/node-guard.mjs --verbose # 额外打印候选 Node 与原生模块信息
 */
import { createRequire } from 'node:module'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const verbose = process.argv.includes('--verbose')
const WANT_MAJOR = 22

const nodeVersion = process.versions.node
const major = Number(nodeVersion.split('.')[0])

function checkSqlite() {
  try {
    const Database = require('better-sqlite3')
    const db = new Database(':memory:')
    db.prepare('select 1 as ok').get()
    db.close()
    return { ok: true }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

/** 列出本机 nvm 安装的 v22.x 目录（Windows: nvm-windows 的 root） */
function findNode22Install() {
  const roots = []
  if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, 'nvm'))
  if (process.env.NVM_HOME) roots.push(process.env.NVM_HOME)
  if (process.env.NVM_DIR) roots.push(process.env.NVM_DIR) // nvm-sh
  roots.push('/usr/local/share/nvm') // 常见 Linux nvm 路径

  const found = new Set()
  for (const root of roots) {
    if (!root || !existsSync(root)) continue
    let entries = []
    try {
      entries = readdirSync(root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const name = entry.name
      if (!/^v?22\./.test(name)) continue
      const dir = path.join(root, name)
      const bin = path.join(dir, process.platform === 'win32' ? 'node.exe' : 'bin/node')
      if (existsSync(bin)) found.add(bin)
    }
  }
  return [...found].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
}

const sqlite = checkSqlite()

if (verbose) {
  console.log(`[node:check] node        = ${nodeVersion} (${process.execPath})`)
  console.log(`[node:check] NODE_MODULE_VERSION = ${process.versions.modules}`)
  console.log(`[node:check] better-sqlite3 = ${sqlite.ok ? 'OK' : 'FAILED'}`)
  if (!sqlite.ok) console.log(`[node:check] 失败原因: ${sqlite.message.split('\n')[0]}`)
  const candidates = findNode22Install()
  console.log(`[node:check] 本机 v22 安装: ${candidates.length ? candidates.join(', ') : '未找到'}`)
}

if (sqlite.ok && major === WANT_MAJOR) process.exit(0)

// 原生模块能加载就放行（例如将来重装成适配新 Node 的 better-sqlite3）
if (sqlite.ok) {
  if (verbose) console.log(`[node:check] better-sqlite3 在当前 Node ${nodeVersion} 可用，放行。`)
  process.exit(0)
}

const lines = []
lines.push('')
lines.push('✗ 环境检查未通过：后端 SQLite 原生模块与当前 Node 版本不匹配')
lines.push('')
lines.push(`  当前 Node : ${nodeVersion}  (ABI/NODE_MODULE_VERSION ${process.versions.modules})`)
lines.push(`  原生模块  : better_sqlite3.node 编译时的 ABI 与当前 Node 不一致`)
lines.push(`  项目要求  : Node ${WANT_MAJOR}.x（迁移设备后 node_modules 里的二进制仍是旧设备的 ABI）`)
lines.push('')

const candidates = findNode22Install()
if (candidates.length) {
  lines.push('  本机已装 Node 22，切过去即可（任选一种）：')
  lines.push(`    · 直接运行：start.bat（会自动选用 Node 22）`)
  for (const bin of candidates) {
    const dir = path.dirname(bin)
    if (process.platform === 'win32') {
      lines.push(`    · 当前终端临时切换：set "PATH=${dir};%PATH%" && npm run dev:backend`)
    } else {
      lines.push(`    · 当前终端临时切换：export PATH="${dir}:$PATH" && npm run dev:backend`)
    }
  }
  lines.push('    · 用 nvm 切换：nvm use 22.20.0（或按 .nvmrc）')
} else {
  lines.push('  本机没有找到 Node 22，请先安装：')
  lines.push('    · nvm-windows: nvm install 22.20.0 && nvm use 22.20.0')
  lines.push('    · 或安装 Node 22.x LTS 并把它的目录放到 PATH 最前面')
}

lines.push('')
lines.push('  不换 Node 时的另一条路（需要本机有 MSVC 编译环境 + 网络）：')
lines.push('    npm rebuild better-sqlite3 --build-from-source')
lines.push('')
lines.push('  详细说明见 docx/CONVENTIONS.md「环境与原生模块」一节。')
lines.push('')

console.error(lines.join('\n'))
process.exit(1)
