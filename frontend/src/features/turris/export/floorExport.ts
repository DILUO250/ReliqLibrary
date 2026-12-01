/**
 * 司书/楼层 Markdown 导出引擎（TS 移植自 `scripts/export_floors.py`，2026-11）。
 *
 * 前端本地生成 + Blob 下载，不依赖 Python 环境；Python 脚本保留为 CLI 工具
 * （已从 `backend/data/` 移到仓库根 `scripts/`，2026-12 数据整理）。
 * 与 Python 版的口径对齐点：
 * - 风味记号剥除（marks.ts 的 FLAVOR_MARK / FLAVOR_BLOCK_OPEN/CLOSE）+ {#hex} → 【色名】；
 * - 多形态被动 shared/variants 投影（口径同 shared/src/index.ts 的 passiveForForm）；
 * - 未知字段兜底输出，防新功能被静默遗漏。
 *
 * 注意：导出的是「给人读的纯文本」，所有 `{#hex}` 染色参数转【色名】标注（同 Python 版）。
 */
import { FLAVOR_BLOCK_MARK, FLAVOR_MARK } from '@rtl/shared'
import type { Librarian } from '@rtl/shared'

const FLAVOR_BLOCK_OPEN = FLAVOR_BLOCK_MARK.open
const FLAVOR_BLOCK_CLOSE = FLAVOR_BLOCK_MARK.close
const FLAVOR_MARK_STR = FLAVOR_MARK.open

// ---------------------------------------------------------------------------
// 常量（与 Python 版同源；改这里要同步那边）
// ---------------------------------------------------------------------------

const KNOWN_SHEET_KEYS = new Set([
  'battleSystem', 'romanNum', 'name', 'factions', 'faction',
  'passives', 'mechanisms', 'forms', 'systemData',
  'hp', 'stagger', 'sanity', 'speedMin', 'speedMax', 'weight', 'resist', 'cards',
  'passiveGroups', 'passiveTabs', 'formPassives', 'passivesByForm',
  'mechanismGroups', 'mechanismTabs', 'formMechanisms', 'mechanismsByForm',
])

const KNOWN_FORM_KEYS = new Set([
  'name', 'title', 'label', 'hp', 'stagger', 'sanity',
  'speedMin', 'speedMax', 'weight', 'resist', 'cards',
  'systemData', 'passives', 'mechanisms',
  'formPassives', 'extraPassives', 'passiveList', 'abilities', 'skills',
  'formMechanisms', 'extraMechanisms', 'mechanismList',
])

const PASSIVE_CANDIDATE_KEYS = ['passives', 'formPassives', 'extraPassives', 'passiveList', 'abilities', 'skills'] as const
const MECHANISM_CANDIDATE_KEYS = ['mechanisms', 'formMechanisms', 'extraMechanisms', 'mechanismList'] as const
const PASSIVE_GROUP_KEYS = ['passiveGroups', 'passiveTabs', 'formPassives', 'passivesByForm'] as const
const MECH_GROUP_KEYS = ['mechanismGroups', 'mechanismTabs', 'formMechanisms', 'mechanismsByForm'] as const

// 书页自带字段（含二级卡牌 cards）。未列出的字段会被「扩展字段（自动兜底）」按 JSON 原样输出。
const PAGE_KNOWN_KEYS = new Set(['name', 'cost', 'effect', 'desc', 'text', 'mechanisms', 'cards'])
const ANOMALY_SHEET_KEYS = new Set(['pages', 'egoCards'])

const CARD_SECTIONS_ORDER: ReadonlyArray<[string, string]> = [
  ['combat', 'COMBAT 战斗卡牌'],
  ['special', 'SPECIAL 特殊卡牌'],
  ['ego', 'EGO 卡牌'],
  ['modules', 'MODULES 模组'],
  ['energy', 'ENERGY 能量区'],
]

const FLAVOR_COLOR_NAMES: Record<string, string> = {
  '#c00000': '血红',
  '#ffd700': '金黄',
  '#ffc0cb': '粉色',
  '#f5f5f5': '灰白',
  '#007fff': '蔚蓝',
  '#9400d3': '紫罗兰',
}

