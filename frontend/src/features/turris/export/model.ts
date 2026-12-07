/**
 * 馆员解析层（2026-12 导出可读性重做）。
 *
 * 这里只做「sheet JSON → 文档模型」，**不做任何排版**。
 * 排版交给两个渲染器：`md.ts`（纯文本，给版本管理/存档）与 `html.ts`（富文本，带颜色字号）。
 * 一份模型两种产物，解析口径只有这一处 —— 改字段只改这里，两个产物自动同步。
 *
 * 数据口径（一处都不能自己发明）：
 * - 数值 / 抗性 / 属性 / 机制 / 卡组 全部取 `forms[i]`，老 sheet 级字段只作回退；
 * - 属性走 `formAttributes(sheet, i)`（**不是** systemData.attributes——那是 2026-11 下沉前的孤儿源）；
 * - 被动走 shared 的 shared/variants 投影；
 * - 二级单位三项全 0 = 同化/侵蚀/超频：体力 INHERIT、失衡与速度 `—`（与预览页同口径）。
 */
import type { Librarian } from '@rtl/shared'
import { diceEffects, diceRangeLabel, diceSpecialLabel, diceSpecials, formAttributes, formMechanisms, isInheritingForm, isSecondaryUnit } from '@rtl/shared'
import { parseJson, roman, s, splitFlavor, type Json } from './md'

export interface LibrarianLike extends Omit<Librarian, 'sheet'> {
  sheet?: string | null
  /** 宿主名（由调用方解析后注入，只用于展示）。 */
  hostName?: string
}

export interface LibrarianRenderOpts {
  /** 书页序号（楼层内 1-based），决定 `## I/II/III`。缺省为 1。 */
  index?: number
  allLibrarians?: readonly LibrarianLike[]
  /** 标题基准层级：一级单位 2（`##`），附加单位 3（`###`）。缺省 2。 */
  headingLevel?: number
}

// ---------------------------------------------------------------------------
// 文档模型
// ---------------------------------------------------------------------------

export interface DocTable {
  head: string[]
  rows: string[][]
}

/** 一条被动 / 特殊机制。 */
export interface DocEntry {
  badge: string
  name: string
  /** 名称后的括号补充，如「能力」「负面状态 X层」。 */
  meta: string
  /** 与名称同行的首段正文。 */
  lead: string
  /** 后续子项（数据里已带 `- ` 的续行）。 */
  subs: string[]
  flavors: string[]
  /** 投影标记：共享 / 形态变体 / 沿用默认。 */
  note: string
}

export interface DocDie {
  /** 基础骰子（斩击/打击/突刺/招架/闪避）。 */
  base: string
  /**
   * 特殊骰子（2026-12 QOL #17）：一颗骰子可挂多个（不可摧毁 + 重复投掷），
   * 每项已拼好显示文本（`多重攻击×3`）。
   */
  specials: string[]
  /** 点数区间（`4-8`）；无则空串。 */
  range: string
  /** 命中时效果（已清洗，顿号连接）。 */
  effects: string
}

export interface DocCard {
  badge: string
  name: string
  cost: string
  type: string
  tags: string[]
  effects: string[]
  /**
   * 骰子行。**结构化**而非字符串：旧版把整行压成字符串再由 md/html 用正则
   * `^(\D+?)\s*(\d+…)` 反解 label/range，特殊骰子带上 `×3` 后那个 `3` 会被
   * 误认成点数区间（2026-12 QOL #17 修掉的坑）。现在渲染器直接读字段。
   */
  dice: DocDie[]
  flavors: string[]
  /** SHM 卡的【望】区块：上限 / 消耗 / 效果。 */
  hope?: { count: string; cost: string; effect: string }
}

export interface DocSection {
  /** 分区标题，如「被动能力」「战斗卡牌」。 */
  title: string
  /** 分区英文标签（html 用小字副标题）。 */
  latin: string
  entries: DocEntry[]
  cards: DocCard[]
}

export interface DocPage {
  /** 罗马序号。 */
  index: string
  title: string
  /** 形态名（多形态时作为副标题）。 */
  formName: string
  formOrdinal: string
  stats: DocTable
  resist: DocTable
  /** 形态属性 / 阵营 / 稀有度 / 星级 / 宿主。 */
  meta: Array<{ label: string; value: string }>
  intro: string
  sections: DocSection[]
}

