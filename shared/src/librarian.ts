import { BATTLE_SYSTEMS, ELEMENT_EMPTY, ELEMENT_TYPES, defaultSpeedPassive } from './battleSystems.js'

import type { BattleCard, CardDeck, Mechanism, MindBuff, Passive } from './card.js'

import type { BattleSystemId, ResistProfile, ResistSet, ResistValue } from './primitives.js'

import { normalizeCard } from './card.js'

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
