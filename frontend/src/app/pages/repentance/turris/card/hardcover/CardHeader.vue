<script setup lang="ts">
import FieldStamp from '@/features/turris/fields/FieldStamp.vue'

defineProps<{
  cost: number
  costLabel: string
  prefix?: string
  fields: Array<{ text: string; key: string | null }>
  displayName: string
  nameStyle: Record<string, string>
}>()
</script>

<template>
  <header class="vc-top">
    <div class="vc-cost"><b>{{ cost }}</b><small>{{ costLabel }}</small></div>
    <div class="vc-title">
      <div class="vc-head-row">
        <span v-if="prefix" class="vc-prefix">{{ prefix }}</span>
        <span v-else-if="!fields.length" class="vc-kicker">常规类型 / 无前缀</span>
        <FieldStamp
          v-for="(field, index) in fields"
          :key="index"
          class="vc-field"
          :text="field.text"
          :matched="field.key"
          size="sm"
          no-tip
        />
      </div>
      <div class="vc-name" :style="nameStyle">{{ displayName }}</div>
    </div>
  </header>
</template>
