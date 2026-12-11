<script setup lang="ts">
/**
 * 卡牌悬浮预览（详情图的「不挡背景」形态）。
 *
 * 与居中 Modal 的分工：
 * - 悬浮：跟随指针，**不遮挡整页**，看这张卡时余光还能扫到旁边书页的累计条件（对比场景）
 * - 点击：仍然打开居中 Modal（内容更稳、可滚动、可放大）
 *
 * 三条硬约束（都来自实际反馈）：
 * 1. 卡牌可能很长很高 —— 宽度按视口高度反推（卡面高 ≈ 宽 × 1.7），量到超限就缩宽重算，
 *    保证整张卡永远在视窗内，不会"下半截掉出去"。
 * 2. 指针靠右时卡片翻到指针左侧，靠下时向上收，四边各留 margin。
 * 3. `pointer-events: none` —— 否则鼠标移到浮层上会立刻触发缩略图的 pointerleave，
 *    出现"浮层自己把自己关掉"的闪烁。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { BattleCard, CardFinishId } from '@rtl/shared'
import { normalizeCardFinish } from '@rtl/shared'
import { cardComponent, secondaryCardComponent } from '@/app/theme/resolve'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'

const props = defineProps<{
  card: BattleCard
  /** 指针视口坐标 */
  x: number
  y: number
  privateTerms?: PrivateTerm[]
  secondary?: boolean
  source?: string
  /** 二级卡由宿主实体传入；一级卡缺省读取 card.finish。 */
  finish?: CardFinishId
}>()

const CardComponent = computed(() => {
  const finish = props.finish ?? props.card.finish
  return props.secondary ? secondaryCardComponent(finish) : cardComponent(finish)
})
const needsTrackAllowance = computed(() => !props.secondary && normalizeCardFinish(props.finish ?? props.card.finish) === 'expressionist')

const MARGIN = 16
const MAX_W = 300
const MIN_W = 150
/** 指针到卡片边缘的偏移 */
const OFFSET_X = 20
const OFFSET_Y = 48

const host = ref<HTMLElement | null>(null)
const width = ref(MAX_W)
const pos = ref({ left: 0, top: 0 })
/** 量到的渲染高度（含内容撑高），用于垂直夹取 */
const measured = ref(0)

const style = computed(() => ({
  left: `${pos.value.left}px`,
  top: `${pos.value.top}px`,
  width: `${width.value}px`,
  maxHeight: `${window.innerHeight - MARGIN * 2}px`,
}))

function clampX(left: number, w: number): number {
  const vw = window.innerWidth
  return Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - MARGIN - w))
}

function place(): void {
  const vh = window.innerHeight
  const w = width.value + (needsTrackAllowance.value ? 24 : 0)
  const h = Math.min(measured.value || Math.round(w * 1.7), vh - MARGIN * 2)

  // 默认出现在指针右下；右侧放不下 → 翻到左侧
  let left = props.x + OFFSET_X
  if (left + w > window.innerWidth - MARGIN) left = props.x - OFFSET_X - w
  left = clampX(left, w)

  // 垂直：以指针为基准略上移，然后整块夹进视口
  let top = props.y - OFFSET_Y
  if (top + h > vh - MARGIN) top = vh - MARGIN - h
  if (top < MARGIN) top = MARGIN

  pos.value = { left, top }
}

/** 首次出现 / 换卡时：按视口高度选宽 → 量高 → 太高就缩宽重算（卡面整体是 em，高度≈宽度×比例） */
let fitting = false
async function fit(): Promise<void> {
  if (fitting) return
  fitting = true
  const avail = window.innerHeight - MARGIN * 2
  let w = Math.min(MAX_W, Math.max(MIN_W, Math.round(avail / 1.7)))
  width.value = w
  for (let i = 0; i < 3; i += 1) {
    await nextTick()
    // 卡面是异步组件：等一帧再量，否则量到的是空壳高度
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const h = host.value?.offsetHeight ?? 0
    if (h > 0) measured.value = h
    if (h <= avail || w <= MIN_W) break
    const next = Math.max(MIN_W, Math.floor(w * (avail / h) * 0.98))
    if (next >= w) break
    w = next
    width.value = w
  }
  await nextTick()
  place()
  fitting = false
}

let ro: ResizeObserver | null = null
onMounted(() => {
  void fit()
  // 卡面异步挂载 / 字体回流都会改高度：高度一变就重新贴边，必要时再缩一次宽
  if (host.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      const h = host.value?.offsetHeight ?? 0
      if (!h) return
      if (Math.abs(h - measured.value) > 1) {
        measured.value = h
        if (h > window.innerHeight - MARGIN * 2) void fit()
        else place()
      }
    })
    ro.observe(host.value)
  }
})
onBeforeUnmount(() => ro?.disconnect())

watch(() => props.card, () => void fit())
watch([() => props.x, () => props.y], place)
</script>

<template>
  <Teleport to="body">
    <div ref="host" class="card-hover" :class="{ 'has-track-overflow': needsTrackAllowance }" :style="style">
      <component
        :is="CardComponent"
        :card="card"
        :width="width"
        :min-height="Math.round(width * 1.7)"
        cost-label="光芒"
        :render-terms="true"
        :private-terms="privateTerms"
        :source="secondary ? source : undefined"
      />
    </div>
  </Teleport>
</template>

<style scoped>
.card-hover {
  position: fixed;
  z-index: 260;
  overflow: visible;
  pointer-events: none;
  filter: drop-shadow(0 18px 34px rgba(0, 0, 0, 0.55));
  animation: card-hover-in 120ms ease-out;
}
.card-hover.has-track-overflow { padding-right: 24px; }
@keyframes card-hover-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .card-hover {
    animation: none;
  }
}
</style>
