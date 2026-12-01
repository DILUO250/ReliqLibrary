/**
 * 一次性审计脚本：统计「迎书楼」数据中被引号包裹、但渲染器查不到格式的词条。
 * 覆盖：常规司书 / 附加单位（继承宿主私人词库）/ 楼层异常实体（情感书页 + EGO 卡）。
 * 判定链与 frontend/src/features/turris/terms/renderer.ts 对齐：
 *   私人词典 → 全局 exact → 全局 loose → 合成词（词缀+词根）。
 * 私人词典来源与 privateTerms.ts 的 collectPrivateTerms 完全一致（本体 + 宿主）。
 * 只读，不写库。
 */
import fs from 'node:fs'
import Database from 'better-sqlite3'
import {
  baseKeyCached,
  exactKeyCached,
  buildLookupMaps,
  matchPrivateTerm,
} from '../frontend/src/features/turris/terms/termKeys'
import { matchCompound, type AffixCandidate } from '../frontend/src/features/turris/terms/compound'
import {
  collectPrivateTerms,
  type PrivateTermSource,
} from '../frontend/src/features/turris/terms/privateTerms'

type Format = { color?: string; bold?: boolean; italic?: boolean }

interface Entry {
  id: number
  name: string
  sectionId: number
  format: Format
}
interface PrivateTerm {
  name: string
  format: Format
}

const db = new Database(process.argv[2] ?? 'backend/data/library.db', { readonly: true })

const sections = db
  .prepare('select id, slug, title, visible from term_sections order by sortOrder, id')
  .all() as { id: number; slug: string; title: string; visible: number }[]
const secById = new Map(sections.map((s) => [s.id, s]))

const rawEntries = db
  .prepare('select id, name, sectionId, format from term_entries order by sortOrder, id')
  .all() as { id: number; name: string; sectionId: number; format: string }[]
const entries: Entry[] = rawEntries.map((e) => {
  let f: Format = {}
  try {
    f = JSON.parse(e.format ?? '{}') as Format
  } catch {
    f = {}
  }
  return { id: e.id, name: e.name, sectionId: e.sectionId, format: f }
})

const maps = buildLookupMaps(entries)
const EXACT_MAP = maps.exact
const LOOSE_MAP = maps.loose

// ---- 合成词索引（与 renderer.rebuildCompoundIndex 同构）----
const roots = new Map<string, Format>()
const mech: AffixCandidate[] = []
const dice: AffixCandidate[] = []
const hidden: string[] = []
const HIDDEN_AFFIX_SECTION = '基础数值'
for (const e of entries) {
  const slug = secById.get(e.sectionId)?.slug ?? ''
  const key = baseKeyCached(e.name)
  if (!key) continue
  if (slug === '基础状态') roots.set(key, e.format)
  else if (slug === '机制类状态') mech.push({ key, kind: 'mech' })
  else if (slug === '基础骰子') dice.push({ key, kind: 'dice' })
  else if (slug === HIDDEN_AFFIX_SECTION) hidden.push(key)
}
const AFFIXES = [...mech, ...dice].sort(
  (a, b) => b.key.length - a.key.length || a.key.localeCompare(b.key),
)
const HIDDEN_AFFIXES = [...new Set(hidden)].sort((a, b) => b.length - a.length || a.localeCompare(b))

function matchHiddenCompound(key: string): string | undefined {
  for (const affix of HIDDEN_AFFIXES) {
    if (key.length <= affix.length || !key.startsWith(affix)) continue
    const rest = key.slice(affix.length)
    if (roots.has(rest)) return rest
  }
  return undefined
}

function resolveCompound(q: string): Format | undefined {
  const key = baseKeyCached(q)
  if (!key) return undefined
  const m = matchCompound(key, AFFIXES, (root) => roots.has(root))
  if (m) return roots.get(m.root)
  const root = matchHiddenCompound(key)
  if (root) return roots.get(root)
  return undefined
}

function resolveTrace(q: string, priv: PrivateTerm[]): { ok: boolean; via: string } {
  if (matchPrivateTerm(q, priv)) return { ok: true, via: 'private' }
  if (EXACT_MAP.get(exactKeyCached(q))) return { ok: true, via: 'exact' }
  if (LOOSE_MAP.get(baseKeyCached(q))) return { ok: true, via: 'loose' }
  if (resolveCompound(q)) return { ok: true, via: 'compound' }
  return { ok: false, via: 'miss' }
}