const FLAVOR_COLOR_RE = /^\{#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}/

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>

function safeParse(text: unknown): Json | null {
  if (typeof text !== 'string' || !text) return null
  try {
    const v = JSON.parse(text)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null
  } catch {
    return null
  }
}

function s(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim()
}

function jsonDump(v: unknown): string {
  return JSON.stringify(v, null, 0)
}

/** {#hex} → 【色名】；非预设色用原值标注。只吃开头第一个参数段（与前端同口径）。 */
function colorToMarkdown(inner: string): string {
  const m = FLAVOR_COLOR_RE.exec(inner)
  if (!m) return inner
  const key = `#${m[1]!.toLowerCase()}`
  const label = FLAVOR_COLOR_NAMES[key] ?? `#${m[1]}`
  return `【${label}】${inner.slice(m[0].length)}`
}

function stripPairs(text: string, mark: string, close: string | null): string {
  const out: string[] = []
  let i = 0
  for (;;) {
    const j = text.indexOf(mark, i)
    if (j < 0) { out.push(text.slice(i)); break }
    const k = close === null ? text.indexOf(mark, j + mark.length) : text.indexOf(close, j + mark.length)
    if (k < 0) { out.push(text.slice(i)); break } // 未闭合：原样保留
    const end = k + (close === null ? mark.length : close.length)
    let inner = text.slice(j + mark.length, k)
    if (FLAVOR_COLOR_RE.exec(inner)) inner = colorToMarkdown(inner)
    out.push(text.slice(i, j), inner)
    i = end
  }
  return out.join('')
}

/** 剥风味记号；{#hex} 转【色名】保留颜色信息。 */
export function stripFlavor(text: string): string {
  if (!text) return text
  const t = text.trim()
  // 整段短风味
  if (t.startsWith(FLAVOR_MARK_STR) && t.endsWith(FLAVOR_MARK_STR) && t.length >= FLAVOR_MARK_STR.length * 2) {
    const inner = t.slice(FLAVOR_MARK_STR.length, -FLAVOR_MARK_STR.length)
    if (!inner.includes(FLAVOR_MARK_STR)) return colorToMarkdown(inner)
  }
  // 整段长风味
  if (t.startsWith(FLAVOR_BLOCK_OPEN) && t.endsWith(FLAVOR_BLOCK_CLOSE)) {
    const inner = t.slice(FLAVOR_BLOCK_OPEN.length, -FLAVOR_BLOCK_CLOSE.length).trim()
    if (!inner.includes(FLAVOR_BLOCK_OPEN) && !inner.includes(FLAVOR_BLOCK_CLOSE)) {
      return colorToMarkdown(inner)
    }
  }
  return stripPairs(stripPairs(t, FLAVOR_MARK_STR, null), FLAVOR_BLOCK_OPEN, FLAVOR_BLOCK_CLOSE)
}

/** 多行文本：首行顶格，续行缩进（保 Markdown 列表不截断）。 */
function formatMultiline(text: string, indent = '  '): string {
  if (!text) return ''
  const lines = String(text).trim().split('\n').map((ln) => ln.replace(/\s+$/, ''))
  if (lines.length <= 1) return lines[0] ?? ''
  return lines[0] + '\n' + lines.slice(1).filter((ln) => ln).map((ln) => indent + ln).join('\n')
}

function formatResist(resist: unknown): string {
  if (!resist || typeof resist !== 'object') return ''
  const r = resist as Json
  const parts: string[] = []
  const phys = (r.physic ?? {}) as Json
  const chaos = (r.chaos ?? {}) as Json
  if (Object.keys(phys).length) {
    parts.push(`物理(斩:${phys.slash ?? '-'} / 突:${phys.pierce ?? '-'} / 打:${phys.strike ?? '-'})`)
  }
  if (Object.keys(chaos).length) {
    parts.push(`失衡(斩:${chaos.slash ?? '-'} / 突:${chaos.pierce ?? '-'} / 打:${chaos.strike ?? '-'})`)
  }
  return parts.join(' | ')
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim()
}

// ---------------------------------------------------------------------------
// 卡牌 / 骰子 / 机制 / 被动
// ---------------------------------------------------------------------------

function formatDice(diceList: unknown): string {
  if (!Array.isArray(diceList) || !diceList.length) return ''
  const formatted: string[] = []
  for (const raw of diceList) {
    if (!raw || typeof raw !== 'object') continue
    const d = raw as Json
    const baseType = s(d.baseType)
    const specialType = s(d.specialType)
    const rmin = d.rangeMin as number | undefined
    const rmax = d.rangeMax as number | undefined
    const effects = (Array.isArray(d.effects) ? d.effects : [])
      .filter((e): e is string => typeof e === 'string' && !!e.trim())
      .map((e) => e.trim())
    if (!baseType && !specialType && rmin == null && rmax == null && !effects.length) continue
    const dtype = baseType && specialType ? `${baseType}/${specialType}` : baseType || specialType || '未标注类型'
    const head = rmin != null || rmax != null
      ? `[${dtype} ${rmin ?? '?'}-${rmax ?? '?'}]`
      : `[${dtype}]`
    formatted.push(`${head} ${effects.join(' ')}`.trim())
  }
  return formatted.join(' | ')
}

/** 整行是否纯风味（口径同卡面脚注 extractFlavorEffects：闭合后无尾随字符）。 */
function wholeFlavorLine(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (t.startsWith(FLAVOR_MARK_STR)) {
    const end = t.indexOf(FLAVOR_MARK_STR, FLAVOR_MARK_STR.length)
    return end >= 0 && end + FLAVOR_MARK_STR.length === t.length && !/[\n\r]/.test(t.slice(FLAVOR_MARK_STR.length, end))
  }
  if (t.startsWith(FLAVOR_BLOCK_OPEN)) {
    const end = t.lastIndexOf(FLAVOR_BLOCK_CLOSE)
    return end >= 0 && end + FLAVOR_BLOCK_CLOSE.length === t.length
  }
  return false
}

function formatCard(card: Json): string {
  const prefix = s(card.prefix)
  const name = s(card.name) || '未命名卡牌'
  const fullName = !prefix || name.startsWith(prefix) ? name : prefix + name

  const cost = card.cost
  const costStr = cost != null && cost !== '' ? `${cost}费` : '无费'
  const ctype = s(card.type)
  const tags = (Array.isArray(card.tags) ? card.tags : []).filter((t): t is string => typeof t === 'string' && !!t.trim())
  const meta = [ctype, tags.join(' ')].filter(Boolean).join(' ')

  const effects = (Array.isArray(card.effects) ? card.effects : []).filter((e): e is string => typeof e === 'string' && !!e.trim())
  const rules: string[] = []
  const flavors: string[] = []
  for (const e of effects) (wholeFlavorLine(e) ? flavors : rules).push(e)
  const effStr = formatMultiline(rules.map(stripFlavor).join('；'))

  const hope = card.hope as Json | undefined
  let hopeStr = ''
  if (hope && typeof hope === 'object' && ['count', 'cost', 'effect'].some((k) => hope[k] != null && hope[k] !== '' && hope[k] !== 0)) {
    hopeStr = ` 【望: 上限${hope.count ?? '-'} | 消耗:${hope.cost ?? '-'} | 效果:${stripFlavor(String(hope.effect ?? '-'))}】`
  }

  const diceStr = formatDice(card.dice)
  let line = `- **${fullName}** (${costStr} / ${meta}): ${effStr}${hopeStr}`
  if (diceStr) line += ` || 骰子: ${diceStr}`
  for (const fv of flavors) {
    const inner = stripFlavor(fv).trim()
    if (!inner) continue
    if (inner.includes('\n')) line += `\n  - 🗨️ *${formatMultiline(inner, '      ')}*`
    else line += `\n  - 🗨️ *${inner}*`
  }
  return line
}

function formatMechanism(m: Json, contIndent = '  '): string {
  const mname = s(m.name) || '未命名机制'
  const mtype = s(m.type)
  const mstack = s(m.stack)
  const emoji = s(m.emoji)
  const mdesc = formatMultiline(stripFlavor(s(m.desc) || s(m.effect)), contIndent)
  const tagParts = [mtype, mstack ? `层数:${mstack}` : ''].filter(Boolean)
  const tagStr = tagParts.length ? ` (${tagParts.join(' / ')})` : ''
  const label = emoji ? `${emoji} **${mname}**` : `**${mname}**`
  return `- ${label}${tagStr}: ${mdesc}`.replace(/\s+$/, '')
}

function collectFromKeys(container: Json, keys: readonly string[]): unknown[] {
  const items: unknown[] = []
  for (const k of keys) {
    const val = container[k]
    if (Array.isArray(val)) items.push(...val)
    else if (val && typeof val === 'object' && !Array.isArray(val) && Object.keys(val as Json).length) {
      items.push({ name: k, items: Object.values(val as Json) })
    }
  }
  return items
}

function entryHasContent(d: Json, fields: readonly string[]): boolean {
  for (const k of fields) {
    const v = d[k]
    if (typeof v === 'string' && v.trim()) return true
    if (Array.isArray(v) && v.length) return true
    // 只算「非数组的对象」：空数组/空对象都不算内容（Python 版 v not in (None,'',[],{}) 语义）
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v as Json).length > 0) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// 被动渲染（shared/variants 投影）
// ---------------------------------------------------------------------------

interface NormPassive {
  name: string
  effect: string
  formTag: string
  shared: boolean
  variants: Array<{ name: string; effect: string }>
  origin: 'shared' | 'base' | 'variant' | 'fallback'
}

function normalizePassive(p: unknown): { name: string; effect: string; formTag: string; shared: boolean; variants: Array<{ name: string; effect: string }> } | null {
  if (typeof p === 'string' && p.trim()) {
    return { name: '被动', effect: p.trim(), formTag: '', shared: false, variants: [] }
  }
  if (!p || typeof p !== 'object') return null
  const d = p as Json
  const name = s(d.name) || s(d.title)
  const effect = stripFlavor(s(d.effect) || s(d.desc) || s(d.description) || s(d.text)).trim()
  if (!name && !effect) return null
  const formTag = d.formName ?? d.form ?? d.formIndex
  const tagStr = formTag != null && formTag !== '' ? ` [形态:${formTag}]` : ''
  const variants: Array<{ name: string; effect: string }> = []
  if (Array.isArray(d.variants)) {
    for (const v of d.variants) {
      if (v && typeof v === 'object') {
        const vd = v as Json
        variants.push({ name: s(vd.name), effect: stripFlavor(s(vd.effect) || s(vd.desc) || s(vd.text)).trim() })
      } else if (typeof v === 'string' && v.trim()) {
        variants.push({ name: '', effect: v.trim() })
      }
    }
  }
  return { name: name || '未命名被动', effect, formTag: tagStr, shared: !!d.shared, variants }
}

/** 与 shared/src/index.ts passiveForForm 同口径：shared 或形态 1 用本体，第 N 形态取 variants[N-2]。 */
function resolvePassiveForForm(item: unknown, formIdx: number): NormPassive | null {
  const norm = normalizePassive(item)
  if (!norm) return null
  if (norm.shared || formIdx <= 0) {
    return { ...norm, origin: norm.shared ? 'shared' : 'base' }
  }
  const idx = formIdx - 1
  if (idx < norm.variants.length) {
    const v = norm.variants[idx]!
    return { name: v.name || norm.name, effect: v.effect || norm.effect, formTag: '', shared: false, variants: norm.variants, origin: 'variant' }
  }
  return { ...norm, shared: false, formTag: '', origin: 'fallback' }
}

interface RenderPassivesOpts {
  heading: string
  formIdx?: number
  formTotal?: number
  formNames?: string[]
  showVariants?: boolean
}

function renderPassives(lines: string[], passives: unknown, opts: RenderPassivesOpts): void {
  const { heading, formIdx = 0, formTotal = 1, formNames = [], showVariants = false } = opts
  if (!passives) return
  if (passives && typeof passives === 'object' && !Array.isArray(passives)) {
    for (const [gk, gv] of Object.entries(passives as Json)) {
      renderPassives(lines, gv, { ...opts, heading: `${heading}（${gk}）` })
    }
    return
  }
  if (!Array.isArray(passives)) return

  const valid: NormPassive[] = []
  const nestedGroups: Array<[string, unknown[]]> = []
  for (const item of passives) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const d = item as Json
      const gl = ['passives', 'items', 'list'].map((k) => d[k]).find((v) => Array.isArray(v))
      if (gl) {
        nestedGroups.push([s(d.formName) || s(d.name) || s(d.title) || '分组', gl as unknown[]])
        continue
      }
    }
    const norm = resolvePassiveForForm(item, formIdx)
    if (norm) valid.push(norm)
  }

  if (valid.length) {
    lines.push(heading)
    for (const p of valid) {
      const tags: string[] = []
      if (p.shared) tags.push('共享·全形态')
      else if (p.origin === 'variant') {
        const src = formIdx < formNames.length ? formNames[formIdx] : ''
        tags.push(`形态变体${src ? `（${src}）` : ''}`)
      } else if (p.origin === 'fallback' && formTotal > 1) tags.push('未单独定义·沿用默认')
      const tagStr = tags.length ? ` [${tags.join(' / ')}]` : ''
      lines.push(`- **${p.name}**${tagStr}${p.formTag}: ${formatMultiline(p.effect)}`.replace(/\s+$/, ''))

      if (showVariants && p.shared) continue
      if (showVariants && p.variants.length) {
        p.variants.forEach((v, vi) => {
          const src = vi < formNames.length ? formNames[vi] : `形态 ${vi + 2}`
          lines.push(`  - 形态 ${vi + 2}（${src}）**${v.name || p.name}**: ${formatMultiline(v.effect)}`.replace(/\s+$/, ''))
        })
      }
    }
  }
  for (const [gname, glist] of nestedGroups) {
    renderPassives(lines, glist, { ...opts, heading: `${heading}（${gname}）` })
  }
}

