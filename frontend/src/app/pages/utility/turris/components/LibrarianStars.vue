<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { LIBRARIAN_STAR_MAX, RARITIES } from '@rtl/shared'

const props = withDefaults(defineProps<{
  stars?: number | null
  rarity?: string | null
  size?: 'card' | 'preview'
}>(), { stars: 0, rarity: '', size: 'card' })

/** 稀有度档位（'' = 常规司书，走星级分支）。 */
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
const source = computed(() =>
  isRarity.value
    ? `/art/turris/rarity/${rarityKey.value}.png`
    : `/art/turris/stars/trim/star${value.value || LIBRARIAN_STAR_MAX}.png`,
)
const ariaLabel = computed(() =>
  isRarity.value
    ? `稀有度：${rarityKey.value}`
    : value.value
      ? `星级：${value.value} 星`
      : '星级：未评级',
)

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
    <span v-if="isRarity" class="librarian-rarity" :style="{ '--rarity-backdrop': backdrop }">
      <img class="librarian-rarity__image" :src="source" alt="" draggable="false" />
    </span>
    <template v-else>
      <img class="librarian-stars__image" :src="source" alt="" draggable="false" />
      <span v-if="!value" class="librarian-stars__label">未评级</span>
    </template>
  </div>
</template>

<style scoped>
.librarian-stars {
  --librarian-stars-height: .8125rem;
  display: flex;
  align-items: center;
  gap: .5rem;
  height: var(--librarian-stars-height);
  min-width: 0;
  margin-top: .25rem;
}
.librarian-stars--preview {
  --librarian-stars-height: 1.375rem;
  gap: .625rem;
  margin-top: .5625rem;
}
.librarian-stars__image {
  display: block;
  width: auto;
  height: 100%;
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
