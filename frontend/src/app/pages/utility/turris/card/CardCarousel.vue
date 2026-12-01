<script setup lang="ts">
/**
 * 卡牌滑轨（主题无关）。
 *
 * 关键取舍：**所有卡一直在 DOM 里**，靠整条轨道 translateX 移动，
 * 而不是只渲染当前一张 —— 因为打印只能靠 CSS 展开（见文末 @media print），
 * 只渲染一张的话 Ctrl+P 会缺卡。
 *
 * 轨道高度 = 最高那张卡的高度（flex 行高取 max）→ 切换时高度不跳。
 */
defineProps<{
  /** 当前下标（0-based）。 */
  index: number
  /** 总张数。 */
  count: number
}>()
</script>

<template>
  <div class="card-carousel">
    <div class="card-carousel__track" :style="{ transform: `translateX(-${index * 100}%)` }">
      <div
        v-for="i in count"
        :key="i"
        class="card-carousel__item"
        :aria-hidden="i - 1 !== index"
      >
        <slot :index="i - 1" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.card-carousel {
  overflow: hidden;
}
.card-carousel__track {
  display: flex;
  align-items: flex-start;
  transition: transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1);
  will-change: transform;
}
.card-carousel__item {
  flex: 0 0 100%;
  min-width: 0;
  transition: opacity 200ms ease;
}
.card-carousel__item[aria-hidden='true'] {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .card-carousel__track,
  .card-carousel__item {
    transition: none;
  }
}

/* 打印：轨道展开成竖向全列表，隐藏的卡也显示出来（否则纸上只有一张）。 */
@media print {
  .card-carousel {
    overflow: visible;
  }
  .card-carousel__track {
    display: block;
    transform: none !important;
  }
  .card-carousel__item {
    display: block;
    width: 100%;
  }
  .card-carousel__item[aria-hidden='true'] {
    opacity: 1;
  }
}
</style>
