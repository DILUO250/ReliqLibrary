/**
 * 一次性迁移：旧引注 → 三重记号；旧连携/二元性行 → 特殊区块。
 *
 * 默认 dry-run（只统计、不写库）：
 *   npm run migrate:marks
 * 确认后写库（先备份 library.db，再写，再导出快照）：
 *   npm run migrate:marks -- --apply
 *
 * 只改渲染层文本（效果/骰子/望/被动/机制/心），不动结构、不动词条。
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DB_PATH } from '../../config/index.js'
import { closeDb, getDb } from '../../db/index.js'
import { exportSnapshot } from '../../db/seedExport.js'
import { parseCardZones } from '@rtl/shared'

const APPLY = process.argv.includes('--apply')

type Sheet = Record<string, unknown>
type Card = {
  name?: string
  effects?: string[]
  tags?: string[]
  dice?: Array<{ effects?: string[]; effect?: string }>
  hope?: { effect?: string }
}

const MARKS: Record<string, [string, string]> = {
  card: ['『『『', '』』』'],
  unit: ['「「「', '」」」'],
  passive: ['〈〈〈', '〉〉〉'],
  faction: ['【【【', '】】】'],
}

const FACTIONS = new Set([
  '黑兽', '齿轮信徒', '齿轮教徒', '八大主厨', '魔物', '亡灵', '魔族', '苍蝇', '蜚蠊', '剧毒',
  '旧伞', '血爆', '脑叶公司', '黑云会', '鸿园', '楔子事务所', '八点半马戏团', 'N公司狂信徒', '人类',
])

const CARDS = new Set<string>()
const UNITS = new Set<string>()
const PASSIVES = new Set<string>()
const TERMS = new Set<string>()

const unknown = new Map<string, number>()
const converted: Record<string, number> = { card: 0, unit: 0, passive: 0, faction: 0, term: 0 }
const zonesMade = { link: 0, duality: 0 }
const skippedZones: string[] = []
const orphanLegacy: string[] = []
let cardsScanned = 0
let cardsChanged = 0

function asSheet(raw: string | null): Sheet | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as Sheet
  } catch {
    return null
  }
}

function cardsOf(sheet: Sheet): Card[] {
  const out: Card[] = []
  const forms = Array.isArray(sheet.forms) ? sheet.forms : []
  for (const form of forms as Array<Record<string, unknown>>) {
    const cards = form.cards as Record<string, unknown> | undefined
    if (!cards) continue
    for (const list of Object.values(cards)) {
      if (Array.isArray(list)) out.push(...(list as Card[]))
    }
  }
  return out
}

function passiveNamesOf(sheet: Sheet): string[] {
  const list = Array.isArray(sheet.passives) ? (sheet.passives as Array<{ name?: string }>) : []
  return list.map((p) => (p.name ?? '').trim()).filter(Boolean)
}

function buildIndexes(): void {
  const db = getDb()
  const libs = db.prepare('SELECT name, title, sheet FROM librarians').all() as Array<{ name: string; title: string; sheet: string | null }>
  const entities = db.prepare('SELECT name, sheet FROM anomaly_entities').all() as Array<{ name: string; sheet: string | null }>
  for (const l of libs) {
    UNITS.add(l.name)
    const t = (l.title || '').replace(/之页$/, '').trim()
    if (t) UNITS.add(`${t} ${l.name}`)
    const sheet = asSheet(l.sheet)
    if (!sheet) continue
    for (const c of cardsOf(sheet)) if (c.name) CARDS.add(c.name)
    for (const p of passiveNamesOf(sheet)) PASSIVES.add(p)
  }
  for (const e of entities) {
    const sheet = asSheet(e.sheet)
    if (!sheet) continue
    for (const c of cardsOf(sheet)) if (c.name) CARDS.add(c.name)
  }
  const terms = db.prepare('SELECT name FROM term_entries').all() as Array<{ name: string }>
  for (const t of terms) if (t.name) TERMS.add(t.name)
}

function classify(name: string): keyof typeof MARKS | 'term' | null {
  if (CARDS.has(name)) return 'card'
  if (UNITS.has(name)) return 'unit'
  if (PASSIVES.has(name)) return 'passive'
  if (FACTIONS.has(name)) return 'faction'
  if (TERMS.has(name)) return 'term'
  return null
}

function convertRefs(text: string): string {
  if (!text) return text
  const stash: string[] = []
  let s = text.replace(/『『『[\s\S]*?』』』|「「「[\s\S]*?」」」|〈〈〈[\s\S]*?〉〉〉|【【【[\s\S]*?】】】/g, (m) => {
    stash.push(m)
    return `\u0001${stash.length - 1}\u0001`
  })
  s = s.replace(/【([^】\n]+)】|<([^>\n]+)>/g, (m, a: string | undefined, b: string | undefined) => {
    const v = (a ?? b ?? '').trim()
    const k = classify(v)
    if (!k) {
      unknown.set(v, (unknown.get(v) ?? 0) + 1)
      return m
    }
    converted[k] = (converted[k] ?? 0) + 1
    return k === 'term' ? `“${v}”` : MARKS[k]![0] + v + MARKS[k]![1]
  })
  s = s.replace(/(?<!『)『([^『』\n]+)』(?!』)/g, (m, x: string) => {
    const v = x.trim()
    const k = classify(v)
    if (!k) return m
    converted[k] = (converted[k] ?? 0) + 1
    return k === 'term' ? `“${v}”` : MARKS[k]![0] + v + MARKS[k]![1]
  })
  s = s.replace(/(?<!「)「([^「」\n]+)」(?!」)/g, (m, x: string) => {
    const v = x.trim()
    if (classify(v) !== 'unit') return m
    converted.unit = (converted.unit ?? 0) + 1
    return MARKS.unit![0] + v + MARKS.unit![1]
  })
  s = s.replace(/(?<!〈)〈([^〈〉\n]+)〉(?!〉)/g, (m, x: string) => {
    const v = x.trim()
    if (classify(v) !== 'passive') return m
    converted.passive = (converted.passive ?? 0) + 1
    return MARKS.passive![0] + v + MARKS.passive![1]
  })
  s = s.replace(/｢([^｣]{1,40})｣/g, (m, x: string) => {
    const v = x.trim()
    if (!classify(v)) return m
    converted.term = (converted.term ?? 0) + 1
    return `“${v}”`
  })
  return s.replace(/\u0001(\d+)\u0001/g, (_m, i: string) => stash[Number(i)] ?? '')
}

type LegacyRow = { mode: 'use' | 'select'; partner: string; card: string; payoff: string }

function parseLegacyLink(effect: string): LegacyRow | null {
  const m = effect.match(/^\s*\[(?:["“]?连携["”]?)\]\s*[:：]?\s*([\s\S]*)$/)
  if (!m) return null
  let body = m[1] ?? ''
  let payoff = ''
  const inline = body.match(/^([\s\S]*?)>{2,3}\s*([\s\S]*)$/)
  if (inline) {
    body = inline[1] ?? ''
    payoff = (inline[2] ?? '').trim()
  }
  let rest = body.trim()
  let mode: 'use' | 'select' = 'use'
  let partner = ''
  let card = ''
  const lead = rest.match(/^[<【]([^>】]+)[>】]/)
  if (lead) {
    partner = (lead[1] ?? '').trim()
    rest = rest.slice(lead[0].length)
  } else {
    const sel = rest.match(/^(?:按照编队顺序[，,])?选择(?:属于)?【([^】]+)】/)
    if (sel) {
      mode = 'select'
      partner = (sel[1] ?? '').trim()
    }
  }
  const cm = rest.match(/使用【([^】]+)】/)
  if (cm) card = (cm[1] ?? '').trim()
  return { mode, partner, card, payoff }
}

function zoneBlockFromRows(sub: string, rows: LegacyRow[]): string {
  const lines = [`⋈ 连携·${sub || '共鸣'}`]
  for (const r of rows) {
    const partner = convertRefs(r.partner)
    const wrapped = FACTIONS.has(r.partner) ? `【【【${partner}】】】` : `「「「${partner}」」」`
    const payoff = convertRefs(r.payoff)
    if (r.mode === 'select') lines.push(`- 选择 ${wrapped} ⇒ ${payoff}`)
    else lines.push(`- ${wrapped} → 『『『${convertRefs(r.card)}』』』 ⇒ ${payoff}`)
  }
  return lines.join('\n')
}

function migrateCard(card: Card, tags: string[]): boolean {
  cardsScanned += 1
  const before = JSON.stringify(card)
  const linkTag = tags.find((t) => /^连携/.test(t))
  const dualTag = tags.includes('二元性')
  const hadEffects = Array.isArray(card.effects)
  let effects = Array.isArray(card.effects) ? card.effects.slice() : []

  if (linkTag) {
    const idxs: number[] = []
    const rows: LegacyRow[] = []
    effects.forEach((e, i) => {
      const row = parseLegacyLink(e)
      if (row) {
        idxs.push(i)
        rows.push(row)
      }
    })
    if (rows.length) {
      const sub = linkTag.replace(/^连携-?/, '')
      const block = zoneBlockFromRows(sub, rows)
      const check = parseCardZones(block.split('\n'), tags)
      if (check.zones.length !== 1 || check.errors.length) {
        skippedZones.push(`${card.name ?? '?'}：${check.errors.join('；')}`)
      } else {
        const at = idxs[0] ?? 0
        effects = effects.filter((_e, i) => !idxs.includes(i))
        effects.splice(at, 0, block)
        zonesMade.link += 1
      }
    }
  } else if (effects.some((e) => parseLegacyLink(e))) {
    orphanLegacy.push(card.name ?? '?')
  }

  if (dualTag) {
    // 已是区块形式：把误收进区块的阈值行拆回普通卡牌效果。
    const blockAt = effects.findIndex((e) => /^⇄\s*二元性/.test(e.trim()))
    if (blockAt >= 0) {
      const raw = effects[blockAt] ?? ''
      const keep: string[] = ['⇄ 二元性']
      const extras: string[] = []
      for (const line of raw.split('\n').slice(1)) {
        const content = line.replace(/^[-·]\s*/, '').trim()
        if (!content) continue
        if (/^若/.test(content)) extras.push(`- ${content}`)
        else keep.push(line)
      }
      if (extras.length) {
        effects[blockAt] = keep.join('\n')
        effects.splice(blockAt + 1, 0, ...extras)
      }
    }

    const idxs: number[] = []
    const lines: string[] = []
    effects.forEach((e, i) => {
      const t = e.trim()
      const dm = t.match(/^｢?二元性｣?\s*([\s\S]*)$/)
      if (dm) {
        idxs.push(i)
        if ((dm[1] ?? '').trim()) lines.push((dm[1] ?? '').trim())
      }
    })
    if (lines.length) {
      const block = ['⇄ 二元性', ...lines.map((l) => `- ${convertRefs(l)}`)].join('\n')
      const check = parseCardZones(block.split('\n'), tags)
      if (check.zones.length !== 1 || check.errors.length) {
        skippedZones.push(`${card.name ?? '?'}：${check.errors.join('；')}`)
      } else {
        const at = idxs[0] ?? effects.length
        effects = effects.filter((_e, i) => !idxs.includes(i))
        effects.splice(at, 0, block)
        zonesMade.duality += 1
      }
    }
  }

  if (hadEffects) card.effects = effects.map(convertRefs)
  if (Array.isArray(card.dice)) {
    for (const d of card.dice) {
      if (Array.isArray(d.effects)) d.effects = d.effects.map(convertRefs)
      else if (typeof d.effect === 'string') d.effect = convertRefs(d.effect)
    }
  }
  if (card.hope && typeof card.hope.effect === 'string') card.hope.effect = convertRefs(card.hope.effect)

  const changed = JSON.stringify(card) !== before
  if (changed) cardsChanged += 1
  return changed
}

