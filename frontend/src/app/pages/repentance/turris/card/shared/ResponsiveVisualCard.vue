<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { BattleCard, CardFinishId } from '@rtl/shared'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { cardComponent } from '@/app/theme/resolve'

const props = defineProps<{ card: BattleCard; privateTerms?: PrivateTerm[]; finish?: CardFinishId }>()
const VisualCard = computed(() => cardComponent(props.finish ?? props.card.finish))
const host = ref<HTMLElement | null>(null)
const width = ref(300)
let observer: ResizeObserver | null = null

onMounted(() => {
  if (!host.value) return
  observer = new ResizeObserver(([entry]) => {
    const next = Math.round(entry?.contentRect.width ?? 300)
    if (next > 0) width.value = next
  })
  observer.observe(host.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="host" class="responsive-visual-card">
    <component
      :is="VisualCard"
      :card="card"
      :width="width"
      :min-height="Math.round(width * 1.7)"
      cost-label="光芒"
      :private-terms="privateTerms"
      render-terms
    />
  </div>
</template>

<style scoped>
.responsive-visual-card { width: 100%; min-width: 0; }
.responsive-visual-card:has(.expressionist-card) { margin-right: 24px; }
</style>
