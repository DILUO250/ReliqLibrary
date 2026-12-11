<script setup lang="ts">
import type { AnomalyEntity } from '@rtl/shared'
import HardcoverAnomalies from '../realistic/Anomalies.vue'

const props = defineProps<{ entities: AnomalyEntity[]; floorLabel: string; selectedId?: number | null }>()
</script>

<template>
  <HardcoverAnomalies v-bind="{ ...$attrs, ...props }" variant="expressionist" />
</template>
