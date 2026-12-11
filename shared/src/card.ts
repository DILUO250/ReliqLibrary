export interface DiceSpecial {
  /** 特殊骰子词条名（对应术语词典「特殊骰子」分区的词条名，已去参数位）。 */
  name: string
  /** 参数值（仅 hasParam 词条有意义，如「多重攻击」×3）。空串 = 未填。 */
  param: string
}

export interface Dice {
  baseType: string
  /**
   * @deprecated 单特殊骰子（旧字段）。读一律走 `diceSpecials()`：
   * 老数据只有它时会被折成单元素数组，之后由编辑器写进 `specials`。
   */
  specialType: string
  /**
   * 特殊骰子列表（2026-12 QOL #17）：一颗骰子至多 2 个特殊类型
   * （如「不可摧毁 + 重复投掷」），强行归一会砍掉已有属性。
   * 缺省 = 无；老数据由 `normalizeDice` 从 `specialType` 折进来。
   */
  specials?: DiceSpecial[]
  rangeMin?: number
  rangeMax?: number
  /** 命中时效果列表（每颗骰子至多 3 条）。 */
  effects: string[]
  /** @deprecated 旧版单条命中效果；加载旧数据时迁移进 `effects`。 */
  effect?: string
  /** @deprecated 旧版合并数值（如 "4-8"）；加载旧数据时迁移进 `rangeMin`/`rangeMax`。 */
  range?: string
}

export interface BattleHope {
  count: number
  cost: string
  effect: string
}

export type CardFinishId = 'paperback' | 'realistic' | 'expressionist'
export const DEFAULT_CARD_FINISH: CardFinishId = 'expressionist'

export function normalizeCardFinish(value?: string | null): CardFinishId {
  return value === 'paperback' || value === 'realistic' || value === 'expressionist' ? value : DEFAULT_CARD_FINISH
}

export interface BattleCard {
  /** 一级卡装订版本；缺省 = 表现主义。异常实体衍生卡不读此字段，跟随宿主实体。 */
  finish?: CardFinishId
  prefix?: string
  name: string
  cost: number
  type: string
  tags: string[]
  effects: string[]
  dice: Dice[]
  /** 望机制（SHM 卡牌专属）：最多触发次数 | 每次触发消耗 | 每次触发后效果。 */
  hope?: BattleHope
  /** 卡牌属性（PKM/BASE 模板开放显示）：宝可梦属性名，如「火」。 */
  attr?: string
  /**
   * 卡名样式（2026-12 二级卡牌引入）：与 Mechanism.format 同构，可自由取色。
   * 只作用于**卡名文字**——类型色（卡图/角标）必须保持类型语义，不得被它覆盖。
   * 缩略图与详情图同源；缺省 = 卡面默认墨色。
   */
  nameFormat?: TermFormat
}

export interface TermFormat {
  color: string
  bold: boolean
  italic: boolean
  underline: 'none' | 'thin' | 'thick' | 'double'
  bgColor?: string
}

export interface Passive {
  name: string
  effect: string
  /** 多形态共用标记：true = 所有形态同一份，切换形态时保持在原位。 */
  shared?: boolean
  /** 非共享时，形态 2..N 的名称/效果变体（与 forms 对齐，长度 = 形态数 - 1）。 */
  variants?: Array<{ name: string; effect: string }>
}

export interface Mechanism {
  name: string
  stack: string
  type: string
  desc: string
  format?: TermFormat
  /** 私人词条前缀标记（emoji 文本，≤2 grapheme）。缺省 = 忏悔主题里回退小圆点。 */
  emoji?: string
}

export interface CardDeck {
  combat: BattleCard[]
  special: BattleCard[]
  ego?: BattleCard[]
  /** RHD 模组区卡牌（定位同 LOB 的 EGO 栏）。 */
  modules?: BattleCard[]
  /** PKM 宝可梦能量区卡牌。 */
  energy?: BattleCard[]
}

export interface MindBuff {
  name: string
  effect: string
  format?: TermFormat
  /** 私人词条前缀标记（emoji 文本）；与 Mechanism.emoji 同义（LOB「心」也是私人词条）。 */
  emoji?: string
}

/** 骰子命中时效果列表；兼容旧 `effect` 单条字段。 */
export function diceEffects(d: Dice): string[] {
  return Array.isArray(d.effects) ? d.effects : d.effect ? [d.effect] : []
}

/** 一颗骰子最多容纳的特殊骰子数（不可摧毁 + 重复投掷 这类叠加需要）。 */
export const DICE_SPECIAL_MAX = 2

/** 特殊骰子词条的参数位后缀：`多重攻击 X次` → `多重攻击`。 */
export const DICE_PARAM_SUFFIX = /\s*X(层|点|次|颗|滴|回合|级|张|时|年|月|日)\s*$/

