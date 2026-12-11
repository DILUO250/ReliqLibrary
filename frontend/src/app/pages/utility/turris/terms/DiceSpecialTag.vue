<script setup lang="ts">
/**
 * 特殊骰子标签（主题无关共享零件，**唯一**一份）。
 *
 * 骰子特殊类型（不可摧毁 / 碎裂 / 畏缩 / 多重攻击…）在库里是裸名字，不经过
 * `renderTermText` 的引号解析 —— 名字类位置必须显式挂零件（与 `TermMarkIcon` 同构）。
 * 颜色 / 粗斜体 / 下划线**一律取词典**（`term_entries.format`），不再写死主题色：
 * 词典里 10 条特殊骰子各有各的颜色（不可摧毁红、重复使用蓝、截除绿…），全部 `underline: double`。
 *
 * 参数显示为 `多重攻击×3`（与词条同色，数值不另分色）。
 *
 * 一颗骰子可挂多个（至多 2 个），由父级循环渲染本零件。
 */
import { computed } from 'vue'
import type { DiceSpecial } from '@rtl/shared'
import { diceSpecialLabel } from '@rtl/shared'
import { formatToCss } from '@/features/turris/terms/core/format'
import { lookupSpecialDice, type SpecialDiceEntry } from '@/features/turris/terms/diceSpecials'

const props = withDefaults(
  defineProps<{
    special: DiceSpecial
    /** 「特殊骰子」分区查表（由父级建一次传下来，避免每颗骰子重建）。 */
    map: ReadonlyMap<string, SpecialDiceEntry>
    /** 浅底适配（SHM 卡面等浅色卡面传 true）。 */
    onLight?: boolean
  }>(),
  { onLight: false },
)

const entry = computed(() => lookupSpecialDice(props.map, props.special.name))
const label = computed(() => diceSpecialLabel(props.special))
/** 词典有格式就用词典的；查不到（老数据写了库里没有的词）则不写内联样式，交给主题兜底。 */
const style = computed(() => (entry.value ? formatToCss(entry.value.format, props.onLight) : undefined))
/** 查不到时保留名字但不假装是词条 —— 沿用旧观感，不弹面板。 */
const known = computed(() => !!entry.value)
</script>

<template>
  <span class="dice-special" :class="{ 'dice-special--unknown': !known }" :style="style">{{ label }}</span>
</template>

<style scoped>
.dice-special {
  /* 兜底：词典未收录 / 索引未就绪时走主题色（旧观感），不再是唯一颜色来源。 */
  color: var(--c-dice-special, var(--color-accent, currentColor));
}
.dice-special--unknown {
  text-decoration: underline dotted;
}
</style>
