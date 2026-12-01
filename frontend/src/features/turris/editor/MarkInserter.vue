<script setup lang="ts">
import { ref } from 'vue'
import { FLAVOR_BLOCK_MARK, FLAVOR_MARK, FLAVOR_PRESET_COLORS, ZONE_REF_MARKS, type ZoneRefKind } from '@rtl/shared'
import { useFloatingPanel } from './useFloatingPanel'

/**
 * 引注插入器：把三重记号成对插入到当前聚焦的输入框。
 * - 有选区：包裹选中文字（多行选区整体包裹，风味文本因此可以直接框住一整段诗行）
 * - 无选区：插入空对，光标落在中间
 * - 没有聚焦输入框：退化为 emit('insert', 空对)，由父级追加
 *
 * 只插入字形，不解析、不查命名库。字形全部来自 `@rtl/shared` 的 marks.ts，
 * 与渲染器（terms/tokens.ts）同源——**禁止**在这里写字面量。
 *
 * 面板行为统一交给 `useFloatingPanel`（2026-11 修）：
 * - 不再用 `mouseleave` 收面板——那会让鼠标滑出边界就立刻消失；
 * - Teleport 到 body + fixed 定位，不再被表单容器的 overflow 裁掉、也不会顶出视窗。
 */
const emit = defineEmits<{ (e: 'insert', text: string): void }>()

const { open, root, pop, style, toggle, closePanel } = useFloatingPanel({ gap: 4 })

const REF_META: Record<ZoneRefKind, { label: string; icon: string }> = {
  card: { label: '卡牌', icon: '🎴' },
  unit: { label: '单位', icon: '🚩' },
  passive: { label: '被动', icon: '🏷️' },
  faction: { label: '阵营', icon: '🏰' },
}

const KINDS = [
  ...ZONE_REF_MARKS.map((m) => ({
    id: m.kind as string,
    label: REF_META[m.kind].label,
    icon: REF_META[m.kind].icon,
    before: m.open,
    after: m.close,
    colorable: false,
  })),
  // 风味文本有两套语法，插入器里分开给：
  // - 短：`'''…'''`，一行一句，必须本行闭合；
  // - 长：`/* … */`，可跨多行（旧的单层 ‘…’ 语法已退役）。
  // colorable=true 的项点开色板：默认 = 无参数；选色 = 插入 `{#hex}` 参数段。
  { id: 'flavor', label: '风味（短）', icon: '🗨️', before: FLAVOR_MARK.open, after: FLAVOR_MARK.close, colorable: true },
  {
    id: 'flavorBlock',
    label: '风味块（长）',
    icon: '📄',
    before: `${FLAVOR_BLOCK_MARK.open} `,
    after: ` ${FLAVOR_BLOCK_MARK.close}`,
    colorable: true,
  },
] as const

/** 正在展开色板的风味项 id（短/长），null = 未在选色 */
const colorPick = ref<string | null>(null)

/** 参数段：开记号后紧跟 `{#hex}`（长风味保留原有的尾空格分隔）。 */
function paramBefore(kind: { before: string }, hex: string | null): string {
  if (!hex) return kind.before
  const param = `{${hex}}`
  // 长风味 before 是 "/* "（自带尾空格）：参数插在 /* 与空格之间，观感为 "/*{#hex} "
  if (kind.before === `${FLAVOR_BLOCK_MARK.open} `) return `${FLAVOR_BLOCK_MARK.open}${param} `
  return kind.before + param
}

function insert(kind: (typeof KINDS)[number], hex: string | null = null): void {
  closePanel()
  colorPick.value = null
  const before = paramBefore(kind, hex)
  const el = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null
  const isField = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && typeof el.selectionStart === 'number'
  if (!isField) {
    emit('insert', before + kind.after)
    return
  }
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  const selected = el.value.slice(start, end)
  el.value = el.value.slice(0, start) + before + selected + kind.after + el.value.slice(end)
  const caret = start + before.length + selected.length
  el.setSelectionRange(caret, caret)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
}

function toggleColor(kind: (typeof KINDS)[number]): void {
  if (!kind.colorable) {
    insert(kind)
    return
  }
  colorPick.value = colorPick.value === kind.id ? null : kind.id
}
</script>

<template>
  <div ref="root" class="mark-inserter">
    <button type="button" class="mi-btn" title="插入引注记号" @mousedown.prevent="toggle">
      🔖 引注
    </button>
  </div>

  <Teleport to="body">
    <div v-if="open" ref="pop" class="mi-menu" :style="style" role="menu" aria-label="插入引注记号">
      <template v-for="k in KINDS" :key="k.id">
        <button
          type="button"
          class="mi-item"
          :title="k.before + '…' + k.after"
          @mousedown.prevent
          @click="toggleColor(k)"
        >
          <span class="mi-icon">{{ k.icon }}</span>{{ k.label }}
          <span v-if="k.colorable" class="mi-arrow">{{ colorPick === k.id ? '▴' : '▾' }}</span>
        </button>
        <!-- 风味色板：6 色预设 + 默认色；选色即插入带参数的记号对 -->
        <div v-if="k.colorable && colorPick === k.id" class="mi-colors">
          <button
            type="button"
            class="mi-color mi-color--default"
            title="默认引注色"
            @mousedown.prevent
            @click="insert(k, null)"
          >默认</button>
          <button
            v-for="c in FLAVOR_PRESET_COLORS"
            :key="c.hex"
            type="button"
            class="mi-color"
            :title="`${c.name} ${c.hex}`"
            @mousedown.prevent
            @click="insert(k, c.hex)"
          >
            <i class="mi-swatch" :style="{ background: c.hex }" />{{ c.name }}
          </button>
        </div>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.mark-inserter {
  position: relative;
  display: inline-flex;
  flex: none;
}
.mi-btn {
  font-size: 11.5px;
  line-height: 1.4;
  padding: 3px 8px;
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, rgba(128, 128, 128, 0.35));
  border-radius: 6px;
  background: transparent;
  color: var(--color-ink-dim, #999);
  cursor: pointer;
  white-space: nowrap;
}
.mi-btn:hover {
  color: var(--color-gold, #c9a53c);
}
/* 已 Teleport 到 body，fixed 定位由 useFloatingPanel 计算，不再受父容器裁剪 */
.mi-menu {
  position: fixed;
  z-index: 9999;
  display: grid;
  gap: 2px;
  padding: 6px;
  min-width: 136px;
  border: 1px solid rgba(201, 165, 60, 0.28);
  border-radius: 8px;
  background: var(--color-surface, #12161d);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
}
.mi-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--color-ink, #e9e3d6);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.mi-item:hover {
  background: rgba(201, 165, 60, 0.12);
}
.mi-icon {
  width: 1.2em;
  text-align: center;
}
.mi-arrow {
  margin-left: auto;
  font-size: 9px;
  opacity: 0.55;
}
.mi-colors {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 4px 8px 6px 26px;
}
.mi-color {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 999px;
  background: transparent;
  color: var(--color-ink-dim, #999);
  font-size: 11px;
  cursor: pointer;
}
.mi-color:hover {
  border-color: var(--color-gold, #c9a53c);
  color: var(--color-ink, #e9e3d6);
}
.mi-swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(128, 128, 128, 0.4);
  display: inline-block;
}
</style>