/**
 * 骰子的特殊骰子列表（唯一读口径）。
 * `specials` 有值直接用；否则把旧 `specialType` 折成单元素（老数据零迁移）。
 * 过滤掉空名与非法项，参数一律转成 trim 后的字符串。
 * 名字一律去参数位后缀（`多重攻击 X次` → `多重攻击`）—— 存进来的可能是词典原名，
 * 显示与查表都按去后缀的名字走（2026-12 QOL #17 修「多重攻击 X次x2」）。
 */
export function diceSpecials(d: Dice): DiceSpecial[] {
  if (Array.isArray(d.specials) && d.specials.length) {
    const out: DiceSpecial[] = []
    for (const sp of d.specials) {
      const raw = typeof sp?.name === 'string' ? sp.name.trim() : ''
      const name = raw.replace(DICE_PARAM_SUFFIX, '').trim()
      if (!name) continue
      out.push({ name, param: sp?.param == null ? '' : String(sp.param).trim() })
      if (out.length >= DICE_SPECIAL_MAX) break
    }
    return out
  }
  const legacy = typeof d.specialType === 'string' ? d.specialType.trim().replace(DICE_PARAM_SUFFIX, '').trim() : ''
  return legacy ? [{ name: legacy, param: '' }] : []
}

/** 特殊骰子的显示文本：`多重攻击×3` / `不可摧毁`（无参数时只出名字）。 */
export function diceSpecialLabel(sp: DiceSpecial): string {
  const name = sp?.name?.trim() ?? ''
  const param = sp?.param == null ? '' : String(sp.param).trim()
  return name && param ? `${name}×${param}` : name
}

/** 骰子数值标签（"min-max"）；兼容旧 `range` 字符串。 */
export function diceRangeLabel(d: Dice): string {
  const mn = Number(d.rangeMin)
  const mx = Number(d.rangeMax)
  const hasMn = d.rangeMin != null && String(d.rangeMin).trim() !== ''
  const hasMx = d.rangeMax != null && String(d.rangeMax).trim() !== ''
  if (hasMn && hasMx && Number.isFinite(mn) && Number.isFinite(mx)) return `${mn}-${mx}`
  if (d.range) return d.range
  return ''
}

/** 归一化骰子数据：把旧 `effect`/`range` 字段迁移进 `effects`/`rangeMin`/`rangeMax`。 */
export function normalizeDice(d: Dice): void {
  if (!Array.isArray(d.effects)) d.effects = d.effect ? [d.effect] : []
  delete d.effect
  if ((d.rangeMin == null || d.rangeMax == null) && d.range) {
    const m = String(d.range).trim().match(/^(\d+)\s*-\s*(\d+)$/)
    if (m && m[1] && m[2]) {
      const mn = Number(m[1])
      const mx = Number(m[2])
      if (Number.isFinite(mn)) d.rangeMin = mn
      if (Number.isFinite(mx)) d.rangeMax = mx
    }
  }
  delete d.range
  // 特殊骰子：老数据只有 `specialType` 时折进 `specials`（单一读口径 diceSpecials）。
  // 已经是数组就只做规范化（去空名、截到上限），不覆盖用户写下的内容。
  // 规范化后全空（例如只写了空名）时回落 legacy —— 宁可少一个字段也不丢用户数据。
  // 落库名字一律去参数位后缀：`多重攻击 X次` → `多重攻击`（显示是 `多重攻击×3`）。
  const legacy = typeof d.specialType === 'string' ? d.specialType.trim().replace(DICE_PARAM_SUFFIX, '').trim() : ''
  if (Array.isArray(d.specials) && d.specials.length) {
    const cleaned = diceSpecials({ ...d, specialType: '' })
    if (cleaned.length) d.specials = cleaned
    else if (legacy) d.specials = [{ name: legacy, param: '' }]
    else delete d.specials
  } else if (legacy) {
    d.specials = [{ name: legacy, param: '' }]
  } else {
    delete d.specials
  }
}

/** 归一化战斗卡牌：把旧 `【望】：a | b | c` 单条字符串迁移进 `hope` 字段，并从效果列表移除。 */
export function normalizeCard(c: BattleCard): void {
  if (!Array.isArray(c.effects)) c.effects = []
  for (const d of c.dice ?? []) normalizeDice(d)
  if (c.hope) return
  const i = c.effects.findIndex((e) => /^【望】：/.test(e))
  if (i < 0) return
  const effStr = c.effects[i]
  if (effStr == null) return
  const m = effStr.match(/^【望】：(.+?)\s*\|\s*(.+?)\s*\|\s*(.+)$/)
  if (!m) return
  const first = m[1]
  const second = m[2]
  const third = m[3]
  if (first == null || second == null || third == null) return
  const count = parseInt(first, 10)
  c.hope = {
    count: Number.isFinite(count) ? count : 0,
    cost: second.trim(),
    effect: third.trim(),
  }
  c.effects.splice(i, 1)
}
