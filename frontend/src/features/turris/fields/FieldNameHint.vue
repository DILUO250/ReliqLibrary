<script setup lang="ts">
/**
 * 名字输入框下方的实时字段提示（编辑器用）。
 * 输入 `绽放EGO :: 微光` 时显示：拆出来的字段印章、是否在库里、页面上最终显示的名字。
 * 没写 `::` 就什么都不显示。
 */
import { computed } from 'vue'
import { splitFieldName } from '@rtl/shared'
import { useFieldRegistry } from './registry'
import FieldStamp from './FieldStamp.vue'

const props = defineProps<{ name: string }>()
const { fieldNames, ensureFields } = useFieldRegistry()
void ensureFields()

const split = computed(() => splitFieldName(props.name, fieldNames.value))
</script>

<template>
  <div v-if="split.split" class="fnh">
    <span class="fnh-label">字段</span>
    <template v-for="(f, i) in split.fields" :key="i">
      <FieldStamp :text="f.text" :matched="f.key" size="sm" no-tip />
      <span class="fnh-tag" :class="f.key ? 'fnh-tag--in' : 'fnh-tag--private'">{{ f.key ? '已入库' : '私人字段' }}</span>
    </template>
    <span class="fnh-name">页面上显示为：<b>{{ split.name }}</b></span>
  </div>
</template>

<style scoped>
.fnh { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .5rem; flex-basis: 100%; width: 100%; margin-top: .3rem; font-size: .72rem; line-height: 1.6; }
.fnh-label { color: var(--color-ink-faint); font-size: .6rem; letter-spacing: .1em; }
.fnh-tag { padding: .05rem .4rem; border: 1px solid currentColor; border-radius: .2rem; font-size: .58rem; line-height: 1.5; }
.fnh-tag--in { color: var(--color-ink-dim); }
.fnh-tag--private { color: #a99e8a; border-style: dashed; }
.fnh-name { margin-left: .35rem; color: var(--color-ink-faint); }
.fnh-name b { color: var(--color-ink); font-weight: 600; }
</style>
