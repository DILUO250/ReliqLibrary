/**
 * 遗迹图书馆 · 共享领域类型
 * 前后端共用的一份领域模型定义。
 */

import { MECHANICS_TEXT, MECHANICS_IMAGES } from './battleMechanics.js'

export type DepartmentId = 'turris' | 'armarium' | 'collegium' | 'director'

export type PermissionLevel = 'A' | 'B' | 'C' | 'D'

export type AnomalyLevel = 'safe' | 'euclid' | 'keter'

export type AnomalySubLevel =
  | 'safe-stable'
  | 'safe-neutralized'
  | 'safe-explained'
  | 'euclid-mystery'
  | 'euclid-thaumiel'
  | 'keter-zayin'
  | 'keter-teth'
  | 'keter-he'
  | 'keter-waw'
  | 'keter-aleph'

export type AnomalyStatus =
  | 'discovered'
  | 'assessing'
  | 'contained'
  | 'researching'
  | 'extracted'
  | 'neutralized'
  | 'escaped'

export type SpaceLevel = 'safe' | 'euclid' | 'keter'

export type SpaceSubLevel =
  | 'safe-logos'
  | 'safe-neutralized'
  | 'safe-soma'
  | 'euclid-nexus'
  | 'euclid-thaumiel'
  | 'keter-naama'
  | 'keter-tg'
  | 'keter-golach'
  | 'keter-exe'
  | 'keter-samael'

export type SpaceStatus = 'discovered' | 'assessing' | 'controlled' | 'harvesting' | 'breached'

export type RepositoryType = 'entity' | 'life' | 'nature' | 'page'

export type PageType = 'combat' | 'abnormality' | 'ego'

export type CardType = 'tool' | 'trinket' | 'consumable' | 'skill' | 'tag'

export type PackType = 'standard' | 'advanced' | 'special'

export type GuestStatus = 'invited' | 'receiving' | 'converted' | 'survived' | 'withdrawn'

export type FactionType = 'hostile' | 'neutral' | 'special'

export type CorePageColor = 'red' | 'blue' | 'green' | 'gold' | 'neutral'

export type BattleSystemId = 'base' | 'lob' | 'pkm' | 'rhd'

export type ResistValue = 0.5 | 1.0 | 1.5

export interface ResistProfile {
  slash: ResistValue
  pierce: ResistValue
  strike: ResistValue
}

export interface ResistSet {
  physic: ResistProfile
  chaos: ResistProfile
}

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

export interface LibrarianSystemData {
  hasSanity?: boolean
  hasEgo?: boolean
  hasMind?: boolean
  egoManifest?: string
  distortionName?: string
  mind?: MindBuff
  sanityMin?: number
  sanityMax?: number
  /** 理智值增加条件 */
  sanityGainCond?: string
  /** 理智值减少 */
  sanityLossCond?: string
  panicType?: string
  panicLow?: string
  panicPanic?: string
  /** 单位元素属性（1~2 个）：ELEMENT_TYPES 值；空槽 = ELEMENT_EMPTY（留空）。 */
  attributes?: string[]
  /** PKM 对战形态：MEGA 进化形态名（如「超级喷火龙X」；留空 = 无 MEGA 形态）。 */
  megaForm?: string
  /** PKM 对战形态：专属 Z 招式名（留空 = 无 Z 招式）。 */
  zMove?: string
  /** PKM 对战形态：超极巨化形态名（留空 = 仅普通极巨化）。 */
  gmaxForm?: string
  /** PKM 对战形态：太晶属性（PKM_TYPES 值；'无属性' = 未太晶化）。 */
  teraType?: string
  /** RHD 职业（RHD_CLASSES 的 name，空串 = 未选择）。 */
  profession?: string
  /** RHD 元素损伤上限（默认 100）。 */
  elementDamage?: number
  /** RHD 法术抗性（缺省 = 未填写）。展示位置与体力/失衡抗性同属「核心书页·基础数值」面板。 */
  magicResist?: number
  /** PKM 奇迹能量种类（预留）。 */
  energyTypes?: string[]
  /** PKM 每名训练师可召唤的宝可梦数量（预留）。 */
  summonCapacity?: number
  /** RHD 已消耗部署点数（预留）。 */
  deploy?: number
  /** RHD 精英化阶段（0~2，预留）。 */
  elite?: number
}

/** 多形态馆员的最大形态数。 */
export const MAX_FORMS = 4

/** 单个形态：形态名 + 该形态独立的基础数值 + 该形态独立的卡组（含特殊栏/额外栏）。 */
export interface LibrarianForm {
  name: string
  hp: number
  stagger: number
  sanity: number
  speedMin: number
  speedMax: number
  /** 重量（权重），1~10 的基础数值；与位移/破防/击飞等能力交互。 */
  weight: number
  /**
   * 召唤物容量（二级单位专属，QOL #15）：该单位**自身占用**的容量（消耗值，不是产出值）。
   * 缺省 = 未填写；一级单位恒缺省。与体力/重量同区，随形态独立。
   */
  summonCapacity?: number
  resist: ResistSet
  /** 元素属性（多形态 QOL #7：每形态独立；旧数据缺失时回退 systemData.attributes）。 */
  attributes?: string[]
  /** 特殊机制（多形态 QOL #7：每形态独立；旧数据缺失时回退 sheet.mechanisms）。 */
  mechanisms?: Mechanism[]
  cards: CardDeck
}

export interface LibrarianSheet {
  battleSystem: BattleSystemId
  romanNum: string
  name: string
  /** 阵营（跨形态共享）。 */
  factions: string[]
  faction: string
  /** 单条有序被动列表；每条可标 shared 或带 variants（见 Passive）。 */
  passives: Passive[]
  mechanisms: Mechanism[]
  /** 形态列表（1..MAX_FORMS）。单形态 = length 1；基础数值与卡组随形态。 */
  forms: LibrarianForm[]
  systemData?: LibrarianSystemData
}

export function emptyForm(): LibrarianForm {
  return {
    name: '',
    hp: 50,
    stagger: 30,
    sanity: 0,
    speedMin: 5,
    speedMax: 6,
    weight: 3,
    resist: {
      physic: { slash: 1.0, pierce: 1.0, strike: 1.0 },
      chaos: { slash: 1.0, pierce: 1.0, strike: 1.0 },
    },
    attributes: [ELEMENT_EMPTY, ELEMENT_EMPTY],
    mechanisms: [],
    cards: { combat: [], special: [], ego: [], modules: [], energy: [] },
  }
}

export function emptySheet(battleSystem: BattleSystemId = 'base'): LibrarianSheet {
  return {
    battleSystem,
    romanNum: 'NaN',
    name: '',
    factions: [],
    faction: '',
    passives: [defaultSpeedPassive(battleSystem)],
    mechanisms: [],
    forms: [emptyForm()],
    systemData:
      battleSystem === 'rhd'
        ? { elementDamage: 100, profession: '' }
        : battleSystem === 'pkm'
          ? { attributes: [ELEMENT_EMPTY, ELEMENT_EMPTY], teraType: '无属性' }
          : { attributes: [ELEMENT_EMPTY, ELEMENT_EMPTY] },
  }
}

/** 形态数（单形态 = 1）。 */
export function formCount(sheet: LibrarianSheet): number {
  return Array.isArray(sheet.forms) && sheet.forms.length > 0 ? sheet.forms.length : 1
}

/** 是否多形态（形态数 ≥ 2）。 */
export function isMultiForm(sheet: LibrarianSheet): boolean {
  return formCount(sheet) >= 2
}

/**
 * 二级单位（QOL #15）：衍生物 / 附加单位 —— 不占楼层罗马编号。
 * 判定口径与楼层页「附加单位」分区一致（`!!rarity`），`hostLibrarianId` 作兜底并集
 * （宿主尚未绑定 / 异常实体宿主 -1 的附加单位同样算二级）。
 * 预览、编辑器、导出三处**只调用本函数**，禁止各自写条件。
 */
export function isSecondaryUnit(
  row: { rarity?: string | null; hostLibrarianId?: number | null } | null | undefined,
): boolean {
  if (!row) return false
  return !!(row.rarity && row.rarity.trim()) || row.hostLibrarianId != null
}

/**
 * 同化 / 侵蚀 / 超频单位（QOL #15）：二级单位的体力、失衡抗性、速度区间**三项全部为 0**，
 * 数值从宿主继承。`weight` 不参与判定（它始终是实际值）。
 * 三项必须全 0 —— 只填了其中一两项为 0 不判，避免半填状态被误判成继承。
 */
export function isInheritingForm(
  f: Pick<LibrarianForm, 'hp' | 'stagger' | 'speedMin' | 'speedMax'> | null | undefined,
): boolean {
  if (!f) return false
  return !f.hp && !f.stagger && !f.speedMin && !f.speedMax
}

