/**
 * 术语字典修改历史（48 小时滚动窗口）。
 *
 * 用途：词典页「管理员面板 → 修改历史」提供溯源——过去 48 小时内
 * term_entries / term_sections 的每一次新增、修改、删除都留一条记录，
 * 并记录逐字段的 旧值 → 新值。
 *
 * 边界（重要）：
 * - `term_history` **不进 TABLES**（schema.ts），因此不参与 db-snapshot.json
 *   全表快照，也没有通用 CRUD 路由。它是纯运行时审计日志，过期即清。
 * - 写历史失败绝不影响业务写入：全部包在 try/catch 里，只打日志。
 */
import { getDb } from './index.js'

/** 留存窗口：过去 48 小时（用户要求）。 */
export const HISTORY_WINDOW_HOURS = 48

/** 硬上限：防止极端刷写把库撑大（远大于 48h 正常编辑量）。 */
const MAX_ROWS = 4000

/** 单字段单侧文本上限：避免整段长描述 ×2 ×N 条把库撑爆。 */
const FIELD_MAX = 1200

export type HistoryAction = 'create' | 'update' | 'delete'
export type HistoryTarget = 'term_entry' | 'term_section'

export interface HistoryChange {
  field: string
  label: string
  from: string
  to: string
}

export interface HistoryItem {
  id: number
  at: string
  action: HistoryAction
  target: HistoryTarget
  targetId: number | null
  targetName: string
  sectionTitle: string
  changes: HistoryChange[]
}

/** 字段 → 中文名（历史面板直接展示，避免前端再维护一份映射）。 */
const FIELD_LABELS: Record<string, string> = {
  name: '名称',
  title: '分区标题',
  slug: '分区标识',
  description: '效果描述',
  tags: '属性标签',
  tagColors: '标签颜色',
  tagFormats: '标签样式',
  format: '字体格式',
  groupTitle: '子分类',
  sectionId: '所属分区',
  sortOrder: '排序',
  hasParam: '参数位',
  visible: '可见性',
}

/** 参与比对的字段：没列出的列（如 id）不产生历史噪声。 */
const ENTRY_FIELDS = [
  'name',
  'description',
  'tags',
  'tagColors',
  'tagFormats',
  'format',
  'groupTitle',
  'sectionId',
  'sortOrder',
  'hasParam',
]
const SECTION_FIELDS = ['title', 'slug', 'visible', 'sortOrder']

function clamp(text: string): string {
  return text.length > FIELD_MAX ? `${text.slice(0, FIELD_MAX)}…` : text
}

/** 把库内原始列值转成人类可读文本（JSON 列还原成词而不是一串转义）。 */
function normalize(field: string, value: unknown): string {
  if (value == null) return ''
  const raw = typeof value === 'string' ? value : String(value)

  if (field === 'tags' || field === 'tagColors') {
    try {
      const arr = JSON.parse(raw) as unknown
      if (Array.isArray(arr)) return clamp(arr.map((v) => String(v)).join(' / '))
    } catch {
      /* 历史脏值：按原文展示 */
    }
    return clamp(raw)
  }

  if (field === 'format') {
    try {
      const f = JSON.parse(raw) as { color?: string; bold?: boolean; italic?: boolean; underline?: string }
      const bits: string[] = []
      if (f.color) bits.push(String(f.color))
      if (f.bold) bits.push('粗体')
      if (f.italic) bits.push('斜体')
      if (f.underline && f.underline !== 'none') bits.push(f.underline)
      return clamp(bits.join(' · ') || '默认')
    } catch {
      return clamp(raw)
    }
  }

  if (field === 'tagFormats') {
    try {
      const arr = JSON.parse(raw) as unknown
      if (Array.isArray(arr)) return `${arr.length} 组标签样式`
    } catch {
      /* fallthrough */
    }
    return clamp(raw)
  }

  if (field === 'visible') return raw === '1' ? '可见' : '隐藏'
  if (field === 'hasParam') return raw === '1' ? '开启' : '关闭'
  // 分区迁移只记 id 不可读，换成「分区标题（#id）」方便直接对比。
  if (field === 'sectionId') {
    const title = sectionTitleOf(value)
    return title ? `${title}（#${raw}）` : `#${raw}`
  }

  return clamp(raw)
}

