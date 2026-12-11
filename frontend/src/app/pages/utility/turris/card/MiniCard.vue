<script setup lang="ts">
/**
 * 二级卡牌「缩略图」——注意：它**不是**真卡面的等比缩小版。
 *
 * 设计意图（2026-12 决议）：
 * - 尺寸与内容完全无关：固定 100×100（宽由 cardSizes.ts 的 MINI_CARD_WIDTH 定，比例 1.0）。
 *   卡上写了多少效果、几颗骰子，都不改变缩略图大小。
 * - 只负责「一眼认卡」：费用 + 卡名（占比放大，可两行）+ 类型/标签 + 卡图（类型图标）。
 * - 效果区与骰子区一律是**占位骨架**（灰条），表示"这里有内容、省略了"，
 *   真正的效果/骰子要看点开的详情图（Anomalies.vue 的 Modal 全尺寸卡面）。
 *
 * 因此本组件不读 effects/dice 的任何内容，也不渲染任何文字细则。
 */
import { computed } from 'vue'
import type { BattleCard } from '@rtl/shared'
import CardIcon from './CardIcon.vue'
import { resolveCardVisual } from './cardPresentation'
import { MINI_CARD_WIDTH, miniCardHeight } from './cardSizes'
import { formatToCss } from '@/features/turris/terms/core/format'

const props = withDefaults(
  defineProps<{
    card: BattleCard
    /** 覆盖基准宽度（px）；不传 = MINI_CARD_WIDTH。高度按 1.0 比例跟随。 */
    width?: number
  }>(),
  { width: MINI_CARD_WIDTH },
)

const visual = computed(() => resolveCardVisual(props.card))

/** 卡名染色：与详情图同源，走 formatToCss（内置 readableColor，暗底不会被吞）。 */
const nameStyle = computed(() => formatToCss(props.card.nameFormat, visual.value.light))

/** 类型 / 特殊前缀 → 强调色（与 turris/card/paperback/Card.vue 的调色板同源）。 */
const ACCENTS: Record<string, string> = {
  melee: '#a84b3d',
  ranged: '#2f7583',
  spell: '#735a9e',
  preempt: '#a85338',
  ability: '#947326',
  guard: '#4d6f82',
  aoe: '#aa6235',
  equip: '#71644a',
  change: '#4f7c62',
  heal: '#3d8a74',
  status: '#756f62',
  curse: '#9a6aa4',
  relic: '#7b3fa0',
  ego: '#16806d',
  dst: '#bd2633',
  shm: '#d99a08',
  def: '#385b6d',
  gx: '#344c66',
  ex: '#52737a',
  elit1: '#445738',
  elit2: '#6b4d26',
}

const accent = computed(() => {
  const key = visual.value.special || visual.value.typeClass
  return ACCENTS[key] ?? ACCENTS.melee
})

const meta = computed(() =>
  [props.card.type || '未分类', ...(props.card.tags ?? []).slice(0, 1)].filter(Boolean).join(' · '),
)

const rootStyle = computed(() => {
  const w = props.width
  return {
    width: `${w}px`,
    height: `${miniCardHeight(w)}px`,
    fontSize: `${(w / 100) * 10}px`,
    '--tw-accent': accent.value,
  }
})
</script>

<template>
  <div class="thumb" :class="{ 'is-light': visual.light }" :style="rootStyle">
    <header class="thumb__head">
      <span class="thumb__cost">{{ card.cost }}</span>
      <span class="thumb__name" :style="nameStyle">{{ card.name || '未命名' }}</span>
    </header>

    <p class="thumb__meta">{{ meta }}</p>

    <div class="thumb__art">
      <CardIcon :name="visual.typeClass" />
    </div>

    <!-- 占位骨架：内容被省略，真实效果/骰子点开看详情图 -->
    <div class="thumb__ghost" aria-hidden="true">
      <i class="ghost-line" style="width: 82%" />
      <i class="ghost-line" style="width: 56%" />
      <i class="ghost-die"><b /><em style="width: 62%" /></i>
    </div>
  </div>
</template>

<style scoped>
.thumb {
  --tw-accent: #a84b3d;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.3em;
  padding: 0.5em;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--tw-accent) 55%, transparent);
  border-radius: 0.6em;
  background: linear-gradient(150deg, #211d18, #17140f);
  color: #f2e9d8;
  font-family: var(--font-serif);
  line-height: 1.2;
  box-shadow: 0 0.15em 0.5em rgba(0, 0, 0, 0.45);
  transition: transform 140ms ease;
}
.thumb.is-light {
  background: linear-gradient(150deg, #f6f2e8, #e3ddcf);
  color: #2b2620;
}

.thumb__head {
  display: flex;
  align-items: flex-start;
  gap: 0.35em;
  flex: 0 0 auto;
}
.thumb__cost {
  flex: 0 0 auto;
  min-width: 1.5em;
  height: 1.5em;
  display: grid;
  place-items: center;
  padding: 0 0.2em;
  box-sizing: border-box;
  border-radius: 0.3em;
  background: var(--tw-accent);
  color: #fff6e6;
  font: 700 0.85em/1 var(--font-display), sans-serif;
}
.thumb__name {
  flex: 1 1 auto;
  min-width: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 1.1em;
  font-weight: 700;
  letter-spacing: 0.01em;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.thumb__meta {
  flex: 0 0 auto;
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.62em;
  letter-spacing: 0.04em;
  color: color-mix(in srgb, var(--tw-accent) 65%, #cfc6b4);
}
.thumb.is-light .thumb__meta {
  color: color-mix(in srgb, var(--tw-accent) 70%, #4a4335);
}

.thumb__art {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  place-items: center;
  padding: 0.5em;
  box-sizing: border-box;
  border-radius: 0.4em;
  background:
    radial-gradient(120% 90% at 30% 15%, color-mix(in srgb, var(--tw-accent) 70%, transparent), transparent 70%),
    linear-gradient(160deg, color-mix(in srgb, var(--tw-accent) 45%, #12100c), #12100c);
  color: color-mix(in srgb, var(--tw-accent) 30%, #fdf3dd);
}
.thumb.is-light .thumb__art {
  background:
    radial-gradient(120% 90% at 30% 15%, color-mix(in srgb, var(--tw-accent) 45%, transparent), transparent 70%),
    linear-gradient(160deg, color-mix(in srgb, var(--tw-accent) 18%, #f6f2e8), #e6e0d2);
  color: color-mix(in srgb, var(--tw-accent) 75%, #2b2620);
}
.thumb__art :deep(svg) {
  width: 68%;
  height: 68%;
  opacity: 0.92;
}

/* —— 占位骨架（效果 / 骰子） —— */
.thumb__ghost {
  flex: 0 0 auto;
  display: grid;
  gap: 0.25em;
}
.ghost-line,
.ghost-die em {
  display: block;
  height: 0.28em;
  border-radius: 0.14em;
  background: color-mix(in srgb, currentColor 26%, transparent);
}
.ghost-die {
  display: flex;
  align-items: center;
  gap: 0.25em;
  height: 0.6em;
  padding: 0 0.25em;
  box-sizing: border-box;
  border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
}
.ghost-die b {
  flex: 0 0 auto;
  width: 0.34em;
  height: 0.34em;
  border-radius: 0.08em;
  background: color-mix(in srgb, currentColor 40%, transparent);
}
.ghost-die em {
  height: 0.22em;
  border-radius: 0.11em;
}
</style>
