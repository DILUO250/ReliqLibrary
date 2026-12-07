<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { LIBRARIAN_STAR_MAX, RARITIES } from '@rtl/shared'

const props = withDefaults(defineProps<{
  stars?: number | null
  rarity?: string | null
  size?: 'card' | 'preview'
  /**
   * 召唤物容量（QOL #15，二级单位专属）：稀有度贴图后面那枚绿色圆里的数字。
   * 传入 null / undefined 即不渲染 —— 一级单位与「尚未填写」都是这种情况。
   */
  capacity?: number | null
}>(), { stars: 0, rarity: '', size: 'card', capacity: null })

/** 稀有度档位（'' = 常规馆员，走星级分支）。 */
const rarityKey = computed(() => {
  const r = (props.rarity ?? '').trim().toUpperCase()
  return (RARITIES as readonly string[]).includes(r) ? r : ''
})
const value = computed(() => {
  const raw = props.stars ?? 0
  if (!Number.isFinite(raw)) return 0
  return Math.min(LIBRARIAN_STAR_MAX, Math.max(0, Math.trunc(raw)))
})
const isRarity = computed(() => !!rarityKey.value)
/** 召唤物容量：只有有效数字才显示（未填写 = 不显示，避免绿圈满屏问号）。 */
const capacityValue = computed<number | null>(() => {
  const raw = props.capacity
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  return Math.trunc(raw)
})
const capacityText = computed(() => (capacityValue.value == null ? '' : String(capacityValue.value)))
const capacityTitle = computed(() => `召唤物容量：${capacityText.value}`)
const source = computed(() =>
  isRarity.value
    ? `/art/turris/rarity/${rarityKey.value}.png`
    : `/art/turris/stars/trim/star${value.value || LIBRARIAN_STAR_MAX}.png`,
)
const ariaLabel = computed(() => {
  const base = isRarity.value
    ? `稀有度：${rarityKey.value}`
    : value.value
      ? `星级：${value.value} 星`
      : '星级：未评级'
  return capacityValue.value == null ? base : `${base} · ${capacityTitle.value}`
})

/*
 * 稀有度贴图遮罩：徽章本身是浅色/彩色，浅色主题下对比不足。
 * 遮罩取当前主题表面色（--color-surface-2）的 RGB，保留色相、把明度压进深色区间，
 * 完全由代码计算，不写死任何主题名或色值。
 */
const backdrop = ref('#241c12')
let observer: MutationObserver | null = null

function parseColor(raw: string): [number, number, number] | null {
  const s = raw.trim()
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((c) => c + c).join('') : s.slice(1)
    if (hex.length !== 6) return null
    const r = parseInt(hex.slice(0, 2), 16)
    const g = parseInt(hex.slice(2, 4), 16)
    const b = parseInt(hex.slice(4, 6), 16)
    return [r, g, b]
  }
  const m = s.match(/[\d.]+/g)?.map(Number) ?? []
  if (m.length >= 3 && [m[0], m[1], m[2]].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return [m[0]!, m[1]!, m[2]!]
  }
  return null
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return [h / 6, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  if (s === 0) {
    const v = Math.round(l * 255)
    return `#${[v, v, v].map((x) => x.toString(16).padStart(2, '0')).join('')}`
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue = (t: number): number => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const ch = [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((x) => Math.round(x * 255))
  return `#${ch.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('')}`
}

function updateBackdrop(): void {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--color-surface-2').trim()
  const rgb = parseColor(raw)
  if (!rgb) return
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2])
  // 保留色相，明度压进深色区间：暗色主题已够深则基本不动，浅色主题自动转深色衬底。
  const L = Math.min(Math.max(l, 0.14), 0.26)
  backdrop.value = hslToHex(h, s, L)
}

