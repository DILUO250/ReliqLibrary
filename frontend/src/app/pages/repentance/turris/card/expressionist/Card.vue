<script setup lang="ts">
import type { BattleCard } from '@rtl/shared'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import HardcoverCard from '../realistic/Card.vue'

const props = defineProps<{
  card: BattleCard
  costLabel?: string
  width?: number
  minHeight?: number
  renderTerms?: boolean
  privateTerms?: PrivateTerm[]
}>()
</script>

<template>
  <HardcoverCard v-bind="{ ...$attrs, ...props }" variant="expressionist" />
</template>