function migrateSheetTexts(sheet: Sheet): void {
  const passives = Array.isArray(sheet.passives) ? (sheet.passives as Array<{ effect?: string }>) : []
  for (const p of passives) if (typeof p.effect === 'string') p.effect = convertRefs(p.effect)
  const mechs = Array.isArray(sheet.mechanisms) ? (sheet.mechanisms as Array<{ effect?: string }>) : []
  for (const m of mechs) if (typeof m.effect === 'string') m.effect = convertRefs(m.effect)
  const system = sheet.systemData as { mind?: { effect?: string } } | undefined
  if (system?.mind && typeof system.mind.effect === 'string') system.mind.effect = convertRefs(system.mind.effect)
}

async function main(): Promise<void> {
  const db = getDb()
  buildIndexes()
  const libs = db.prepare('SELECT id, name, sheet FROM librarians').all() as Array<{ id: number; name: string; sheet: string | null }>
  const entities = db.prepare('SELECT id, name, sheet FROM anomaly_entities').all() as Array<{ id: number; name: string; sheet: string | null }>

  const updates: Array<{ table: string; id: number; sheet: string }> = []
  for (const row of [...libs.map((x) => ({ ...x, table: 'librarians' })), ...entities.map((x) => ({ ...x, table: 'anomaly_entities' }))]) {
    const sheet = asSheet(row.sheet)
    if (!sheet) continue
    const before = JSON.stringify(sheet)
    const tags = (sheet.tags as string[] | undefined) ?? []
    for (const card of cardsOf(sheet)) migrateCard(card, Array.isArray(card.tags) ? card.tags : tags)
    migrateSheetTexts(sheet)
    const after = JSON.stringify(sheet)
    if (after !== before) updates.push({ table: row.table, id: row.id, sheet: JSON.stringify(sheet) })
  }

  const report = {
    at: new Date().toISOString(),
    apply: APPLY,
    cardsScanned,
    cardsChanged,
    converted,
    unknown: [...unknown.entries()].sort((a, b) => b[1] - a[1]),
    zonesMade,
    skippedZones,
    orphanLegacy,
    updatedSheets: updates.length,
  }
  const reportPath = path.join(DATA_DIR, 'migrate-marks-report.json')
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')
  console.log(`扫描卡牌 ${cardsScanned} 张，变更 ${cardsChanged} 张；区块 连携 ${zonesMade.link} / 二元性 ${zonesMade.duality}`)
  console.log(`引注转换：${JSON.stringify(converted)}`)
  console.log(`未归类名称 ${unknown.size} 个（前 20）：${[...unknown.keys()].slice(0, 20).join('、')}`)
  if (skippedZones.length) console.log(`区块校验失败 ${skippedZones.length} 条，见报告`)
  console.log(`报告 → ${reportPath}`)

  if (!APPLY) {
    console.log('dry-run：未写库。确认后执行 npm run migrate:marks -- --apply')
    closeDb()
    return
  }

  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`
  await db.backup(backup)
  console.log(`已备份 → ${backup}`)
  const tx = db.transaction(() => {
    const stmt = (table: string) => db.prepare(`UPDATE ${table} SET sheet = ? WHERE id = ?`)
    for (const u of updates) stmt(u.table).run(u.sheet, u.id)
  })
  tx()
  console.log(`已写入 ${updates.length} 个 sheet`)
  exportSnapshot()
  closeDb()
}

await main()
