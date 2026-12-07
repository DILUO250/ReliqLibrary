/**
 * 楼层导出（2026-12 可读性重做）。
 *
 * 层级：`# 楼层` → `## I 书页名`（一级单位，每形态一个 `##`，编号跨单位连续）
 * → `###` 分区 → `#### ①条目`。附加单位收在「附加单位」下、用 `###` 起头。
 * 异常实体只出「清单 + 一句话描述」——完整 SCL 报告单有自己的导出通道。
 *
 * 解析复用 `model.ts`，与单馆员导出同一套口径；这里只负责组装与编号。
 */
import type { AnomalyEntity } from '@rtl/shared'
import { BATTLE_SYSTEMS, diceSpecialLabel, diceSpecials, isSecondaryUnit } from '@rtl/shared'
import { numBadge, parseJson, s, splitFlavor, type Json } from './md'
import { buildCards, buildLibrarianDoc, splitBody, type LibrarianLike } from './model'
import { renderPage } from './render-md'
import { cardHtml, esc, pageHtml, renderCollectionHtml } from './render-html'

/** 楼层导出用的异常实体最小字段集（report 是 SCL 报告 JSON，只取摘要）。 */
export interface AnomalyLike {
  id: number | string
  code?: string | null
  name?: string | null
  level?: string | null
  subLevel?: string | null
  report?: string | null
  sheet?: string | null
}

export interface FloorExportInput {
  code: string
  name: string
  latinName?: string | null
  battleSystem?: string | null
  theme?: string | null
  attributes?: string[] | string | null
  description?: string | null
  librarians: readonly LibrarianLike[]
  anomalies?: readonly AnomalyLike[]
  /** 情感书页 = 异常实体的书页 + EGO 卡牌（`anomaly_entities.sheet`）。 */
  emotionalPages?: readonly EmotionalPageEntity[]
}

function parseAttributes(raw: FloorExportInput['attributes']): string[] {
  if (Array.isArray(raw)) return raw.map((a) => s(a)).filter((a) => a && a !== '无' && a !== '无属性')
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const v = JSON.parse(raw)
      if (Array.isArray(v)) return v.map((a) => s(a)).filter((a) => a && a !== '无' && a !== '无属性')
    } catch {
      return raw.split(/[,，/|]/).map((a) => s(a)).filter((a) => a && a !== '无')
    }
  }
  return []
}

function systemLabel(id: string): string {
  const sys = BATTLE_SYSTEMS[id as keyof typeof BATTLE_SYSTEMS]
  return sys ? `${sys.zh}（${sys.code}）` : id
}

/** 楼层头部元信息（md / html 共用同一份键值）。 */
function floorMeta(floor: FloorExportInput): Array<{ label: string; value: string }> {
  const meta: Array<{ label: string; value: string }> = []
  if (s(floor.battleSystem)) meta.push({ label: '战斗系统', value: systemLabel(s(floor.battleSystem)) })
  if (s(floor.theme)) meta.push({ label: '主题', value: s(floor.theme) })
  const attrs = parseAttributes(floor.attributes)
  if (attrs.length) meta.push({ label: '属性', value: attrs.join(' / ') })
  return meta
}

interface SplitUnits {
  primary: LibrarianLike[]
  secondary: LibrarianLike[]
}

function splitUnits(units: readonly LibrarianLike[]): SplitUnits {
  return {
    primary: units.filter((l) => !isSecondaryUnit(l)),
    secondary: units.filter((l) => isSecondaryUnit(l)),
  }
}

interface UnitPage {
  anchor: string
  label: string
  md: string
  html: string
}

