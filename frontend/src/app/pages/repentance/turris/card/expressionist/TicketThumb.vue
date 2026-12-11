<script setup lang="ts">
import { computed } from 'vue'
import type { BattleCard } from '@rtl/shared'
import { formatToCss } from '@/features/turris/terms/core/format'
import '@/app/pages/repentance/turris/card/expressionist/expressionist.css'

const props = defineProps<{ card: BattleCard; source?: string; width?: number }>()
const nameStyle = computed(() => formatToCss(props.card.nameFormat, true))
const source = computed(() => props.source ?? 'undefined')
const rootStyle = computed(() => props.width
  ? { width: `${props.width}px`, fontSize: `${(props.width / 180) * 11}px` }
  : { width: '100%', fontSize: '11px' })
</script>

<template>
  <div class="ticket-thumb expressionist-anomaly-ticket anomaly-ticket" :style="rootStyle">
    <span class="ticket-thumb__copy">
      <b :style="nameStyle">{{ card.name || '未命名' }}</b>
      <small>{{ card.type || '未分类' }} · {{ source }}</small>
    </span>
    <i>{{ card.cost }}</i>
  </div>
</template>

<style scoped>
.ticket-thumb {
  position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 2em; align-items: stretch;
  min-width: 0; color: #343b35; background: #eee6d2; border: 0; border-radius: .15em; overflow: hidden;
  box-shadow: 0 .14em .3em rgba(0,0,0,.18), inset 0 0 0 1px rgba(64,52,36,.18);
  font-family: var(--font-sans); text-align: left;
}
.ticket-thumb__copy { display: grid; gap: .18em; min-width: 0; padding: .55em .5em; }
.ticket-thumb__copy b { font: 600 .88em/1.3 var(--font-serif); overflow-wrap: anywhere; }
.ticket-thumb__copy small { color: #756c5b; font-size: .55em; line-height: 1.35; overflow-wrap: anywhere; }
.ticket-thumb > i { display: grid; place-items: center; color: #f0e5cf; background: var(--entity-color, #56675a); border-left: 1px dashed rgba(255,255,255,.4); font: 600 1em Georgia, serif; }
</style>