function renderMechanisms(lines: string[], mechanisms: unknown, heading = '### 特殊机制'): void {
  if (!mechanisms) return
  if (mechanisms && typeof mechanisms === 'object' && !Array.isArray(mechanisms)) {
    for (const [gk, gv] of Object.entries(mechanisms as Json)) {
      renderMechanisms(lines, gv, `${heading}（${gk}）`)
    }
    return
  }
  if (!Array.isArray(mechanisms)) return
  const valid = mechanisms.filter((m): m is Json => !!(m && typeof m === 'object' && (s((m as Json).name) || s((m as Json).desc) || s((m as Json).effect))))
  if (!valid.length) return
  lines.push(heading)
  for (const m of valid) lines.push(formatMechanism(m))
}

function renderUnknownFields(lines: string[], container: Json, knownKeys: Set<string>, heading: string): void {
  const extras: Json = {}
  for (const [k, v] of Object.entries(container)) {
    if (knownKeys.has(k)) continue
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue
    if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as Json).length) continue
    extras[k] = v
  }
  if (!Object.keys(extras).length) return
  lines.push(heading)
  for (const [k, v] of Object.entries(extras)) {
    if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && ('effect' in x || 'desc' in x))) {
      renderPassives(lines, v, { heading: `##### 未归类列表字段: \`${k}\``, showVariants: true })
    } else {
      lines.push(`- **\`${k}\`**: ${jsonDump(v)}`)
    }
  }
}

