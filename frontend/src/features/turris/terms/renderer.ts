import { useTermsStore, type DictEntry, type DictSection } from '@/features/turris/store/terms'
import { mergedFormat } from './format'
import { matchCompound, type AffixCandidate } from './compound'
import {
  baseKeyCached,
  exactKeyCached,
  buildLookupMaps,
  matchPrivateTerm,
} from './termKeys'
import { isTipSection, stackNearQuote, tipDisplayName, type TermTip } from './termTip'
import { normalizeMark, resolveTermMark, type TermMark } from './termMarks'
import { TAG_STYLES } from './tagStyles'
import { tokenize, type Token } from './tokens'
import type { TermFormat, ZoneRefKind } from '@rtl/shared'

/** 司书私人词典词条：机制名 → 字体格式。渲染时优先于通用词典。 */
export interface PrivateTerm {
  name: string
  format: TermFormat
  /** 悬浮面板用：机制描述（「心」取 effect）。空串/缺省 = 该词条不弹面板。 */
  desc?: string
  /** 悬浮面板用：类型色（状态标签色；无标签时为词条自身字色）。 */
  accent?: string
  /** 词条前缀标记（emoji，编辑器里手选）。缺省 = 忏悔主题回退小圆点。 */
  emoji?: string
}

export type Seg =
  | { type: 'text'; text: string }
  | { type: 'term'; text: string; format: TermFormat; mark?: TermMark; tip?: TermTip }
  | { type: 'unknown'; text: string }
  /** 四类引注：只识别字形，不查库、不弹面板。 */
  | { type: 'ref'; refKind: ZoneRefKind; text: string; title?: string; short?: string }
  /** 短风味 `'''…'''`：行内渲染，`segs` 为内部再解析结果（只着色，不弹面板、不标未收录）。
   *  `color` = 开记号后 `{#hex}` 染色参数（可选；缺省走引注默认色）。 */
  | { type: 'flavor'; text: string; segs: Seg[]; color?: string }
  /** 长风味 `/* … *\/`：块级渲染（图标独占首行 + 正文块），内部同样只着色。color 同上。 */
  | { type: 'flavorBlock'; text: string; segs: Seg[]; color?: string }

/** 词典条目 + 其所属分区 slug（悬浮面板要靠分区判定是否生效）+ 预算好的前缀标记。 */
interface IndexedEntry extends DictEntry {
  sectionSlug: string
  /** 建索引时算好（分区/分组/标签三级查表），渲染与面板标题共用，避免每个词条查两次。 */
  mark?: TermMark
}

/** 两级查表：exact = 精确键（保留【】分支名），loose = 宽松键（历史 baseKey）。 */
let EXACT_MAP: Map<string, IndexedEntry> = new Map()
let LOOSE_MAP: Map<string, IndexedEntry> = new Map()
/** 仅用于 termIndexReady() 的"库里有没有词条"判定。 */
let INDEX: unknown[] = []

