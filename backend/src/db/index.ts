import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { DB_PATH, DATA_DIR } from '../config/index.js'
import { migrate, TABLES } from './schema.js'
import type { TableName } from './schema.js'

let db: Database.Database | null = null

/**
 * 原生模块缺失/ABI 不匹配时的可读报错。
 * 迁移设备后最常见的就是这条：better_sqlite3.node 编译于旧设备的 Node，
 * 与当前 Node 的 NODE_MODULE_VERSION 不符 → dlopen 失败 → 每个读库接口 500。
 */
function openNativeDatabase(): Database.Database {
  try {
    return new Database(DB_PATH)
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err)
    if (/NODE_MODULE_VERSION|ERR_DLOPEN_FAILED|was compiled against/i.test(raw)) {
      throw new Error(
        `[db] better-sqlite3 原生模块与当前 Node 版本不匹配（当前 ${process.version}）。` +
          `本项目要求 Node 22.x —— 用 start.bat 启动，或在终端执行 npm run node:check 查看修复步骤。原始错误：${raw}`,
      )
    }
    throw new Error(`[db] 无法打开 SQLite 数据库 ${DB_PATH}：${raw}`)
  }
}

export function getDb(): Database.Database {
  if (db) return db
  mkdirSync(DATA_DIR, { recursive: true })
  db = openNativeDatabase()
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  // 归一化 WAL：把日志落盘回收（TRUNCATE），清掉上个进程强杀残留的 -wal/-shm 状态。
  // Windows 上残留的共享内存会让后续读取触发恢复，极端时导致原生崩溃（词典页打开即崩的教训）。
  try {
    db.pragma('wal_checkpoint(TRUNCATE)')
  } catch {
    // 被其它进程占用时静默跳过，不影响正常服务
  }
  migrate(db)
  return db
}

export function isSeeded(): boolean {
  const d = getDb()
  const row = d.prepare(`SELECT COUNT(*) AS c FROM ${TABLES[0]}`).get() as { c: number }
  return row.c > 0
}

export function countRows(table: TableName): number {
  const d = getDb()
  const row = d.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }
  return row.c
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
