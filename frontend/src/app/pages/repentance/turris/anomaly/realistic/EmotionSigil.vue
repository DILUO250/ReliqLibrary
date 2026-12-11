<script setup lang="ts">
import { computed } from 'vue'
import { parseEmotionCost } from './emotion'

const props = defineProps<{ cost: string }>()
const emotion = computed(() => parseEmotionCost(props.cost))
const paths = {
  positive: '<circle cx="60" cy="60" r="45"/><path d="M60 22v18M60 80v18M22 60h18M80 60h18M33 33l12 12M75 75l12 12M87 33L75 45M45 75L33 87"/><path class="emotion-core" d="M60 43v34M43 60h34"/>',
  negative: '<circle cx="60" cy="60" r="45"/><path d="M60 82v18M22 60h18M80 60h18M33 87l12-12M75 45l12-12M33 33l12 12M75 75l12 12"/><path class="emotion-core" d="M43 60h34M60 42v10"/>',
  neutral: '<circle cx="60" cy="60" r="45"/><path d="M60 15v90M31 43l-12 17 12 17M89 43l12-12 12 17-12 17"/><path class="emotion-core" d="M60 39l21 21-21 21-21-21z"/><path d="M44 60h32"/>',
  dual: '<rect x="20" y="24" width="48" height="66" rx="3"/><rect x="52" y="30" width="48" height="66" rx="3"/><path class="emotion-core" d="M44 43v24M32 55h24M64 69h24"/><path d="M25 94h28M55 100h40"/>',
}
</script>

<template>
  <div class="emotion-sigil" :class="`emotion-sigil--${emotion.kind}`" :aria-label="`${emotion.caption} ${emotion.level}`">
    <svg viewBox="0 0 120 120" aria-hidden="true" v-html="paths[emotion.kind]" />
    <b>{{ emotion.level }}</b>
    <small>{{ emotion.caption }}</small>
  </div>
</template>

<style scoped>
.emotion-sigil { display:grid; justify-items:center; color:#75672f; }
.emotion-sigil svg { display:block; width:7.4em; height:7.4em; fill:none; stroke:currentColor; stroke-width:2; }
.emotion-sigil :deep(.emotion-core) { stroke-width:3; }
.emotion-sigil > b { margin-top:-1.5em; padding:.05em .35em; color:currentColor; background:#e6e4da; font:700 1.35em Georgia,serif; letter-spacing:.05em; }
.emotion-sigil > small { margin-top:.25em; font-size:.55em; letter-spacing:.16em; }
.emotion-sigil--positive { color:#9a7628; }
.emotion-sigil--negative { color:#805166; }
.emotion-sigil--neutral { color:#577068; }
.emotion-sigil--dual { color:#735f76; }
.emotion-sigil--dual svg { width:7.8em; height:7.8em; }
.emotion-sigil--dual > b { margin-top:-1.1em; }
</style>
