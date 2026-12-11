import type { BattleCard, Mechanism } from './card.js'

import { normalizeCard } from './card.js'

/* ============================================================
 * 情感书页（LOB 系统楼层专属，与楼层绑定）
 * 结构：<异常实体> → 1~9 张情感书页 → EGO卡牌（含 EGO被动）
 * 书页/EGO 以 JSON 存于 anomaly_entities.sheet 列（见 CONVENTIONS §1.3）。
 * ========================================================== */

/** 一张情感书页。cost 为自由文本（如「正面Ⅰ」「负面Ⅱ」「正面Ⅱ/负面Ⅱ」）。 */
export interface AnomalyPage {
  name: string
  cost: string
  effect: string
  /** ▪️ 特殊机制（0~n 条）：与馆员 Mechanism 同构，机制名纳入实体私人词典参与渲染。 */
  mechanisms: Mechanism[]
  /**
   * ▪️ 二级卡牌（0~n 张）：由本页效果产生的附加卡牌（如蕾蒂希娅「礼物」、沉默乐团「返始咏叹调」）。
   * 与常规卡牌同构（同一套 BattleCard），预览按小尺寸渲染，不属于私人词典。
   * 可缺省 —— 老数据无此字段，parse 时补 []。
   */
  cards?: BattleCard[]
}

/** EGO被动：每张 EGO 卡牌各带一条。 */
export interface EgoPassive {
  name: string
  effect: string
}

/** EGO卡牌：格式与常规战斗卡牌一致，额外补充 EGO被动。 */
export interface EgoCard extends BattleCard {
  egoPassive?: EgoPassive
}

export interface AnomalySheet {
  pages: AnomalyPage[]
  egoCards: EgoCard[]
}

export const ANOMALY_ENTITY_PAGE_MAX = 9

export function emptyAnomalySheet(): AnomalySheet {
  return {
    pages: [{ name: '', cost: '', effect: '', mechanisms: [], cards: [] }],
    egoCards: [
      {
        name: '',
        cost: 0,
        type: '',
        tags: [],
        effects: [],
        dice: [],
        egoPassive: { name: '', effect: '' },
      },
    ],
  }
}

export function emptyAnomalyPage(): AnomalyPage {
  return { name: '', cost: '', effect: '', mechanisms: [], cards: [] }
}

/** 空白二级卡牌（书页内附加卡牌，结构与常规战斗卡牌一致）。 */
export function emptyPageCard(): BattleCard {
  return { name: '', cost: 0, type: '', tags: [], effects: [], dice: [] }
}

export function emptyEgoCard(): EgoCard {
  return {
    name: '',
    cost: 0,
    type: '',
    tags: [],
    effects: [],
    dice: [],
    egoPassive: { name: '', effect: '' },
  }
}

/** 容错解析 anomaly_entities.sheet JSON；空/坏数据返回 null。 */
export function parseAnomalySheet(raw?: string | null): AnomalySheet | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as Partial<AnomalySheet>
    const pages = (Array.isArray(s.pages) ? s.pages : []).map(
      (p): AnomalyPage => ({
        name: p?.name ?? '',
        cost: p?.cost ?? '',
        effect: p?.effect ?? '',
        // 兼容旧版 string[] 机制：迁移为 Mechanism 结构
        mechanisms: (Array.isArray(p?.mechanisms) ? p.mechanisms : []).map((m): Mechanism =>
          typeof m === 'string'
            ? { name: '', stack: '', type: '', desc: m }
            : {
                name: m?.name ?? '',
                stack: m?.stack ?? '',
                type: m?.type ?? '',
                desc: m?.desc ?? '',
                format: m?.format,
                emoji: m?.emoji,
              },
        ),
        // 二级卡牌：老数据没有该字段 → []；逐卡补默认数组，避免 Card.vue 读 undefined
        cards: (Array.isArray(p?.cards) ? p.cards : []).map((c): BattleCard => ({
          ...c,
          tags: Array.isArray(c?.tags) ? c.tags : [],
          effects: Array.isArray(c?.effects) ? c.effects : [],
          dice: Array.isArray(c?.dice) ? c.dice : [],
        })),
      }),
    )
    for (const p of pages) for (const c of p.cards ?? []) normalizeCard(c)
    const egoCards = (Array.isArray(s.egoCards) ? s.egoCards : []).map((c): EgoCard => ({
      ...c,
      tags: Array.isArray(c?.tags) ? c.tags : [],
      effects: Array.isArray(c?.effects) ? c.effects : [],
      dice: Array.isArray(c?.dice) ? c.dice : [],
      egoPassive: c?.egoPassive ?? { name: '', effect: '' },
    }))
    for (const c of egoCards) normalizeCard(c)
    return { pages, egoCards }
  } catch {
    return null
  }
}

/** 情感书页数量标签（如「书页 3 · EGO 1」用）。 */
export function anomalyPageCount(entity: { sheet: string }): number {
  return parseAnomalySheet(entity.sheet)?.pages.length ?? 0
}

export function anomalyEgoCount(entity: { sheet: string }): number {
  return parseAnomalySheet(entity.sheet)?.egoCards.length ?? 0
}
