<script setup lang="ts">
/**
 * 字段图标：15 枚手绘线性图标（24×24，stroke 继承 currentColor），路径来自字段规范化草稿。
 * 未知 icon 代号用通用菱形兜底（私人字段）。
 */
const PATHS: Record<string, string> = {
  // 高级定制 · 四角星
  star4: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7Z"/>',
  // 外置客体 · 蜂巢（2-3-2）
  honeycomb:
    '<path d="M9.05 2.7l2.94 1.7v3.4l-2.94 1.7-2.94-1.7V4.4Z"/><path d="M14.95 2.7l2.94 1.7v3.4l-2.94 1.7-2.94-1.7V4.4Z"/><path d="M6.1 7.8l2.94 1.7v3.4L6.1 14.6l-2.94-1.7V9.5Z"/><path d="M12 7.8l2.94 1.7v3.4L12 14.6l-2.94-1.7V9.5Z"/><path d="M17.9 7.8l2.94 1.7v3.4l-2.94 1.7-2.94-1.7V9.5Z"/><path d="M9.05 12.9l2.94 1.7V18l-2.94 1.7-2.94-1.7v-3.4Z"/><path d="M14.95 12.9l2.94 1.7V18l-2.94 1.7-2.94-1.7v-3.4Z"/>',
  // 追忆 · 放映机
  projector:
    '<circle cx="8" cy="6.5" r="2.6"/><circle cx="15.6" cy="6.5" r="2.6"/><rect x="4" y="10.4" width="13.6" height="6.8"/><path d="M17.6 12.4l3.4-1.7v6.2l-3.4-1.7"/><path d="M7.5 17.2 6 20.5"/><path d="M16 17.2l1.5 3.3"/>',
  // 十宗罪 · 十字
  cross: '<path d="M12 4v16M7.5 9h9"/>',
  // 错误技 · 乱芒
  chaos:
    '<path d="M9.5 4.5v11M4.7 7.2l9.6 5.6M14.3 7.2l-9.6 5.6"/><path d="M17.5 3.5v5M15.3 4.8l4.4 2.4M19.7 4.8l-4.4 2.4"/><path d="M16.5 14v6M13.9 15.5l5.2 3M19.1 15.5l-5.2 3"/><circle cx="5" cy="18.5" r="1" fill="currentColor" stroke="none"/><circle cx="19.5" cy="11.5" r=".9" fill="currentColor" stroke="none"/>',
  // 愚人节玩笑 · 滑稽面具
  mask:
    '<path d="M6 4h12v7c0 5-2.7 8-6 9-3.3-1-6-4-6-9V4Z"/><circle cx="9.5" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M9 13.6c1 1.5 5 1.5 6 0"/>',
  // 异格 · 战车（国际象棋）
  rook: '<path d="M6.5 21h11v-3h-11Z"/><path d="M8.2 18v-7.5h7.6V18"/><path d="M7.2 10.5V6h2.4v1.6h2V6h1.8v1.6h2V6h1.4v4.5"/>',
  // 歧变 · 士兵（国际象棋）
  pawn:
    '<circle cx="12" cy="6.2" r="2.8"/><path d="M8.8 11h6.4M10.2 11 8.6 16.8h6.8L13.8 11"/><path d="M7.4 18.8h9.2M6.2 21h11.6"/>',
  // 升变 · 皇后（国际象棋）
  queen:
    '<circle cx="12" cy="3.3" r="1.15"/><circle cx="9" cy="4.7" r=".85"/><circle cx="15" cy="4.7" r=".85"/><circle cx="6.3" cy="6.7" r=".95"/><circle cx="17.7" cy="6.7" r=".95"/><path d="M8 7.8 6.5 11.4c1.7 1 3.5 1.5 5.5 1.5s3.8-.5 5.5-1.5L16 7.8"/><path d="M10 14.6c.6.2 1.3.3 2 .3s1.4-.1 2-.3"/><path d="M8.2 16.6h7.6M7 19h10M6.2 21h11.6"/>',
  // 绽放EGO · 钥匙
  key: '<circle cx="7.5" cy="7.5" r="3.8"/><path d="M10.5 10.5 20 20"/><path d="M16.8 16.8l2.6-2.6"/><path d="M19.3 19.3l1.7-1.7"/>',
  // 扭曲的自我 · 锁
  lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/><circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none"/><path d="M12 16.2v1.8"/>',
  // 制式EGO · 制式章（方中方）
  seal: '<rect x="4.5" y="4.5" width="15" height="15"/><rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none" fill-opacity=".85"/>',
  // 心 · 锁链
  chain: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  // 崇高 · 日轮
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>',
  // 恐怖 · 残月
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="currentColor" fill-opacity=".9" stroke="none"/>',
  // 私人字段兜底 · 菱形
  generic: '<path d="M12 3l9 9-9 9-9-9Z"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
}

const props = withDefaults(defineProps<{ icon?: string }>(), { icon: 'generic' })
</script>

<template>
  <svg class="fi" viewBox="0 0 24 24" aria-hidden="true" v-html="PATHS[props.icon] ?? PATHS.generic!" />
</template>

<style scoped>
.fi {
  width: 1em;
  height: 1em;
  display: inline-block;
  vertical-align: -0.12em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: none;
}
</style>
