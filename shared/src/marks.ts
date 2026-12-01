/**
 * 引注字形单一来源。
 *
 * 迎书楼正文里只有 5 类引注记号，字形**只在这里定义一次**：
 * - 四类三重引注（卡牌 / 单位 / 被动 / 阵营）：`『『『』』』` `「「「」」」` `〈〈〈〉〉〉` `【【【】】】`
 * - 风味文本：三重半角单引号 `'''`（开闭同形）
 *
 * 渲染器（terms/tokens.ts）与编辑器插入器（MarkInserter.vue）都从这里取字形，
 * **禁止**在别处写字面量——字形漂移会让「插入的记号渲染不出来」这类问题无从排查。
 *
 * 旧语法 `‘…’`（单层单引号）已于 2026-11 退役：它与行内强调引号同形，
 * 正文里只要出现一个 `’` 就会被误判成风味文本，故整条规则删除，`‘’` 退回普通标点。
 */

export type ZoneRefKind = 'card' | 'unit' | 'passive' | 'faction'

export interface ZoneRefMark {
  kind: ZoneRefKind
  open: string
  close: string
}

/** 三重记号：顺序即匹配优先级。 */
export const ZONE_REF_MARKS: ReadonlyArray<ZoneRefMark> = [
  { kind: 'card', open: '『『『', close: '』』』' },
  { kind: 'unit', open: '「「「', close: '」」」' },
  { kind: 'passive', open: '〈〈〈', close: '〉〉〉' },
  { kind: 'faction', open: '【【【', close: '】】】' },
]

/** 风味文本（短）：三重半角单引号，开闭同形（U+0027 ×3）。必须**本行内**闭合。 */
export const FLAVOR_MARK: { readonly open: string; readonly close: string } = {
  open: "'''",
  close: "'''",
}

/** 风味文本（长）：块注释记号 `/* … *\/`，可跨任意多行，与短文本语法彻底分开。 */
export const FLAVOR_BLOCK_MARK: { readonly open: string; readonly close: string } = {
  open: '/*',
  close: '*/',
}

/** 风味文本内容上限：防止一个未闭合记号吞掉整篇正文。 */
export const FLAVOR_SPAN_MAX = 4000

/** 长文本（块）内容上限：长风味可以很长，但仍要防一个漏写的 `*\/` 吞掉后文。 */
export const FLAVOR_BLOCK_SPAN_MAX = 12000

/**
 * 风味文本染色参数段：紧跟开记号的 `{#hex}`（如 `'''{#c00000}台词'''`）。
 * 只认 hex 颜色才当参数；不匹配则整段当普通风味文本（宁可不猜）。
 * 未来如需背景色可扩展 `{bg:#xxx}` 槽位，起步只做前景色。
 */
export const FLAVOR_COLOR_RE = /^\{#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}/

/** 风味预设色板（固定 6 色，运营点选即写，不做自由取色）。色名与色值单一源。 */
export const FLAVOR_PRESET_COLORS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: '血红', hex: '#C00000' },
  { name: '金黄', hex: '#FFD700' },
  { name: '粉色', hex: '#FFC0CB' },
  { name: '灰白', hex: '#F5F5F5' },
  { name: '蔚蓝', hex: '#0BBDE5' },
  { name: '紫罗兰', hex: '#9400D3' },
]

/** 解析并剥离开记号后的染色参数段；命中返回 {color, rest}，未命中返回 null。 */
export function parseFlavorColor(afterOpen: string): { color: string; rest: string } | null {
  const m = FLAVOR_COLOR_RE.exec(afterOpen)
  if (!m) return null
  const hex = `#${m[1]!}`
  return { color: hex, rest: afterOpen.slice(m[0].length) }
}