export interface LibDoc {
  name: string
  pages: DocPage[]
  /** 扩展字段兜底（sheet 级）。 */
  extras: Array<{ key: string; value: string }>
}

// ---------------------------------------------------------------------------
// 基础换算
// ---------------------------------------------------------------------------

/** 抗性档位（0.5=耐性 / 1=一般 / 2=弱点 / 0=免疫，与战斗口径一致）。 */
const RESIST_KEYS: ReadonlyArray<[string, string]> = [
  ['slash', '斩'],
  ['pierce', '突'],
  ['strike', '打'],
]

/**
 * 抗性一律输出**数值**（一位小数），不做「一般 / 耐性 / 弱点」这类标签。
 *
 * 原因：库里有 1.5 这种介于一般与弱点之间的取值（34 处），标签表根本盖不住，
 * 硬套只会逼着人去猜；数值本身是无限的，永远不会出现「看不懂」的档位。
 * 读数：0.0 = 免疫，0.5 = 受伤减半，1.0 = 一般，1.5 / 2.0 = 递增的弱点。
 */
function resistValue(v: unknown): string {
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(1)
}

function buildResistTable(resist: unknown): DocTable {
  const head = ['抗性', '斩', '突', '打']
  if (!resist || typeof resist !== 'object') return { head, rows: [] }
  const r = resist as Json
  const rows: string[][] = []
  for (const [key, label] of [
    ['physic', '物理'],
    ['chaos', '失衡'],
  ] as const) {
    const group = r[key]
    if (!group || typeof group !== 'object') continue
    const g = group as Json
    rows.push([label, ...RESIST_KEYS.map(([k]) => resistValue(g[k]))])
  }
  return { head, rows }
}

function buildStatTable(form: Json, inherit: boolean, capacity?: number): DocTable {
  // 字段名跟正文术语对齐：全库被动/卡牌写的是「失衡抗性」，不是「混乱抗性」。
  const head = ['体力', '失衡抗性', '速度', '重量']
  const hasCap = typeof capacity === 'number' && Number.isFinite(capacity)
  if (hasCap) head.push('召唤物容量')
  if (inherit) {
    const row = ['INHERIT', '—', '—', s(form.weight) || '—']
    if (hasCap) row.push(String(capacity))
    return { head, rows: [row] }
  }
  const hp = form.hp ?? 0
  const stagger = form.stagger ?? 0
  const spdMin = form.speedMin ?? 0
  const spdMax = form.speedMax ?? 0
  const weight = form.weight ?? '—'
  const row = [String(hp), String(stagger), `${spdMin}~${spdMax}`, String(weight)]
  if (hasCap) row.push(String(capacity))
  return { head, rows: [row] }
}

// ---------------------------------------------------------------------------
// 条目 / 卡牌
// ---------------------------------------------------------------------------

/** 把 effect 文本拆成「首段 + 子项」：数据里以 `- ` 开头的续行算子项。 */
export function splitBody(raw: string): { lead: string; subs: string[] } {
  const { body } = splitFlavor(raw)
  if (!body) return { lead: '', subs: [] }
  const lines = body.split('\n').map((ln) => ln.trim()).filter(Boolean)
  const leadParts: string[] = []
  const subs: string[] = []
  let seenSub = false
  for (const ln of lines) {
    if (/^[-·•]\s*/.test(ln)) {
      seenSub = true
      subs.push(ln.replace(/^[-·•]\s*/, '').trim())
    } else if (seenSub) subs.push(ln)
    else leadParts.push(ln)
  }
  return { lead: leadParts.join(' '), subs }
}

function buildPassiveEntries(raw: unknown, formIdx: number, formTotal: number): DocEntry[] {
  if (!Array.isArray(raw)) return []
  const out: DocEntry[] = []
  for (const item of raw) {
    let name = ''
    let text = ''
    let note = ''
    if (typeof item === 'string') {
      text = item
    } else if (item && typeof item === 'object') {
      const d = item as Json
      name = s(d.name) || s(d.title)
      const variants = Array.isArray(d.variants) ? d.variants : []
      const isShared = !!d.shared
      text = s(d.effect) || s(d.desc) || s(d.text)
      if (formTotal > 1) {
        if (isShared) note = '共享'
        else if (formIdx > 0) {
          const v = variants[formIdx - 1]
          if (v && typeof v === 'object') {
            const vd = v as Json
            name = s(vd.name) || name
            text = s(vd.effect) || s(vd.desc) || text
            note = '形态变体'
          } else note = '沿用默认'
        }
      }
    } else continue

    const flavors = splitFlavor(text).flavors
    const { lead, subs } = splitBody(text)
    if (!name && !lead && !subs.length && !flavors.length) continue
    out.push({ badge: '', name, meta: '', lead, subs, flavors, note })
  }
  return out.map((e, i) => ({ ...e, badge: badgeOf(i + 1) }))
}

