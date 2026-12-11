<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ELEMENT_TYPES, ELEMENT_EMPTY, elementTypeColor } from '@rtl/shared'

/**
 * 元素属性选择器：点击触发器弹出小窗口，罗列「留空 + 20 个元素属性」点选。
 * 弹窗经 <Teleport to="body"> 传送到 body 并以 fixed 定位，脱离父容器（Modal 等）
 * 的 overflow 裁剪与层叠上下文——修复「面板被小窗口吞掉」的问题。
 */
const props = withDefaults(
  defineProps<{
    modelValue: string
    disabled?: boolean
    /** 空槽触发器上显示的文字（默认「留空」）。 */
    emptyLabel?: string
  }>(),
  { disabled: false, emptyLabel: '留空' },
)

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const popStyle = ref<{ top: string; left: string }>({ top: '0px', left: '0px' })

function toggle(): void {
  if (props.disabled) return
  if (!open.value) {
    const rect = root.value?.getBoundingClientRect()
    if (rect) {
      popStyle.value = { top: `${rect.bottom + 6}px`, left: `${rect.left}px` }
    }
  }
  open.value = !open.value
}
function pick(v: string): void {
  emit('update:modelValue', v)
  open.value = false
}
/** 属性选项的淡背景色（12% 不透明度），给字形接近的属性加区分度。 */
function optionBg(name: string): string {
  const c = elementTypeColor(name)
  return c ? `${c}1f` : 'transparent'
}
function onDocClick(e: MouseEvent): void {
  if (!open.value) return
  const t = e.target as Node
  if (root.value?.contains(t)) return
  if (pop.value?.contains(t)) return
  open.value = false
}
onMounted(() => document.addEventListener('click', onDocClick, true))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick, true))
</script>

<template>
  <div ref="root" class="element-picker" :class="{ 'is-open': open, 'is-disabled': disabled }">
    <button type="button" class="ep-trigger" :disabled="disabled" :title="disabled ? '请先填写上一个属性' : '选择元素属性'" @click="toggle">
      <span v-if="modelValue" class="ep-chip">{{ modelValue }}</span>
      <span v-else class="ep-placeholder">{{ emptyLabel }}</span>
      <span class="ep-caret">▾</span>
    </button>
  </div>

  <Teleport to="body">
    <div v-if="open" ref="pop" class="ep-pop" :style="popStyle" role="listbox" aria-label="元素属性">
      <button type="button" class="ep-opt ep-opt--empty" :class="{ 'is-on': !modelValue }" @click="pick(ELEMENT_EMPTY)">{{ emptyLabel }}</button>
      <button
        v-for="t in ELEMENT_TYPES"
        :key="t"
        type="button"
        class="ep-opt"
        :class="{ 'is-on': modelValue === t }"
        :style="{ backgroundColor: optionBg(t) }"
        @click="pick(t)"
      >{{ t }}</button>
    </div>
  </Teleport>
</template>

<style scoped>
.element-picker {
  position: relative;
}
.ep-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 4px 10px;
  background: var(--color-surface, #1b1610);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, #3a3327);
  border-radius: calc(var(--radius, 6px));
  color: var(--color-ink, #e9e2d4);
  cursor: pointer;
  font-size: 13px;
}
.ep-trigger:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.ep-chip {
  padding: 1px 8px;
  border-radius: 4px;
  background: var(--accent, #b88a4a);
  color: #1b1610;
  font-weight: 700;
}
.ep-placeholder {
  color: var(--color-ink-faint, #7a7263);
}
.ep-caret {
  margin-left: auto;
  color: var(--color-ink-faint, #7a7263);
}
/* 弹窗已 Teleport 到 body，用 fixed 定位，不再受父容器 overflow 裁剪 */
.ep-pop {
  position: fixed;
  z-index: 9999;
  width: 280px;
  max-height: 320px;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  background: var(--color-surface, #1b1610);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, #3a3327);
  border-radius: calc(var(--radius, 6px) * 1.5);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
}
.ep-opt {
  padding: 7px 4px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--color-ink, #e9e2d4);
  cursor: pointer;
  font-size: 12px;
  text-align: center;
}
.ep-opt:hover {
  background: rgba(184, 138, 74, 0.18);
  border-color: var(--accent, #b88a4a);
}
.ep-opt.is-on {
  background: var(--accent, #b88a4a);
  color: #1b1610;
  font-weight: 700;
}
.ep-opt--empty {
  grid-column: span 4;
  color: var(--color-ink-faint, #7a7263);
  border-style: dashed;
  border-color: var(--bd-color, #3a3327);
}
</style>
