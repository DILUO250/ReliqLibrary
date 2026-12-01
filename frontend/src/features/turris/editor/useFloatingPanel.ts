import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 编辑器里「点一下弹出小面板」的统一行为层（引注插入器 / emoji 选择器共用）。
 *
 * 解决四类老问题：
 * 1. **误收起**：旧实现用 `mouseleave` 收面板，鼠标一滑出边界就没了。这里只在
 *    「mousedown 落在面板与触发器之外」「Esc」「外层滚动导致锚点失效」时才关。
 * 2. **按父元素定位**：面板一律 `<Teleport to="body">` + `position: fixed`，
 *    坐标取自触发器的 `getBoundingClientRect()`（视口坐标），不受父容器 overflow / transform 影响。
 * 3. **超出视窗**：下方放不下→翻到上方；左右越界→向内收边；高度不够→压 `max-height`
 *    并在面板内部滚动，永远不会顶出屏幕。
 * 4. **滚动后错位**：面板外的任何滚动都会让锚点失效，直接收起（面板内部的滚动不受影响）。
 *
 * 用法：`<div ref="root">…trigger…</div>` + `<Teleport><div ref="pop" :style="style">…</div></Teleport>`
 */
export interface FloatingPanelOptions {
  /** 面板与触发器的间距（px） */
  gap?: number
  /** 面板距视口边缘的最小留白（px） */
  margin?: number
}

export function useFloatingPanel(opts: FloatingPanelOptions = {}) {
  const gap = opts.gap ?? 6
  const margin = opts.margin ?? 8

  const open = ref(false)
  const root = ref<HTMLElement | null>(null)
  const pop = ref<HTMLElement | null>(null)
  const pos = ref<{ top: number; left: number; maxHeight: number }>({ top: 0, left: 0, maxHeight: 0 })

  /** 面板的内联定位样式（top/left 用视口坐标；maxHeight 为 0 时交给 CSS） */
  const style = computed(() => ({
    top: `${pos.value.top}px`,
    left: `${pos.value.left}px`,
    ...(pos.value.maxHeight > 0 ? { maxHeight: `${pos.value.maxHeight}px` } : {}),
  }))

  async function place(): Promise<void> {
    const rect = root.value?.getBoundingClientRect()
    if (!rect) return
    // 先给一个「贴下方、左对齐」的初值，量到真实尺寸后再纠偏
    pos.value = { top: rect.bottom + gap, left: rect.left, maxHeight: 0 }
    await nextTick()
    const el = pop.value
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight

    const below = vh - margin - (rect.bottom + gap)
    const above = rect.top - gap - margin
    let top = rect.bottom + gap
    let maxHeight = 0

    if (h > below) {
      // 下方塞不下：优先翻到上方（上方更空的话），否则留在下方靠内部滚动
      if (above > below) {
        maxHeight = above
        top = rect.top - gap - Math.min(h, above)
      } else {
        maxHeight = Math.max(120, below)
      }
    }
    if (top < margin) top = margin

    let left = rect.left
    if (left + w > vw - margin) left = Math.max(margin, vw - margin - w)
    if (left < margin) left = margin

    pos.value = { top, left, maxHeight }
  }

  async function openPanel(): Promise<void> {
    open.value = true
    await place()
  }

  function closePanel(): void {
    open.value = false
  }

  async function toggle(): Promise<void> {
    if (open.value) closePanel()
    else await openPanel()
  }

  function onDocMouseDown(e: MouseEvent): void {
    if (!open.value) return
    const t = e.target as Node | null
    if (!t) return
    if (root.value?.contains(t) || pop.value?.contains(t)) return
    closePanel()
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && open.value) closePanel()
  }

  function onScroll(e: Event): void {
    if (!open.value) return
    const t = e.target as Node | null
    // 面板自己滚动不影响锚点
    if (t && pop.value?.contains(t)) return
    closePanel()
  }

  function onResize(): void {
    if (open.value) void place()
  }

  onMounted(() => {
    // capture 阶段监听：触发器自身的 mousedown 会先于它触发，不会「开了立刻关」
    document.addEventListener('mousedown', onDocMouseDown, true)
    document.addEventListener('keydown', onKey)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDocMouseDown, true)
    document.removeEventListener('keydown', onKey)
    document.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', onResize)
  })

  return { open, root, pop, style, place, openPanel, closePanel, toggle }
}