/** 取第 i 个形态在某被动上的 name/effect（shared 或 i=0 用本值；否则取 variants[i-1]）。 */
export function passiveForForm(p: Passive, i: number): { name: string; effect: string } {
  if (p.shared || i === 0) return { name: p.name, effect: p.effect }
  const v = p.variants?.[i - 1]
  return v ?? { name: p.name, effect: p.effect }
}

/** 机制深拷贝（复制到其它形态时用；副本与原机制完全独立）。 */
export function cloneMechanism(m: Mechanism): Mechanism {
  return {
    name: m.name,
    stack: m.stack,
    type: m.type,
    desc: m.desc,
    ...(m.format ? { format: { ...m.format } } : {}),
    ...(m.emoji != null ? { emoji: m.emoji } : {}),
  }
}

/** 取第 i 个形态的特殊机制（旧数据未下沉时回退 sheet.mechanisms）。 */
export function formMechanisms(sheet: LibrarianSheet, i = 0): Mechanism[] {
  const f = sheet.forms?.[i] ?? sheet.forms?.[0]
  return f?.mechanisms ?? sheet.mechanisms ?? []
}

/** 取第 i 个形态的元素属性（旧数据未下沉时回退 systemData.attributes）。 */
export function formAttributes(sheet: LibrarianSheet, i = 0): string[] {
  const f = sheet.forms?.[i] ?? sheet.forms?.[0]
  return f?.attributes ?? sheet.systemData?.attributes ?? [ELEMENT_EMPTY, ELEMENT_EMPTY]
}

export function toCode(id: BattleSystemId): string {
  return BATTLE_SYSTEMS[id]?.code ?? id.toUpperCase()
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

/** 归一化一套卡组：五区补齐 + 每张卡走 normalizeCard（兼容旧 effect/range/【望】：字符串）。 */
function normalizeDeck(cards: Partial<CardDeck> | undefined): CardDeck {
  const deck: CardDeck = {
    combat: Array.isArray(cards?.combat) ? cards.combat : [],
    special: Array.isArray(cards?.special) ? cards.special : [],
    ego: Array.isArray(cards?.ego) ? cards.ego : [],
    modules: Array.isArray(cards?.modules) ? cards.modules : [],
    energy: Array.isArray(cards?.energy) ? cards.energy : [],
  }
  // 五个卡组区全量归一化——modules(RHD 模组)/energy(PKM 能量) 曾被漏掉，
  // 旧格式卡牌（effect 单条、【望】：字符串）在这些区不会被规范化
  const lists: BattleCard[][] = [deck.combat, deck.special, deck.ego ?? [], deck.modules ?? [], deck.energy ?? []]
  for (const list of lists) {
    for (const c of list) normalizeCard(c)
  }
  return deck
}

/** 归一化抗性（非法值回退 1.0）。 */
function normalizeResist(r: unknown): ResistSet {
  const pick = (v: unknown): ResistValue => (v === 0.5 || v === 1.5 ? v : 1.0)
  const o = (r ?? {}) as { physic?: Partial<ResistProfile>; chaos?: Partial<ResistProfile> }
  return {
    physic: { slash: pick(o.physic?.slash), pierce: pick(o.physic?.pierce), strike: pick(o.physic?.strike) },
    chaos: { slash: pick(o.chaos?.slash), pierce: pick(o.chaos?.pierce), strike: pick(o.chaos?.strike) },
  }
}

/** 重量归一化：1~10 取整，非法/越界回退默认值 3。 */
function normalizeWeight(v: unknown): number {
  const n = Math.trunc(Number(v))
  return Number.isFinite(n) && n >= 1 && n <= 10 ? n : 3
}

/** 归一化单个形态（缺省补齐 + 卡组/抗性归位）。 */
function normalizeForm(f: {
  name?: unknown
  hp?: unknown
  stagger?: unknown
  sanity?: unknown
  speedMin?: unknown
  speedMax?: unknown
  weight?: unknown
  summonCapacity?: unknown
  resist?: unknown
  attributes?: unknown
  mechanisms?: unknown
  cards?: Partial<CardDeck>
}): LibrarianForm {
  return {
    name: typeof f.name === 'string' ? f.name : '',
    hp: Number(f.hp) || 0,
    stagger: Number(f.stagger) || 0,
    sanity: Number(f.sanity) || 0,
    speedMin: Number(f.speedMin) || 0,
    speedMax: Number(f.speedMax) || 0,
    weight: normalizeWeight(f.weight),
    // 召唤物容量：只接受有限数字（≥0 取整）；缺省不写，保持 undefined = 未填写。
    ...(Number.isFinite(Number(f.summonCapacity)) && f.summonCapacity !== null && f.summonCapacity !== ''
      ? { summonCapacity: Math.trunc(Number(f.summonCapacity)) }
      : {}),
    resist: normalizeResist(f.resist),
    // 缺省不写：保持 undefined，交给 parseSheet 从 sheet/systemData 复制（旧数据回退）。
    ...(Array.isArray(f.attributes) ? { attributes: normalizeAttributes(f.attributes) } : {}),
    ...(Array.isArray(f.mechanisms) ? { mechanisms: normalizeMechanisms(f.mechanisms) } : {}),
    cards: normalizeDeck(f.cards),
  }
}

/** 元素属性归一化（旧哨兵 '无属性' → '无'；非法值回退空哨兵）。 */
function normalizeAttributes(list: unknown[]): string[] {
  return list.map((a) =>
    a === '无属性' ? '无' : typeof a === 'string' && ELEMENT_TYPES.includes(a) ? a : ELEMENT_EMPTY,
  )
}

/** 特殊机制归一化（string → 结构；保证字段齐全，避免渲染层到处判空）。 */
function normalizeMechanisms(list: unknown): Mechanism[] {
  return (Array.isArray(list) ? list : []).map((m) => {
    if (typeof m === 'string') return { name: m, stack: '', type: '', desc: '' }
    const o = m as Partial<Mechanism>
    return {
      name: o.name ?? '',
      stack: o.stack ?? '',
      type: o.type ?? '',
      desc: o.desc ?? '',
      ...(o.format ? { format: o.format } : {}),
      ...(o.emoji != null ? { emoji: o.emoji } : {}),
    }
  })
}

/** 归一化 systemData（缺省 + 旧 mind 字符串迁移 + 元素属性旧值迁移）。 */
function normalizeSystemData(d: unknown): LibrarianSystemData {
  const o = (d ?? {}) as LibrarianSystemData
  if (o.mind != null && typeof o.mind === 'string') {
    o.mind = { name: '心 :: [未命名]', effect: o.mind }
  }
  // 元素属性：旧哨兵 '无属性' 迁移为真实属性 '无'；其余非法值/缺省回退留空哨兵。
  if (Array.isArray(o.attributes)) {
    o.attributes = normalizeAttributes(o.attributes)
  } else {
    o.attributes = [ELEMENT_EMPTY, ELEMENT_EMPTY]
  }
  return o
}

export function parseSheet(raw?: string | null): LibrarianSheet | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as {
      battleSystem?: BattleSystemId
      romanNum?: unknown
      name?: unknown
      factions?: unknown
      faction?: unknown
      mechanisms?: unknown
      passives?: unknown
      forms?: unknown
      systemData?: unknown
      // 旧单层字段（迁移用）
      hp?: unknown
      stagger?: unknown
      sanity?: unknown
      speedMin?: unknown
      speedMax?: unknown
      resist?: unknown
      cards?: Partial<CardDeck>
    }

    // —— 被动归一化（string → 结构；补 shared/variants 字段）——
    const passives: Passive[] = (Array.isArray(s.passives) ? s.passives : []).map((p) => {
      if (typeof p === 'string') return { name: '', effect: p }
      const o = p as Partial<Passive>
      return {
        name: o.name ?? '',
        effect: o.effect ?? '',
        ...(o.shared != null ? { shared: o.shared } : {}),
        ...(Array.isArray(o.variants)
          ? { variants: o.variants.map((v) => ({ name: v?.name ?? '', effect: v?.effect ?? '' })) }
          : {}),
      }
    })

    // —— 形态归一化：旧单层 → 合成单形态；新格式 → 逐形态归一 ——
    const rawForms = Array.isArray(s.forms) && s.forms.length > 0 ? s.forms : undefined
    const forms: LibrarianForm[] = rawForms
      ? rawForms.map((f) => normalizeForm(f as Parameters<typeof normalizeForm>[0]))
      : [normalizeForm({ hp: s.hp, stagger: s.stagger, sanity: s.sanity, speedMin: s.speedMin, speedMax: s.speedMax, resist: s.resist, cards: s.cards })]

    const systemData = normalizeSystemData(s.systemData)
    const legacyMechanisms = normalizeMechanisms(s.mechanisms)
    // 多形态 QOL #7：特殊机制与元素属性下沉到「形态」。旧数据（形态未带这两个字段）
    // 在这里各给一份**独立深拷贝**，保证渲染不缺内容；一经编辑保存即落为形态自有数据。
    for (const f of forms) {
      if (!f.mechanisms) f.mechanisms = legacyMechanisms.map(cloneMechanism)
      if (!f.attributes) f.attributes = [...(systemData.attributes ?? [ELEMENT_EMPTY, ELEMENT_EMPTY])]
    }

    return {
      battleSystem: s.battleSystem ?? 'base',
      romanNum: typeof s.romanNum === 'string' ? s.romanNum : 'NaN',
      name: typeof s.name === 'string' ? s.name : '',
      factions: Array.isArray(s.factions) ? s.factions : [],
      faction: typeof s.faction === 'string' ? s.faction : '',
      mechanisms: legacyMechanisms,
      passives,
      forms,
      systemData,
    }
  } catch {
    return null
  }
}

