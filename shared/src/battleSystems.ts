import type { BattleSystemId } from './primitives.js'

import type { CardDeck, Passive } from './card.js'

import { MECHANICS_TEXT, MECHANICS_IMAGES } from './battleMechanics.js'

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