function badgeOf(i: number): string {
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
  return i >= 1 && i <= CIRCLED.length ? CIRCLED[i - 1]! : `(${i})`
}

function buildMechanismEntries(mechanisms: unknown[], startAt = 0): DocEntry[] {
  const out: DocEntry[] = []
  let n = startAt
  for (const m of mechanisms) {
    if (!m || typeof m !== 'object') continue
    const d = m as Json
    const name = s(d.name)
    const raw = s(d.desc) || s(d.effect)
    if (!name && !raw) continue
    const emoji = s(d.emoji)
    const type = s(d.type)
    const stack = s(d.stack)
    const meta = [type, stack ? (stack.includes('层') ? stack : `${stack}层`) : ''].filter(Boolean).join(' ')
    const flavors = splitFlavor(raw).flavors
    const { lead, subs } = splitBody(raw)
    n += 1
    out.push({
      badge: badgeOf(n),
      name: emoji ? `${emoji}${name}` : name || '未命名机制',
      meta,
      lead,
      subs,
      flavors,
      note: '',
    })
  }
  return out
}

/** systemData 的「心」与理智槽也走机制条目，不另开分区。 */
function buildSystemEntries(systemData: Json | undefined, startAt: number): DocEntry[] {
  if (!systemData || typeof systemData !== 'object') return []
  const out: DocEntry[] = []
  let n = startAt
  if (systemData.hasMind && systemData.mind && typeof systemData.mind === 'object') {
    const mind = systemData.mind as Json
    const flavors = splitFlavor(s(mind.effect)).flavors
    const { lead, subs } = splitBody(s(mind.effect))
    n += 1
    out.push({
      badge: badgeOf(n),
      name: `${s(mind.emoji)}${s(mind.name) || '心'}`,
      meta: '心',
      lead,
      subs,
      flavors,
      note: '',
    })
  }
  if (systemData.hasSanity) {
    const lo = systemData.sanityMin ?? -45
    const hi = systemData.sanityMax ?? 45
    const panic = s(systemData.panicType)
    const subs: string[] = []
    for (const [k, label] of [
      ['sanityGainCond', '理智增加'],
      ['sanityLossCond', '理智减少'],
      ['panicLow', '士气低落'],
      ['panicPanic', '陷入恐慌'],
    ] as const) {
      const raw = s(systemData[k])
      if (!raw) continue
      const text = splitFlavor(raw).body
      if (text) subs.push(`**${label}**：${text}`)
    }
    n += 1
    out.push({
      badge: badgeOf(n),
      name: '理智槽',
      meta: `${lo} ~ ${hi}`,
      lead: `恐慌类型 ${panic || '无'}`,
      subs,
      flavors: [],
      note: '',
    })
  }
  return out
}

function formatDiceLine(d: Json): DocDie {
  const specials = diceSpecials(d as never).map((sp) => diceSpecialLabel(sp))
  const effects = diceEffects(d as never)
    .filter((e) => typeof e === 'string' && e.trim())
    .map((e) => s(e))
  return {
    base: s(d.baseType),
    specials,
    range: diceRangeLabel(d as never),
    effects: effects.join('；'),
  }
}

