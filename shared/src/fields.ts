/**
 * 字段名字识别。
 *
 * 编辑时名字就是一整串文字，例如 `绽放EGO :: 微光`、`追忆 :: 恐怖 :: 罗西南多`。
 * 只在页面显示时调用这里：看到 `::` 就把它前面的部分认成字段，最后一段是名字。
 *
 * - 最多认 2 个字段；更多或没有 `::` 就整串照原样显示。
 * - 字段去「字段库」里找同名；带定语的写法（不完整的绽放EGO）认出里面的 绽放EGO。
 * - 库里没有的（超级英雄、泉涌之意）也算字段，只是没有颜色和图标，用默认样式显示。
 *
 * knownFieldNames 由调用方传入（从字段表读出来的名字），这里不查库、不依赖前端。
 */

export interface FieldPart {
  /** 这一段原本写的是什么，印章上就写什么。 */
  text: string
  /** 在字段库里找到的名字；null = 库里没有，用默认样式。 */
  key: string | null
}

export interface SplitFieldName {
  /** 认出来的字段，0~2 个。 */
  fields: FieldPart[]
  /** 最后一段，真正的名字。 */
  name: string
  /** 是否真的按 `::` 拆开了；false 时整串文字应照原样显示。 */
  split: boolean
}

/** 一个字段在字段库里的资料。15 个公共字段的内置资料见下面的 FIELD_SEED。 */
export interface FieldSeed {
  key: string
  name: string
  /** 分组：FUN / SORT / CT / KV */
  grp: string
  /** 简介 */
  summary: string
  /** 规律 */
  rule: string
  /** 主色（唯一要人定的颜色，深浅都由它派生） */
  color: string
  /** 图标代号，对应前端 FieldIcon.vue 里的 13 个图标 */
  icon: string
  sortOrder: number
}

/** 13 个公共字段。数据库 field_entries 表为空或读不到时，前端用它兜底；后端启动时也用它填表。 */
export const FIELD_SEED: readonly FieldSeed[] = [
  { key: 'gaoji', name: '高级定制', grp: 'FUN', summary: '必定出现于馆员的核心书页名称，影响整套技能组。', rule: '出现在核心书页名称上。', color: '#a9714b', icon: 'star4', sortOrder: 1 },
  { key: 'waizhi', name: '外置客体', grp: 'FUN', summary: '以纸人为载体的馆长分体。', rule: '', color: '#6b8fa3', icon: 'honeycomb', sortOrder: 2 },
  { key: 'zhuiyi', name: '追忆', grp: 'CCTV', summary: '回忆已经逝去的过去，复现带有重量的记忆。', rule: '多用于卡牌名称，卡牌效果必定与追忆的原目标一致。', color: '#c9a227', icon: 'projector', sortOrder: 3 },
  { key: 'shizongzui', name: '十宗罪', grp: 'SORT', summary: '罪责的烙印。', rule: '核心书页必定带该字段，被动中必定有罪责判决。', color: '#b32a37', icon: 'cross', sortOrder: 4 },
  { key: 'cuowuji', name: '错误技', grp: 'SORT', summary: '出错的招式。', rule: '核心书页 / 被动 / 机制 / 卡牌任何地方都可能出现。', color: '#2fd6a0', icon: 'chaos', sortOrder: 5 },
  { key: 'yurenjie', name: '愚人节玩笑', grp: 'SORT', summary: '只在愚人节成立的玩笑。', rule: '参战时本次剧目不计入。', color: '#d64fb0', icon: 'mask', sortOrder: 6 },
  { key: 'yige', name: '异格', grp: 'CCTV', summary: '同一步棋走向不同的格子，同一存在的不同可能性。', rule: '互为异格的个体必有 1~2 个核心被动或卡牌完全对照。', color: '#4fa8a0', icon: 'rook', sortOrder: 7 },
  { key: 'qibian', name: '歧变', grp: 'CCTV', summary: '', rule: '', color: '#93A9EC', icon: 'pawn', sortOrder: 14 },
  { key: 'shengbian', name: '升变', grp: 'CCTV', summary: '', rule: '', color: '#6A1B9A', icon: 'queen', sortOrder: 15 },
  { key: 'zhanfang_ego', name: '绽放EGO', grp: 'CT', summary: '情感绽放为近似 EGO 的武装，是内心的实体化。', rule: '必定来自都市、LOB 系统；用『『『EGO展现』』』进入状态；无理智槽。', color: '#e6c15a', icon: 'key', sortOrder: 8 },
  { key: 'niuqu', name: '扭曲的自我', grp: 'CT', summary: '否认一切、骗过自己的内心，外观产生扭曲。', rule: 'DST 被动解禁；必定获得理智槽；更易获得负面情感。', color: '#7a4fa3', icon: 'lock', sortOrder: 9 },
  { key: 'zhishi_ego', name: '制式EGO', grp: 'CT', summary: '工坊制式的 EGO 装备。', rule: '必有「她的孩子」被动，能与异常实体联动。', color: '#4a7f9e', icon: 'seal', sortOrder: 10 },
  { key: 'xin', name: '心', grp: 'CT', summary: '信念绝不动摇、内心永不挣扎的强大之人的证明。', rule: '必定通过被动启用「心 :: 名称」；卡组内必定有 SHM. 卡牌。', color: '#b4552f', icon: 'chain', sortOrder: 11 },
  { key: 'chonggao', name: '崇高', grp: 'KV', summary: '神明的正向诠释。', rule: '', color: '#d8d2c0', icon: 'sun', sortOrder: 12 },
  { key: 'kongbu', name: '恐怖', grp: 'KV', summary: '神明的负向诠释：抗拒解读、不愿接受内心，最终呈现近似异常实体的模样。', rule: '', color: '#7d3a58', icon: 'moon', sortOrder: 13 },
]

