/**
 * 「特殊骰子」词典查表的响应式封装（2026-12 QOL #17）。
 *
 * 卡面零件 `DiceSpecialTag` 与编辑器都需要同一份「名字 → 词条格式」查表，
 * 这里从 Pinia store 建一次并缓存；索引未就绪时返回空表（零件自动降级为主题色）。
 */
import { computed, ref, watch } from 'vue'
import { useTermsStore } from '@/features/turris/store/terms'
import { buildSpecialDiceMap, SPECIAL_DICE_SECTION, type SpecialDiceEntry } from './diceSpecials'

/** 全局单例查表：同一份词条数据只建一次。 */
const MAP = ref<Map<string, SpecialDiceEntry>>(new Map())

/** 建/重建查表（store 首次加载完、或词典编辑后调用）。 */
export function rebuildSpecialDiceMap(): void {
  const store = useTermsStore()
  const sec = store.sections.find((s) => s.id === SPECIAL_DICE_SECTION)
  const entries = sec?.groups.flatMap((g) => g.entries) ?? []
  MAP.value = buildSpecialDiceMap(entries)
}

/** 响应式查表；返回空 Map 表示未就绪（调用方按「未收录」降级，不抛错）。 */
export function useSpecialDiceMap() {
  const store = useTermsStore()
  // store 加载完成 / 词条集合变化时重建（词典页改完颜色回到卡面即可生效）
  watch(
    () => [store.loaded, store.sections.length] as const,
    ([loaded]) => {
      if (loaded) rebuildSpecialDiceMap()
    },
    { immediate: true },
  )
  return computed(() => MAP.value)
}