/** 把一组单位展开成「一页一项」的序列，编号沿 cursor 连续。 */
function expandUnits(units: readonly LibrarianLike[], all: readonly LibrarianLike[], headingLevel: number): UnitPage[] {
  const out: UnitPage[] = []
  let cursor = 1
  for (const lib of units) {
    const doc = buildLibrarianDoc(lib, { index: cursor, allLibrarians: all })
    doc.pages.forEach((page) => {
      out.push({
        anchor: `p${out.length + 1}`,
        label: `${page.index} ${page.title}`,
        md: renderPage(page, headingLevel).join('\n'),
        html: pageHtml(page, `p${out.length + 1}`),
      })
    })
    cursor += doc.pages.length || 1
    if (!doc.pages.length) out.push({ anchor: `p${out.length + 1}`, label: s(lib.name), md: '', html: '' })
  }
  return out
}

// ---------------------------------------------------------------------------
// 情感书页（2026-12 补全）
//
// 「情感书页」= 异常实体的书页（pages）+ 异常实体的 EGO 卡牌（egoCards），
// 数据在 `anomaly_entities.sheet` 里（**不是** anomalies.report 那份 SCL 报告单）。
// 楼层的异常实体档案与它是一对：SCL 报告讲收容与描述，情感书页讲战斗数据，两份都要。
// ---------------------------------------------------------------------------

/** 情感书页实体（`anomaly_entities` 行）。 */
export interface EmotionalPageEntity {
  id: number | string
  floorId?: number | null
  code?: string | null
  name?: string | null
  sheet?: string | null
  sortOrder?: number | null
}

interface EmotionalSheet {
  pages: Json[]
  egoCards: Json[]
}

function parseEmotionalSheet(text: unknown): EmotionalSheet | null {
  const sh = parseJson(text)
  if (!sh) return null
  const pages = (Array.isArray(sh.pages) ? sh.pages : []).filter((p): p is Json => !!(p && typeof p === 'object'))
  const egoCards = (Array.isArray(sh.egoCards) ? sh.egoCards : []).filter((p): p is Json => !!(p && typeof p === 'object'))
  if (!pages.length && !egoCards.length) return null
  return { pages, egoCards }
}

/** 骰子行：`- **斩击 不可摧毁×2 22-40**　命中时 …；最大值命中时 …` */
function emoDiceLines(raw: Json): string[] {
  const out: string[] = []
  for (const d of Array.isArray(raw.dice) ? raw.dice : []) {
    if (!d || typeof d !== 'object') continue
    const dd = d as Json
    const base = s(dd.baseType)
    // 特殊骰子走统一读口径（QOL #17）：多个并存，带参数的拼 `×N`。
    const specials = diceSpecials(dd as never).map((sp) => diceSpecialLabel(sp))
    const hasRange = dd.rangeMin != null || dd.rangeMax != null
    const range = hasRange ? `${dd.rangeMin ?? '?'}-${dd.rangeMax ?? '?'}` : ''
    const label = [base, ...specials, range].filter(Boolean).join(' ')
    const effs = (Array.isArray(dd.effects) ? dd.effects : [])
      .filter((x): x is string => typeof x === 'string' && !!x.trim())
      .map((x) => x.trim())
    if (!label && !effs.length) continue
    out.push(`- **${label || '骰子'}**${effs.length ? `　${effs.join('；')}` : ''}`)
  }
  return out
}

/** 一张卡（书页自带卡 / EGO 卡通用）：`**EGO.名称**　5 点 · 群体攻击` + 标签 + 效果 + 骰子。 */
function emoCardLines(raw: Json, badge = ''): string[] {
  const name = s(raw.name) || '未命名'
  const prefix = s(raw.prefix)
  const fullName = prefix && !name.startsWith(prefix) ? prefix + name : name
  const cost = raw.cost != null && raw.cost !== '' ? `${raw.cost} 点` : '无费'
  const bits = [cost, s(raw.type)].filter(Boolean).join(' · ')
  const lines: string[] = ['', `**${badge ? `${badge} ` : ''}${fullName}**${bits ? `　${bits}` : ''}`]

  const tags = (Array.isArray(raw.tags) ? raw.tags : [])
    .filter((t): t is string => typeof t === 'string' && !!t.trim())
    .map((t) => t.trim())
  if (tags.length) lines.push(tags.map((t) => `\`${t}\``).join(' '))

  for (const eff of Array.isArray(raw.effects) ? raw.effects : []) {
    if (typeof eff !== 'string' || !eff.trim()) continue
    const flavors = splitFlavor(eff).flavors
    for (const ln of splitFlavor(eff).body.split('\n').map((x) => x.trim()).filter(Boolean)) lines.push(ln)
    for (const f of flavors) {
      const rows = f.split('\n').map((x) => x.trim()).filter(Boolean)
      if (!rows.length) continue
      lines.push(`> *🗨️ ${rows[0]}*`)
      for (const row of rows.slice(1)) lines.push(`> *${row}*`)
    }
  }

  lines.push(...emoDiceLines(raw))
  return lines
}