onMounted(() => {
  updateBackdrop()
  observer = new MutationObserver(updateBackdrop)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-color'] })
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    class="librarian-stars"
    :class="[`librarian-stars--${size}`, { 'is-unrated': !isRarity && !value }]"
    :data-stars="isRarity ? null : value"
    :data-rarity="rarityKey || null"
    role="img"
    :aria-label="ariaLabel"
    :title="ariaLabel"
  >
    <span class="librarian-mark">
      <span v-if="isRarity" class="librarian-rarity" :style="{ '--rarity-backdrop': backdrop }">
        <img class="librarian-rarity__image" :src="source" alt="" draggable="false" />
      </span>
      <template v-else>
        <img class="librarian-stars__image" :src="source" alt="" draggable="false" />
        <span v-if="!value" class="librarian-stars__label">未评级</span>
      </template>

      <!-- 召唤物容量（QOL #15）：紧贴稀有度贴图的绿色圆，数字 = 该单位自身占用的容量 -->
      <span v-if="capacityValue != null" class="librarian-capacity" :title="capacityTitle" aria-hidden="true">
        {{ capacityText }}
      </span>
    </span>
  </div>
</template>

<style scoped>
.librarian-stars {
  --librarian-stars-height: .8125rem;
  --librarian-cap-size: 1rem;
  --librarian-cap-font: .5625rem;
  display: flex;
  align-items: center;
  gap: .5rem;
  height: var(--librarian-stars-height);
  min-width: 0;
  margin-top: .25rem;
}
.librarian-stars--preview {
  --librarian-stars-height: 1.375rem;
  --librarian-cap-size: 1.375rem;
  --librarian-cap-font: .75rem;
  gap: .625rem;
  margin-top: .5625rem;
}
/* 记号组：稀有度贴图 + 容量圆紧挨着（.3rem），与外层 .librarian-stars 的 gap 解耦——
   以后外层再加别的记号，也不会把容量圆推远。
   注意 height 必须显式给：贴图是 height:100%，父级高度 auto 时百分比失效、退回图片固有尺寸
   （2026-12 事故：卡片上的星级图直接撑成原始尺寸）。 */
.librarian-mark {
  display: inline-flex;
  align-items: center;
  gap: .3rem;
  height: var(--librarian-stars-height);
  min-width: 0;
}
/* 召唤物容量圆：直径 = 稀有度贴图高度；1~2 位数字保持正圆，3 位起自动变胶囊。 */
.librarian-capacity {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: var(--librarian-cap-size);
  min-width: var(--librarian-cap-size);
  padding: 0 .18rem;
  border-radius: 999px;
  background: var(--color-capacity, #3f8a4d);
  color: var(--on-capacity, #f2f6ef);
  font-family: var(--font-sans);
  font-size: var(--librarian-cap-font);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: .01em;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .18);
}
.librarian-stars__image {
  display: block;
  width: auto;
  /* 直接吃变量，不用 100%：百分比高度依赖父级有确定高度，外层多包一层就会退回固有尺寸 */
  height: var(--librarian-stars-height);
  max-width: 100%;
  object-fit: contain;
  object-position: left center;
}
.librarian-stars__label {
  color: var(--color-ink-faint);
  font-size: .625rem;
  letter-spacing: .08em;
  white-space: nowrap;
}
.librarian-stars--preview .librarian-stars__label { font-size: .6875rem; }
.librarian-stars.is-unrated .librarian-stars__image { opacity: .16; }

/* 稀有度徽章：深色随主题色变化的底盘 + 贴图；贴图是浅色/彩色，靠底盘保证浅色主题下可读。 */
.librarian-rarity {
  display: inline-flex;
  align-items: center;
  padding: .14rem .34rem;
  border-radius: .32rem;
  background: var(--rarity-backdrop, var(--color-surface-2));
  line-height: 0;
}
.librarian-rarity__image {
  display: block;
  width: auto;
  height: var(--librarian-stars-height);
  max-width: 100%;
  object-fit: contain;
  object-position: center;
}

/* 原始贴图是白星；亮色主题沿用草稿的深色转色，避免消失在纸底上。 */
:global(html[data-color='parchment']) .librarian-stars__image,
:global(html[data-color='celadon']) .librarian-stars__image,
:global(html[data-color='sandstone']) .librarian-stars__image,
:global(html[data-color='claude']) .librarian-stars__image,
:global(html[data-color='sticker']) .librarian-stars__image,
:global(html[data-color='office']) .librarian-stars__image {
  filter: invert(.62) sepia(.55) saturate(2.6) hue-rotate(-6deg);
}
</style>
