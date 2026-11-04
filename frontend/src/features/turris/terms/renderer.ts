import { useTermsStore, type DictEntry, type DictSection } from '@/features/turris/store/terms'
import { mergedFormat } from './format'
import { matchCompound, type AffixCandidate } from './compound'
import {
  baseKeyCached,
  exactKeyCached,
  buildLookupMaps,
  matchPrivateTerm,
} from './termKeys'
import type { TermFormat } from '@rtl/shared'

/** 司书私人词典词条：机制名 → 字体格式。渲染时优先于通用词典。 */
export interface PrivateTerm {
  name: string
  format: TermFormat
}

export type Seg =
  | { type: 'text'; text: string }
  | { type: 'term'; text: string; format: TermFormat }
  | { type: 'unknown'; text: string }

/** 两级查表：exact = 精确键（保留【】分支名），loose = 宽松键（历史 baseKey）。 */
let EXACT_MAP: Map<string, DictEntry> = new Map()
let LOOSE_MAP: Map<string, DictEntry> = new Map()
/** 仅用于 termIndexReady() 的"库里有没有词条"判定。 */
let INDEX: unknown[] = []

function rebuildIndex(): void {
  const store = useTermsStore()
  const entries: DictEntry[] = []
  for (const sec of store.sections) {
    for (const g of sec.groups) {
      for (const e of g.entries) entries.push(e)
    }
  }
  const maps = buildLookupMaps(entries)
  EXACT_MAP = maps.exact
  LOOSE_MAP = maps.loose
  INDEX = entries
  rebuildCompoundIndex(store.sections)
  // 词典已变化：清空渲染缓存，避免旧着色残留
  SEG_CACHE.clear()
}

// ---------------------------------------------------------------------------
// 专项基础状态（合成词）：词缀 = 机制类状态 / 基础骰子 / 基础数值（sectionId=12 隐藏区）分区词条，
// 词根 = 基础状态分区词条。词缀/词根全部动态取自库；显式词条（INDEX_MAP）永远优先，
// 组合解析只兜未收录的引号词。
// ---------------------------------------------------------------------------

/** 隐藏区词缀来源：`term_sections.id = 12` 的「基础数值」分区（visible=0，词典页不展示）。
 *  它的词条（「火元素伤害」「理智值」「情感等级」…）需要能与「基础状态」词根拼成合成词，
 *  例如 “火元素伤害易损” = 受到的火元素伤害+X*10%（格式取词根「易损」）。 */
const HIDDEN_AFFIX_SECTION = '基础数值'

let AFFIXES: AffixCandidate[] = []
/** 隐藏区词缀键（长词优先）；与 AFFIXES 分开，因为它的词根不受 MECH_AXES/DICE_AXES 限制。 */
let HIDDEN_AFFIXES: string[] = []
let ROOT_FORMAT: Map<string, TermFormat> = new Map()
/** baseKey → 合成格式（含未命中 undefined 的负缓存）。 */
const COMPOSED_CACHE = new Map<string, TermFormat | undefined>()

function rebuildCompoundIndex(sections: DictSection[]): void {
  const roots = new Map<string, TermFormat>()
  const mech: AffixCandidate[] = []
  const dice: AffixCandidate[] = []
  const hidden: string[] = []
  for (const sec of sections) {
    for (const g of sec.groups) {
      for (const e of g.entries) {
        const key = baseKeyCached(e.name)
        if (!key) continue
        if (sec.id === '基础状态') roots.set(key, mergedFormat(e))
        else if (sec.id === '机制类状态') mech.push({ key, kind: 'mech' })
        else if (sec.id === '基础骰子') dice.push({ key, kind: 'dice' })
        else if (sec.id === HIDDEN_AFFIX_SECTION) hidden.push(key)
      }
    }
  }
  // 长词缀优先（“充能力场”先于“充能”）；同长按键序保证稳定。
  AFFIXES = [...mech, ...dice].sort(
    (a, b) => b.key.length - a.key.length || a.key.localeCompare(b.key),
  )
  HIDDEN_AFFIXES = [...new Set(hidden)].sort(
    (a, b) => b.length - a.length || a.localeCompare(b),
  )
  ROOT_FORMAT = roots
  COMPOSED_CACHE.clear()
}

/** 隐藏区词缀配对：key = 词缀 + 词根，词根须是「基础状态」分区里的词条（轴清单不设限）。 */
function matchHiddenCompound(key: string): string | undefined {
  for (const affix of HIDDEN_AFFIXES) {
    if (key.length <= affix.length || !key.startsWith(affix)) continue
    const rest = key.slice(affix.length)
    if (ROOT_FORMAT.has(rest)) return rest
  }
  return undefined
}

/** 组合解析：未收录的引号词尝试拆为「词缀 + 词根(基础状态)」，格式取词根。
 *  先走设定层的机制类/骰子（保留原有轴清单语义），再兜隐藏区（基础数值）词缀。 */
function resolveCompound(q: string): TermFormat | undefined {
  const key = baseKeyCached(q)
  if (!key) return undefined
  if (COMPOSED_CACHE.has(key)) return COMPOSED_CACHE.get(key)
  let result: TermFormat | undefined
  const m = matchCompound(key, AFFIXES, (root) => ROOT_FORMAT.has(root))
  if (m) result = ROOT_FORMAT.get(m.root)
  if (!result) {
    const root = matchHiddenCompound(key)
    if (root) result = ROOT_FORMAT.get(root)
  }
  if (COMPOSED_CACHE.size > 5000) COMPOSED_CACHE.clear()
  COMPOSED_CACHE.set(key, result)
  return result
}

