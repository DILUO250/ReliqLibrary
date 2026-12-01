import { onBeforeUnmount, ref } from 'vue'
import type { TermTip } from './termTip'

/** 悬浮面板锚点（视口坐标；用 DOMRect 的四个边，避免依赖 DOMRect 实例）。 */
export interface TipAnchor {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * 词条悬浮面板的交互状态机（纯逻辑，三个主题的 RenderedText 共用）。
 *
 * - 悬停 90ms 后才出现：扫读时快速划过不会闪；
 * - 离开立即消失；页面滚动/窗口缩放也立刻消失（面板是 fixed 定位，不跟随内容漂移）；
 * - 滚动/缩放监听只在面板显示期间挂载，平时零开销（页面上 RenderedText 实例很多）。
 */
export function useTermTip(delay = 90) {
  const tip = ref<TermTip | null>(null)
  const anchor = ref<TipAnchor | null>(null)
  let timer = 0

  function detach(): void {
    window.removeEventListener('scroll', hide, true)
    window.removeEventListener('resize', hide)
  }
  function clearTimer(): void {
    if (timer) window.clearTimeout(timer)
    timer = 0
  }
  function hide(): void {
    clearTimer()
    if (tip.value) {
      tip.value = null
      anchor.value = null
      detach()
    }
  }
  function show(next: TermTip, el: HTMLElement): void {
    clearTimer()
    const rect = el.getBoundingClientRect()
    timer = window.setTimeout(() => {
      timer = 0
      tip.value = next
      anchor.value = { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
      window.addEventListener('scroll', hide, true)
      window.addEventListener('resize', hide)
    }, delay)
  }
  /** 事件入口：鼠标进入某个已命中的词条 span。 */
  function onEnter(next: TermTip | undefined, e: Event): void {
    if (!next) return
    const el = e.currentTarget as HTMLElement | null
    if (!el) return
    show(next, el)
  }

  onBeforeUnmount(() => {
    clearTimer()
    detach()
  })

  return { tip, anchor, onEnter, onLeave: hide }
}
