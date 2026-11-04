<script setup lang="ts">
import { computed } from 'vue'
import { LIBRARIAN_STAR_MAX } from '@rtl/shared'

const props = withDefaults(defineProps<{
  stars?: number | null
  size?: 'card' | 'preview'
}>(), { stars: 0, size: 'card' })

const value = computed(() => {
  const raw = props.stars ?? 0
  if (!Number.isFinite(raw)) return 0
  return Math.min(LIBRARIAN_STAR_MAX, Math.max(0, Math.trunc(raw)))
})
const source = computed(() => `/art/turris/stars/trim/star${value.value || LIBRARIAN_STAR_MAX}.png`)
const label = computed(() => (value.value ? `${value.value} 星` : '未评级'))
</script>

<template>
  <div
    class="librarian-stars"
    :class="[`librarian-stars--${size}`, { 'is-unrated': !value }]"
    :data-stars="value"
    role="img"
    :aria-label="`星级：${label}`"
    :title="`星级：${label}`"
  >
    <img class="librarian-stars__image" :src="source" alt="" draggable="false" />
    <span v-if="!value" class="librarian-stars__label">未评级</span>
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