/** 15 个公共字段的名字（按 FIELD_SEED 的顺序）。 */
export const PUBLIC_FIELD_NAMES: readonly string[] = FIELD_SEED.map((f) => f.name)

/**
 * 在这一段文字里找字段库里的名字：
 * 1) 完全一样 → 直接用；
 * 2) 带定语的写法 → 看它是不是以某个库里的名字结尾（不完整的绽放EGO → 绽放EGO），取最长的那个；
 * 3) 单字字段（心）只允许完全一样，避免「决心」被误认成「心」。
 */
export function findFieldName(text: string, knownFieldNames: readonly string[] = PUBLIC_FIELD_NAMES): string | null {
  const t = text.trim()
  if (!t) return null
  if (knownFieldNames.includes(t)) return t
  let best: string | null = null
  for (const name of knownFieldNames) {
    if (name.length < 2) continue
    if (t.length > name.length && t.endsWith(name) && (!best || name.length > best.length)) best = name
  }
  return best
}

/** 把一整串名字拆成「字段 + 名字」。 */
export function splitFieldName(text: string, knownFieldNames: readonly string[] = PUBLIC_FIELD_NAMES): SplitFieldName {
  const parts = text.split('::').map((p) => p.trim()).filter(Boolean)
  if (parts.length < 2 || parts.length > 3) {
    return { fields: [], name: text, split: false }
  }
  const fields: FieldPart[] = parts.slice(0, -1).map((t) => ({ text: t, key: findFieldName(t, knownFieldNames) }))
  return { fields, name: parts[parts.length - 1]!, split: true }
}

/** 只要名字本身（不要前面的字段）。没用到字段时原样返回。 */
export function fieldInstanceName(text: string, knownFieldNames: readonly string[] = PUBLIC_FIELD_NAMES): string {
  const r = splitFieldName(text, knownFieldNames)
  return r.split ? r.name : text
}

/** 一段字段文字拆成「定语 + 库里的字段名」。 */
export interface FieldWithQualifier {
  /** 定语文案（不完整的 / 被破坏的……）；没有就是空串 */
  qualifier: string
  /** 印章上写的字：命中词典时是词典里的名字，私人字段就是整段原文 */
  name: string
  /** 命中词典的名字；null = 库里没有 */
  key: string | null
}

