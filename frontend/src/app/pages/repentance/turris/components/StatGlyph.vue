<script setup lang="ts">
/**
 * 司书基础数值面板图标（12.1 · 方案 F）。
 *
 * 纯展示层 glyph，内联 SVG，不落 art/ 素材目录（无 DB 图片列、不走 IMAGE_COLUMNS/trashArt）。
 * name：hp | weight | stagger | speed | ward（法术抗性，RHD 专属）。
 * 颜色一律 currentColor，由使用处的 CSS 决定（体力金 / 其余暗色）。
 */
defineProps<{ name: string }>()
</script>

<template>
  <svg class="stat-glyph" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <!-- 体力：心形 -->
    <path
      v-if="name === 'hp'"
      d="M8 14S2 9.8 2 5.6C2 3.4 3.7 2 5.5 2 6.7 2 7.6 2.6 8 3.4 8.4 2.6 9.3 2 10.5 2 12.3 2 14 3.4 14 5.6 14 9.8 8 14 8 14Z"
    />
    <!-- 重量：砝码（梯形 + 提钮；四枚 glyph 视觉重量一致，不做扁长形） -->
    <path
      v-else-if="name === 'weight'"
      d="M8 1.2a1.6 1.6 0 0 0-1.6 1.6c0 .5.2.9.5 1.2L5.4 6H3.6L2 14h12L12.4 6h-1.8l-1.5-2c.3-.3.5-.7.5-1.2A1.6 1.6 0 0 0 8 1.2Z"
    />
    <!-- 失衡抗性：盾 -->
    <path v-else-if="name === 'stagger'" d="M8 1 14 4v4c0 3.6-2.6 6.2-6 7-3.4-.8-6-3.4-6-7V4l6-3Z" />
    <!-- 速度区间：双向箭头 -->
    <path v-else-if="name === 'speed'" d="M1 11h9V7l5 3.5L10 14v-1H1v-2Zm4-6H1V3h4V1l5 3.5L5 8V5Z" />
    <!-- 法术抗性：焰 -->
    <path
      v-else-if="name === 'ward'"
      d="M8 1c2 2.5 3 4.6 3 6.5A3 3 0 0 1 9 10.7c.6-1.7.3-3.4-.6-5.2C7.5 7.3 6.4 8.8 5.3 9.9A4.8 4.8 0 0 1 5 8c0-2 1-4.4 3-7Zm0 14a4 4 0 0 1-4-4c0-.6.1-1.2.3-1.8C5.3 10.7 6.6 11 8 11s2.7-.3 3.7-.8c.2.6.3 1.2.3 1.8a4 4 0 0 1-4 4Z"
    />
  </svg>
</template>

<style scoped>
/* 颜色走 currentColor 继承（父级设 .stat-hero-head / .stat-chip-label 的 color），
   尺寸在此固定：五枚 glyph 只在 14px 一档使用。 */
.stat-glyph {
  display: block;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
</style>