/** EGO 卡牌 + 它的 EGO 被动。 */
function emoEgoLines(raw: Json): string[] {
  const lines = emoCardLines(raw)
  const passive = raw.egoPassive
  if (passive && typeof passive === 'object') {
    const p = passive as Json
    const pn = s(p.name)
    const pe = s(p.effect)
    if (pn || pe) lines.push('', `- **EGO 被动 ${pn || '—'}**${pe ? `：${pe}` : ''}`)
  }
  return lines
}

/** 书页条目：`**① 余烬**（正面Ⅰ）：效果` + 子项 + 自带卡牌/机制。 */
function emoPageLines(page: Json, badge: string): string[] {
  const name = s(page.name) || '未命名书页'
  const grade = s(page.cost)
  const raw = s(page.effect)
  const flavors = splitFlavor(raw).flavors
  const { lead, subs } = splitBody(raw)
  const lines: string[] = ['', `**${badge} ${name}**${grade ? `（${grade}）` : ''}${lead ? `：${lead}` : ''}`]
  for (const sub of subs) lines.push(`- ${sub}`)
  for (const f of flavors) {
    const rows = f.split('\n').map((x) => x.trim()).filter(Boolean)
    if (!rows.length) continue
    lines.push(`> *🗨️ ${rows[0]}*`)
    for (const row of rows.slice(1)) lines.push(`> *${row}*`)
  }
  for (const card of Array.isArray(page.cards) ? page.cards : []) {
    if (card && typeof card === 'object') lines.push(...emoCardLines(card as Json))
  }
  for (const mech of Array.isArray(page.mechanisms) ? page.mechanisms : []) {
    if (!mech || typeof mech !== 'object') continue
    const m = mech as Json
    const mn = s(m.name)
    const raw = s(m.desc) || s(m.effect)
    if (!mn && !raw) continue
    const parts = splitFlavor(raw)
    lines.push(`- **${mn || '机制'}**${parts.body ? `：${parts.body.replace(/\n/g, '\n  ')}` : ''}`)
    for (const f of parts.flavors) {
      const rows = f.split('\n').map((x) => x.trim()).filter(Boolean)
      if (!rows.length) continue
      lines.push(`> *🗨️ ${rows[0]}*`)
      for (const row of rows.slice(1)) lines.push(`> *${row}*`)
    }
  }
  return lines
}

function sortedEmotional(list: readonly EmotionalPageEntity[]): EmotionalPageEntity[] {
  return [...list].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || Number(a.id) - Number(b.id))
}

/** 情感书页 → Markdown 段落（含 `## 情感书页` 标题）。 */
export function renderEmotionalPagesMd(list: readonly EmotionalPageEntity[]): string[] {
  const out: string[] = []
  for (const entity of sortedEmotional(list)) {
    const emo = parseEmotionalSheet(entity.sheet)
    if (!emo) continue
    out.push('', '### ' + [s(entity.code), s(entity.name)].filter(Boolean).join(' '))
    emo.pages.forEach((page, i) => out.push(...emoPageLines(page, numBadge(i + 1))))
    for (const ego of emo.egoCards) out.push(...emoEgoLines(ego))
  }
  if (!out.length) return []
  return [
    '',
    '---',
    '',
    '## 情感书页',
    '',
    '> 异常实体书页（战斗机制）与它们的 EGO 卡牌；战斗结束后由这些书页产出书籍。',
    ...out,
  ]
}

