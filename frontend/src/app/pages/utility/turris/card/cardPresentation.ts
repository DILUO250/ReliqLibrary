import { FLAVOR_BLOCK_MARK, FLAVOR_MARK } from '@rtl/shared'
import { matchFlavorAt, matchFlavorBlockAt } from '@/features/turris/terms/core/tokens'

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
    '选择时'
])

/** 只拆分展示，不回写文本，也不参与战斗语义。 */
export function presentEffect(source: string): EffectPresentation {
    const text = source.trim()
    if (text.startsWith('-')) {
        const content = text.replace(/^-\s*/, '')
        return {
            kind: text.startsWith('- 若') ? 'threshold' : 'stack',
            trigger: text.startsWith('- 若') ? 'IF' : 'FOR',
            content,
        }
    }
    const match = text.match(/^(\S+)[ \u3000]+([\s\S]+)$/)
    const trigger = match?.[1] ?? ''
    if (!match || !TRIGGER_WORDS.has(trigger)) {
        // 不在白名单里就不拆：正文完整保留（时机栏留空），词条渲染不受影响。
        return {kind: 'standard', trigger: '', content: text}
    }
    return {kind: 'standard', trigger, content: match[2] ?? ''}
}

const SPECIAL_PREFIXES: Record<string, string> = {
    'V.': 'relic',
    'EGO.': 'ego',
    'DST.': 'dst',
    'SHM.': 'shm',
    'DEF.': 'def',
    'GX.': 'gx',
    'EX.': 'ex',
    'ELIT1.': 'elit1',
    'ELIT2.': 'elit2',
}

export const MAX_CARD_BUFFS = 3
export const MAX_CARD_BADGES = 3

/** 卡图滤镜型 buff：在最终选定的卡图上叠加整卡滤镜，与角标分开计算。 */
export type CardBuff = 'exhaust' | 'ghost' | 'discard' | 'disabled' | 'innate' | 'overload'
/** 卡图角标型：显示在卡图右上角，按 tags 顺序从左往右堆砌，最多 3 个。 */
export type CardBadge = 'capacity' | 'switch'
export type CardTagKind = 'override' | 'buff' | 'normal'

const OVERRIDE_ARTWORK: Record<string, string> = {
    交锋: 'clash',
    清算: 'settle',
    蓄力: 'charge',
    连携: 'link',
    马戏杂耍: 'circus',
    粉色回忆: 'pink',
    刻咒: 'talisman',
    广域乱射: 'barrage',
    十字溅射: 'cross',
}

const BUFF_ARTWORK: Record<string, CardBuff> = {
    消耗: 'exhaust',
    虚无: 'ghost',
    丢弃: 'discard',
    禁用: 'disabled',
    固有: 'innate',
    过载: 'overload',
}

const BADGE_ARTWORK: Record<string, CardBadge> = {
    攻击容量: 'capacity',
    切换: 'switch',
}

/** 仅识别已登记的基础标签名；参数和分支后缀仍由原标签文本完整展示。 */
function taggedAs(tag: string, base: string): boolean {
    const source = tag.trim()
    return source === base || [':', '：', '-'].some((separator) => source.startsWith(base + separator))
}

export function cardTagKind(tag: string): CardTagKind {
    if (Object.keys(OVERRIDE_ARTWORK).some((base) => taggedAs(tag, base))) return 'override'
    // 角标与滤镜在文字标签区都按 buff 类展示（● 前缀 + 虚线），仅在卡图上的呈现方式不同。
    if (Object.keys(BUFF_ARTWORK).some((base) => taggedAs(tag, base))) return 'buff'
    if (Object.keys(BADGE_ARTWORK).some((base) => taggedAs(tag, base))) return 'buff'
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
    badges: CardBadge[]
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
    const badges = tags
        .map((tag) => Object.entries(BADGE_ARTWORK).find(([base]) => taggedAs(tag, base))?.[1])
        .filter((badge): badge is CardBadge => Boolean(badge))
        .slice(0, MAX_CARD_BADGES)
    return {
        special,
        typeClass,
        artwork: special || override || typeClass,
        override,
        buffs,
        badges,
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
    治疗: 'heal',
    状态: 'status',
    诅咒: 'curse',
}

export function cardVisualClass(prefix: string | undefined, type: string, tags: readonly string[] = []): CardVisualPresentation {
    return resolveCardVisual({prefix, type, tags})
}

export function typeIcon(type: string): string {
    return TYPE_CLASSES[type] ?? 'melee'
}

export function dieIcon(baseType: string): string {
    return ({
        斩击: 'slash',
        突刺: 'pierce',
        打击: 'blunt',
        招架: 'block',
        闪避: 'evade'
    } as Record<string, string>)[baseType] ?? 'slash'
}

// ---------------------------------------------------------------------------
// 卡牌风味脚注（2026-11）：整行纯风味的效果行 → 卡底脚注区，不再挤占效果区排版。
// 判定严格：整行（去首尾空白）必须完整命中风味记号——`'''…'''` 本行闭合或 `/* … */`。
// 行内混排（规则+风味同一条）不搬运，留在原位由 RenderedText 正常渲染（宁可不猜）。
// 只拆分展示，不回写数据；编辑器与 DB 零改动，风味行仍写在效果列表末尾（运营习惯已如此）。
// ---------------------------------------------------------------------------

/** 整行是否为纯风味：命中记号且闭合后无尾随字符。 */
function wholeFlavorLine(source: string): boolean {
  const text = source.trim()
  if (!text) return false
  const short = matchFlavorAt(text, 0)
  if (short >= 0) {
    // matchFlavorAt 返回闭合 ''' 的下标；闭合后必须恰好走完（FLAVOR_MARK.close 长度收尾）
    return short + FLAVOR_MARK.close.length === text.length
  }
  const block = matchFlavorBlockAt(text, 0)
  if (block >= 0) return block + FLAVOR_BLOCK_MARK.close.length === text.length
  return false
}

export interface FlavorSplit {
  /** 非风味效果行（保持原顺序，含行内混排行） */
  rules: string[]
  /** 整行风味（保持原顺序；渲染进卡底脚注区） */
  flavors: string[]
}

/** 把卡牌效果行拆成 规则行 / 风味行 两组，仅展示层使用。 */
export function extractFlavorEffects(effects: readonly string[]): FlavorSplit {
  const rules: string[] = []
  const flavors: string[] = []
  for (const e of effects) {
    if (wholeFlavorLine(e)) flavors.push(e)
    else rules.push(e)
  }
  return { rules, flavors }
}