function renderSystemData(sysData: unknown): string[] {
  if (!sysData || typeof sysData !== 'object') return []
  const sd = sysData as Json
  const out: string[] = []
  const attrs = (Array.isArray(sd.attributes) ? sd.attributes : []).filter(Boolean) as string[]
  const flags: string[] = []
  if (attrs.length) flags.push(`属性: ${attrs.join(', ')}`)
  if (sd.hasEgo) {
    if (sd.egoManifest) flags.push(`绽放EGO: ${sd.egoManifest}`)
    if (sd.distortionName) flags.push(`扭曲: ${sd.distortionName}`)
  } else if (sd.distortionName) {
    flags.push(`扭曲: ${sd.distortionName}`)
  }
  if (flags.length) out.push('- **系统特性**: ' + flags.join(' | '))

  if (sd.hasMind && sd.mind && typeof sd.mind === 'object') {
    const mind = sd.mind as Json
    const mname = s(mind.name) || '心'
    const emoji = s(mind.emoji)
    const label = emoji ? `${emoji} **${mname}**` : `**${mname}**`
    const meff = formatMultiline(stripFlavor(s(mind.effect)), '  ')
    out.push(meff ? `- ${label}: ${meff}`.replace(/\s+$/, '') : `- ${label}`)
  }

  if (sd.hasSanity) {
    const sMin = sd.sanityMin ?? -45
    const sMax = sd.sanityMax ?? 45
    const pType = s(sd.panicType)
    out.push(`- **理智槽** (${sMin} ~ ${sMax}) | 恐慌类型: ${pType || '无'}`)
    if (sd.sanityGainCond) out.push(`  - 理智增加: ${stripFlavor(String(sd.sanityGainCond))}`)
    if (sd.sanityLossCond) out.push(`  - 理智减少: ${stripFlavor(String(sd.sanityLossCond))}`)
    if (sd.panicLow) out.push(`  - 士气低落: ${String(sd.panicLow).replace(/\n/g, ' / ')}`)
    if (sd.panicPanic) out.push(`  - 陷入恐慌: ${String(sd.panicPanic).replace(/\n/g, ' / ')}`)
  }
  return out
}