/** 情感书页 → HTML 段落。 */
export function renderEmotionalPagesHtml(list: readonly EmotionalPageEntity[]): string {
  const blocks: string[] = []
  for (const entity of sortedEmotional(list)) {
    const emo = parseEmotionalSheet(entity.sheet)
    if (!emo) continue
    const body: string[] = []
    emo.pages.forEach((page, i) => {
      const name = s(page.name) || '未命名书页'
      const grade = s(page.cost)
      const raw = s(page.effect)
      const { lead, subs } = splitBody(raw)
      const flavors = splitFlavor(raw).flavors
      const lines: string[] = [
        `<div class="entry"><div class="entry-head"><span class="badge">${esc(numBadge(i + 1))}</span><span class="entry-name">${esc(name)}</span>${grade ? `<span class="entry-meta">${esc(grade)}</span>` : ''}</div>`,
      ]
      if (lead) lines.push(`<p class="entry-lead">${esc(lead)}</p>`)
      if (subs.length) lines.push(`<ul class="entry-subs">${subs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`)
      for (const f of flavors) {
        const rows = f.split('\n').map((x) => esc(x.trim())).filter(Boolean)
        if (rows.length) lines.push(`<blockquote class="flavor">${rows.join('<br>')}</blockquote>`)
      }
      for (const card of buildCards(page.cards)) lines.push(cardHtml(card))
      lines.push('</div>')
      body.push(lines.join('\n'))
    })
    for (const ego of emo.egoCards) {
      const [card] = buildCards([ego])
      if (!card) continue
      const passive = ego.egoPassive
      const passiveHtml = passive && typeof passive === 'object'
        ? (() => {
            const p = passive as Json
            const pn = s(p.name)
            const pe = s(p.effect)
            return pn || pe
              ? `<p class="field-note"><b>EGO 被动</b>${esc(pn)}${pe ? `：${esc(pe)}` : ''}</p>`
              : ''
          })()
        : ''
      body.push(cardHtml({ ...card, badge: '' }) + passiveHtml)
    }
    if (!body.length) continue
    blocks.push(`<section class="sec"><h3 class="sec-title">${esc([s(entity.code), s(entity.name)].filter(Boolean).join(' '))}<span class="sec-latin">EMOTIONAL PAGE</span></h3>\n${body.join('\n')}\n</section>`)
  }
  if (!blocks.length) return ''
  return `<section class="sec"><h2 class="doc-title" style="font-size:1.3rem;margin:2.4rem 0 .6rem">情感书页</h2>
<p class="intro">异常实体书页（战斗机制）与它们的 EGO 卡牌；战斗结束后由这些书页产出书籍。</p>
${blocks.join('\n')}
</section>`
}

function anomalySummary(entity: AnomalyLike): { code: string; name: string; meta: string[]; desc: string } {  const report = parseJson(entity.report)
  const desc = report ? s((report as Json).description) : ''
  const meta: string[] = []
  if (s(entity.level)) meta.push(`等级 ${s(entity.level)}`)
  if (s(entity.subLevel)) meta.push(`子等级 ${s(entity.subLevel)}`)
  return { code: s(entity.code), name: s(entity.name) || '未命名实体', meta, desc }
}

