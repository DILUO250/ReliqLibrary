<script setup lang="ts">
/**
 * 一段文字里的字段。
 *
 * - mode="name"  ：整个值是一个名字（卡牌名、被动名、机制名……）
 *                  `绽放EGO :: 微光` → `[绽放EGO] 微光`
 *                  没有 `::` 或拆不出字段就整串原样输出。
 * - mode="inline"：正文里「碰巧写了 ::」的一段，按 splitInlineFields 切成
 *                  文字 / 印章 两类碎片依次画出来（`::` 只在输入时用，显示时全部去掉）。
 *
 * 带定语的写法只把库里的名字盖进印章，定语留在印章外面：
 * `不完整的绽放EGO :: 而立` → 不完整的 `[绽放EGO]` 而立。
 *
 * 两个模式都只改显示，不改数据；导出、复制仍是原文。
 */
import { computed } from 'vue'
import { splitFieldName, splitInlineFields } from '@rtl/shared'
import { useFieldRegistry } from './registry'
import FieldStamp from './FieldStamp.vue'

const props = withDefaults(
  defineProps<{
    text: string
    mode?: 'name' | 'inline'
    size?: 'sm' | 'md' | 'lg'
    noTip?: boolean
    /** 印章字号相对所在字号（被动 / 机制名称这种地方传小一点，别抢正文的戏） */
    stampScale?: number
  }>(),
  { mode: 'name', size: 'md', noTip: false, stampScale: 0.92 },
)

const { fieldNames } = useFieldRegistry()

const nameSplit = computed(() => splitFieldName(props.text, fieldNames.value))
/** inline 模式只画文字和印章；`::` 碎片直接丢掉，显示时不保留。 */
const inlinePieces = computed(() =>
  props.mode === 'inline' ? splitInlineFields(props.text, fieldNames.value).filter((p) => p.kind !== 'sep') : [],
)
</script>

<template>
  <template v-if="mode === 'name'">
    <template v-if="nameSplit.split">
      <FieldStamp
        v-for="(f, i) in nameSplit.fields"
        :key="i"
        class="ft-stamp"
        :text="f.text"
        :matched="f.key"
        :size="size"
        :no-tip="noTip"
        :scale="stampScale"
      />
      <span class="ft-name">{{ nameSplit.name }}</span>
    </template>
    <span v-else class="ft-raw">{{ text }}</span>
  </template>

  <template v-else>
    <template v-for="(p, i) in inlinePieces" :key="i">
      <FieldStamp
        v-if="p.kind === 'field'"
        class="ft-stamp"
        :text="p.text"
        :matched="p.key"
        :size="size"
        :no-tip="noTip"
        :scale="stampScale"
      />
      <template v-else>{{ p.text }}</template>
    </template>
  </template>
</template>

<style scoped>
/* 印章和后面的实例名之间留一点缝（原来由 `::` 撑开，现在全靠这半格） */
.ft-stamp {
  margin-right: 0.3em;
}
/* 两个印章挨着的时候（追忆 · 恐怖 · 罗西南多）再多半格，不然挤成一块 */
.ft-stamp + .ft-stamp {
  margin-left: 0.1em;
}
</style>