const ROMAN: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

export function toRoman(n: number): string {
  let num = Math.floor(n)
  if (!Number.isFinite(num) || num < 1) return ''
  if (num > 3999) num = 3999
  let out = ''
  for (const [v, r] of ROMAN) {
    while (num >= v) {
      out += r
      num -= v
    }
  }
  return out
}

/** 系统六维属性评分（1~5，用于战斗系统页雷达图）。 */
export interface BattleSystemMetrics {
  /** 进攻性 */
  offense: number
  /** 防守性 */
  defense: number
  /** 速度线 */
  speed: number
  /** 资源循环 */
  resource: number
  /** 成长上限 */
  growth: number
  /** 上手门槛（1=极易上手，5=门槛高） */
  learning: number
}

/** 基础数值表的一行。 */
export interface BattleStatRow {
  label: string
  value: string
}

/** 基础数值表：多模板系统（PKM 训练师|宝可梦、RHD 信标|其他单位）为多张表。 */
export interface BattleStatTable {
  /** 表头标题（双列模板如「训练师 | 宝可梦」；可省略）。 */
  title?: string
  rows: BattleStatRow[]
}

/** 卡组区 id：combat/special 为通用模板区，其余为系统专属区。 */
export type DeckZoneId = 'combat' | 'special' | 'ego' | 'modules' | 'energy'

/** 卡组区配置：编辑器与预览按各系统的 deckZones 渲染卡牌区。 */
export interface DeckZoneInfo {
  key: DeckZoneId
  label: string
  hint?: string
}

/** 统计一套卡组在某组卡区内的总卡数（跨 combat/special/ego/modules/energy 求和）。 */
export function countDeckCards(deck: CardDeck, zones: readonly DeckZoneId[]): number {
  let n = 0
  for (const z of zones) {
    const list = deck[z]
    if (Array.isArray(list)) n += list.length
  }
  return n
}

/** 楼层子模块 id：librarians/extras 为通用区，abnormalEntities 为 LOB 专属，reserved 为预留占位。 */
export type FloorTabId = 'librarians' | 'extras' | 'abnormalEntities' | 'reserved'

/** 楼层子模块配置：FloorDeck 按各系统的 floorTabs 渲染楼层卡下的二级菜单。 */
export interface FloorTabInfo {
  key: FloorTabId
  label: string
  icon: string
  hint?: string
}

/** RHD 职业定义。 */
export interface BattleProfession {
  emoji: string
  name: string
  desc: string
}

/** RHD 的 10 个职业（每场战斗必须 1 名信标 + 最多 12 名不同职业单位）。 */
export const RHD_CLASSES: BattleProfession[] = [
  { emoji: '☀', name: '信标', desc: '保护目标；拥有独立数值模板、独立卡组容量，信标存活带来正面收益' },
  { emoji: '🚩', name: '先锋', desc: '前期开场单位，能够恢复“部署费用”与卡牌回转' },
  { emoji: '🗡', name: '近卫', desc: '近战输出单位，能够叠加物理异常与法术异常' },
  { emoji: '🪄', name: '术士', desc: '法术远程输出单位，能够叠加法术异常' },
  { emoji: '🏹', name: '狙击', desc: '物理远程输出单位，能够叠加物理异常' },
  { emoji: '🛡', name: '重装', desc: '承伤单位，能够吸引敌方火力并承受大量压力' },
  { emoji: '⚕️', name: '医疗', desc: '治疗单位，能够恢复我方单位体力、技力与卡牌回转' },
  { emoji: '🔩', name: '辅助', desc: '辅助单位，能够恢复我方单位体力并带来拐力' },
  { emoji: '🎾', name: '特种', desc: '特殊单位，技能组不定与攻击方式不定，上下限差距大' },
  { emoji: '🍴', name: '突击', desc: '输出终端单位，能够消耗敌方的物理异常与法术异常造成大量伤害' },
]

/** RHD 职业的展示行（「🗡近卫：近战输出单位，…」）。 */
export function professionLabel(name: string): string {
  const c = RHD_CLASSES.find((p) => p.name === name)
  return c ? `${c.emoji}${c.name}：${c.desc}` : name
}

/** PKM 属性选项：无属性 + 18 种宝可梦属性（与机制词条分组同名）。 */
const PKM_TYPE_GROUPS: string[] = [
  '一般', '格斗', '飞行', '毒', '地面', '岩石', '虫', '幽灵', '钢',
  '火', '水', '草', '电', '超能', '冰', '龙', '恶', '妖精',
]

/** PKM 卡牌属性选择器的 19 个选项（无属性 + 18 基础；卡牌属性沿用，暂不动）。 */
export const PKM_TYPES: string[] = ['无属性', ...PKM_TYPE_GROUPS]

/** 20 个元素属性：18 基础 + 错误 + 无（单位与楼层元素属性的唯一来源，顺序即弹窗罗列顺序）。 */
export const ELEMENT_TYPES: string[] = [...PKM_TYPE_GROUPS, '错误', '无']

/** 元素属性空槽哨兵：编辑器「留空」选项的存储值。 */
export const ELEMENT_EMPTY = ''

/** 元素属性有效值集合（用于校验/过滤留空）。 */
export function isElementType(v: unknown): v is string {
  return typeof v === 'string' && ELEMENT_TYPES.includes(v)
}

/** 元素属性 → 图标 URL（图标文件名与属性名一一对应，含「无」→ 无.png）。 */
export function elementIconUrl(name: string): string {
  return `/art/turris/element/${encodeURIComponent(name)}.png`
}

/** 单位/楼层元素属性显示规则：过滤掉留空哨兵，返回真实属性列表（可能为 0~3 个）。 */
export function elementAttributeDisplay(attributes?: readonly unknown[]): string[] {
  return (attributes ?? []).filter((t): t is string => typeof t === 'string' && isElementType(t))
}

/** 楼层元素属性槽位数（第一/第二/第三属性）。 */
export const FLOOR_ATTRIBUTE_SLOTS = 3

/** 单位元素属性槽位数（第一/第二属性）。 */
export const UNIT_ATTRIBUTE_SLOTS = 2

/**
 * 解析楼层元素属性（后端 floors.attributes 是 JSON 字符串；也可能已被前端解析为数组）。
 * 归一到 FLOOR_ATTRIBUTE_SLOTS 个槽位：合法值保留，非法/缺失回退留空哨兵。
 */
export function parseFloorAttributes(raw?: unknown): [string, string, string] {
  let arr: unknown[] | null = null
  if (Array.isArray(raw)) arr = raw
  else if (typeof raw === 'string' && raw.trim()) {
    try {
      const v = JSON.parse(raw)
      if (Array.isArray(v)) arr = v
    } catch {
      /* 坏 JSON 回退全留空 */
    }
  }
  const out: [string, string, string] = [ELEMENT_EMPTY, ELEMENT_EMPTY, ELEMENT_EMPTY]
  for (let i = 0; i < FLOOR_ATTRIBUTE_SLOTS; i++) {
    const v = arr?.[i]
    out[i] = typeof v === 'string' && isElementType(v) ? v : ELEMENT_EMPTY
  }
  return out
}

/** 18 种宝可梦属性的显示色（单一权威源：与 PKM_TYPE_GROUPS 顺序一一对应）。
 *  既用于生成「属性/属性名/属性异常状态」词条的 format 颜色，也用于卡牌属性标签着色。 */
export const PKM_TYPE_COLORS: Record<string, string> = {
  一般: '#9FA19F',
  格斗: '#FF8000',
  飞行: '#81B9EF',
  毒: '#9141CB',
  地面: '#915121',
  岩石: '#AFA981',
  虫: '#91A119',
  幽灵: '#704170',
  钢: '#60A1B8',
  火: '#E62829',
  水: '#2980EF',
  草: '#3FA129',
  电: '#FAC000',
  超能: '#EF4179',
  冰: '#3FD8FF',
  龙: '#5060E1',
  恶: '#50413F',
  妖精: '#EF70EF',
}

/** 取某属性的显示色；未知属性返回 undefined（调用方自行兜底）。 */
export function pkmTypeColor(name: string): string | undefined {
  return PKM_TYPE_COLORS[name]
}

/** 20 个元素属性的配色：18 基础沿用 PKM_TYPE_COLORS，补充「错误」「无」。 */
export const ELEMENT_TYPE_COLORS: Record<string, string> = {
  ...PKM_TYPE_COLORS,
  错误: '#6b5f8a',
  无: '#9a938a',
}