// ---------------------------------------------------------------------------
// 司书 / 异常实体 / 楼层渲染
// ---------------------------------------------------------------------------

/** 异常实体渲染输入（与 librarians 表的通用行结构对齐的最小字段）。 */
export interface AnomalyLike {
  id: number | string
  code?: string | null
  name?: string | null
  sheet?: string | null
}

export interface LibrarianLike extends Omit<Librarian, 'sheet'> {
  sheet?: string | null
}

function renderAnomalyEntity(entity: AnomalyLike): string {
  const code = s(entity.code)
  const name = s(entity.name) || '未命名实体'
  const lines = [`### ${[code, name].filter(Boolean).join(' ')}`]
  const sheet = safeParse(entity.sheet)
  if (!sheet || !Object.keys(sheet).length) {
    lines.push('- *(无书页数据)*')
    return lines.join('\n')
  }
  const pages = (Array.isArray(sheet.pages) ? sheet.pages : []).filter(
    (p): p is Json => !!(p && typeof p === 'object' && entryHasContent(p as Json, ['name', 'effect', 'desc', 'text', 'mechanisms', 'cards'])),
  )
  if (pages.length) {
    lines.push('#### 书页')
    for (const p of pages) {
      const pname = s(p.name) || '未命名书页'
      const cost = p.cost
      const costStr = cost != null && cost !== '' ? `${cost}` : '无费'
      const eff = formatMultiline(stripFlavor(s(p.effect) || s(p.desc) || s(p.text)))
      const head = `- **${pname}** (${costStr})`
      lines.push(eff ? `${head}: ${eff}`.replace(/\s+$/, '') : head)
      for (const m of Array.isArray(p.mechanisms) ? p.mechanisms : []) {
        if (m && typeof m === 'object' && (s((m as Json).name) || s((m as Json).desc) || s((m as Json).effect))) {
          lines.push('  ' + formatMechanism(m as Json, '    '))
        }
      }
      // 二级卡牌：书页效果产出的附加卡牌（与 EGO 卡牌同一套 formatCard）
      const pageCards = (Array.isArray(p.cards) ? p.cards : []).filter(
        (c): c is Json => !!(c && typeof c === 'object' && entryHasContent(c as Json, ['name', 'effects', 'dice', 'tags'])),
      )
      for (const c of pageCards) lines.push('  ' + formatCard(c).replace(/\n/g, '\n  '))
      const extras: Json = {}
      for (const [k, v] of Object.entries(p)) {
        if (PAGE_KNOWN_KEYS.has(k)) continue
        if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as Json).length)) continue
        extras[k] = v
      }
      for (const [k, v] of Object.entries(extras)) lines.push(`  - **\`${k}\`**: ${jsonDump(v)}`)
    }
  }

  const egoCards = (Array.isArray(sheet.egoCards) ? sheet.egoCards : []).filter((c): c is Json => {
    if (!c || typeof c !== 'object') return false
    const d = c as Json
    if (entryHasContent(d, ['name', 'effects', 'dice', 'tags'])) return true
    const ep = d.egoPassive
    if (!(ep && typeof ep === 'object' && entryHasContent(ep as Json, ['name', 'effect']))) return false
    return !!(s((ep as Json).name) || s((ep as Json).effect))
  })
  if (egoCards.length) {
    lines.push('#### EGO 卡牌')
    for (const c of egoCards) {
      lines.push(formatCard(c))
      const ep = c.egoPassive as Json | undefined
      if (ep && typeof ep === 'object' && (s(ep.name) || s(ep.effect))) {
        const pname = s(ep.name) || '未命名被动'
        const peff = formatMultiline(stripFlavor(s(ep.effect)), '    ')
        lines.push(`  - **EGO 被动 · ${pname}**: ${peff}`.replace(/\s+$/, ''))
      }
    }
  }

  const extras: Json = {}
  for (const [k, v] of Object.entries(sheet)) {
    if (ANOMALY_SHEET_KEYS.has(k)) continue
    if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as Json).length)) continue
    extras[k] = v
  }
  if (Object.keys(extras).length) {
    lines.push('#### 扩展字段（自动兜底）')
    for (const [k, v] of Object.entries(extras)) lines.push(`- **\`${k}\`**: ${jsonDump(v)}`)
  }
  return lines.join('\n')
}