export function buildCards(list: unknown): DocCard[] {
  if (!Array.isArray(list)) return []
  const out: DocCard[] = []
  let n = 0
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const c = raw as Json
    const baseName = s(c.name)
    const dice = (Array.isArray(c.dice) ? c.dice : []).filter((d): d is Json => !!(d && typeof d === 'object'))
    if (!baseName && !dice.length) continue
    const prefix = s(c.prefix)
    const name = prefix && baseName && !baseName.startsWith(prefix) ? prefix + baseName : baseName || '未命名卡牌'
    const cost = c.cost != null && c.cost !== '' ? `${c.cost} 点` : '无费'
    const tags = (Array.isArray(c.tags) ? c.tags : []).filter((t): t is string => typeof t === 'string' && !!t.trim()).map((t) => t.trim())
    const effects: string[] = []
    const flavors: string[] = []
    for (const e of Array.isArray(c.effects) ? c.effects : []) {
      if (typeof e !== 'string' || !e.trim()) continue
      const parts = splitFlavor(e)
      if (parts.body) effects.push(parts.body)
      flavors.push(...parts.flavors)
    }
    const hopeRaw = c.hope
    const hope = hopeRaw && typeof hopeRaw === 'object'
      ? {
          count: s((hopeRaw as Json).count) || '-',
          cost: s((hopeRaw as Json).cost) || '-',
          effect: s((hopeRaw as Json).effect) || '-',
        }
      : undefined
    n += 1
    out.push({
      badge: badgeOf(n),
      name,
      cost,
      type: s(c.type),
      tags,
      effects,
      dice: dice.map(formatDiceLine).filter((d) => d.base || d.specials.length || d.range || d.effects),
      flavors,
      ...(hope ? { hope } : {}),
    })
  }
  return out
}

const CARD_ZONE_LABELS: ReadonlyArray<[string, string, string]> = [
  ['combat', '战斗卡牌', 'COMBAT'],
  ['special', '特殊卡牌', 'SPECIAL'],
  ['ego', 'EGO 卡牌', 'EGO'],
  ['modules', '模组', 'MODULES'],
  ['energy', '能量区', 'ENERGY'],
]

function buildCardSections(cards: Json): DocSection[] {
  const out: DocSection[] = []
  const rendered = new Set<string>()
  for (const [key, title, latin] of CARD_ZONE_LABELS) {
    rendered.add(key)
    const list = buildCards(cards[key])
    if (!list.length) continue
    out.push({ title, latin, entries: [], cards: list })
  }
  for (const [key, value] of Object.entries(cards)) {
    if (rendered.has(key)) continue
    const list = buildCards(value)
    if (!list.length) continue
    out.push({ title: `${key} 卡牌`, latin: key.toUpperCase(), entries: [], cards: list })
  }
  return out
}

// ---------------------------------------------------------------------------
// 扩展字段
// ---------------------------------------------------------------------------

const KNOWN_SHEET_KEYS = new Set([
  'battleSystem', 'romanNum', 'name', 'factions', 'faction',
  'passives', 'mechanisms', 'forms', 'systemData',
  'hp', 'stagger', 'sanity', 'speedMin', 'speedMax', 'weight', 'summonCapacity', 'resist', 'cards',
])

const KNOWN_FORM_KEYS = new Set([
  'name', 'title', 'label', 'hp', 'stagger', 'sanity',
  'speedMin', 'speedMax', 'weight', 'summonCapacity', 'resist', 'attributes', 'cards',
  'systemData', 'passives', 'mechanisms',
])

function collectExtras(container: Json, known: Set<string>): Array<{ key: string; value: string }> {
  const out: Array<{ key: string; value: string }> = []
  for (const [k, v] of Object.entries(container)) {
    if (known.has(k)) continue
    if (v == null || v === '') continue
    if (Array.isArray(v) && !v.length) continue
    if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as Json).length) continue
    out.push({ key: k, value: typeof v === 'object' ? JSON.stringify(v) : String(v) })
  }
  return out
}

// ---------------------------------------------------------------------------
// 组装
// ---------------------------------------------------------------------------

function buildPageMeta(lib: LibrarianLike, sheet: Json, formIdx: number): Array<{ label: string; value: string }> {
  const meta: Array<{ label: string; value: string }> = []

  // 书页名（title）与馆员名（name）是两回事：标题用姓名，书页名单独列一行，
  // 单文件导出时也不至于只剩一个「xx之页」看不出是谁。
  // 「名字 + 之页」这种纯派生写法不重复输出（邵 / 邵之页）。
  const pageTitle = s(lib.title)
  const displayName = s(lib.name)
  if (pageTitle && pageTitle !== displayName) meta.push({ label: '书页', value: pageTitle })

  const attrs = formAttributes(sheet as never, formIdx)
    .map((a) => s(a))
    .filter((a) => a && a !== '无' && a !== '无属性')
  if (attrs.length) meta.push({ label: '形态属性', value: attrs.join(' / ') })

  const factionList = Array.isArray(sheet.factions) ? (sheet.factions as unknown[]).map((f) => s(f)).filter(Boolean) : []
  const single = s(sheet.faction)
  const factions = factionList.length ? factionList : single ? [single] : []
  if (factions.length) meta.push({ label: '阵营', value: factions.join(' · ') })

  if (s(lib.rarity)) meta.push({ label: '稀有度', value: s(lib.rarity) })
  if (lib.stars != null && Number(lib.stars) > 0) meta.push({ label: '星级', value: String(lib.stars) })
  if (lib.hostLibrarianId != null) {
    const host = s(lib.hostName) || (Number(lib.hostLibrarianId) === -1 ? '无固定宿主' : `#${lib.hostLibrarianId}`)
    meta.push({ label: '宿主', value: host })
  }
  return meta
}