// ---- 引号切分（与 renderer.findQuotePair 同构）----
const OPENERS = new Set(['\u201C', '"'])
const CLOSERS = new Set(['\u201D', '"'])
const ANY_QUOTE = new Set(['\u201C', '\u201D', '"'])
const QUOTE_SPAN_MAX = 60
const REVERSED_INNER = /^[^\s，。；、：！？,.;:!?“”"]{1,24}$/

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

function quotedSpans(text: string): string[] {
  const out: string[] = []
  let i = 0
  while (i < text.length) {
    if (!ANY_QUOTE.has(text[i]!)) {
      i++
      continue
    }
    const close = findQuotePair(text, i)
    if (close < 0) {
      i++
      continue
    }
    out.push(text.slice(i + 1, close))
    i = close + 1
  }
  return out
}

// ---- 通用盘点 ----
interface Hit {
  term: string
  scope: string
  owner: string
  field: string
  label: string
  sample: string
}
interface TextItem {
  field: string
  label: string
  text: string
}

function cardTexts(card: any, base: string, label: string): TextItem[] {
  const out: TextItem[] = []
  const push = (field: string, lb: string, v: unknown) => {
    if (typeof v === 'string' && v.trim()) out.push({ field, label: lb, text: v })
  }
  for (const [ei, e] of (card?.effects ?? []).entries()) push(`${base}.effects[${ei}]`, label, e)
  for (const [di, d] of (card?.dice ?? []).entries()) {
    for (const [ei, e] of (d?.effects ?? []).entries())
      push(`${base}.dice[${di}].effects[${ei}]`, `${label} 骰子${di + 1}`, e)
  }
  if (card?.hope) push(`${base}.hope.effect`, label, card.hope.effect)
  if (card?.egoPassive) push(`${base}.egoPassive.effect`, label, card.egoPassive.effect)
  return out
}

function librarianTexts(sheet: any): TextItem[] {
  const out: TextItem[] = []
  const push = (field: string, label: string, v: unknown) => {
    if (typeof v === 'string' && v.trim()) out.push({ field, label, text: v })
  }
  for (const [mi, m] of (sheet.mechanisms ?? []).entries())
    push(`mechanisms[${mi}].desc`, `机制「${m?.name ?? '未命名'}」`, m?.desc)
  for (const [pi, p] of (sheet.passives ?? []).entries())
    push(`passives[${pi}].effect`, `被动「${p?.name ?? '未命名'}」`, p?.effect)
  for (const [fi, f] of (sheet.forms ?? []).entries()) {
    const cards = f?.cards ?? {}
    for (const zone of Object.keys(cards)) {
      for (const [ci, c] of (cards[zone] ?? []).entries()) {
        out.push(
          ...cardTexts(c, `forms[${fi}].cards.${zone}[${ci}]`, `卡牌「${c?.name ?? '未命名'}」(${zone})`),
        )
      }
    }
    const sd = f?.systemData
    if (sd) {
      const walk = (obj: any, path: string) => {
        for (const k of Object.keys(obj ?? {})) {
          const v = obj[k]
          if (typeof v === 'string') push(`${path}.${k}`, `${path}.${k}`, v)
          else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, `${path}.${k}`)
        }
      }
      walk(sd, `forms[${fi}].systemData`)
    }
  }
  return out
}

function anomalyTexts(sheet: any): TextItem[] {
  const out: TextItem[] = []
  const push = (field: string, label: string, v: unknown) => {
    if (typeof v === 'string' && v.trim()) out.push({ field, label, text: v })
  }
  for (const [pi, p] of (sheet.pages ?? []).entries()) {
    push(`pages[${pi}].effect`, `书页「${p?.name ?? '未命名'}」`, p?.effect)
    for (const [mi, m] of (p?.mechanisms ?? []).entries())
      push(`pages[${pi}].mechanisms[${mi}].desc`, `书页「${p?.name ?? ''}」机制「${m?.name ?? ''}」`, m?.desc)
  }
  for (const [ci, c] of (sheet.egoCards ?? []).entries()) {
    out.push(...cardTexts(c, `egoCards[${ci}]`, `EGO卡「${c?.name ?? '未命名'}」`))
  }
  return out
}

// 异常实体私人词库：全部书页的机制（FloorDeck privateTermsOf 口径，无宿主概念）
function anomalyPrivate(sheet: any): PrivateTerm[] {
  const list: PrivateTerm[] = []
  for (const p of sheet.pages ?? []) {
    for (const m of p.mechanisms ?? []) {
      if (m?.name && m?.format) list.push({ name: String(m.name).trim(), format: m.format })
    }
  }
  return list
}

const hits: Hit[] = []
const viaCount: Record<string, number> = {}
const viaSamples: Record<string, Set<string>> = { private: new Set(), exact: new Set(), loose: new Set(), compound: new Set(), miss: new Set() }

function scan(scope: string, owner: string, items: TextItem[], priv: PrivateTerm[]): void {
  for (const it of items) {
    for (const q of quotedSpans(it.text)) {
      const r = resolveTrace(q, priv)
      viaCount[r.via] = (viaCount[r.via] ?? 0) + 1
      ;(viaSamples[r.via] ??= new Set()).add(q)
      if (!r.ok) hits.push({ term: q, scope, owner, field: it.field, label: it.label, sample: it.text.slice(0, 120) })
    }
  }
}