function renderLibrarian(row: LibrarianLike, idToName: Map<number, string>): string {
  const lines: string[] = []
  const name = s(row.name) || '未命名'
  const title = s(row.title)
  lines.push(title ? `## ${name} — ${title}` : `## ${name}`)

  const metaParts: string[] = []
  if (row.affiliation) metaParts.push(`**归属/阵营**: ${row.affiliation}`)
  if (row.role) metaParts.push(`**身份**: ${row.role}`)
  if (row.status) metaParts.push(`**状态**: ${row.status}`)
  if (row.rarity) metaParts.push(`**稀有度**: ${row.rarity}`)
  if (row.stars) metaParts.push(`**星级**: ${row.stars}`)
  if (row.hostLibrarianId != null) {
    const hostName = idToName.get(row.hostLibrarianId as number) ?? `ID:${row.hostLibrarianId}`
    metaParts.push(`**关联宿主**: ${hostName}`)
  }
  if (metaParts.length) lines.push('- ' + metaParts.join(' | '))
  if (row.description) lines.push(`- **简介**: ${String(row.description).trim()}`)

  const sheet = safeParse(row.sheet)
  if (!sheet || !Object.keys(sheet).length) {
    lines.push('- *(无 sheet 战斗数据)*')
    return lines.join('\n')
  }

  const defaultForm = (): Json => ({
    name: '默认形态',
    hp: sheet.hp ?? 0,
    stagger: sheet.stagger ?? 0,
    sanity: sheet.sanity ?? 0,
    speedMin: sheet.speedMin ?? 0,
    speedMax: sheet.speedMax ?? 0,
    weight: sheet.weight ?? '-',
    resist: sheet.resist ?? {},
    cards: sheet.cards ?? {},
  })
  let rawForms = Array.isArray(sheet.forms) && sheet.forms.length ? sheet.forms : [defaultForm()]
  let forms = rawForms.filter((f): f is Json => !!(f && typeof f === 'object'))
  if (!forms.length) { rawForms = [defaultForm()]; forms = rawForms }
  const formNames = forms.map((f, i) => s(f.name) || s(f.title) || s(f.label) || `形态 ${i + 1}`)
  const formTotal = forms.length

  lines.push(...renderSystemData(sheet.systemData))
  if (formTotal > 1) {
    lines.push(`- **形态数**: ${formTotal}（${formNames.join(' / ')}）`)
    lines.push('  - 被动能力按形态投影：`shared` 全形态共用；其余第 N 形态取 `variants[N-2]`，详见各形态小节。')
  }

  if (formTotal <= 1) {
    renderPassives(lines, sheet.passives, { heading: '### 被动能力', formIdx: 0, formTotal, formNames })
  }
  for (const gk of PASSIVE_GROUP_KEYS) {
    if (sheet[gk]) renderPassives(lines, sheet[gk], { heading: `### 被动能力（${gk}）`, formIdx: 0, formTotal, formNames, showVariants: true })
  }
  // 顶层 sheet.mechanisms 是 migrate:forms 前的老存储（活数据在 forms[i].mechanisms，
  // 编辑器只写 form 侧）。只有当全部形态都没有机制数组时才输出顶层（老数据兜底），
  // 否则跳过——避免导出「特殊机制 / 形态专属机制」双轨且内容不同步的僵尸区块。
  const anyFormMechanisms = forms.some((f) => Array.isArray(f.mechanisms) && f.mechanisms.length > 0)
  if (!anyFormMechanisms) {
    renderMechanisms(lines, sheet.mechanisms)
  }
  for (const gk of MECH_GROUP_KEYS) {
    if (sheet[gk]) renderMechanisms(lines, sheet[gk], `### 特殊机制（${gk}）`)
  }
  renderUnknownFields(lines, sheet, KNOWN_SHEET_KEYS, '### 扩展字段（自动兜底）')

  forms.forEach((form, idx) => {
    const formIdx = idx
    const fname = formNames[formIdx]!
    const resistStr = formatResist(form.resist)
    lines.push(formTotal > 1 ? `### 形态 ${idx + 1}/${formTotal}：${fname}` : `### 面板与卡组（${fname}）`)
    let panelLine = `- **基础面板**: HP: ${form.hp ?? 0} | 失衡: ${form.stagger ?? 0} | 速度: ${form.speedMin ?? 0}-${form.speedMax ?? 0} | 重量: ${form.weight ?? '-'}`
    if (resistStr) panelLine += ` | ${resistStr}`
    lines.push(panelLine)
    if (form.systemData) lines.push(...renderSystemData(form.systemData))

    if (formTotal > 1) {
      renderPassives(lines, sheet.passives, { heading: '#### 被动能力', formIdx, formTotal, formNames })
    }
    renderPassives(lines, collectFromKeys(form, PASSIVE_CANDIDATE_KEYS), { heading: '#### 形态自定义被动', formIdx: 0, formTotal, formNames, showVariants: true })
    renderMechanisms(lines, collectFromKeys(form, MECHANISM_CANDIDATE_KEYS), '#### 形态专属机制')
    renderUnknownFields(lines, form, KNOWN_FORM_KEYS, '#### 形态扩展字段（自动兜底）')

    const cards = (form.cards ?? {}) as Json
    if (cards && typeof cards === 'object') {
      const renderedKeys = new Set<string>()
      for (const [key, label] of CARD_SECTIONS_ORDER) {
        renderedKeys.add(key)
        const clist = cards[key]
        if (Array.isArray(clist) && clist.length) {
          lines.push(`#### ${label}`)
          for (const c of clist) if (c && typeof c === 'object') lines.push(formatCard(c as Json))
        }
      }
      for (const [key, clist] of Object.entries(cards)) {
        if (renderedKeys.has(key) || !Array.isArray(clist) || !clist.length) continue
        lines.push(`#### ${key.toUpperCase()} 卡牌`)
        for (const c of clist) if (c && typeof c === 'object') lines.push(formatCard(c as Json))
      }
    }
  })
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// 公共入口
// ---------------------------------------------------------------------------

export interface FloorExportInput {
  code: string
  name: string
  latinName?: string | null
  battleSystem?: string | null
  theme?: string | null
  /** 楼层元素属性（Floor.attributes 的 string[] 形态；导出时序列化为 JSON 行） */
  attributes?: string[] | string | null
  description?: string | null
  librarians: LibrarianLike[]
  anomalies: AnomalyLike[]
}

/** 导出单楼层 Markdown（口径同 Python 版：楼层头 + 司书们 + 异常实体小节）。 */
export function renderFloorMarkdown(floor: FloorExportInput): string {
  const latin = s(floor.latinName)
  let attrs: unknown = []
  try {
    if (Array.isArray(floor.attributes)) attrs = floor.attributes
    else if (typeof floor.attributes === 'string' && floor.attributes) attrs = JSON.parse(floor.attributes)
  } catch { attrs = [] }
  const lines = [
    `# ${floor.code} ${floor.name}${latin ? ` (${latin})` : ''}`,
    `- **战斗系统**: ${floor.battleSystem ?? ''}`,
    `- **主题**: ${floor.theme ?? ''}`,
    `- **属性**: ${jsonDump(attrs)}`,
    `- **简介**: ${s(floor.description)}`,
    '',
    '---',
    '',
  ]
  const idToName = new Map(floor.librarians.map((l) => [l.id as number, s(l.name)]))
  for (const lib of floor.librarians) {
    lines.push(renderLibrarian(lib, idToName))
    lines.push('', '---', '')
  }
  if (floor.anomalies.length) {
    lines.push('## 异常实体', '')
    for (const ent of floor.anomalies) {
      lines.push(renderAnomalyEntity(ent))
      lines.push('', '---', '')
    }
  }
  return lines.join('\n')
}

/** 导出单名司书 Markdown（个人导出：无楼层头，无异常实体）。 */
export function renderLibrarianMarkdown(lib: LibrarianLike, allLibrarians: LibrarianLike[]): string {
  const idToName = new Map(allLibrarians.map((l) => [l.id as number, s(l.name)]))
  return renderLibrarian(lib, idToName)
}

/** 浏览器端触发 .md 下载。 */
export function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${sanitizeFilename(filename)}.md`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
