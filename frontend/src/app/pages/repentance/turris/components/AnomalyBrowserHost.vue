<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AnomalyEntity } from '@rtl/shared'
import { normalizeCardFinish } from '@rtl/shared'
import { anomaliesComponent } from '@/app/theme/resolve'

const props = defineProps<{ entities: AnomalyEntity[]; floorLabel: string }>()
const emit = defineEmits<{ create: []; edit: [entity: AnomalyEntity] }>()
const selectedId = ref<number | null>(null)
const current = computed(() => props.entities.find((entity) => entity.id === selectedId.value) ?? props.entities[0] ?? null)
const component = computed(() => anomaliesComponent(normalizeCardFinish(current.value?.finish)))

watch(() => props.entities, (entities) => {
  if (!entities.some((entity) => entity.id === selectedId.value)) selectedId.value = entities[0]?.id ?? null
}, { immediate: true })
</script>

<template>
  <component
    :is="component"
    :entities="entities"
    :floor-label="floorLabel"
    v-model:selected-id="selectedId"
    @create="emit('create')"
    @edit="emit('edit', $event)"
  />
</template>