/** 送进渲染器的完整文档模型。 */
export function buildLibrarianDoc(lib: LibrarianLike, opts: LibrarianRenderOpts = {}): LibDoc {
  const startIndex = opts.index && opts.index > 0 ? opts.index : 1
  const sheet = parseJson(lib.sheet)

  if (!sheet) {
    return {
      name: s(lib.name) || '未命名',
      pages: [{
        index: roman(startIndex),
        title: s(lib.name) || s(lib.title) || '未命名',
        formName: '',
        formOrdinal: '',
        stats: { head: [], rows: [] },
        resist: { head: [], rows: [] },
        meta: [],
        intro: '（无书页数据）',
        sections: [],
      }],
      extras: [],
    }
  }

  const idToName = new Map<number, string>()
  for (const l of opts.allLibrarians ?? []) idToName.set(Number(l.id), s(l.name))
  const hostName = lib.hostLibrarianId != null ? idToName.get(Number(lib.hostLibrarianId)) : undefined

  const rawForms = Array.isArray(sheet.forms) ? sheet.forms : []
  const forms = rawForms.filter((f): f is Json => !!(f && typeof f === 'object'))
  if (!forms.length) {
    forms.push({
      name: '默认形态',
      hp: sheet.hp,
      stagger: sheet.stagger,
      speedMin: sheet.speedMin,
      speedMax: sheet.speedMax,
      weight: sheet.weight,
      resist: sheet.resist,
      cards: sheet.cards,
    })
  }

  const inherit = isSecondaryUnit(lib) && isInheritingForm(forms[0] as never)
  const pages: DocPage[] = forms.map((form, formIdx) => {
    const formName = s(form.name) || s(form.title) || `形态 ${formIdx + 1}`
    const sections: DocSection[] = []

    const passives = buildPassiveEntries(sheet.passives, formIdx, forms.length)
    if (passives.length) sections.push({ title: '被动能力', latin: 'PASSIVES', entries: passives, cards: [] })

    const mechEntries = buildMechanismEntries(formMechanisms(sheet as never, formIdx) as unknown[])
    const sysEntries = buildSystemEntries(sheet.systemData as Json | undefined, mechEntries.length)
    const mechanisms = [...mechEntries, ...sysEntries]
    if (mechanisms.length) sections.push({ title: '特殊机制', latin: 'MECHANISMS', entries: mechanisms, cards: [] })

    const cards = (form.cards ?? {}) as Json
    if (cards && typeof cards === 'object') sections.push(...buildCardSections(cards))

    return {
      index: roman(startIndex + formIdx),
      // 标题用**馆员姓名**（找人的第一标识）；书页名在 meta 里单列。
      title: formIdx === 0 ? (s(lib.name) || s(lib.title) || '未命名') : `${s(lib.name) || '未命名'} · ${formName}`,
      formName,
      formOrdinal: forms.length > 1 ? roman(formIdx + 1) : '',
      stats: buildStatTable(
        form,
        inherit,
        isSecondaryUnit(lib) && typeof form.summonCapacity === 'number' ? form.summonCapacity : undefined,
      ),
      resist: buildResistTable(form.resist),
      meta: buildPageMeta({ ...lib, hostName }, sheet, formIdx),
      intro: splitFlavor(s(lib.description)).body,
      sections,
    }
  })

  return {
    name: s(lib.name) || '未命名',
    pages,
    extras: collectExtras(sheet, KNOWN_SHEET_KEYS),
  }
}

export { collectExtras, KNOWN_FORM_KEYS, badgeOf }
