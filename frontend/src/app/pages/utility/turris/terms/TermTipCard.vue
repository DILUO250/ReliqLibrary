<script setup lang="ts">
/**
 * 词条悬浮面板（主题无关共享零件）。
 *
 * 由各主题的 RenderedText.vue 喂数据：`tip`（名称/层数/描述/类型色）+ `anchor`（词条 span 的视口矩形）。
 * 版式：标题行（名称 + 层数）+ 描述行，两行各带一条左侧色条——
 *   标题行 3px 实色（= 词条类型色：正面状态淡蓝 / 负面状态血红…），描述行 1.5px 同色淡化；
 * 描述行**复用正文的段渲染器 TermSegs**（只是关掉悬浮，避免面板套面板）——
 *   风味文本 / 阵营 / 单位 / 卡牌 / 被动 / 未收录词条在面板里与正文完全同构，
 *   不再有「面板是一套特例渲染」的历史问题。
 * 面板尺寸随内容自适应（width: max-content + max-width），并在视口边缘自动翻转/收边。
 * `pointer-events: none`：面板永不抢鼠标事件，所以不会出现「盖住词条 → mouseleave → 闪」。
 */
import { computed, nextTick, ref, watch } from 'vue'
import type { TipAnchor } from '@/features/turris/terms/tips/useTermTip'
import type { TermTip } from '@/features/turris/terms/tips/termTip'
import { renderTermText, type PrivateTerm } from '@/features/turris/terms/core/renderer'
import { iconMarkStyle } from '@/features/turris/terms/termMarks'
import TermSegs from './TermSegs.vue'
import FieldText from '@/features/turris/fields/FieldText.vue'

const props = withDefaults(
  defineProps<{
    tip: TermTip | null
    anchor: TipAnchor | null
    privateTerms?: PrivateTerm[]
    /** 词条名 / 描述里的 `字段 :: 实例` 画成字段印章（忏悔主题） */
    fieldStamp?: boolean
    /** 词条格式按浅底一档（忏悔主题） */
    light?: boolean
  }>(),
  { fieldStamp: false, light: false },
)

const box = ref<HTMLElement | null>(null)
const pos = ref({ left: 0, top: 0, ready: false })
const GAP = 8
const EDGE = 8

/**
 * 描述行内的词条渲染结果（词典索引在面板出现前必然已就绪）。
 * 必须带上调用方的私人词典：私人词条的描述里常引用同一馆员的其它私人词条
 * （如雷横「猛虎标弹」→ 特殊“虎标弹”），不传就会退化成未收录。
 */
const descSegs = computed(() => (props.tip?.desc ? renderTermText(props.tip.desc, props.privateTerms ?? []) : []))
/** 标题行色条颜色：词条类型色，缺省回退主题强调色。 */
const accent = computed(() => props.tip?.accent || 'var(--accent, #b88a4a)')

async function place(): Promise<void> {
  const anchor = props.anchor
  if (!props.tip || !anchor) {
    pos.value = { ...pos.value, ready: false }
    return
  }
  // 先给一个「贴着词条下沿」的初值，量到真实尺寸后再纠偏（避免测量时面板不可见导致 0 尺寸）
  pos.value = { left: anchor.left, top: anchor.bottom + GAP, ready: false }
  await nextTick()
  const rect = box.value?.getBoundingClientRect()
  if (!rect) return
  const vw = window.innerWidth
  const vh = window.innerHeight
  let left = anchor.left
  let top = anchor.bottom + GAP
  // 下方放不下且上方有空位 → 翻到上方
  if (top + rect.height > vh - EDGE && anchor.top - GAP - rect.height > EDGE) {
    top = anchor.top - GAP - rect.height
  }
  if (top + rect.height > vh - EDGE) top = Math.max(EDGE, vh - EDGE - rect.height)
  if (left + rect.width > vw - EDGE) left = vw - EDGE - rect.width
  if (left < EDGE) left = EDGE
  pos.value = { left, top, ready: true }
}

watch(() => [props.tip, props.anchor] as const, () => void place(), { immediate: true })
</script>

<template>
  <Teleport to="body">
    <div
      v-if="tip"
      ref="box"
      class="term-tip"
      :class="{ 'is-ready': pos.ready }"
      :style="{ left: `${pos.left}px`, top: `${pos.top}px`, '--tip-accent': accent }"
      role="tooltip"
    >
      <div class="term-tip__head">
        <span v-if="tip.mark" class="term-tip__mark" :class="`term-tip__mark--${tip.mark.kind}`" :style="iconMarkStyle(tip.mark)" aria-hidden="true"><template v-if="tip.mark.kind === 'emoji'">{{ tip.mark.value }}</template></span>
        <span class="term-tip__name"><FieldText v-if="fieldStamp && tip.name.includes('::')" mode="name" :text="tip.name" /><template v-else>{{ tip.name }}</template></span>
        <span v-if="tip.stack" class="term-tip__stack">{{ tip.stack }}</span>
      </div>
      <p v-if="descSegs.length" class="term-tip__desc">
        <TermSegs :segs="descSegs" :unknown-plain="true" :hoverable="false" :field-stamp="fieldStamp" :light="light" />
      </p>
    </div>
  </Teleport>
