<script setup lang="ts">
/** 轮播控件：‹ 2 / 5 ›（只有 1 张时整组不渲染）。主题无关，配色吃 CSS 变量。 */
defineProps<{ index: number; count: number }>()
const emit = defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>()
</script>

<template>
  <div v-if="count > 1" class="carousel-nav">
    <button type="button" aria-label="上一张卡牌" @click="emit('prev')">‹</button>
    <span class="carousel-nav__count">{{ index + 1 }} / {{ count }}</span>
    <button type="button" aria-label="下一张卡牌" @click="emit('next')">›</button>
  </div>
</template>

<style scoped>
.carousel-nav {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.3rem;
}
.carousel-nav button {
  width: 1.5rem;
  height: 1.5rem;
  display: grid;
  place-items: center;
  border: 1px solid var(--molten-line, rgba(255, 255, 255, 0.2));
  background: transparent;
  color: var(--molten-red-bright, currentColor);
  font-size: 0.8rem;
  line-height: 1;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}
.carousel-nav button:hover,
.carousel-nav button:focus-visible {
  background: var(--molten-red, rgba(255, 255, 255, 0.12));
  color: var(--on-accent, #fff);
  outline: none;
}
.carousel-nav__count {
  min-width: 2.6rem;
  text-align: center;
  color: var(--color-ink-faint, currentColor);
  font: 0.55rem var(--font-display, monospace);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
</style>
