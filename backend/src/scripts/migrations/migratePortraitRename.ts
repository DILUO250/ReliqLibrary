/**
 * 一次性迁移（2026-12 术语大更新）：两张立绘文件名「X号司书」→「X号馆员」。
 *
 * 已先在 frontend/public/art/turris/librarian-portraits/ 复制出新名文件（MD5 一致），
 * 本脚本只负责把 librarians.portrait 两行指向新名。旧文件保留，待界面走查通过后人工删除。
 *
 * 用法：npx tsx src/scripts/migrations/migratePortraitRename.ts
 */
import { DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'

const MAP: Record<number, string> = {
  151: '/art/turris/librarian-portraits/1794058879804-X号馆员.png',
  154: '/art/turris/librarian-portraits/1794063869521-号馆员.png',
}

const db = getDb()
const ids = Object.keys(MAP).map(Number)

const before = db.prepare(`SELECT id, name, portrait FROM librarians WHERE id IN (${ids.join(',')})`).all()
console.log('改前：')
console.log(JSON.stringify(before, null, 1))

const backup = `${DB_PATH}.bak-portrait-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
await db.backup(backup)
console.log(`已备份 → ${backup}`)

const stmt = db.prepare('UPDATE librarians SET portrait = ? WHERE id = ?')
db.transaction(() => {
  for (const [id, p] of Object.entries(MAP)) stmt.run(p, Number(id))
})()

const after = db.prepare(`SELECT id, name, portrait, portraitPreview FROM librarians WHERE id IN (${ids.join(',')})`).all()
console.log('改后：')
console.log(JSON.stringify(after, null, 1))

exportSnapshot()
console.log('已导出快照')
closeDb()
