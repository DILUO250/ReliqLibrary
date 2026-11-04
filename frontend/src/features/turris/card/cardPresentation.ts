export type EffectPresentation = {
  kind: 'standard' | 'threshold' | 'stack'
  trigger: string
  content: string
}

/** 已知的使用时机词（来自全库效果首段统计）。时机词是有限集合，只按白名单精确匹配，
 *  绝不做“第一个空格前”的猜测式切分——否则正文中嵌套效果里的空格（如
 *  “获得‘使用时 恢复2点光芒’”）会把长句切进时机栏，撑坏卡面并吞掉后半段。 */
const TRIGGER_WORDS = new Set([
  '命中时',
  '使用时',
  '使用前',
  '使用后',
  '首次使用后',
  '装备时',
  '装备后',
  '丢弃时',
  '入手时',
  '抽取时',
  '拼点时',
  '拼点胜利',
  '拼点成功',
  '拼点失败',
  '战斗开始',
  '战斗结束',
  '每回合结束时',
  '暴击命中时',
  '最大值命中时',
  '最小值命中时',
  '单方面攻击-命中时',
  '单方面攻击',
  '斩杀时',
  '斩杀时/击晕时',
  '击晕时/斩杀时',
  '使用时/丢弃时',
  '投出最大值',
  '光芒恢复至上限',
  '被使用',
  '未被使用',
  '未被摧毁',
  '能力',
  '多重攻击1',
  '多重攻击2',
  '多重攻击3',
  '蓄力',
  '蓄力2',
  '蓄力3',
  '单方面攻击时',
])

/** 只拆分展示，不回写文本，也不参与战斗语义。 */
export function presentEffect(source: string): EffectPresentation {
  const text = source.trim()
  if (text.startsWith('-')) {
    const content = text.replace(/^-\s*/, '')
    return {
      kind: text.startsWith('- 若') ? 'threshold' : 'stack',
      trigger: text.startsWith('- 若') ? '阈值增幅' : '层数增幅',
      content,
    }
  }
  const match = text.match(/^(\S+)[ \u3000]+([\s\S]+)$/)
  const trigger = match?.[1] ?? ''
  if (!match || !TRIGGER_WORDS.has(trigger)) {
    // 不在白名单里就不拆：正文完整保留（时机栏留空），词条渲染不受影响。
    return { kind: 'standard', trigger: '', content: text }
  }
  return { kind: 'standard', trigger, content: match[2] ?? '' }
}

const SPECIAL_PREFIXES: Record<string, string> = {
  'V.': 'relic',
  'EGO.': 'ego',
  'DST.': 'dst',
  'SHM.': 'shm',
  'DEF.': 'def',
  'GX.': 'gx',
  'EX.': 'ex',
}

export const MAX_CARD_BUFFS = 3

export type CardBuff = 'exhaust' | 'ghost' | 'discard' | 'disabled' | 'innate' | 'capacity'
export type CardTagKind = 'override' | 'buff' | 'normal'

const OVERRIDE_ARTWORK: Record<string, string> = {
  交锋: 'clash',
  清算: 'settle',
  蓄力: 'charge',
  连携: 'link',
  马戏杂耍: 'circus',
  粉色回忆: 'pink',
  刻咒: 'talisman',
}

const BUFF_ARTWORK: Record<string, CardBuff> = {
  消耗: 'exhaust',
  虚无: 'ghost',
  丢弃: 'discard',
  禁用: 'disabled',
  固有: 'innate',
  攻击容量: 'capacity',
}

/** 仅识别已登记的基础标签名；参数和分支后缀仍由原标签文本完整展示。 */
function taggedAs(tag: string, base: string): boolean {
  const source = tag.trim()
  return source === base || [':', '：', '-'].some((separator) => source.startsWith(base + separator))
}

export function cardTagKind(tag: string): CardTagKind {
  if (Object.keys(OVERRIDE_ARTWORK).some((base) => taggedAs(tag, base))) return 'override'
  if (Object.keys(BUFF_ARTWORK).some((base) => taggedAs(tag, base))) return 'buff'
  return 'normal'
}

export interface CardVisualInput {
  prefix?: string
  type: string
  tags?: readonly string[]
}

export interface CardVisualPresentation {
  special: string
  typeClass: string
  artwork: string
  override: string
  buffs: CardBuff[]
  tagKinds: CardTagKind[]
  light: boolean
}

/** 卡面的唯一决策入口：前缀 > 最右侧覆盖型 > 类型；buff 独立有序叠加。 */
export function resolveCardVisual(card: CardVisualInput): CardVisualPresentation {
  const tags = card.tags ?? []
  const special = SPECIAL_PREFIXES[card.prefix?.trim() ?? ''] ?? ''
  const typeClass = TYPE_CLASSES[card.type] ?? 'melee'
  let override = ''
  if (!special) {
    for (let index = tags.length - 1; index >= 0; index -= 1) {
      const match = Object.entries(OVERRIDE_ARTWORK).find(([base]) => taggedAs(tags[index] ?? '', base))
      if (match) {
        override = match[1]
        break
      }
    }
  }
  const buffs = tags
    .map((tag) => Object.entries(BUFF_ARTWORK).find(([base]) => taggedAs(tag, base))?.[1])
    .filter((buff): buff is CardBuff => Boolean(buff))
    .slice(0, MAX_CARD_BUFFS)
  return {
    special,
    typeClass,
    artwork: special || override || typeClass,
    override,
    buffs,
    tagKinds: tags.map(cardTagKind),
    light: special === 'shm' || special === 'ex' || (!special && typeClass !== 'curse'),
  }
}

const TYPE_CLASSES: Record<string, string> = {
  近战: 'melee',
  远程: 'ranged',
  法术: 'spell',
  先制近战: 'preempt',
  能力: 'ability',
  守备: 'guard',
  群体攻击: 'aoe',
  装备: 'equip',
  变化: 'change',
  状态: 'status',
  诅咒: 'curse',
}

export function cardVisualClass(prefix: string | undefined, type: string, tags: readonly string[] = []): CardVisualPresentation {
  return resolveCardVisual({ prefix, type, tags })
}

export function typeIcon(type: string): string {
  return TYPE_CLASSES[type] ?? 'melee'
}

export function dieIcon(baseType: string): string {
  return ({ 斩击: 'slash', 突刺: 'pierce', 打击: 'blunt', 招架: 'block', 闪避: 'evade' } as Record<string, string>)[baseType] ?? 'slash'
}