</template>

<style scoped>
.term-tip {
  position: fixed;
  z-index: 260;
  width: max-content;
  min-width: 7.5rem;
  max-width: min(20rem, calc(100vw - 1rem));
  padding: 0.7rem 0.7rem 0.7rem;
  display: grid;
  gap: 0.3rem;
  background: var(--color-surface, #1b1610);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, #3a3327);
  border-radius: calc(var(--radius, 6px) * 1.5);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  opacity: 0;
  transition: opacity 90ms ease-out;
}
.term-tip.is-ready {
  opacity: 1;
}
/* 标题行：5px 类型色实色左条 → 分类标记 → 词条名 → 层数 */
.term-tip__head {
  display: flex;
  align-items: baseline;
  /* 标记与词条名之间的空隙：抽成变量，因为图标的负 margin 要靠它做抵消（见下） */
  gap: var(--term-tip-head-gap, 0.4rem);
  padding-left: 0.5rem;
  border-left: 5px solid var(--tip-accent);
}
/* 分类标记（emoji）：与名称同条之内，align-self 让彩色字形不被基线拽偏。
   名称 0.82rem，标记 0.8rem；要整体调尺寸只改这里的 font-size。 */
.term-tip__mark {
  flex: 0 0 auto;
  /* 按基线对齐（而不是 align-self: center）：emoji 墨迹中心与汉字墨迹中心在**同字号**下本来就
     重合（实测 0.3485 vs 0.3478 em），居中反而会因为盒子高度不同而偏高/偏低。 */
  align-self: baseline;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  /* 与正文同源：名称 0.82rem × 全局 scale；垂直补偿复用同一个 shift（flex 项不吃
     vertical-align，用 relative 位移等价实现）。 */
  font-size: calc(0.82rem * var(--rt-term-mark-scale, 0.9));
  font-style: normal;
  line-height: 1;
  position: relative;
  top: calc(-1 * var(--rt-term-mark-shift, 0.038em));
}
/* 自制图标（icon 标记）：背景图铺满 1em 方槽，避免 <img> 的基线/行盒副作用。
 *
 * 这里和正文不是同一套对齐机制（flex 项不吃 vertical-align），但**必须共用同一个
 * 下沉量**，否则同一个图标在正文和面板里差一截。flex 项的基线与 inline-block 一样：
 * 有 height 且无内容时取盒底，所以把相对位移换成 `+drop`（父级那行 `top` 是给 emoji 的）。 */
.term-tip__mark--icon {
  width: 1em;
  height: 1em;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
  top: var(--rt-term-mark-icon-drop, 0.06em);
  /* 面板是 flex 布局，图标与名字的间距由 .term-tip__head 的 gap 提供；
     要让图标统一听 --rt-term-mark-icon-gap，就用负 margin 把 gap 抵消掉再补回目标值。
     两个变量都是活的：改 gap 不会把图标顶远，改 icon-gap 立刻生效。 */
  margin-right: calc(var(--rt-term-mark-icon-gap, 0.2em) - var(--term-tip-head-gap, 0.4rem));
  /* 面板里图标是首项、前面没有 flex gap，左间距直接吃图标专用 token
     （默认 0.05em ≈ 0.6px，与 emoji 的 0 差不出肉眼可见的距离） */
  margin-left: var(--rt-term-mark-icon-gap-left, 0.05em);
}
.term-tip__name {
  color: var(--color-ink, #e9e2d4);
  font-size: 0.82rem;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.02em;
}
.term-tip__stack {
  flex: 0 0 auto;
  padding: 0 0.3rem;
  border: 1px solid currentColor;
  border-radius: 0.3rem;
  color: var(--tip-accent);
  font-size: 0.62rem;
  line-height: 1.4;
}
/* 描述行：3px 同色淡化左条（与标题行的 5px 实色区分粗细与明度；padding 多 2px 抵消 5px/3px 的差，两行文字左缘对齐） */
.term-tip__desc {
  margin: 0;
  padding-left: calc(0.5rem + 2px);
  border-left: 3px solid color-mix(in srgb, var(--tip-accent) 38%, transparent);
  color: var(--color-ink-dim, #b9b1a1);
  font-size: 0.7rem;
  line-height: 1.65;
  /* 词条描述用 \n 分段、`- ` 起条目，原样保留换行；风味块由 TermSegs 自带块级样式 */
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