/** 取某元素属性的配色；未知返回 undefined。 */
export function elementTypeColor(name: string): string | undefined {
  return ELEMENT_TYPE_COLORS[name]
}

/** 单位元素属性显示规则：过滤留空哨兵，返回真实属性（0~2 个）。 */
export function pkmAttributeDisplay(attributes?: string[]): string[] {
  return elementAttributeDisplay(attributes)
}

export interface BattleSystemInfo {
  id: BattleSystemId
  zh: string
  code: string
  desc: string
  costLabel: string
  costCap: number
  regen: number
  speedDice: number
  handLimit: number
  draw: number
  deckLimit: number
  keepHand: boolean
  /** 额外卡牌区描述（如 LOB 的 EGO 栏）；缺省表示未录入。 */
  extraDeckZone?: string
  /** 队伍容量（单场剧目的常规上阵人数）。 */
  teamCapacity?: string
  /** 卡组区配置：编辑器/预览按此渲染（combat+special 为通用区，其余系统专属）。 */
  deckZones: DeckZoneInfo[]
  /** 楼层子模块配置：楼层卡下的二级菜单按此渲染（librarians/extras 通用，abnormalEntities=LOB，其余系统预留）。 */
  floorTabs: FloorTabInfo[]
  /** 卡牌前缀白名单（cardPrefixes 的 name）。 */
  cardPrefixes: string[]
  /** 被动名称可用前缀（如 RHD 的 ELIT1. ELIT2.）。 */
  passivePrefixes?: string[]
  /** 基础数值表（多模板系统为多张表；缺省时由扁平字段拼单表）。 */
  statTables?: BattleStatTable[]
  /** 机制说明（多行文本，战斗系统页展示）。 */
  mechanicsDesc?: string
  /** 机制说明表格图片（/art/turris/systems/ 下文件路径）。 */
  mechanicsImages?: string[]
  /** 六维属性评分（雷达图数据）。 */
  metrics?: BattleSystemMetrics
  /** 系统优势描述。 */
  pros?: string
  /** 系统劣势描述。 */
  cons?: string
  /** 系统固定被动「速战速决」的模板变体（第 1 条被动）。未定义时回退为单条默认。 */
  speedPassives?: Passive[]
}

export type LibrarianRole =
  | 'curator'
  | 'librarian'
  | 'seeker'
  | 'chronicler'
  | 'internal'
  | 'director'

/** 附加单位的稀有度前缀；'' 表示常规馆员。 */
export type LibrarianRarity = '' | 'N' | 'R' | 'SR' | 'SSR' | 'RR' | 'UR'

export const RARITIES: ReadonlyArray<Exclude<LibrarianRarity, ''>> = ['N', 'R', 'SR', 'SSR', 'RR', 'UR']

/** 星级上限：与 frontend/public/art/turris/stars/star{1..6}.png 的贴图一一对应。 */
export const LIBRARIAN_STAR_MAX = 6

export interface Floor {
  id: number
  name: string
  latinName: string
  code: string
  designation: string
  theme: string
  battleSystem: BattleSystemId
  description: string
  sortOrder: number
  artwork: string
  /** 楼层元素属性（1~3 个）：ELEMENT_TYPES 值；空槽 = ELEMENT_EMPTY。 */
  attributes: string[]
  /** 最近编辑时间（ISO 字符串；楼层自身及所属馆员/异常实体的增删改由后端盖章，排序不盖章）；'' = 从未编辑。 */
  updatedAt: string
}

/** LOB 楼层的异常实体：名称 + 1~9 张情感书页/EGO（JSON）+ 实体编号，隶属楼层。 */
export interface AnomalyEntity {
  id: number
  floorId: number | null
  /** 实体编号，如 SCL-88889（可留空）。 */
  code: string
  /** 异常实体名称，如 欢乐泰迪。 */
  name: string
  /** AnomalySheet 的 JSON 字符串。 */
  sheet: string
  /** 整个异常实体的装订版本：规则母页、衍生二级卡与 EGO 工作区共用。 */
  finish: CardFinishId
  sortOrder: number
}

export interface Librarian {
  id: number
  name: string
  title: string
  department: DepartmentId
  role: LibrarianRole
  floorId: number | null
  /** 附加单位稀有度前缀（'' = 常规馆员）。 */
  rarity: string
  /** 星级（0/缺省 = 未评级；1~LIBRARIAN_STAR_MAX = 星数）。 */
  stars?: number
  /** 附加单位所属的正式馆员 ID；null/缺省 = 尚未绑定宿主；ANOMALY_HOST_ID = 异常实体宿主。 */
  hostLibrarianId?: number | null
  /** 立绘异形适配开关：1 = 启用异形适配（默认），0 = 原版强行适配（contain）。 */
  portraitAdapt?: number
  /** 隐藏属性显示开关：1 = 显示隐藏属性，0 = 关闭（默认）。按单位持久化。 */
  showHiddenAttrs?: number
  coreColor: CorePageColor
  affiliation: string
  status: string
  description: string
  sheet: string
  portrait: string
  portraitPreview: string
  sortOrder: number
}

export interface CorePage {
  id: number
  ownerId: number | null
  name: string
  hp: number
  stagger: number
  sanity: number
  passives: string
  mechanics: string
  color: CorePageColor
}

/**
 * 附加单位「宿主 = 异常实体」的哨兵值。hostLibrarianId 为 null = 未绑定、
 * 正整数 = 具体馆员宿主、本常量 = 笼统的「异常实体」宿主（情感书页/EGO 卡变出来的单位，
 * 不指向某个具体异常实体）。真实 librarian 主键恒为正整数，永不冲突。
 */
export const ANOMALY_HOST_ID = -1

export interface CombatPage {
  id: number
  name: string
  type: PageType
  floorId: number | null
  ownerId: number | null
  cost: number
  power: number
  effect: string
  cooldown: string
}

export interface Book {
  id: number
  title: string
  author: string
  source: string
  type: string
  synopsis: string
  worldId: number | null
}

export interface Anomaly {
  id: number
  code: string
  name: string
  level: AnomalyLevel
  subLevel: AnomalySubLevel
  status: AnomalyStatus
  appearance: string
  containment: string
  appendix: string
  worldId: number | null
  note: string
  /** 异常实体报告单（AnomalyReport 的 JSON 字符串；空串 = 未编辑过）。 */
  report: string
}

/* ---------- 异常实体报告单（SCL 报告单） ----------
 * 格式权威依据：草稿/1.2-藏书阁异常实体报告单/03-异常实体报告单-格式规范.md。
 * 一切列表字段（描述/收容/附录/文件/图片/附件/书页/警告线）条数动态，不设死。 */

/* 警告线锚点（2026-09-18 区间覆盖制改造）：
 * - block:* = 区块级插入点（线渲染在整块之前）；
 * - entry:<区块>:<N> = 条目级插入点（线渲染在该区块第 N 条条目之前，N 从 1 起；
 *   entry:figure 仅 N≥2 有意义——图片1 之前即影像资料标题之后，不单独提供）。
 * - 警告线语义为"区间覆盖制"：每条警告线闭合上一个受限区、开启自己的区，
 *   区间 governed SL = 最新一条警告线；可用插入点由 anomalyWarningAnchors(report)
 *   按文档顺序动态生成（编辑器下拉与渲染器共用同一份）。 */

export type AnomalyWarningBlockKey = 'head' | 'desc' | 'contain' | 'output' | 'figure-main'
export type AnomalyWarningEntryBlockKey = 'appendix' | 'files' | 'figure' | 'attachment'
export type AnomalyWarningAnchor =
  | `block:${AnomalyWarningBlockKey}`
  | `entry:${AnomalyWarningEntryBlockKey}:${number}`

/** 权限警告线：分割线，该线之下直到下一条警告线（或报告结尾）的内容需 sl 等级权限。 */
export interface AnomalyWarning {
  sl: number
  anchor: AnomalyWarningAnchor
}

export interface AnomalyAppendix {
  source: string
  body: string[]
}

/** 引用文件：quoted = 直接引用（渲染为带边框引用框）。 */
export interface AnomalyFile {
  source: string
  body: string[]
  quoted: boolean
}

export interface AnomalyFigure {
  caption: string
  url: string
}

export interface AnomalyAttachment {
  body: string[]
}

export interface AnomalyReportOutput {
  /** 薰陆香产能效率 · 等级词（自由文本，空 = N/A）。 */
  incenseGrade: string
  /** 薰陆香产能效率 · 数值范围（如 "5~12单位/太阳日"）。 */
  incenseRate: string
  /** 异常实体书页 1~9 条（允许 "N/A"）。 */
  pages: string[]
  /** EGO卡牌名（【】内文本，空 = 【N/A】）。 */
  egoCard: string
  /** 分配地：floors 表联动 id；null = 用 floorLabel 快照（楼层被删时"留名不留链"）。 */
  floorId: number | null
  /** 分配地显示快照（"迎书楼 – 历史层"），落库即最终值，零翻译层。 */
  floorLabel: string
}