// ---------- 1. 司书（含附加单位） ----------
const libs = db
  .prepare('select id, name, floorId, rarity, hostLibrarianId, sheet from librarians order by sortOrder, id')
  .all() as { id: number; name: string; floorId: number | null; rarity: string; hostLibrarianId: number | null; sheet: string }[]
const libById = new Map(libs.map((l) => [l.id, l]))
const parsedSheets = new Map<number, any>()
function sheetOfLib(id: number): any {
  if (parsedSheets.has(id)) return parsedSheets.get(id)
  const row = libById.get(id)
  if (!row) {
    parsedSheets.set(id, null)
    return null
  }
  let s: any = null
  try {
    s = JSON.parse(row.sheet || '{}')
  } catch {
    s = null
  }
  parsedSheets.set(id, s)
  return s
}

let libCount = 0
let extraCount = 0
let extraWithHost = 0
for (const lib of libs) {
  const sheet = sheetOfLib(lib.id)
  if (!sheet) continue
  const isExtra = !!lib.rarity
  if (isExtra) extraCount++
  else libCount++
  const hostSheet = lib.hostLibrarianId != null ? sheetOfLib(lib.hostLibrarianId) : null
  if (isExtra && hostSheet) extraWithHost++
  const priv = collectPrivateTerms(sheet as PrivateTermSource, hostSheet as PrivateTermSource) as PrivateTerm[]
  const scope = isExtra ? '附加单位' : '常规司书'
  const owner = isExtra ? `${lib.name}（${lib.rarity}）` : lib.name
  scan(scope, owner, librarianTexts(sheet), priv)
}

// ---------- 2. 楼层异常实体 ----------
const ents = db
  .prepare('select id, floorId, code, name, sheet from anomaly_entities order by sortOrder, id')
  .all() as { id: number; floorId: number | null; code: string; name: string; sheet: string }[]
let entFail = 0
for (const e of ents) {
  let sheet: any = null
  try {
    sheet = JSON.parse(e.sheet || '{}')
  } catch {
    entFail++
    continue
  }
  scan('异常实体', `${e.code ? e.code + ' ' : ''}${e.name}`, anomalyTexts(sheet), anomalyPrivate(sheet))
}

// ---------- 汇总 ----------
const byTerm = new Map<
  string,
  { count: number; scopes: Set<string>; owners: Set<string>; labels: Set<string>; fields: Set<string>; sample: string }
>()
for (const h of hits) {
  const cur =
    byTerm.get(h.term) ??
    { count: 0, scopes: new Set<string>(), owners: new Set<string>(), labels: new Set<string>(), fields: new Set<string>(), sample: h.sample }
  cur.count++
  cur.scopes.add(h.scope)
  cur.owners.add(h.owner)
  cur.labels.add(`${h.owner}·${h.label}`)
  cur.fields.add(h.field.replace(/\[\d+\]/g, '[]'))
  byTerm.set(h.term, cur)
}

const dictNames = entries.map((e) => e.name)
const rows = [...byTerm.entries()]
  .map(([term, v]) => {
    const near = dictNames.filter(
      (n) => n.includes(term) || term.includes(baseKeyCached(n)) || baseKeyCached(n) === baseKeyCached(term),
    )
    return {
      term,
      count: v.count,
      scopes: [...v.scopes],
      ownerCount: v.owners.size,
      owners: [...v.owners],
      labels: [...v.labels],
      fields: [...v.fields],
      near: near.slice(0, 6),
      sample: v.sample,
    }
  })
  .sort((a, b) => b.count - a.count || b.ownerCount - a.ownerCount || a.term.localeCompare(b.term))

console.log('== 统计口径 ==')
console.log(`常规司书 ${libCount} 名 | 附加单位 ${extraCount} 名（其中继承宿主私人词库 ${extraWithHost} 名）| 异常实体 ${ents.length} 个（解析失败 ${entFail}）`)
console.log('词典词条:', entries.length, '| 分区:', sections.length)
console.log('via 分布:', JSON.stringify(viaCount), '| 去重词数:', Object.fromEntries(Object.entries(viaSamples).map(([k, v]) => [k, v.size])))
console.log('（via=loose 样例）', [...viaSamples.loose!].slice(0, 10).join(' / '))
console.log('（via=compound 样例）', [...viaSamples.compound!].slice(0, 10).join(' / '))
console.log('')
console.log('未收录次数:', hits.length, '| 未收录词条种类:', rows.length)
for (const r of rows) {
  console.log(`- ${r.term} | ${r.count}次 | ${r.scopes.join('/')} | 对象=${r.owners.join('、')} | 疑似候选=${r.near.join(' / ') || '—'}`)
  console.log(`    例句: ${r.sample.replace(/\n/g, ' ')}`)
}

fs.writeFileSync(
  'backend/data/term-audit-uncollected.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      scope: { libCount, extraCount, extraWithHost, entityCount: ents.length, entryCount: entries.length },
      viaCount,
      rows,
      hits,
    },
    null,
    2,
  ),
  'utf8',
)
console.log('\n写出: backend/data/term-audit-uncollected.json')
