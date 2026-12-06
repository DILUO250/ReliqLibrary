/**
 * 特殊区（连携 / 二元性）的区块语法解析与序列化。
 *
 * 区块是卡牌 effects 里的一段多行文本：
 *   ⋈ 连携·组合技
 *   - 「「「帕梅莉」」」 → 『『『猛烈交锋』』』 ⇒ 收益
 *   - 选择 「「「子路」」」 ⇒ 收益
 *   ⇄ 二元性
 *   - 对友方效果
 *   - 若…（阈值）
 *   ⟳ 切换
 *   - 0 默认形态的效果
 *   - 1 形态一的效果
 *
 * 这里只做“文本 ↔ 模型”，不查任何命名库；四类引注只按字形校验类型。
 *
 * 引注字形与 `ZoneRefKind` 统一由 `./marks.js` 提供（与风味文本引注同源）。
 */

import { ZONE_REF_MARKS, type ZoneRefKind } from './marks.js'

export interface ZoneRef {
  kind: ZoneRefKind
  name: string
}

export interface LinkRow {
  partners: ZoneRef[]
  card: ZoneRef | null
  payoff: string
  mode: 'use' | 'select'
}

export interface LinkZone {
  id: 'link'
  tag: string
  sub: string
  rows: LinkRow[]
}

export interface DualityZone {
  id: 'duality'
  tag: string
  lines: string[]
}

export interface SwitchRow {
  /** 形态编号：默认形态 = 0，其余从 1 起连续递增（2026-12-05 口径）。 */
  index: number
  /** 该形态的效果文本。 */
  text: string
}

export interface SwitchZone {
  id: 'switch'
  tag: string
  rows: SwitchRow[]
}

export type ZoneModel = LinkZone | DualityZone | SwitchZone

export interface ZoneParseResult {
  zones: ZoneModel[]
  /** 不属于特殊区的效果行（原样保留，供普通效果渲染）。 */
  rest: string[]
  errors: string[]
}

const REF_RE = /『『『[\s\S]*?』』』|「「「[\s\S]*?」」」|〈〈〈[\s\S]*?〉〉〉|【【【[\s\S]*?】】】/g

const LINK_HEAD = /^⋈\s*(?:连携\s*[·・]\s*)?(.*)$/
const DUAL_HEAD = /^⇄\s*二元性\s*$/
const SWITCH_HEAD = /^⟳\s*切换\s*$/

export function zoneRefName(mark: string): string {
  const m = ZONE_REF_MARKS.find((x) => mark.startsWith(x.open) && mark.endsWith(x.close))
  return m ? mark.slice(m.open.length, mark.length - m.close.length).trim() : mark.trim()
}

export function zoneRefKind(mark: string): ZoneRefKind | null {
  const m = ZONE_REF_MARKS.find((x) => mark.startsWith(x.open) && mark.endsWith(x.close))
  return m ? m.kind : null
}

export function wrapZoneRef(ref: ZoneRef): string {
  const m = ZONE_REF_MARKS.find((x) => x.kind === ref.kind)
  return m ? m.open + ref.name + m.close : ref.name
}

export function zoneRefsIn(text: string): ZoneRef[] {
  const out: ZoneRef[] = []
  for (const match of text.matchAll(REF_RE)) {
    const mark = match[0]
    out.push({ kind: zoneRefKind(mark)!, name: zoneRefName(mark) })
  }
  return out
}

function splitArrow(body: string): [string, string] | null {
  const a = body.indexOf('⇒')
  if (a >= 0) return [body.slice(0, a), body.slice(a + 1)]
  const b = body.indexOf('=>')
  if (b >= 0) return [body.slice(0, b), body.slice(b + 2)]
  return null
}

