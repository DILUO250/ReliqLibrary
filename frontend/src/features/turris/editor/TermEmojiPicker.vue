<script setup lang="ts">
import { computed, ref } from 'vue'
import { MARK_PRESETS, iconMarkStyle, normalizeMark, parseMark } from '@/features/turris/terms/termMarks'
import { useFloatingPanel } from './useFloatingPanel'

/**
 * 私人词条图标选择器（馆员特殊机制 / 异常实体机制 / LOB「心」共用）。
 *
 * 面板形态（2026-11 重做）：**按分类分块**，不再把上千个 emoji 横着铺成一条。
 * - 顶部：分组速跳 chip（点一下滚到那一类，滚动时高亮跟随）；
 * - 中部：可滚动列表，分组标题 sticky 吸顶，单元格 32px 见方、字面 19px；
 * - 底部：自定义输入 + 清除，常驻不随列表滚走。
 *
 * 定位与开关行为统一由 `useFloatingPanel` 处理（Teleport + fixed + 视口收边 +
 * 只有「点面板外面 / Esc / 面板外滚动」才收起，绝不会因为鼠标滑出边界就消失）。
 *
 * 空值 = 不标记 → 忏悔主题渲染时回退小圆点，所以「清除」是合法状态。
 */
const props = withDefaults(
  defineProps<{
    /** 当前标记（emoji 文本，空串/undefined = 未设置） */
    modelValue?: string
    disabled?: boolean
  }>(),
  { modelValue: '', disabled: false },
)

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const { open, root, pop, style, toggle, closePanel } = useFloatingPanel({ gap: 6 })

/** 全部分组（顺序 = 数据里的顺序）。`label` 里的英文括注在 UI 上省略。 */
const GROUPS = computed(() => MARK_PRESETS)
const shortLabel = (label: string): string => label.split('(')[0]?.trim() || label

const current = computed(() => normalizeMark(props.modelValue))
/** 当前值的解析结果：emoji / 自制图标 / 空 */
const currentMark = computed(() => parseMark(props.modelValue))
const currentIsIcon = computed(() => currentMark.value?.kind === 'icon')

const bodyEl = ref<HTMLElement | null>(null)
const groupEls = ref<HTMLElement[]>([])
const activeGroup = ref(0)

/** v-for 里的函数 ref：按索引收集各分组元素（速跳/高亮要用 offsetTop） */
function setGroupEl(el: unknown, i: number): void {
  if (el instanceof HTMLElement) groupEls.value[i] = el
}

/** 速跳：滚到该分组顶部（减掉 sticky 标题高度，避免标题压住第一行） */
function jumpTo(i: number): void {
  const body = bodyEl.value
  const target = groupEls.value[i]
  if (!body || !target) return
  body.scrollTop = Math.max(0, target.offsetTop - 26)
  activeGroup.value = i
}

/** 滚动时同步高亮：取最后一个「顶部已滚过」的分组 */
function onBodyScroll(): void {
  const body = bodyEl.value
  if (!body) return
  const y = body.scrollTop + 30
  let next = 0
  groupEls.value.forEach((el, i) => {
    if (el && el.offsetTop <= y) next = i
  })
  activeGroup.value = next
}

async function togglePanel(): Promise<void> {
  if (props.disabled) return
  await toggle()
}

function pick(value: string): void {
  emit('update:modelValue', value)
  closePanel()
}

function clear(): void {
  emit('update:modelValue', '')
  closePanel()
}

/** 自定义输入：emoji 按 grapheme 截到上限；图标路径原样保留（见 termMarks.parseMark）。
 *  两条通道共用同一个格子，是因为库里只有一个 `emoji` 字段——存路径就等于用自制图标。 */
function onCustom(e: Event): void {
  const input = e.target as HTMLInputElement
  const normalized = normalizeMark(input.value) ?? ''
  emit('update:modelValue', normalized)
  input.value = normalized
}
</script>

<template>
  <div ref="root" class="emoji-picker" :class="{ 'is-open': open, 'is-disabled': disabled }">
    <button
      type="button"
      class="ep-trigger"
      :disabled="disabled"
      :title="current ? `词条图标：${current}（点击更换）` : '为词条选择一个图标'"
      :aria-label="current ? `词条图标 ${current}` : '选择词条图标'"
      @click="togglePanel"
    >
      <span
        v-if="currentIsIcon"
        class="ep-current ep-current--icon"
        :style="iconMarkStyle(currentMark)"
        aria-hidden="true"
      ></span>
      <span v-else-if="current" class="ep-current">{{ current }}</span>
      <span v-else class="ep-empty">＋</span>
    </button>
  </div>

  <Teleport to="body">
    <div v-if="open" ref="pop" class="ep-pop" :style="style" role="dialog" aria-label="选择词条图标">
      <header class="ep-head">
        <div class="ep-tabs">
          <button
            v-for="(g, i) in GROUPS"
            :key="i"
            type="button"
            class="ep-tab"
            :class="{ 'is-on': activeGroup === i }"
            @click="jumpTo(i)"
          >
            {{ shortLabel(g.label) }}
          </button>
        </div>
      </header>

      <div ref="bodyEl" class="ep-body" @scroll.passive="onBodyScroll">
        <section
          v-for="(g, i) in GROUPS"
          :key="i"
          :ref="(el) => setGroupEl(el, i)"
          class="ep-group"
        >
          <h4 class="ep-group__label">
            {{ shortLabel(g.label) }}<i>{{ g.emojis.length }}</i>
          </h4>
          <div class="ep-grid">
            <button
              v-for="m in g.emojis"
              :key="m"
              type="button"
              class="ep-opt"
              :class="{ 'is-on': current === m }"
              @click="pick(m)"
            >
              {{ m }}
            </button>
          </div>
        </section>
      </div>

      <footer class="ep-foot">
        <input
          class="ep-input"
          :maxlength="120"
          :value="current ?? ''"
          placeholder="自定义：emoji，或 /art/turris/icons/rock.webp"
          aria-label="自定义图标"
          @input="onCustom"
        />
        <button type="button" class="ep-clear" @click="clear">清除</button>
      </footer>
    </div>
  </Teleport>
