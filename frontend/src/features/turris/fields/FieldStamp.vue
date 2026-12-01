<script setup lang="ts">
/**
 * 字段印章（v5 定稿）：底色 + 双线框 + 切角，图标跟在字段名后面。
 * 四个位置（卡面 / 被动 / 机制 / 正文）统一用这一个形态，只靠 size 分档。
 *
 * - 库里有的字段用它自己的颜色和图标，悬浮显示简介；
 * - 库里没有的（私人字段）用中性色 + 通用菱形，没有悬浮；
 * - 带定语的（不完整的绽放EGO）只把库里的名字盖进印章，定语留在印章外面当普通文字；
 * - scale = 印章字号相对所在的字号（默认 .92；被动 / 机制名称那种地方传小一点）。
 */
import { computed, ref } from 'vue'
import { splitFieldQualifier, splitInlineFields } from '@rtl/shared'
import { useFieldRegistry, PRIVATE_FIELD_COLOR, PRIVATE_FIELD_ICON } from './registry'
import FieldIcon from './FieldIcon.vue'

const props = withDefaults(
  defineProps<{
    /** 原本写的字段文字（可以带定语，例如「不完整的绽放EGO」） */
    text: string
    /** 已经在库里对上的字段名；不传就自己按 text 去找；传 null 表示明确没对上 */
    matched?: string | null
    size?: 'sm' | 'md' | 'lg'
    /** 关掉悬浮提示（卡面这种本来就有自己提示的位置） */
    noTip?: boolean
    /** 印章字号 = 所在字号 × scale */
    scale?: number
  }>(),
  { matched: undefined, size: 'md', noTip: false, scale: 0.92 },
)

const { lookup, fieldNames, ensureFields } = useFieldRegistry()
// 印章第一次出现时顺手把字段表拉下来（已拉过就直接返回）
void ensureFields()

/** 定语（印章外的普通字）+ 印章上的字（库里的名字，或私人字段整段原文）。 */
const parts = computed(() => splitFieldQualifier(props.text, fieldNames.value))
const hit = computed(() => lookup(props.matched === undefined ? parts.value.key : props.matched))
const qualifier = computed(() => (hit.value ? parts.value.qualifier : ''))
const label = computed(() => hit.value?.name ?? parts.value.name)
const color = computed(() => hit.value?.color ?? PRIVATE_FIELD_COLOR)
const icon = computed(() => hit.value?.icon ?? PRIVATE_FIELD_ICON)
const tip = computed(() => {
  const f = hit.value
  if (!f || props.noTip) return ''
  const raw = [f.summary, f.rule].filter(Boolean).join('\n')
  // 提示里的规律常常写成「心 :: 名称」，跟页面统一：`::` 换成一个空格
  return splitInlineFields(raw).map((p) => (p.kind === 'sep' ? ' ' : p.text)).join('')
})

/**
 * 悬浮提示：Teleport 到 body + position:fixed。
 * 不能用 ::after 绝对定位——提示框 250px 宽，会被算进页面可滚动区域，
 * 正文里一出现字段，整页右边就多出一条横滑条（滑过去什么都没有）。
 */
const wrap = ref<HTMLElement | null>(null)
const tipStyle = ref<Record<string, string> | null>(null)
const TIP_W = 250

function showTip(): void {
  if (!tip.value || !wrap.value) return
  const r = wrap.value.getBoundingClientRect()
  const half = TIP_W / 2
  const cx = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8)
  const below = r.top < 120
  tipStyle.value = {
    left: `${Math.round(cx)}px`,
    top: `${Math.round(below ? r.bottom + 9 : r.top - 9)}px`,
    transform: below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
  }
}

function hideTip(): void {
  tipStyle.value = null
}
</script>

<template>
  <span ref="wrap" class="fs-wrap" @mouseenter="showTip" @mouseleave="hideTip">
    <span v-if="qualifier" class="fs-qual">{{ qualifier }}</span>
    <span class="fs" :class="`fs--${size}`" :style="{ '--c': color, '--fs-scale': scale }">
      <span class="fs-name">{{ label }}</span>
      <FieldIcon class="fs-ic" :icon="icon" />
    </span>
  </span>
  <Teleport to="body">
    <div v-if="tipStyle && tip" class="fs-tip" :style="tipStyle">{{ tip }}</div>
  </Teleport>
</template>

<style scoped>
.fs-wrap {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  vertical-align: baseline;
}
/* 定语：留在印章外面，跟随外面的字号和颜色（词条里就是词条色） */
.fs-qual {
  margin-right: 0.1em;
}
.fs {
  display: inline-flex;
  align-items: center;
  gap: 0.32em;
  white-space: nowrap;
  position: relative;
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: calc(1em * var(--fs-scale, 0.92));
  line-height: 1.5;
  letter-spacing: 0.05em;
  padding: 0.08em 0.6em 0.06em;
  margin-right: 0.18em;
  color: color-mix(in srgb, var(--c) 70%, var(--color-ink, #fff));
  background:
    linear-gradient(color-mix(in srgb, var(--c) 8%, transparent), color-mix(in srgb, var(--c) 8%, transparent)),
    color-mix(in srgb, var(--c) 14%, var(--color-surface, #241c12));
  border: 1px solid color-mix(in srgb, var(--c) 60%, transparent);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 22%, transparent);
  clip-path: polygon(
    4px 0,
    calc(100% - 4px) 0,
    100% 4px,
    100% calc(100% - 4px),
    calc(100% - 4px) 100%,
    4px 100%,
    0 calc(100% - 4px),
    0 4px
  );
}
.fs-ic {
  width: 0.88em;
  height: 0.88em;
  stroke-width: 1.7;
  color: color-mix(in srgb, var(--c) 78%, var(--color-ink, #fff));
  vertical-align: 0;
}
.fs--sm {
  font-size: 8.5px;
  padding: 0.18em 0.55em 0.12em;
}
.fs--lg {
  font-size: 15px;
  font-weight: 700;
  padding: 0.14em 0.7em 0.1em;
}

/* 悬浮提示（Teleport 到 body，fixed 定位）：不参与任何容器的布局与滚动区域 */
.fs-tip {
  position: fixed;
  z-index: 300;
  width: 250px;
  padding: 10px 12px;
  background: var(--color-bg, #0f0b07);
  border: 1px solid var(--color-line, rgba(233, 221, 198, 0.16));
  color: var(--color-ink-dim, #b6a687);
  font-family: var(--font-sans);
  font-weight: 400;
  font-size: 11px;
  line-height: 1.65;
  letter-spacing: 0;
  text-align: left;
  white-space: pre-line;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.6);
  pointer-events: none;
}
</style>