function parseLinkRowText(body: string, lineNo: number, errors: string[]): LinkRow | null {
  const cut = splitArrow(body)
  if (!cut) {
    errors.push(`第 ${lineNo} 行：连携行缺少 ⇒（条件 ⇒ 收益）`)
    return null
  }
  let cond = cut[0].trim()
  const payoff = cut[1].trim()
  let mode: 'use' | 'select' = 'use'
  if (/^选择\s*[:：]?/.test(cond)) {
    mode = 'select'
    cond = cond.replace(/^选择\s*[:：]?/, '').trim()
  } else if (/^使用\s*[:：]?/.test(cond)) {
    cond = cond.replace(/^使用\s*[:：]?/, '').trim()
  }
  const parts = cond.split('→')
  const partners: ZoneRef[] = []
  let card: ZoneRef | null = null
  if (mode === 'use') {
    if (parts.length !== 2) {
      errors.push(`第 ${lineNo} 行：使用型连携需要「连携者 →『卡牌』」`)
      return null
    }
    partners.push(...zoneRefsIn(parts[0] ?? '').filter((r) => r.kind === 'unit' || r.kind === 'faction'))
    const cardMark = (parts[1] ?? '').trim()
    if (!cardMark) errors.push(`第 ${lineNo} 行：→ 右侧没有卡牌`)
    else if (zoneRefKind(cardMark) !== 'card') errors.push(`第 ${lineNo} 行：→ 右侧必须是『『『卡牌』』』`)
    else card = { kind: 'card', name: zoneRefName(cardMark) }
  } else {
    if (parts.length !== 1) {
      errors.push(`第 ${lineNo} 行：选择型连携不应出现 →`)
      return null
    }
    partners.push(...zoneRefsIn(cond).filter((r) => r.kind === 'unit' || r.kind === 'faction'))
  }
  if (partners.length === 0) errors.push(`第 ${lineNo} 行：没有连携者`)
  for (const p of partners) if (!p.name) errors.push(`第 ${lineNo} 行：连携者为空`)
  if (card && !card.name) errors.push(`第 ${lineNo} 行：卡牌为空`)
  return { partners, card, payoff, mode }
}

function parseBlock(block: readonly string[], errors: string[]): ZoneModel | null {
  const head = (block[0] ?? '').trim()
  const dual = DUAL_HEAD.test(head)
  const isSwitch = SWITCH_HEAD.test(head)
  const headMatch = LINK_HEAD.exec(head)
  if (!dual && !headMatch && !isSwitch) return null
  const body = block.slice(1)
  if (isSwitch) {
    const rows: SwitchRow[] = []
    body.forEach((raw, i) => {
      const t = raw.trim()
      if (!t) return
      const content = t.replace(/^[-·]\s*/, '')
      const m = /^(\d+)\s+([\s\S]+)$/.exec(content)
      if (!m) {
        errors.push(`第 ${i + 2} 行：切换形态行应写成「编号 效果」，如 - 0 使用时…`)
        return
      }
      rows.push({ index: Number(m[1]), text: m[2]!.trim() })
    })
    // 编号契约：0 起、连续。不连续只报错，不擅自重排（重排是编辑器的事）。
    if (rows.length && rows[0]!.index !== 0) errors.push('切换区第一个形态必须是 0 号（默认形态）')
    for (let i = 1; i < rows.length; i += 1) {
      const prev = rows[i - 1]!.index
      if (rows[i]!.index !== prev + 1) {
        errors.push(`切换区编号必须从 0 起连续递增：${rows[i]!.index} 号前缺少 ${prev + 1} 号`)
      }
    }
    return { id: 'switch', tag: '切换', rows }
  }
  if (dual) {
    const lines: string[] = []
    body.forEach((raw, i) => {
      const t = raw.trim()
      if (!t) return
      const content = t.replace(/^[-·]\s*/, '')
      if (!content) {
        errors.push(`第 ${i + 2} 行：空的效果行`)
        return
      }
      // 二元性区只放“对友方生效”的增益；阈值行属于卡牌效果，不能混进来。
      if (/^若/.test(content)) {
        errors.push(`第 ${i + 2} 行：二元性区不包含阈值行，请移到卡牌效果`)
        return
      }
      lines.push(content)
    })
    return { id: 'duality', tag: '二元性', lines }
  }
  const sub = (headMatch?.[1] ?? '').replace(/^连携\s*[·・]\s*/, '').trim()
  const rows: LinkRow[] = []
  body.forEach((raw, i) => {
    const t = raw.trim()
    if (!t) return
    const row = parseLinkRowText(t.replace(/^[-·]\s*/, ''), i + 2, errors)
    if (row) rows.push(row)
  })
  return { id: 'link', tag: sub ? `连携-${sub}` : '连携', sub, rows }
}