/** 单楼层 → Markdown。 */
export function renderFloorMarkdown(floor: FloorExportInput): string {
  const code = s(floor.code) || `F${floor.name}`
  const name = s(floor.name) || '未命名楼层'
  const latin = s(floor.latinName)
  const out: string[] = [`# ${code} ${name}${latin ? ` (${latin})` : ''}`, '']

  for (const item of floorMeta(floor)) out.push(`- **${item.label}** ${item.value}`)
  if (s(floor.description)) out.push('', `**简介** ${s(floor.description)}`)

  const all = floor.librarians.filter(Boolean)
  const { primary, secondary } = splitUnits(all)

  if (!all.length) out.push('', '- *（本楼层暂无单位）*')

  for (const page of expandUnits(primary, all, 2)) out.push('', '---', '', page.md)

  if (secondary.length) {
    out.push('', '---', '', '## 附加单位', '', '> 二级单位（衍生物 / 附加单位），不占用楼层书页编号。')
    for (const page of expandUnits(secondary, all, 3)) out.push('', page.md)
  }

  out.push(...renderEmotionalPagesMd(floor.emotionalPages ?? []))

  const anomalies = (floor.anomalies ?? []).filter(Boolean)
  if (anomalies.length) {
    out.push('', '---', '', '## 异常实体档案', '', '> SCL 报告单摘要；完整报告见异常实体库。')
    for (const entity of anomalies) {
      const sum = anomalySummary(entity)
      out.push('', `### ${[sum.code, sum.name].filter(Boolean).join(' ')}`, '')
      if (sum.meta.length) out.push(`- ${sum.meta.join(' · ')}`)
      if (sum.desc) out.push(`- ${sum.desc}`)
    }
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

/** 单楼层 → HTML 文档。 */
export function renderFloorHtml(floor: FloorExportInput, opts: { stamp?: string } = {}): string {
  const code = s(floor.code) || `F${floor.name}`
  const name = s(floor.name) || '未命名楼层'
  const latin = s(floor.latinName)
  const all = floor.librarians.filter(Boolean)
  const { primary, secondary } = splitUnits(all)

  const entries = expandUnits(primary, all, 2)
  if (secondary.length) {
    entries.push({
      anchor: 'attachments',
      label: '附加单位',
      md: '', html: `<section class="sec"><h3 class="sec-title">附加单位<span class="sec-latin">ATTACHMENTS</span></h3>
<p class="intro">二级单位（衍生物 / 附加单位），不占用楼层书页编号。</p>
${expandUnits(secondary, all, 3).map((p) => p.html).join('\n')}</section>`,
    })
  }

  const emotional = renderEmotionalPagesHtml(floor.emotionalPages ?? [])
  if (emotional) {
    entries.push({ anchor: 'emotional', label: '情感书页', md: '', html: emotional })
  }

  const anomalies = (floor.anomalies ?? []).filter(Boolean)
  if (anomalies.length) {
    const rows = anomalies.map((a) => {
      const sum = anomalySummary(a)
      const meta = sum.meta.length ? `<div class="chips">${sum.meta.map((m) => `<span class="chip"><span>${esc(m)}</span></span>`).join('')}</div>` : ''
      return `<div class="card"><div class="card-head"><span class="card-name">${esc([sum.code, sum.name].filter(Boolean).join(' '))}</span></div>${meta}${sum.desc ? `<p class="entry-lead">${esc(sum.desc)}</p>` : ''}</div>`
    }).join('\n')
    entries.push({
      anchor: 'anomalies',
      label: '异常实体档案',
      md: '', html: `<section class="sec"><h3 class="sec-title">异常实体档案<span class="sec-latin">SCL ARCHIVE</span></h3>
<p class="intro">SCL 报告单摘要；完整报告见异常实体库。</p>
${rows}</section>`,
    })
  }

  const emotionalCount = (floor.emotionalPages ?? []).length
  const meta = [
    ...floorMeta(floor).map((m) => `${m.label} ${m.value}`),
    floor.librarians.length ? `单位 ${all.length}` : '',
    emotionalCount ? `情感书页 ${emotionalCount}` : '',
    anomalies.length ? `异常实体 ${anomalies.length}` : '',
    opts.stamp ? `导出 ${opts.stamp}` : '',
  ].filter(Boolean).join(' · ')

  return renderCollectionHtml({
    title: `${code} ${name}${latin ? ` · ${latin}` : ''}`,
    subtitle: 'RELIOUARIUM · TURRIS · FLOOR ARCHIVE',
    meta,
    entries,
    indexLimit: 40,
  })
}

/** 楼层内单位拆分（供批量导出按一级 / 附加分目录）。 */
export function splitFloorUnits(units: readonly LibrarianLike[]): SplitUnits {
  return splitUnits(units)
}

export type { AnomalyEntity }