export interface AnomalyReport {
  /** 1 = 旧纯文本段落；2 = 受限富文本 HTML + data-anomaly-ref 数据点引用。 */
  version?: 1 | 2
  warnings: AnomalyWarning[]
  description: string[]
  containment: string[]
  output: AnomalyReportOutput
  appendices: AnomalyAppendix[]
  files: AnomalyFile[]
  figures: AnomalyFigure[]
  attachments: AnomalyAttachment[]
}

export const ANOMALY_PAGE_MAX = 9
export const ANOMALY_WARNING_MAX = 6

const ANOMALY_BLOCK_ANCHORS: ReadonlySet<string> = new Set<string>([
  'head', 'desc', 'contain', 'output', 'figure-main',
])
const ANOMALY_ENTRY_BLOCK_RE = /^entry:(appendix|files|figure|attachment):([1-9]\d*)$/

/** 旧 `after`（区块键，before 语义）→ 新 anchor 的软映射（2026-09-18 前的数据零迁移）。 */
function legacyWarningAnchor(after: unknown): AnomalyWarningAnchor {
  switch (after) {
    case 'head': return 'block:head'
    case 'desc': return 'block:desc'
    case 'contain': return 'block:contain'
    case 'output': return 'block:output'
    case 'appendix': return 'entry:appendix:1'
    case 'files': return 'entry:files:1'
    case 'figure-main': return 'block:figure-main'
    case 'figures-rest': return 'entry:figure:2'
    case 'attachments': return 'entry:attachment:1'
    default: return 'block:figure-main' // 脏数据兜底（模板默认）
  }
}

function parseWarningAnchor(anchor: unknown, legacyAfter: unknown): AnomalyWarningAnchor {
  if (typeof anchor === 'string') {
    if (anchor.startsWith('block:') && ANOMALY_BLOCK_ANCHORS.has(anchor.slice(6))) {
      return anchor as AnomalyWarningAnchor
    }
    if (ANOMALY_ENTRY_BLOCK_RE.test(anchor)) return anchor as AnomalyWarningAnchor
  }
  return legacyWarningAnchor(legacyAfter)
}

function normalizeWarning(w: unknown): AnomalyWarning {
  const w0 = (w ?? {}) as Partial<AnomalyWarning> & { after?: unknown }
  const sl = Math.max(1, Math.min(99, Math.trunc(Number(w0.sl)) || 1))
  return { sl, anchor: parseWarningAnchor(w0.anchor, w0.after) }
}

export function emptyAnomalyReport(): AnomalyReport {
  return {
    version: 2,
    warnings: [],
    description: [],
    containment: [],
    output: {
      incenseGrade: '',
      incenseRate: '',
      pages: [],
      egoCard: '',
      floorId: null,
      floorLabel: '',
    },
    appendices: [],
    files: [],
    figures: [],
    attachments: [],
  }
}