function sectionTitleOf(sectionId: unknown): string {
  if (typeof sectionId !== 'number' && typeof sectionId !== 'string') return ''
  try {
    const row = getDb()
      .prepare('SELECT title FROM term_sections WHERE id = ?')
      .get(sectionId) as { title?: string } | undefined
    return row?.title ?? ''
  } catch {
    return ''
  }
}

/** 过期清理 + 行数上限（每次写入/读取时顺手做，成本可忽略）。 */
export function pruneTermHistory(): void {
  const db = getDb()
  const cutoff = new Date(Date.now() - HISTORY_WINDOW_HOURS * 3600_000).toISOString()
  db.prepare('DELETE FROM term_history WHERE at < ?').run(cutoff)
  db.prepare(
    'DELETE FROM term_history WHERE id NOT IN (SELECT id FROM term_history ORDER BY id DESC LIMIT ?)',
  ).run(MAX_ROWS)
}

/**
 * 记录一次术语写入。
 *
 * @param before 修改/删除前的整行（更新时后端必须先 SELECT 再 UPDATE）
 * @param after  新增/修改后的整行（PUT 场景直接传请求体即可）
 */
export function recordTermWrite(
  target: HistoryTarget,
  action: HistoryAction,
  targetId: number | string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): void {
  try {
    const fields = target === 'term_entry' ? ENTRY_FIELDS : SECTION_FIELDS
    const changes: HistoryChange[] = []

    if (action === 'update') {
      if (!before || !after) return
      for (const field of fields) {
        if (!(field in after)) continue
        const from = normalize(field, before[field])
        const to = normalize(field, after[field])
        if (from === to) continue
        changes.push({ field, label: FIELD_LABELS[field] ?? field, from, to })
      }
      // 点了保存但没改任何东西：不写历史，保持清单干净。
      if (changes.length === 0) return
    } else {
      // 新增 / 删除：只抓名称与描述，够看清"加了什么、删了什么"。
      const row = after ?? before ?? {}
      for (const field of ['name', 'title', 'description'] as const) {
        if (!(field in row)) continue
        const value = normalize(field, row[field])
        if (!value) continue
        changes.push({
          field,
          label: FIELD_LABELS[field] ?? field,
          from: action === 'delete' ? value : '',
          to: action === 'delete' ? '' : value,
        })
      }
    }

    // 名称/分区必须取"合并视图"：PUT 常是局部字段（例如只改 description），
    // 只看 after 会拿到空名，历史面板就会显示成一行无名记录。
    const merged: Record<string, unknown> = { ...(before ?? {}), ...(after ?? {}) }
    const targetName = String(merged.name ?? merged.title ?? '')
    const sectionTitle =
      target === 'term_section' ? String(merged.title ?? '') : sectionTitleOf(merged.sectionId)

    getDb()
      .prepare(
        `INSERT INTO term_history (at, action, target, targetId, targetName, sectionTitle, changes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        new Date().toISOString(),
        action,
        target,
        targetId == null ? null : targetId,
        targetName,
        sectionTitle,
        JSON.stringify(changes),
      )

    pruneTermHistory()
  } catch (e) {
    // 审计日志绝不能影响业务写入。
    console.error('[term-history] 写入修改历史失败（已忽略）：', e)
  }
}

export function listTermHistory(hours: number = HISTORY_WINDOW_HOURS): {
  windowHours: number
  items: HistoryItem[]
} {
  const windowHours =
    Number.isFinite(hours) && hours > 0 ? Math.min(Math.round(hours), HISTORY_WINDOW_HOURS) : HISTORY_WINDOW_HOURS
  pruneTermHistory()
  const cutoff = new Date(Date.now() - windowHours * 3600_000).toISOString()
  const rows = getDb()
    .prepare('SELECT * FROM term_history WHERE at >= ? ORDER BY at DESC, id DESC LIMIT 500')
    .all(cutoff) as Array<{
    id: number
    at: string
    action: HistoryAction
    target: HistoryTarget
    targetId: number | null
    targetName: string
    sectionTitle: string
    changes: string
  }>

  const items: HistoryItem[] = rows.map((r) => {
    let changes: HistoryChange[] = []
    try {
      const parsed = JSON.parse(r.changes) as unknown
      if (Array.isArray(parsed)) changes = parsed as HistoryChange[]
    } catch {
      /* 脏值按空处理 */
    }
    return { ...r, changes }
  })

  return { windowHours, items }
}
