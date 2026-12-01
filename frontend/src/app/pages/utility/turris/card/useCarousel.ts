import { computed, ref, watch } from 'vue'

/**
 * 卡牌轮播状态机（主题无关，纯逻辑）。
 *
 * 只负责「第几张」与「能不能切」；渲染由 CardCarousel.vue 做（整条轨道 translateX）。
 * 循环切换：末尾再按「下一张」回到第 1 张。
 */
export function useCarousel(count: () => number) {
  const index = ref(0)
  const direction = ref<1 | -1>(1)

  const canNav = computed(() => count() > 1)

  function clampIndex(): void {
    const n = count()
    if (n <= 0) {
      index.value = 0
      return
    }
    if (index.value > n - 1) index.value = n - 1
    if (index.value < 0) index.value = 0
  }

  function go(delta: 1 | -1): void {
    const n = count()
    if (n <= 1) return
    direction.value = delta
    index.value = (index.value + delta + n) % n
  }

  function reset(): void {
    index.value = 0
    direction.value = 1
  }

  // 数据变短（删卡 / 换实体）时把索引收回界内，避免停在空白页。
  watch(count, clampIndex)

  return {
    index,
    direction,
    canNav,
    next: () => go(1),
    prev: () => go(-1),
    reset,
  }
}