</template>

<style scoped>
.emoji-picker {
  position: relative;
  flex: 0 0 auto;
}
.ep-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  background: var(--color-surface, #1b1610);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, #3a3327);
  border-radius: var(--radius, 6px);
  color: var(--color-ink, #e9e2d4);
  cursor: pointer;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  font-size: 17px;
  line-height: 1;
}
.emoji-picker.is-open .ep-trigger,
.ep-trigger:hover {
  border-color: var(--accent, #b88a4a);
}
.ep-trigger:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.ep-current {
  font-size: 17px;
}
/* 自制图标（路径值）：触发器里按 1em 方槽画图，避免把一长串路径当文本显示 */
.ep-current--icon {
  display: inline-block;
  width: 17px;
  height: 17px;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
}
.ep-empty {
  color: var(--color-ink-faint, #7a7263);
  font-size: 14px;
}

/* 弹窗 Teleport 到 body、fixed 定位：不受编辑器容器 overflow / transform 影响 */
.ep-pop {
  position: fixed;
  z-index: 9999;
  width: 376px;
  display: flex;
  flex-direction: column;
  background: var(--color-surface, #1b1610);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, #3a3327);
  border-radius: calc(var(--radius, 6px) * 1.5);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}
/* 顶部：分组速跳（分类一目了然，不用一路翻） */
.ep-head {
  padding: 7px 9px 6px;
  border-bottom: 1px solid var(--bd-color, #3a3327);
}
.ep-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.ep-tab {
  padding: 2px 7px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--color-ink-faint, #7a7263);
  font-size: 11px;
  line-height: 1.5;
  cursor: pointer;
  white-space: nowrap;
}
.ep-tab:hover {
  color: var(--color-ink, #e9e2d4);
  border-color: var(--bd-color, #3a3327);
}
.ep-tab.is-on {
  color: var(--on-accent, #1b1408);
  background: var(--accent, #b88a4a);
  border-color: var(--accent, #b88a4a);
}
/* 中部：分段列表，内部滚动；视窗不够高时由 useFloatingPanel 压 max-height */
.ep-body {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  max-height: min(56vh, 400px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 9px 8px;
  scrollbar-width: thin;
}
.ep-group + .ep-group {
  margin-top: 4px;
}
/* 分组标题吸顶：滚到哪一段都知道自己在哪一类 */
.ep-group__label {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0 -3px 3px;
  padding: 5px 3px 4px;
  background: var(--color-surface, #1b1610);
  color: var(--color-ink-dim, #b6a687);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
}
.ep-group__label i {
  color: var(--color-ink-faint, #7a7263);
  font-size: 10px;
  font-style: normal;
}
.ep-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 2px;
}
/* 单元格：32px 见方、字面 19px —— 看得清，也不至于让面板变得又宽又高 */
.ep-opt {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  font-size: 19px;
  line-height: 1;
}
.ep-opt:hover {
  background: rgba(184, 138, 74, 0.18);
  border-color: var(--accent, #b88a4a);
}
.ep-opt.is-on {
  background: rgba(184, 138, 74, 0.5);
  border-color: var(--accent, #b88a4a);
}
/* 底部：自定义 + 清除，常驻 */
.ep-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border-top: 1px solid var(--bd-color, #3a3327);
}
.ep-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  background: transparent;
  border: 1px solid var(--bd-color, #3a3327);
  border-radius: 5px;
  color: var(--color-ink, #e9e2d4);
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  font-size: 14px;
}
.ep-clear {
  flex: 0 0 auto;
  height: 26px;
  padding: 0 10px;
  background: transparent;
  border: 1px dashed var(--bd-color, #3a3327);
  border-radius: 5px;
  color: var(--color-ink-faint, #7a7263);
  cursor: pointer;
  font-size: 12px;
}
.ep-clear:hover {
  color: var(--color-ink, #e9e2d4);
  border-color: var(--accent, #b88a4a);
}
</style>
