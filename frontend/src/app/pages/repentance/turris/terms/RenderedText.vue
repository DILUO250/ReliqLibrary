<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ensureTermIndex, termIndexReady, renderTermText, type PrivateTerm } from '@/features/turris/terms/core/renderer'
import { useTermTip } from '@/features/turris/terms/tips/useTermTip'
import TermTipCard from '@/app/pages/utility/turris/terms/TermTipCard.vue'
import TermSegs from '@/app/pages/utility/turris/terms/TermSegs.vue'
import { useFieldRegistry } from '@/features/turris/fields/registry'

/**
 * 词条渲染器（忏悔主题）：比另两套多一个「词条小圆点标记」开关，配色走浅底一档，
 * 并且打开字段印章——正文里写了 `::` 的词条 / 引注 / 文字都画成印章（先渲染词条，再在词条上画字段）。
 * 段渲染已统一到 `utility/turris/terms/TermSegs.vue`（正文与悬浮面板共用同一份），
 * 本文件只负责「索引就绪双态 + 悬浮交互状态机」。
 */
const props = withDefaults(
  defineProps<{ text: string; privateTerms?: PrivateTerm[]; onLight?: boolean; unknownPlain?: boolean; termMarker?: boolean }>(),
  { termMarker: false },
)

// 悬浮面板：命中「基础状态/通用状态/机制类状态」的词条会带 tip（见 terms/termTip.ts）
const { tip: hoverTip, anchor: hoverAnchor, onEnter: onTermEnter, onLeave: onTermLeave } = useTermTip()

const ready = ref(termIndexReady())

// 字段资料库：先用内置 13 条顶着，进页面后拉表覆盖（失败不报错）
const { ensureFields } = useFieldRegistry()
void ensureFields()

// ready 必须作为响应式依赖参与求值：renderTermText 内部读取模块级 INDEX（非响应式），
// 若不显式依赖 ready，INDEX 填充后 computed 缓存不会失效，词条会永远停留在降级样式。
const segs = computed(() => {
  void ready.value
  return renderTermText(props.text, props.privateTerms ?? [])
})

let retryTimer = 0

onMounted(async () => {
  if (ready.value) return
  await ensureTermIndex()
  if (termIndexReady()) {
    ready.value = true
    return
  }
  // 加载失败（如后端尚未启动）：保持降级渲染，延迟后重试。
  retryTimer = window.setTimeout(async () => {
    await ensureTermIndex()
    if (termIndexReady()) ready.value = true
  }, 3000)
})

onUnmounted(() => window.clearTimeout(retryTimer))
</script>

<template>
  <TermSegs
    :segs="segs"
    :on-light="onLight"
    :unknown-plain="unknownPlain"
    :term-marker="termMarker"
    hoverable
    light
    field-stamp
    @enter="onTermEnter"
    @leave="onTermLeave"
  />
  <TermTipCard :tip="hoverTip" :anchor="hoverAnchor" :private-terms="privateTerms" field-stamp light />
</template>
