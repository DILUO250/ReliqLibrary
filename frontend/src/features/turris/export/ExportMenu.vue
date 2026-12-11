<script setup lang="ts">
/**
 * 导出格式二级菜单（2026-12）：点「导出」先问要哪种格式。
 *
 * **组件根元素就是触发按钮**——父级写的 `class="..."` 会自动合并到根上并带上父组件的
 * scoped 作用域，所以各页面原有的按钮样式（`.portrait-export` / `.molten-button` /
 * `.section-export`）能直接生效。（早期版本把 class 当 prop 传进内部按钮，
 * 父级 scoped 选择器匹配不到子组件内部元素，按钮就「没样式」了。）
 *
 * 浮层行为复用 `editor/useFloatingPanel.ts`（Teleport + fixed + 越界翻转 + 点外/Esc 收起），
 * 与编辑器里的引注插入器、emoji 选择器同一套交互。
 */
import { computed } from 'vue'
import { useFloatingPanel } from '@/features/turris/editor/controls/useFloatingPanel'
import type { ExportFormat } from './index'

const props = defineProps<{
  label?: string
  disabled?: boolean
  /** 限定可选格式；省略 = 三种全给。 */
  formats?: ExportFormat[]
}>()

const emit = defineEmits<{ (e: 'pick', format: ExportFormat): void }>()

const { open, root, pop, style, toggle, closePanel } = useFloatingPanel({ gap: 4 })

const ALL = [
  { key: 'html' as const, label: 'HTML', hint: '带排版与配色 · 双击用浏览器看 / 可打印' },
  { key: 'md' as const, label: 'Markdown', hint: '纯文本 · 记事本直接读、可进版本库' },
  { key: 'both' as const, label: '两份都要', hint: '同时下载 .html 与 .md' },
]

const items = computed(() => (props.formats ? ALL.filter((i) => props.formats!.includes(i.key)) : ALL))

function pick(format: ExportFormat): void {
  closePanel()
  emit('pick', format)
}
</script>

<template>
  <button
    ref="root"
    type="button"
    class="xm-trigger"
    :disabled="disabled"
    :aria-expanded="open"
    aria-haspopup="menu"
    @click="toggle"
  >
    <span class="xm-label">{{ label || '导出' }}</span><i class="xm-caret" aria-hidden="true">▾</i>
    <Teleport to="body">
      <div v-if="open" ref="pop" class="xm-panel" :style="style" role="menu">
        <button
          v-for="item in items"
          :key="item.key"
          type="button"
          class="xm-item"
          role="menuitem"
          @click.stop="pick(item.key)"
        >
          <b>{{ item.label }}</b>
          <span>{{ item.hint }}</span>
        </button>
      </div>
    </Teleport>
  </button>
</template>

<style scoped>
/* 只补齐「图标与文字的对齐」，外观（padding / 边框 / 字号）交给父级按钮类 */
.xm-trigger { display: inline-flex; align-items: center; gap: .35rem; }
.xm-label { white-space: nowrap; }
.xm-caret { font-size: .62em; line-height: 1; opacity: .7; }

.xm-panel {
  position: fixed;
  z-index: 3200;
  display: flex;
  flex-direction: column;
  gap: .1rem;
  min-width: 15rem;
  padding: .3rem;
  background: var(--color-surface, #241c12);
  border: 1px solid var(--molten-line, #5b4a33);
  box-shadow: 0 14px 38px rgba(0, 0, 0, .55);
}

.xm-item {
  display: flex;
  flex-direction: column;
  gap: .15rem;
  padding: .5rem .65rem;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  color: var(--color-ink, #eee2cb);
  cursor: pointer;
}
.xm-item b { font: 600 .78rem var(--font-serif, serif); letter-spacing: .04em; }
.xm-item span { color: var(--color-ink-faint, #8d8172); font-size: .66rem; line-height: 1.6; }
.xm-item:hover,
.xm-item:focus-visible {
  background: color-mix(in srgb, var(--molten-red, #8f2f24) 18%, transparent);
  border-color: var(--molten-red-bright, #b4402f);
  outline: none;
}
.xm-item:hover b { color: var(--molten-red-bright, #b4402f); }
</style>
