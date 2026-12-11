<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ensureTermIndex, termIndexReady, renderTermText, type PrivateTerm } from '@/features/turris/terms/core/renderer'
import { useTermTip } from '@/features/turris/terms/tips/useTermTip'
import TermTipCard from '@/app/pages/utility/turris/terms/TermTipCard.vue'
import TermSegs from '@/app/pages/utility/turris/terms/TermSegs.vue'

/**
 * 词条渲染器（旧版 V1）：与新版 RenderedText.vue 唯一差异是「词条无小圆点标记」。
 * 段渲染已统一到 `utility/turris/terms/TermSegs.vue`（正文与悬浮面板共用同一份），
 * 本文件只负责「索引就绪双态 + 悬浮交互状态机」。
 */
const props = defineProps<{ text: string; privateTerms?: PrivateTerm[]; onLight?: boolean; unknownPlain?: boolean }>()

// 悬浮面板：命中「基础状态/通用状态/机制类状态」的词条会带 tip（见 terms/termTip.ts）
const { tip: hoverTip, anchor: hoverAnchor, onEnter: onTermEnter, onLeave: onTermLeave } = useTermTip()

const ready = ref(termIndexReady())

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
    hoverable
    @enter="onTermEnter"
    @leave="onTermLeave"
  />
  <TermTipCard :tip="hoverTip" :anchor="hoverAnchor" :private-terms="privateTerms" />
</template>