/**
 * 拆定语：`不完整的绽放EGO` → 定语「不完整的」+ 字段名「绽放EGO」。
 * 定语只做普通文字显示，印章里只盖库里的名字。私人字段没有定语，整段就是字段名。
 */
export function splitFieldQualifier(text: string, knownFieldNames: readonly string[] = PUBLIC_FIELD_NAMES): FieldWithQualifier {
  const t = text.trim()
  const key = findFieldName(t, knownFieldNames)
  if (!key) return { qualifier: '', name: t, key: null }
  const idx = t.lastIndexOf(key)
  if (idx <= 0) return { qualifier: '', name: key, key }
  return { qualifier: t.slice(0, idx), name: key, key }
}

/** 导出、复制、其它主题里用：把拆开的结果拼回原来那串文字。 */
export function formatFieldName(result: SplitFieldName): string {
  if (!result.split) return result.name
  return [...result.fields.map((f) => f.text), result.name].join(' :: ')
}

/* ============================================================
 * 正文里的字段
 *
 * 正文不是一整个名字，只是一段话里「碰巧写了 ::」。规则：
 * - `::` 前面紧挨着的那一小段字（到空格或标点为止）是字段；
 * - 如果 `::` 后面紧跟一小段字又紧跟一个 `::`，那是第二个字段；
 * - 最后一个 `::` 后面的内容都是普通文字，不再猜到哪里结束。
 *   例：`使用 追忆:: 字段卡牌时` → [追忆印章] :: 字段卡牌时
 *      `【追忆 :: 恐怖 :: 罗西南多】` → 【[追忆] :: [恐怖] :: 罗西南多】
 * ========================================================== */

export type FieldPiece =
  | { kind: 'text'; text: string }
  | { kind: 'field'; text: string; key: string | null }
  /** 字段之间的 `::` */
  | { kind: 'sep' }

/** 字段名的边界：往前找字段名时遇到这些就停。 */
const FIELD_BOUNDARY = new Set([...' \t\r\n，。；、：！？,.;:!?“”‘’"「」『』（）()《》〈〉【】—–-|/\\［］[]'])

export function splitInlineFields(text: string, knownFieldNames: readonly string[] = PUBLIC_FIELD_NAMES): FieldPiece[] {
  if (!text.includes('::')) return [{ kind: 'text', text }]
  const pieces: FieldPiece[] = []
  let cursor = 0
  let i = text.indexOf('::')
  while (i !== -1) {
    // 往前找字段名的起点：先跳过 :: 前面的空格，再往前找到空格或标点为止
    let start = i
    while (start > cursor && (text[start - 1] === ' ' || text[start - 1] === '　' || text[start - 1] === '\t')) start--
    const nameEnd = start
    while (start > cursor && !FIELD_BOUNDARY.has(text[start - 1]!)) start--
    const raw = text.slice(start, nameEnd)
    const usable = raw.length > 0 && raw.length <= 16
    if (!usable) {
      // 前面没有能当字段的内容（比如一开头就是 ::），当普通文字
      i = text.indexOf('::', i + 2)
      continue
    }
    const first: FieldPart = { text: raw, key: findFieldName(raw, knownFieldNames) }
    pieces.push({ kind: 'text', text: text.slice(cursor, start) })
    // 紧接着的第二个字段：`::` 后面一小段没有空白的字，再紧跟 `::`
    let end = i + 2
    const m = /^[ \t　]*([^:：\s“”「『（(【]{1,16})[ \t　]*::/.exec(text.slice(end))
    if (m) {
      const second = m[1]!.trim()
      pieces.push({ kind: 'field', text: first.text, key: first.key }, { kind: 'sep' })
      pieces.push({ kind: 'field', text: second, key: findFieldName(second, knownFieldNames) })
      end += m[0].length
    } else {
      pieces.push({ kind: 'field', text: first.text, key: first.key })
    }
    pieces.push({ kind: 'sep' })
    // `::` 后面紧跟的一个空格是这个写法自带的，吃掉
    if (text[end] === ' ' || text[end] === '　') end++
    cursor = end
    i = text.indexOf('::', end)
  }
  pieces.push({ kind: 'text', text: text.slice(cursor) })
  return pieces
}