function rebuildIndex(): void {
  const store = useTermsStore()
  const entries: IndexedEntry[] = []
  for (const sec of store.sections) {
    for (const g of sec.groups) {
      for (const e of g.entries) {
        entries.push({
          ...e,
          sectionSlug: sec.id,
          mark: resolveTermMark({ section: sec.id, group: e.groupTitle, tags: e.tags, name: e.name }),
        })
      }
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
/** 词根标记：合成词的 emoji 取词根（与格式同源，见文件头「组合词以词根为准」）。 */
let ROOT_MARK: Map<string, TermMark> = new Map()
/** baseKey → 合成结果（含未命中 undefined 的负缓存）。 */
const COMPOSED_CACHE = new Map<string, { format: TermFormat; mark?: TermMark } | undefined>()

interface Composed {
  format: TermFormat
  mark?: TermMark
}

function rebuildCompoundIndex(sections: DictSection[]): void {
  const roots = new Map<string, TermFormat>()
  const rootMarks = new Map<string, TermMark>()
  const mech: AffixCandidate[] = []
  const dice: AffixCandidate[] = []
  const hidden: string[] = []
  for (const sec of sections) {
    for (const g of sec.groups) {
      for (const e of g.entries) {
        const key = baseKeyCached(e.name)
        if (!key) continue
        if (sec.id === '基础状态') {
          roots.set(key, mergedFormat(e))
          const mark = resolveTermMark({ section: sec.id, group: e.groupTitle, tags: e.tags, name: e.name })
          if (mark) rootMarks.set(key, mark)
        } else if (sec.id === '机制类状态') mech.push({ key, kind: 'mech' })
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
  ROOT_MARK = rootMarks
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

/** 组合解析：未收录的引号词尝试拆为「词缀 + 词根(基础状态)」，格式与标记都取词根。
 *  先走设定层的机制类/骰子（保留原有轴清单语义），再兜隐藏区（基础数值）词缀。 */
function composedOf(root: string): Composed | undefined {
  const format = ROOT_FORMAT.get(root)
  if (!format) return undefined
  const mark = ROOT_MARK.get(root)
  return mark ? { format, mark } : { format }
}

function resolveCompound(q: string): Composed | undefined {
  const key = baseKeyCached(q)
  if (!key) return undefined
  if (COMPOSED_CACHE.has(key)) return COMPOSED_CACHE.get(key)
  let result: Composed | undefined
  const m = matchCompound(key, AFFIXES, (root) => ROOT_FORMAT.has(root))
  if (m) result = composedOf(m.root)
  if (!result) {
    const root = matchHiddenCompound(key)
    if (root) result = composedOf(root)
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
 * 解析某个被引号包裹的词条 → 字体格式 + 前缀标记（+ 命中来源，供悬浮面板取描述）。
 * 链：私人（全等 → exactKey → 无括号宽松兜底）→ 全局精确键 → 全局宽松键 → 组合解析。
 */
function resolveTerm(
  q: string,
  privateTerms: PrivateTerm[],
): { format: TermFormat; mark?: TermMark; entry?: IndexedEntry; private?: PrivateTerm } | undefined {
  const p = matchPrivateTerm(q, privateTerms)
  if (p) return { format: p.format, mark: privateMark(p), private: p }
  const e = EXACT_MAP.get(exactKeyCached(q))
  if (e) return { format: mergedFormat(e), mark: e.mark, entry: e }
  const g = LOOSE_MAP.get(baseKeyCached(q))
  if (g) return { format: mergedFormat(g), mark: g.mark, entry: g }
  const composed = resolveCompound(q)
  return composed ? { format: composed.format, mark: composed.mark } : undefined
}

/** 私人词条的标记：编辑器手选的 emoji（归一化后可能为空 → 不标记）。 */
function privateMark(term: PrivateTerm): TermMark | undefined {
  const value = normalizeMark(term.emoji)
  return value ? { kind: 'emoji', value } : undefined
}

/** 悬浮面板数据：只有「基础状态 / 通用状态 / 机制类状态」三个分区生效（见 termTip.ts）。
 *  类型色取首个属性标签的颜色（正面状态淡蓝 / 负面状态血红 / 中立状态深蓝…），
 *  条目没打标签时回落到 TAG_STYLES 的兜底色；都没有则留空，由面板回退主题 accent。 */
function tipOf(entry: IndexedEntry, stack: string): TermTip | undefined {
  if (!isTipSection(entry.sectionSlug)) return undefined
  const firstTag = entry.tags?.[0]?.trim() ?? ''
  const accent = (firstTag && (entry.tagFormats?.[0]?.color || TAG_STYLES[firstTag]?.color)) || ''
  return {
    name: tipDisplayName(entry.name),
    stack,
    desc: (entry.desc ?? '').trim(),
    section: entry.sectionSlug,
    accent,
    mark: entry.mark,
  }
}

/** 私人词条面板：司书/实体自带机制（名字 + 类型色 + 机制描述），没有分区概念。
 *  只有携带描述时才弹出（旧版没有 desc 的调用点保持原样：只上色、不弹）。 */
function tipOfPrivate(term: PrivateTerm, stack: string): TermTip | undefined {
  const desc = (term.desc ?? '').trim()
  if (!desc) return undefined
  return {
    name: tipDisplayName(term.name),
    stack,
    desc,
    accent: term.accent ?? '',
    mark: privateMark(term),
  }
}

/** 渲染结果缓存：同一段文本（+同一套私人词典）只切分/查词一次。 */
const SEG_CACHE = new Map<string, Seg[]>()

/**
 * 私人词条数组 → 缓存键片段（QOL #10 性能）。
 * 同一份 `privateTerms` 引用在一次渲染里会被几十上百个 `RenderedText` 复用，
 * 以前每次调用都 `JSON.stringify` 一遍（几十条词条含长描述 = 每次几 KB），
 * 老师这类文本量大的司书首屏会白算上百次。缓存到 WeakMap 后整批只算一次。
 */
const PRIVATE_KEY_CACHE = new WeakMap<readonly PrivateTerm[], string>()

function privateKeyOf(privateTerms: readonly PrivateTerm[]): string {
  if (!privateTerms.length) return ''
  const cached = PRIVATE_KEY_CACHE.get(privateTerms)
  if (cached !== undefined) return cached
  const key = JSON.stringify(
    privateTerms.map((p) => [p.name, p.format, p.desc ?? '', p.accent ?? '', p.emoji ?? '']),
  )
  PRIVATE_KEY_CACHE.set(privateTerms, key)
  return key
}

/**
 * token 流 → Seg 流。
 * @param nested 风味块内部：不弹面板、未命中的引号词退化为纯文本（保留引号、不加虚线）。
 */
function segsOfTokens(text: string, tokens: Token[], privateTerms: PrivateTerm[], nested: boolean): Seg[] {
  const segs: Seg[] = []
  for (const token of tokens) {
    if (token.kind === 'text') {
      segs.push({ type: 'text', text: token.text })
      continue
    }
    if (token.kind === 'ref') {
      segs.push({
        type: 'ref',
        refKind: token.refKind,
        text: token.text,
        ...(token.title !== undefined ? { title: token.title } : {}),
        ...(token.short !== undefined ? { short: token.short } : {}),
      })
      continue
    }
    if (token.kind === 'flavor') {
      // 内部递归一层：禁止嵌套风味（allowFlavor/allowFlavorBlock 均关闭）
      segs.push({
        type: 'flavor',
        text: token.text,
        segs: segsOfTokens(
          token.text,
          tokenize(token.text, { allowFlavor: false, allowFlavorBlock: false }),
          privateTerms,
          true,
        ),
        ...(token.color !== undefined ? { color: token.color } : {}),
      })
      continue
    }
    if (token.kind === 'flavorBlock') {
      segs.push({
        type: 'flavorBlock',
        text: token.text,
        segs: segsOfTokens(
          token.text,
          tokenize(token.text, { allowFlavor: false, allowFlavorBlock: false }),
          privateTerms,
          true,
        ),
        ...(token.color !== undefined ? { color: token.color } : {}),
      })
      continue
    }
    const hit = resolveTerm(token.text, privateTerms)
    if (!hit) {
      // 未收录：正文里标虚线提示；风味块内部保持素文本（长引文里出现生词不该满屏虚线）
      if (nested) segs.push({ type: 'text', text: `“${token.text}”` })
      else segs.push({ type: 'unknown', text: `“${token.text}”` })
      continue
    }
    const tip = nested
      ? undefined
      : hit.entry
        ? tipOf(hit.entry, stackNearQuote(text, token.start, token.end))
        : hit.private
          ? tipOfPrivate(hit.private, stackNearQuote(text, token.start, token.end))
          : undefined
    segs.push({ type: 'term', text: token.text, format: hit.format, mark: hit.mark, tip })
  }
  return segs
}

/**
 * 渲染文本：把「被引号包裹的词条」解析为格式化片段。
 * 命中 → 去掉引号并按格式渲染；未命中 → 保留引号并标记「未收录」。
 * 引号方向不敏感（“词条” / ”词条“ / "词条" 等价），未闭合的孤立引号按普通文本处理。
 * 风味文本 `'''…'''` 解析为块级段，内部再解析一层（只着色）。
 * 注意：依赖模块级 EXACT_MAP / LOOSE_MAP（非响应式），调用方必须配合 termIndexReady() 做双态渲染。
 */
export function renderTermText(text: string, privateTerms: PrivateTerm[] = []): Seg[] {
  // 私人词条的 desc/accent/emoji 也进缓存键：改了机制描述或换了个 emoji 后，
  // 同名词条不能留着旧结果（emoji 不进键的话，编辑完预览还是旧图标，得刷新页面）。
  const privateKey = privateKeyOf(privateTerms)
  const cacheKey = privateKey ? `${privateKey}\u0000${text}` : text
  const cached = SEG_CACHE.get(cacheKey)
  if (cached) return cached
  const segs = segsOfTokens(text, tokenize(text), privateTerms, false)
  if (SEG_CACHE.size > 5000) SEG_CACHE.clear()
  SEG_CACHE.set(cacheKey, segs)
  return segs
}