/** 容错解析 anomalies.report JSON；空/坏数据返回空报告（永不抛错）。 */
export function parseAnomalyReport(raw?: string | null): AnomalyReport {
  if (!raw) return emptyAnomalyReport()
  try {
    const s = JSON.parse(raw) as Partial<AnomalyReport>
    const strArr = (v: unknown): string[] =>
      (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string')
    const o = s.output
    return {
      version: s.version === 2 ? 2 : 1,
      warnings: (Array.isArray(s.warnings) ? s.warnings : [])
        .slice(0, ANOMALY_WARNING_MAX)
        .map(normalizeWarning),
      description: strArr(s.description),
      containment: strArr(s.containment),
      output: {
        incenseGrade: o?.incenseGrade ?? '',
        incenseRate: o?.incenseRate ?? '',
        pages: strArr(o?.pages).slice(0, ANOMALY_PAGE_MAX),
        egoCard: o?.egoCard ?? '',
        floorId: typeof o?.floorId === 'number' ? o.floorId : null,
        floorLabel: o?.floorLabel ?? '',
      },
      appendices: (Array.isArray(s.appendices) ? s.appendices : []).map((a): AnomalyAppendix => ({
        source: a?.source ?? '',
        body: strArr(a?.body),
      })),
      files: (Array.isArray(s.files) ? s.files : []).map((f): AnomalyFile => ({
        source: f?.source ?? '',
        body: strArr(f?.body),
        quoted: !!f?.quoted,
      })),
      figures: (Array.isArray(s.figures) ? s.figures : [])
        .filter((f): f is AnomalyFigure => !!f && typeof f?.url === 'string')
        .map((f) => ({ caption: f.caption ?? '', url: f.url })),
      attachments: (Array.isArray(s.attachments) ? s.attachments : []).map((a): AnomalyAttachment => ({
        body: strArr(a?.body),
      })),
    }
  } catch {
    return emptyAnomalyReport()
  }
}

/** 文件条目次标：a..z → aa, ab…（>26 条不越界出怪字符）。编号行与图注同用。 */
export function anomalyFileIndexLabel(i: number): string {
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
  let label = ''
  let n = i
  do {
    label = LETTERS[n % 26] + label
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return label
}

/**
 * 警告线可用插入点：按文档顺序动态生成（随附录/文件/图片/附件条目增减自动变化）。
 * 编辑器下拉直接消费 {value,label}；渲染器（buildReportRows 的 landmark 表）按同一
 * 文档序建表——两处顺序必须一致（单一权威 = 本函数）。
 * 图片1 之前即影像资料标题之后，不单独提供（entry:figure 仅 N≥2）。
 */
export function anomalyWarningAnchors(report: AnomalyReport): Array<{ value: AnomalyWarningAnchor; label: string }> {
  const list: Array<{ value: AnomalyWarningAnchor; label: string }> = [
    { value: 'block:head', label: '报告最前（标题之前）' },
    { value: 'block:desc', label: '描述区之前' },
    { value: 'block:contain', label: '特殊收容措施之前' },
    { value: 'block:output', label: '产出区之前' },
  ]
  report.appendices.forEach((_, i) => list.push({ value: `entry:appendix:${i + 1}`, label: `附录#${i + 1} 之前` }))
  report.files.forEach((_, i) => list.push({ value: `entry:files:${i + 1}`, label: `文件#${anomalyFileIndexLabel(i)} 之前` }))
  list.push({ value: 'block:figure-main', label: '实体影像资料区之前' })
  report.figures.forEach((_, i) => {
    if (i > 0) list.push({ value: `entry:figure:${i + 1}`, label: `图片${i + 1} 之前` })
  })
  report.attachments.forEach((_, i) => list.push({ value: `entry:attachment:${i + 1}`, label: `附件#${i + 1} 之前` }))
  return list
}

const ANOMALY_LOBOTOMY_SUBS = new Set(['zayin', 'teth', 'he', 'waw', 'aleph'])

/** 主等级 + 子等级拼装显示（"keter" + "keter-teth" → "Keter-TETH"）。 */
export function anomalyLevelText(level: string, subLevel: string): string {
  const main = level ? level.charAt(0).toUpperCase() + level.slice(1) : 'Safe'
  const sub = subLevel.split('-').slice(1).join('-')
  if (!sub) return main
  if (ANOMALY_LOBOTOMY_SUBS.has(sub)) return `${main}-${sub.toUpperCase()}`
  return `${main}-${sub.charAt(0).toUpperCase() + sub.slice(1)}`
}

/** 编号全写：SCL- 前缀 + 数字（位数不限，空编号占位 XXXX）。 */
export function anomalyFullCode(a: Pick<Anomaly, 'code'>): string {
  const digits = (a.code || '').replace(/\D/g, '')
  return `SCL-${digits || 'XXXX'}`
}

/** 报告单标题：SCL-XXXX 名称。 */
export function anomalyReportTitle(a: Pick<Anomaly, 'code' | 'name'>): string {
  return `${anomalyFullCode(a)}${a.name ? `　${a.name}` : ''}`
}

/** 导出 PDF 文件名：SCL-XXXX_名称_异常实体报告（清洗 Windows 非法文件名字符）。 */
export function anomalyExportFilename(a: Pick<Anomaly, 'code' | 'name'>): string {
  const safeName = (a.name || '未命名').replace(/[\\/:*?"<>|]/g, '')
  return `${anomalyFullCode(a)}_${safeName}_异常实体报告`
}

export interface LiteraryWorld {
  id: number
  bookId: number | null
  name: string
  rules: string
  holdsEntityId: number | null
  note: string
}

export interface SupernaturalSpace {
  id: number
  code: string
  name: string
  level: SpaceLevel
  subLevel: SpaceSubLevel
  status: SpaceStatus
  rules: string
  resources: string
  anchorStatus: string
  note: string
  /** 空间报告单（SpaceReport 的 JSON 字符串；空串 = 未编辑过）。 */
  report: string
}

/* ---------- 超自然空间报告单（SCL 空间报告单） ----------
 * 格式权威依据：草稿/2.5-超自然空间报告单/01-空间报告单-格式规范.md
 * （源头 = 参考文档\藏书阁素材\遗迹图书馆官方示例\@ 空间报告单 - 模板.docx + 3 份示例）。
 * 与异常实体报告单同族：SCL 前缀、警告线区间覆盖制、附录/文件/图片/附件动态列表；
 * 差异：无「产出」区块，新增「入口与出口」（两个独立字段）、「超自然现象分布」
 * 与「异常实体分布」（结构化条目 {名称, 描述}）、「特殊控制措施」。 */

export type SpaceWarningBlockKey =
  | 'head'
  | 'desc'
  | 'entry-exit'
  | 'phenomena'
  | 'entity-dist'
  | 'contain'
  | 'figure-main'
export type SpaceWarningAnchor =
  | `block:${SpaceWarningBlockKey}`
  | `entry:appendix:${number}`
  | `entry:files:${number}`
  | `entry:figure:${number}`
  | `entry:attachment:${number}`

/** 权限警告线（语义与 AnomalyWarning 相同：区间覆盖制）。 */
export interface SpaceWarning {
  sl: number
  anchor: SpaceWarningAnchor
}

/** 「超自然现象分布」的结构化条目（渲染为 `1. 名称：描述`）。 */
export interface SpaceNamedItem {
  name: string
  desc: string
}

/** 「异常实体分布」的结构化条目（渲染为 `1. SCL-XXXX-A 名称：描述`）。
 * code 为实体编号（如 SCL-1100056-A，可留空）；名称与编号分离后各自成为数据点。 */
export interface SpaceEntityItem {
  code: string
  name: string
  desc: string
}

export interface SpaceReport {
  /** 1 = 旧纯文本段落；2 = 受限富文本 HTML + 空间数据点引用。 */
  version?: 1 | 2
  warnings: SpaceWarning[]
  description: string[]
  /** 入口：该空间的进入方式（多段，渲染为 `* 入口：…`）。 */
  entry: string[]
  /** 出口：该空间的离开方式（多段，渲染为 `* 出口：…`）。 */
  exit: string[]
  /** 超自然现象分布（空列表渲染 N/A）。 */
  phenomena: SpaceNamedItem[]
  /** 异常实体分布（空列表渲染 N/A）。 */
  entityDistribution: SpaceEntityItem[]
  /** 特殊控制措施。 */
  containment: string[]
  appendices: AnomalyAppendix[]
  files: AnomalyFile[]
  figures: AnomalyFigure[]
  attachments: AnomalyAttachment[]
}

export const SPACE_WARNING_MAX = 6

const SPACE_BLOCK_ANCHORS: ReadonlySet<string> = new Set<string>([
  'head', 'desc', 'entry-exit', 'phenomena', 'entity-dist', 'contain', 'figure-main',
])
const SPACE_ENTRY_BLOCK_RE = /^entry:(appendix|files|figure|attachment):([1-9]\d*)$/

function normalizeSpaceWarning(w: unknown): SpaceWarning {
  const w0 = (w ?? {}) as Partial<SpaceWarning>
  const sl = Math.max(1, Math.min(99, Math.trunc(Number(w0.sl)) || 1))
  const anchor =
    typeof w0.anchor === 'string' &&
    ((w0.anchor.startsWith('block:') && SPACE_BLOCK_ANCHORS.has(w0.anchor.slice(6))) ||
      SPACE_ENTRY_BLOCK_RE.test(w0.anchor))
      ? w0.anchor
      : 'block:figure-main' // 脏数据兜底（模板警告行默认位置）
  return { sl, anchor: anchor as SpaceWarningAnchor }
}

export function emptySpaceReport(): SpaceReport {
  return {
    version: 2,
    warnings: [],
    description: [],
    entry: [],
    exit: [],
    phenomena: [],
    entityDistribution: [],
    containment: [],
    appendices: [],
    files: [],
    figures: [],
    attachments: [],
  }
}

/** 容错解析 supernatural_spaces.report JSON；空/坏数据返回空报告（永不抛错）。 */
export function parseSpaceReport(raw?: string | null): SpaceReport {
  if (!raw) return emptySpaceReport()
  try {
    const s = JSON.parse(raw) as Partial<SpaceReport>
    const strArr = (v: unknown): string[] =>
      (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string')
    const namedArr = (v: unknown): SpaceNamedItem[] =>
      (Array.isArray(v) ? v : [])
        .filter((x): x is SpaceNamedItem => !!x && typeof x === 'object')
        .map((x) => ({ name: x?.name ?? '', desc: x?.desc ?? '' }))
    const entityArr = (v: unknown): SpaceEntityItem[] =>
      (Array.isArray(v) ? v : [])
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => {
          const name = (typeof x.name === 'string' ? x.name : '').trim()
          const desc = typeof x.desc === 'string' ? x.desc : ''
          const code = (typeof x.code === 'string' ? x.code : '').trim()
          if (code) return { code, name, desc }
          // 迁移：旧数据把「编号 名称」挤在 name 里（如 "SCL-1100056-A 巨人洋娃娃"），
          // 仅当 name 以 SCL- 编号开头且后接空格才拆分；拆分是幂等的（已有 code 不再拆）。
          // name 已 trim，直接匹配「编号 + 空白 + 名称」。
          const m = /^(SCL-[A-Za-z0-9-]+)\s+(.+)$/.exec(name)
          return m ? { code: m[1] ?? '', name: m[2] ?? '', desc } : { code: '', name, desc }
        })
    return {
      version: s.version === 2 ? 2 : 1,
      warnings: (Array.isArray(s.warnings) ? s.warnings : [])
        .slice(0, SPACE_WARNING_MAX)
        .map(normalizeSpaceWarning),
      description: strArr(s.description),
      entry: strArr(s.entry),
      exit: strArr(s.exit),
      phenomena: namedArr(s.phenomena),
      entityDistribution: entityArr(s.entityDistribution),
      containment: strArr(s.containment),
      appendices: (Array.isArray(s.appendices) ? s.appendices : []).map((a): AnomalyAppendix => ({
        source: a?.source ?? '',
        body: strArr(a?.body),
      })),
      files: (Array.isArray(s.files) ? s.files : []).map((f): AnomalyFile => ({
        source: f?.source ?? '',
        body: strArr(f?.body),
        quoted: !!f?.quoted,
      })),
      figures: (Array.isArray(s.figures) ? s.figures : [])
        .filter((f): f is AnomalyFigure => !!f && typeof f?.url === 'string')
        .map((f) => ({ caption: f.caption ?? '', url: f.url })),
      attachments: (Array.isArray(s.attachments) ? s.attachments : []).map((a): AnomalyAttachment => ({
        body: strArr(a?.body),
      })),
    }
  } catch {
    return emptySpaceReport()
  }
}

/**
 * 空间报告单警告线可用插入点（与渲染器 landmark 同一文档序，单一权威 = 本函数）：
 * head → 描述 → 入口与出口 → 现象分布 → 实体分布 → 控制措施 → 附录 → 文件 →
 * 影像资料区（图片1）→ 图片2.. → 附件。
 */
export function spaceWarningAnchors(
  report: SpaceReport,
): Array<{ value: SpaceWarningAnchor; label: string }> {
  const list: Array<{ value: SpaceWarningAnchor; label: string }> = [
    { value: 'block:head', label: '报告最前（标题之前）' },
    { value: 'block:desc', label: '描述区之前' },
    { value: 'block:entry-exit', label: '入口与出口之前' },
    { value: 'block:phenomena', label: '超自然现象分布之前' },
    { value: 'block:entity-dist', label: '异常实体分布之前' },
    { value: 'block:contain', label: '特殊控制措施之前' },
  ]
  report.appendices.forEach((_, i) => list.push({ value: `entry:appendix:${i + 1}`, label: `附录#${i + 1} 之前` }))
  report.files.forEach((_, i) => list.push({ value: `entry:files:${i + 1}`, label: `文件#${anomalyFileIndexLabel(i)} 之前` }))
  list.push({ value: 'block:figure-main', label: '实体影像资料区之前' })
  report.figures.forEach((_, i) => {
    if (i > 0) list.push({ value: `entry:figure:${i + 1}`, label: `图片${i + 1} 之前` })
  })
  report.attachments.forEach((_, i) => list.push({ value: `entry:attachment:${i + 1}`, label: `附件#${i + 1} 之前` }))
  return list
}

/** 主等级 + 子等级拼装显示（"keter" + "keter-tg" → "Keter-TG"；"safe-soma" → "Safe-Soma"）。 */
export function spaceLevelText(level: string, subLevel: string): string {
  const main = level ? level.charAt(0).toUpperCase() + level.slice(1) : 'Safe'
  const sub = subLevel.split('-').slice(1).join('-')
  if (!sub) return main
  // 两位字母缩写全大写（TG）；其余首字母大写（Soma / Logos / Naama / Exe…）
  if (sub.length <= 2) return `${main}-${sub.toUpperCase()}`
  return `${main}-${sub.charAt(0).toUpperCase() + sub.slice(1)}`
}

/** 导出 PDF 文件名：SCL-XXXX_名称_超自然空间报告（清洗 Windows 非法文件名字符）。 */
export function spaceExportFilename(a: Pick<SupernaturalSpace, 'code' | 'name'>): string {
  const safeName = (a.name || '未命名').replace(/[\\/:*?"<>|]/g, '')
  return `${anomalyFullCode(a)}_${safeName}_超自然空间报告`
}

export interface Repository {
  id: number
  name: string
  type: RepositoryType
  permission: PermissionLevel
  parentId: number | null
  functions: string
  description: string
  sortOrder: number
}

/** 藏书阁 Tab4「研究项目」注册表（armarium_projects 表的镜像）。 */
export interface ArmariumProject {
  id: number
  title: string
  latinName: string
  /** 所属书库：自由文本（repositories 表空置期间的临时决定，见 CONVENTIONS §2.3 讨论）。 */
  repository: string
  summary: string
  status: string
  /** tab = 新窗口打开独立应用；spa = 站内路由跳转。 */
  openMode: 'tab' | 'spa'
  path: string
  cover: string
  sortOrder: number
}

export interface Invitation {
  id: number
  receiverName: string
  issuedDate: string
  items: string
  status: string
  note: string
}

export interface Guest {
  id: number
  name: string
  origin: string
  invitationId: number | null
  isUninvited: number
  floorId: number | null
  status: GuestStatus
  result: string
  bookId: number | null
  note: string
}

export interface PagePack {
  id: number
  name: string
  type: PackType
  contents: string
  optimizedFor: string
  description: string
}

export interface Card {
  id: number
  packId: number | null
  name: string
  type: CardType
  effect: string
  slotLimit: string
  description: string
}

export interface RailStation {
  id: number
  name: string
  /** 列名与 SQLite 对齐为 orderNo（`order` 是 SQL 保留字，当年镜像时写错了）。 */
  orderNo: number
  boss: string
  theme: string
  drops: string
  description: string
}

export interface EnergyRecord {
  id: number
  date: string
  amount: number
  source: string
  note: string
}

export interface Faction {
  id: number
  name: string
  type: FactionType
  goal: string
  description: string
  relationship: string
}

export interface DirectorEntry {
  id: number
  name: string
  category: string
  title: string
  content: string
}

export interface LoreEntry {
  id: number
  slug: string
  title: string
  module: DepartmentId | 'world'
  category: string
  content: string
  sortOrder: number
}

/** 术语分区（词典页左侧目录）。 */
export interface TermSection {
  id: number
  slug: string
  title: string
  /** 是否在词典页可见（0/1）。 */
  visible: number
  sortOrder: number
}

/** 术语条目：tags/tagColors/tagFormats/ability 类字段为 JSON 字符串，前端 store 负责往返。 */
export interface TermEntry {
  id: number
  sectionId: number
  groupTitle: string
  name: string
  tags: string
  tagColors: string
  tagFormats: string
  format: string
  description: string
  /** 带参数位词条：插入面板据此生成 `“词条” X层` 形态（0/1）。 */
  hasParam: number
  sortOrder: number
}

/** PVZ 图鉴植物行（pvzwiki 前端另有运行时形态 PlantEntity，此处为 SQLite 行镜像）。 */
export interface PvzPlant {
  id: number
  codename: string
  numericId: number
  name: string
  englishName: string
  image: string
  world: string
  familyCode: string
  familyName: string
  familyIcon: string
  summary: string
  path: string
  isCustom: number
  sunCost: number | null
  recharge: number | null
  toughness: number | null
  damage: number | null
  range: string | null
  introduction: string | null
  chat: string | null
  /** JSON 字符串：string[]。 */
  ability: string
  /** JSON 字符串：string[]，存 pvz_keywords 的代号（slug）。 */
  traits: string
  wikiFull: string | null
  sortOrder: number
}

/**
 * PVZ 关键词。主键是英文代号（slug）且 NOT NULL——pvz_plants.traits JSON
 * 直接存代号引用词条，**禁止**改成数字自增主键（会打断全部 traits 引用）。
 */
export interface PvzKeyword {
  id: string
  name: string
  description: string
}

/**
 * 域外书架条目（馆长层 / 草稿 4.1 主页仪表盘化）：
 * 登记一个馆外的本地项目（如 SillyTavern），供主页书架「开馆 / 入馆」。
 * launchPath 与 url 至少填一项——只读不启动的纯网页项目可以只填 url；
 * 只有本地界面没有网页的项目可以只填 launchPath（此时在馆探测不可用）。
 * spineColor 为空 = 前端按收录顺序从预设皮革色循环分配（展示层职责）。
 * enabled 对应 SQLite INTEGER（1 上架 / 0 下架），与 guests.isUninvited 同惯例。
 */
export interface ExternalProject {
  id: number
  name: string
  description: string
  launchPath: string
  url: string
  spineColor: string
  enabled: number
  sortOrder: number
}

export interface LauncherStatus {
  running: boolean | null
}

export interface OverviewStats {
  floors: number
  librarians: number
  anomalies: number
  spaces: number
  books: number
  repositories: number
  guests: number
  stations: number
  energyTotal: number
  entries: number
}

export const BATTLE_SYSTEMS: Record<BattleSystemId, BattleSystemInfo> = {
  base: {
    id: 'base',
    zh: '基本系统',
    code: 'BASE',
    desc: '所有体系中最普通的一个，无特殊形态，无特殊机制；所有无体系的单位都被算作该体系单位。',
    costLabel: '费用',
    costCap: 5,
    regen: 3,
    speedDice: 0,
    handLimit: 7,
    draw: 4,
    deckLimit: 16,
    keepHand: false,
    extraDeckZone: '无',
    teamCapacity: '4',
    deckZones: [
      { key: 'combat', label: '战斗卡牌' },
      { key: 'special', label: '特殊卡牌' },
    ],
    floorTabs: [
      { key: 'librarians', label: '馆员列表', icon: '📖' },
      { key: 'extras', label: '附加单位', icon: '⭐' },
    ],
    cardPrefixes: ['V.', 'GX.', 'EX.', 'DEF.'],
    statTables: [
      {
        rows: [
          { label: '起始费用上限', value: '5点' },
          { label: '自动回费量', value: '3点/回合' },
          { label: '起始手牌上限', value: '7张' },
          { label: '自动抽牌数', value: '4张/回合' },
          { label: '牌组容量', value: '16张' },
          { label: '手牌保留规则', value: '自动弃牌' },
          { label: '额外卡牌区', value: '无' },
          { label: '起始速度骰子', value: '0颗' },
          { label: '队伍容量', value: '4人' },
        ],
      },
    ],
    mechanicsDesc: MECHANICS_TEXT.base,
    metrics: { offense: 3, defense: 3, speed: 2, resource: 4, growth: 1, learning: 1 },
    pros: '泛用性强，无特殊机制，任何单位可直接入队；费用充沛、回转快，容错稳定。',
    cons: '上限低，缺乏随机应变能力，没有成长体系与特殊形态。',
    speedPassives: [
      { name: '速战速决BASE', effect: '速度骰子+1' },
      { name: '速战速决BASE2', effect: '速度骰子+2' },
    ],
  },
  lob: {
    id: 'lob',
    zh: '情感等级',
    code: 'LOB',
    desc: '依赖情感等级成长，以强大的力量碾压目标，不擅长持久战。',
    costLabel: '光芒',
    costCap: 4,
    regen: 1,
    speedDice: 1,
    handLimit: 6,
    draw: 1,
    deckLimit: 9,
    keepHand: true,
    extraDeckZone: '1（EGO 栏）',
    teamCapacity: '6',
    deckZones: [
      { key: 'combat', label: '战斗卡牌' },
      { key: 'special', label: '特殊卡牌' },
      { key: 'ego', label: 'EGO 卡牌', hint: '仅 LOB 系统使用；情感等级达到Ⅲ/Ⅳ/Ⅴ级时从中抽取' },
    ],
    floorTabs: [
      { key: 'librarians', label: '馆员列表', icon: '📖' },
      { key: 'extras', label: '附加单位', icon: '⭐' },
      { key: 'abnormalEntities', label: '情感书页', icon: '📙', hint: 'LOB 专属：异常实体 = 名称 + 1~9 张情感书页 + EGO卡牌' },
    ],
    cardPrefixes: ['V.', 'GX.', 'DEF.', 'EGO.', 'DST.', 'SHM.'],
    statTables: [
      {
        rows: [
          { label: '起始费用上限', value: '4点' },
          { label: '自动回费量', value: '1点/回合' },
          { label: '起始手牌上限', value: '6张' },
          { label: '自动抽牌数', value: '1张/回合' },
          { label: '牌组容量', value: '9张' },
          { label: '手牌保留规则', value: '不自动弃牌' },
          { label: '额外卡牌区', value: 'EGO栏' },
          { label: '起始速度骰子', value: '1颗' },
          { label: '队伍容量', value: '6人' },
        ],
      },
    ],
    mechanicsDesc: MECHANICS_TEXT.lob,
    mechanicsImages: MECHANICS_IMAGES.lob,
    metrics: { offense: 5, defense: 2, speed: 4, resource: 2, growth: 5, learning: 3 },
    pros: '以强大的力量碾压目标，人均攻击性强；情感等级带来全系统最高的成长上限，EGO 一锤定音。',
    cons: '不擅长持久战，缺乏回转和恢复手段；成长依赖战斗行为，逆风局难以滚雪球。',
    speedPassives: [
      { name: '速战速决LOB', effect: '速度骰子+1' },
      { name: '速战速决LOB2', effect: '速度骰子+2' },
      { name: '速战速决LOB3', effect: '速度骰子+1 “情感等级”达到Ⅲ级后额外+1' },
      { name: '速战速决LOB4', effect: '速度骰子+2 拥有“理智槽”' },
      { name: '速战速决LOB5', effect: '速度骰子+1 “情感等级”达到Ⅲ级后额外+1 拥有“理智槽”' },
    ],
  },
  pkm: {
    id: 'pkm',
    zh: '奇迹能量',
    code: 'PKM',
    desc: '训练师指挥召唤物（宝可梦）战斗，使用奇迹能量发动强大能力。',
    costLabel: 'PP',
    costCap: 3,
    regen: 3,
    speedDice: 1,
    handLimit: 6,
    draw: 2,
    deckLimit: 3,
    keepHand: false,
    extraDeckZone: '无 | 能量区',
    teamCapacity: '3人 | 18只',
    deckZones: [
      { key: 'combat', label: '战斗卡牌' },
      { key: 'special', label: '特殊卡牌' },
      { key: 'energy', label: '能量卡牌', hint: 'PKM 宝可梦的能量区：携带奇迹能量的能量卡牌' },
    ],
    floorTabs: [
      { key: 'librarians', label: '馆员列表', icon: '📖' },
      { key: 'extras', label: '附加单位', icon: '⭐' },
      { key: 'reserved', label: '预留', icon: '🗃', hint: '该系统的专属子模块将在后续版本补充' },
    ],
    cardPrefixes: ['V.', 'GX.', 'EX.', 'DEF.'],
    statTables: [
      {
        title: '训练师',
        rows: [
          { label: '起始费用上限', value: '3点' },
          { label: '自动回费量', value: '3点/回合' },
          { label: '起始手牌上限', value: '6张' },
          { label: '自动抽牌数', value: '2张/回合' },
          { label: '牌组容量', value: '3张' },
          { label: '手牌保留规则', value: '不自动弃牌' },
          { label: '额外卡牌区', value: '无' },
          { label: '起始速度骰子', value: '1颗' },
          { label: '队伍容量', value: '3人' },
        ],
      },
      {
        title: '宝可梦',
        rows: [
          { label: '起始费用上限', value: '3点' },
          { label: '自动回费量', value: '0点/回合' },
          { label: '起始手牌上限', value: '4张' },
          { label: '自动抽牌数', value: '0张/回合' },
          { label: '牌组容量', value: '4张' },
          { label: '手牌保留规则', value: '不自动弃牌' },
          { label: '额外卡牌区', value: '能量区' },
          { label: '起始速度骰子', value: '1颗' },
          { label: '队伍容量', value: '18只' },
        ],
      },
    ],
    mechanicsDesc: MECHANICS_TEXT.pkm,
    mechanicsImages: MECHANICS_IMAGES.pkm,
    metrics: { offense: 4, defense: 4, speed: 3, resource: 3, growth: 2, learning: 3 },
    pros: '消耗型系统。开局即全盛，随回合衰减，短线作战极强。',
    cons: '奖励是补给不是成长，长线作战能力弱，资源耗尽后作战能力疲软。',
    speedPassives: [
      { name: '速战速决PKM', effect: '每回合开始时手牌与费用充满' },
      { name: '速战速决PKM2', effect: '速度骰子+1 每回合开始时手牌与费用充满' },
      { name: '速战速决PKM3', effect: '速度骰子+2 每回合开始时手牌与费用充满' },
    ],
  },
  rhd: {
    id: 'rhd',
    zh: '部署点数',
    code: 'RHD',
    desc: '以部署点数限制单位出场与精英化；风险与收益并存的希望/危机书页。',
    costLabel: '技力',
    costCap: 3,
    regen: 1,
    speedDice: 1,
    handLimit: 6,
    draw: 2,
    deckLimit: 6,
    keepHand: false,
    extraDeckZone: '无 | 模组栏',
    teamCapacity: '12人 + 1人',
    deckZones: [
      { key: 'combat', label: '战斗卡牌' },
      { key: 'special', label: '特殊卡牌' },
      { key: 'modules', label: '模组卡牌', hint: 'RHD 专属模组区，定位同 LOB 的 EGO 栏' },
    ],
    floorTabs: [
      { key: 'librarians', label: '馆员列表', icon: '📖' },
      { key: 'extras', label: '附加单位', icon: '⭐' },
      { key: 'reserved', label: '预留', icon: '🗃', hint: '该系统的专属子模块将在后续版本补充' },
    ],
    cardPrefixes: ['V.', 'GX.', 'DEF.', 'ELIT1.', 'ELIT2.'],
    passivePrefixes: ['ELIT1.', 'ELIT2.'],
    statTables: [
      {
        title: '信标',
        rows: [
          { label: '起始费用上限', value: '3点' },
          { label: '自动回费量', value: '1点/回合' },
          { label: '起始手牌上限', value: '6张' },
          { label: '自动抽牌数', value: '2张/回合' },
          { label: '牌组容量', value: '3张' },
          { label: '手牌保留规则', value: '不自动弃牌' },
          { label: '额外卡牌区', value: '无' },
          { label: '起始速度骰子', value: '1颗' },
          { label: '队伍容量', value: '12人 + 1人' },
        ],
      },
      {
        title: '其他单位',
        rows: [
          { label: '起始费用上限', value: '3点' },
          { label: '自动回费量', value: '1点/回合' },
          { label: '起始手牌上限', value: '6张' },
          { label: '自动抽牌数', value: '2张/回合' },
          { label: '牌组容量', value: '6张' },
          { label: '手牌保留规则', value: '自动弃牌' },
          { label: '额外卡牌区', value: '模组栏' },
          { label: '起始速度骰子', value: '2颗' },
          { label: '队伍容量', value: '12人 + 1人' },
        ],
      },
    ],
    mechanicsDesc: MECHANICS_TEXT.rhd,
    mechanicsImages: MECHANICS_IMAGES.rhd,
    metrics: { offense: 3, defense: 5, speed: 4, resource: 5, growth: 4, learning: 5 },
    pros: '队伍分工明确，攻守兼备，抗压能力强，能够适应多种场合。',
    cons: '灌伤爆发能力弱，难以短时间内造成大量伤害，且操作依赖运营，上手门槛高。',
    speedPassives: [
      { name: '速战速决RHD', effect: '占用1点“部署点数”' },
      { name: '速战速决RHD2', effect: '占用2点“部署点数”' },
      { name: '速战速决RHD3', effect: '占用3点“部署点数”' },
    ],
  },
} as const

/** 系统固定被动「速战速决」的可选模板变体；无模板的系统回退为单条默认。 */
export function speedPassiveTemplates(sys: BattleSystemId): Passive[] {
  const info = BATTLE_SYSTEMS[sys]
  if (info.speedPassives?.length) return info.speedPassives
  const code = info?.code ?? sys.toUpperCase()
  return [{ name: `速战速决${code}`, effect: '速度骰子+1' }]
}

/** 系统固定被动「速战速决」的默认变体（模板第一条）。必须返回拷贝：
 *  调用方（emptySheet / 恢复默认按钮）会把它直接放进 sheet.passives[0]，
 *  编辑器切换变体时原地改写该对象；若返回模板本体引用，会把 BATTLE_SYSTEMS
 *  常量表里的「速1」条目改写成所选变体，导致全站下拉永久丢失速1（实测复现过）。 */
export function defaultSpeedPassive(sys: BattleSystemId): Passive {
  const first = speedPassiveTemplates(sys)[0]
  return first
    ? { ...first }
    : { name: `速战速决${BATTLE_SYSTEMS[sys]?.code ?? sys.toUpperCase()}`, effect: '速度骰子+1' }
}

// 术语数据（含曾经的 LABELS 部门名映射，2026-09 判死退役）不再以任何形式存放于
// shared：唯一权威源是 SQLite（term_sections / term_entries 等，经 generic CRUD 消费），
// 备份由写后自动快照维护（CONVENTIONS §2.3）。部门展示名在前端 frontend/src/app/labels.ts。

// 迎书楼战斗模拟器 v1：纯函数层（类型 / 适配器 / 引擎 / 随机源）。
// 运行时战斗数据模型与编辑器侧的 LibrarianSheet 分离——这里只保留硬数值与五条例外效果。
export * from './battleSim/index.js'
export * from './marks.js'
export * from './cardZones.js'
export * from './fields.js'