/** 预热术语索引：从后端拉取 term_sections / term_entries 并建立查询索引。
 *  调用方（如 RenderedText.vue）必须在 onMounted 调用本函数。 */
export async function ensureTermIndex(): Promise<void> {
  const store = useTermsStore()
  await store.load()
  rebuildIndex()
}

/** 索引是否就绪。未就绪时 renderTermText 全部降级为未收录样式。 */
export function termIndexReady(): boolean {
  const store = useTermsStore()
  if (!store.loaded) return false
  if (INDEX.length === 0) rebuildIndex()
  return INDEX.length > 0
}

/**
 * 解析某个被引号包裹的词条 → 字体格式。
 * 链：私人（全等 → exactKey → 无括号宽松兜底）→ 全局精确键 → 全局宽松键 → 组合解析。
 */
function resolveFormat(q: string, privateTerms: PrivateTerm[], privateKey: string): TermFormat | undefined {
  const p = matchPrivateTerm(q, privateTerms)
  if (p) return p.format
  void privateKey
  const e = EXACT_MAP.get(exactKeyCached(q))
  if (e) return mergedFormat(e)
  const g = LOOSE_MAP.get(baseKeyCached(q))
  if (g) return mergedFormat(g)
  return resolveCompound(q)
}

/** 渲染结果缓存：同一段文本（+同一套私人词典）只切分/查词一次。 */
const SEG_CACHE = new Map<string, Seg[]>()

/** 引号定界符：全角开/闭引号与半角双引号。方向**只用于选择配对策略**，不参与「是否算词条」判定：
 *  标准写法（“词条”）走常规配对；反向写法（”词条“，Word 转档 / 输入法把闭合键按在前面）
 *  走反向配对。旧实现 /[“"](...)[”"]/ 只认「先开后闭」，反向引号整段匹配不到，
 *  表现就是「渲染器完全没生效」——卡片、被动、机制描述全部退化成纯文本。 */
const OPENERS = new Set(['\u201C', '"'])
const CLOSERS = new Set(['\u201D', '"'])
const ANY_QUOTE = new Set(['\u201C', '\u201D', '"'])
/** 引号内容上限：超长或跨行视为普通标点，避免一个孤立引号吞掉整段正文。 */
const QUOTE_SPAN_MAX = 60

/** 反向写法的内容必须是「像词条的一小段」：不含空白与分句标点。
 *  否则 `总数” ，使…获得2点“屏障”` 这种「闭合引号 + 后续正常引号」会被误配成一对，
 *  把后面真正的 “屏障” 吞掉。 */
const REVERSED_INNER = /^[^\s，。；、：！？,.;:!?“”"]{1,24}$/

/**
 * 从 i（指向一个引号）开始找配对引号，返回闭合引号下标；无法配对返回 -1。
 * - 开引号（“ / "）：内容中不允许出现其他引号（与旧的非贪婪正则同义），
 *   这样 `“共用消耗“血宴”总数”` 这类嵌套写法仍会正确命中内层 “血宴”。
 * - 闭引号（”）：视为反向写法，向后找开引号（“），且内容须像词条，避免吞掉后续正常引号对。
 */
function findQuotePair(text: string, i: number): number {
  const ch = text[i]!
  const limit = Math.min(text.length, i + 1 + QUOTE_SPAN_MAX)
  const reversed = !OPENERS.has(ch)
  for (let j = i + 1; j < limit; j++) {
    const c = text[j]!
    if (c === '\n' || c === '\r') return -1
    if (!ANY_QUOTE.has(c)) continue
    if (reversed) {
      if (c !== '\u201C') return -1
      return REVERSED_INNER.test(text.slice(i + 1, j)) ? j : -1
    }
    return CLOSERS.has(c) ? j : -1
  }
  return -1
}

/**
 * 渲染文本：把「被引号包裹的词条」解析为格式化片段。
 * 命中 → 去掉引号并按格式渲染；未命中 → 保留引号并标记「未收录」。
 * 引号方向不敏感（“词条” / ”词条“ / "词条" 等价），未闭合的孤立引号按普通文本处理。
 * 注意：依赖模块级 EXACT_MAP / LOOSE_MAP（非响应式），调用方必须配合 termIndexReady() 做双态渲染。
 */
export function renderTermText(text: string, privateTerms: PrivateTerm[] = []): Seg[] {
  const privateKey = privateTerms
    .map((p) => `${p.name}\u0002${p.format ? (p.format.color ?? '') + (p.format.bold ? 'b' : '') + (p.format.italic ? 'i' : '') : '-'}`)
    .join('\u0001')
  const cacheKey = privateTerms.length ? `${privateKey}\u0000${text}` : text
  const cached = SEG_CACHE.get(cacheKey)
  if (cached) return cached
  const segs: Seg[] = []
  let last = 0
  let i = 0
  while (i < text.length) {
    if (!ANY_QUOTE.has(text[i]!)) {
      i++
      continue
    }
    const close = findQuotePair(text, i)
    if (close < 0) {
      // 孤立/无法配对的引号：当普通文本，继续往后扫描（不动 last）
      i++
      continue
    }
    if (i > last) segs.push({ type: 'text', text: text.slice(last, i) })
    const inner = text.slice(i + 1, close)
    const format = resolveFormat(inner, privateTerms, privateKey)
    if (format) {
      segs.push({ type: 'term', text: inner, format })
    } else {
      segs.push({ type: 'unknown', text: `“${inner}”` })
    }
    i = close + 1
    last = i
  }
  if (last < text.length) segs.push({ type: 'text', text: text.slice(last) })
  if (SEG_CACHE.size > 5000) SEG_CACHE.clear()
  SEG_CACHE.set(cacheKey, segs)
  return segs
}
