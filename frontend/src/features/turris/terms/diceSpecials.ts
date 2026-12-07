/**
 * 骰子特殊类型 → 词典格式（2026-12 QOL #17）。
 *
 * 特殊骰子词条（不可摧毁 / 碎裂 / 畏缩 / 多重攻击…）在库里是**裸名字**，
 * 不经过 `renderTermText` 的引号解析 —— 和 `TermMarkIcon` 那条例外同构
 * （名字类位置必须显式挂零件）。这个模块是那一步的**单一查表源**：
 * 卡面零件、编辑器预览、导出三处都从这里取格式，改口径只改一处。
 *
 * 为什么不能直接把值写进名字靠渲染器上色：`termKeys` 的 exactKey/baseKey
 * 只剥字面 `X层/X次…` 后缀，**不认实际数值** —— `多重攻击 3次` 的键是
 * `多重攻击3次`，查不到词条。所以这里按「词条名 + 参数值」拆开查，
 * 数值只参与显示、不参与查表。
 */
import type { Dice, DiceSpecial, TermFormat } from '@rtl/shared'
import { DICE_PARAM_SUFFIX, diceSpecials } from '@rtl/shared'
import type { DictEntry } from '../store/terms'

/** 特殊骰子词条所在分区 slug（与 term_sections.slug 一致）。 */
export const SPECIAL_DICE_SECTION = '特殊骰子'

/**
 * 词条名去参数位（复用 shared 的 DICE_PARAM_SUFFIX —— 与 diceSpecials 落库口径同一个正则，
 * 两处各写一份必然漂移）。
 */
export function stripParamSuffix(name: string): string {
  return (name ?? '').trim().replace(DICE_PARAM_SUFFIX, '').trim()
}

export interface SpecialDiceEntry {
  /** 词条全名（含参数位，如 `多重攻击 X次`）。 */
  name: string
  /** 去参数位的名字（查表键）。 */
  base: string
  /** 是否带参数位（编辑器据此决定要不要出数值输入框）。 */
  hasParam: boolean
  format: TermFormat
}

/** 从词典分区条目建「去参数位名字 → 条目」查表（后写覆盖，词条名在分区内唯一）。 */
export function buildSpecialDiceMap(entries: readonly DictEntry[]): Map<string, SpecialDiceEntry> {
  const map = new Map<string, SpecialDiceEntry>()
  for (const e of entries) {
    const base = stripParamSuffix(e.name)
    if (!base) continue
    map.set(base, { name: e.name, base, hasParam: !!e.hasParam, format: e.format })
  }
  return map
}

/**
 * 查一个特殊骰子的词条。`name` 允许带参数位或数值（`多重攻击` / `多重攻击 X次` /
 * `多重攻击 3次` 都能命中），查不到返回 undefined（调用方按「未收录」降级）。
 */
export function lookupSpecialDice(
  map: ReadonlyMap<string, SpecialDiceEntry>,
  name: string,
): SpecialDiceEntry | undefined {
  const raw = (name ?? '').trim()
  if (!raw) return undefined
  return map.get(stripParamSuffix(raw)) ?? map.get(raw)
}

/**
 * 骰子的特殊骰子列表（唯一读口径的便捷封装：直接吃 `Dice`）。
 * 导出侧拿不到 store 时传 `undefined` 即可（只出文本、不查格式）。
 */
export function specialsOf(d: Dice): DiceSpecial[] {
  return diceSpecials(d)
}
