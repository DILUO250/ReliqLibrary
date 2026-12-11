/**
 * 词条悬浮面板（TermTip）的数据形态与上下文解析。
 *
 * 生效范围：只有「基础状态 / 通用状态 / 机制类状态」三个分区的词条会生成 tip；
 * 其余分区（状态标签、卡牌分类、基础数值…）命中后只上色，不弹面板。
 *
 * 层数（stack）不落库——它写在正文里（`施加3层“烧伤”`），渲染时从引号邻近文本里取：
 * 优先取开引号**之前**紧邻的 `N层`（现网 3785 处），退化取闭引号之后的 `N层`。
 */
import { PARAM_SUFFIX } from '../core/termKeys'
import type { TermMark } from '../termMarks'

/** 允许弹面板的分区 slug（与 term_sections.slug 一致）。 */
export const TIP_SECTIONS = ['基础状态', '通用状态', '机制类状态'] as const
export type TipSection = (typeof TIP_SECTIONS)[number]

export function isTipSection(slug: string): slug is TipSection {
  return (TIP_SECTIONS as readonly string[]).includes(slug)
}

export interface TermTip {
  /** 词条显示名（已去掉 `X层` 参数位，见 termKeys.PARAM_SUFFIX）。 */
  name: string
  /** 正文里的层数，如 `3层`；无则空串。 */
  stack: string
  /** 词条效果描述。 */
  desc: string
  /** 来源分区（私人词条没有分区，故可选）。 */
  section?: TipSection
  /** 词条类型色（取首个属性标签的颜色：正面状态=淡蓝、负面状态=血红…）；无标签时为空串。 */
  accent: string
  /** 前缀标记（emoji）。面板标题行按「色条 → 标记 → 名称」排列；缺省只有色条与名称。 */
  mark?: TermMark
}

/** 词条名去参数位，供面板标题使用（`烧伤 X层` → `烧伤`）。 */
export function tipDisplayName(name: string): string {
  return name.trim().replace(PARAM_SUFFIX, '')
}

/** 层数取值：数字或 X（带参数位词条在正文里可能写成 `“易损” X层`）。 */
const STACK_BEFORE = /(\d{1,3}|[Xx])\s*层\s*$/
const STACK_AFTER = /^\s*(\d{1,3}|[Xx])\s*层/

/**
 * 从引用上下文里取层数。
 *
 * @param text       整段被渲染的文本
 * @param openIndex  开引号下标
 * @param closeIndex 闭引号下标
 */
export function stackNearQuote(text: string, openIndex: number, closeIndex: number): string {
  const before = STACK_BEFORE.exec(text.slice(0, openIndex))
  if (before) return `${before[1]}层`
  const after = STACK_AFTER.exec(text.slice(closeIndex + 1))
  if (after) return `${after[1]}层`
  return ''
}
