<script setup lang="ts">
/**
 * 词条标记图标（主题无关共享零件）—— 用在「名字是标题、不是正文里的引号词条」的地方。
 *
 * 正文里的标记由 `TermSegs` 负责（它从 `Seg.term.mark` 拿）；而司书预览页左下角的
 * 特殊机制列表、点击后的详情大窗、异常实体的私人机制标题，**名字是直接写出来的**，
 * 不经过引号解析，所以必须显式挂这个零件，否则 emoji 只在描述正文里出现、名字旁边是空的。
 *
 * 尺寸与垂直补偿消费 `tokens.css` 的 `--rt-term-mark-*`，与正文完全同源：
 * 改一处全局变量，正文 / 面板 / 词典页 / 这里的标题图标一起变。
 *
 * 没有 emoji 时回退成一个小符号（默认 ●；异常实体区原本用 ▪，用 `dot-char` 传）。
 *
 * `gap`：图标与名称之间的空隙，单位是**图标自身的 em**（默认走全局 `--rt-term-mark-gap`）。
 * 司书预览页的左下角机制区（12px 行）与点击后的详情大窗（20~30px 标题）字号都偏大，
 * 全局那档 0.2em 在大字号下会显得贴脸，这两处显式传更大的值。
 */
import { computed } from 'vue'
import { normalizeMark } from '@/features/turris/terms/termMarks'

const props = withDefaults(
  defineProps<{
    /** emoji 文本（`Mechanism.emoji` / `MindBuff.emoji`） */
    emoji?: string
    /** 没有 emoji 时是否回退成符号 */
    dot?: boolean
    /** 回退符号（默认 ●） */
    dotChar?: string
    /** 图标与名称的空隙（图标自身 em）；缺省 = 全局 --rt-term-mark-gap */
    gap?: number
  }>(),
  { emoji: '', dot: true, dotChar: '●', gap: undefined },
)

const value = computed(() => normalizeMark(props.emoji))
/** 显式 gap 时用内联 margin 覆盖全局 token（emoji 与回退符号都吃） */
const gapStyle = computed<Record<string, string> | undefined>(() =>
  props.gap == null ? undefined : { marginRight: `${props.gap}em` },
)
</script>

<template>
  <span v-if="value" class="term-mark-ico" :style="gapStyle" aria-hidden="true">{{ value }}</span>
  <span v-else-if="dot" class="term-mark-ico term-mark-ico--dot" :style="gapStyle" aria-hidden="true">{{ dotChar }}</span>
</template>

<style scoped>
.term-mark-ico {
  display: inline-block;
  width: 1em;
  text-align: center;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  /* 1em = 所在标题字号；× 全局 scale（与正文同源） */
  font-size: calc(1em * var(--rt-term-mark-scale, 0.9));
  font-style: normal;
  font-weight: 400;
  line-height: 1;
  margin-right: var(--rt-term-mark-gap, 0.2em);
  vertical-align: var(--rt-term-mark-shift, 0.038em);
  text-decoration: none;
}
/* 回退符号：跟标题同色、比 emoji 小一点，保持原来「小圆点 + 名字」的观感 */
.term-mark-ico--dot {
  width: auto;
  font-family: inherit;
  font-size: 0.72em;
  margin-left: 0.1em;
  margin-right: 0.42em;
  vertical-align: 0.12em;
  opacity: 0.75;
}
</style>