function firstLine(text: string): string {
  return (text.split('\n')[0] ?? '').trim()
}

function isHeaderLine(text: string): boolean {
  const t = firstLine(text)
  return t.startsWith('⋈') || DUAL_HEAD.test(t) || SWITCH_HEAD.test(t)
}

/** 区块在 effects 里可能是一条多行字符串，也可能是若干连续字符串。 */
function collectBlocks(effects: readonly string[]): {
  blocks: { lines: string[]; kind: 'link' | 'duality' | 'switch' }[]
  rest: string[]
} {
  const blocks: { lines: string[]; kind: 'link' | 'duality' | 'switch' }[] = []
  const rest: string[] = []
  let i = 0
  while (i < effects.length) {
    const raw = effects[i] ?? ''
    if (!isHeaderLine(raw)) {
      rest.push(raw)
      i += 1
      continue
    }
    const first = firstLine(raw)
    const kind: 'link' | 'duality' | 'switch' = SWITCH_HEAD.test(first)
      ? 'switch'
      : DUAL_HEAD.test(first)
        ? 'duality'
        : 'link'
    // 区块固定是一条多行字符串（编辑器写回的形式）。
    // 不能把后续 effects 字符串吞进区块——它们可能是普通卡牌效果（如 - 若…）。
    blocks.push({ lines: raw.split('\n'), kind })
    i += 1
  }
  return { blocks, rest }
}

function tagIndexOf(zone: ZoneModel, tags: readonly string[]): number {
  if (zone.id === 'duality') return tags.indexOf('二元性')
  if (zone.id === 'switch') return tags.indexOf('切换')
  const exact = tags.indexOf(`连携-${zone.sub}`)
  if (exact >= 0) return exact
  return tags.findIndex((t) => t.startsWith('连携'))
}

/** 解析卡牌的特殊区；rest 为普通效果行，errors 为结构错误。 */
export function parseCardZones(effects: readonly string[], tags: readonly string[] = []): ZoneParseResult {
  const errors: string[] = []
  const { blocks, rest } = collectBlocks(effects)
  const zones: ZoneModel[] = []
  for (const block of blocks) {
    const zone = parseBlock(block.lines, errors)
    if (zone) zones.push(zone)
  }
  if (zones.length > 3) errors.push(`共 ${zones.length} 个特殊区，超过上限 3 个`)
  const ordered = zones
    .map((zone, index) => ({ zone, index, order: tagIndexOf(zone, tags) }))
    .sort((a, b) => {
      const ao = a.order < 0 ? 99 : a.order
      const bo = b.order < 0 ? 99 : b.order
      return ao - bo || a.index - b.index
    })
    .map((x) => x.zone)
    .slice(0, 3)
  return { zones: ordered, rest, errors }
}

/** 序列化为区块文本（编辑器写回 effects 用）。 */
export function serializeZones(zones: readonly ZoneModel[]): string {
  const out: string[] = []
  for (const zone of zones) {
    if (zone.id === 'duality') {
      out.push('⇄ 二元性')
      for (const line of zone.lines) out.push(`- ${line}`)
      continue
    }
    if (zone.id === 'switch') {
      out.push('⟳ 切换')
      for (const row of zone.rows) out.push(`- ${row.index} ${row.text}`)
      continue
    }
    out.push(`⋈ 连携·${zone.sub || '共鸣'}`)
    for (const row of zone.rows) {
      const partners = row.partners.map(wrapZoneRef).join(' 与 ')
      if (row.mode === 'select') out.push(`- 选择 ${partners} ⇒ ${row.payoff}`)
      else out.push(`- ${partners} → ${row.card ? wrapZoneRef(row.card) : ''} ⇒ ${row.payoff}`)
    }
  }
  return out.join('\n')
}

/** 单个区块文本 → 模型（编辑器预览用）。 */
export function parseZoneText(text: string): ZoneParseResult {
  return parseCardZones(text.split('\n'), [])
}
