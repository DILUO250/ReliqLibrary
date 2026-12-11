<script setup lang="ts">
/**
 * 段渲染器（主题无关共享零件，**唯一**一份）。
 *
 * 正文（三套主题的 RenderedText.vue）与词条悬浮面板（TermTipCard.vue）都渲染 `<TermSegs>`，
 * 面板不再是「另一套 mini 渲染」——风味 / 阵营 / 单位 / 卡牌 / 被动 / 未收录这些段类型
 * 在面板里与正文完全同构，不会再出现「面板里引注不渲染」的特例。
 *
 * 主题差异只剩调色板：`light` 打开浅色主题的默认引注色；卡面通过内联 `--ref-*`
 * （refPalette）覆盖时永远优先——这里的变量用 `--rt-*` 命名，不会和卡面变量打架。
 *
 * 风味文本 `'''…'''` 渲染为块级段（`span` + `display:block`，避免在 span 根里塞 div），
 * 内部再解析一层（只着色，不弹面板、不标未收录），用组件自引用实现一层递归。
 *
 * 字段印章（fieldStamp，忏悔主题打开）：正文里写了 `::` 的段（词条 / 未收录 / 引注 / 普通文字）
 * 先按上面的规则渲染成段，再在段的文字上画字段印章——见 FieldText(mode=inline)。
 */
import type { Seg } from '@/features/turris/terms/core/renderer'
import { formatToCss, readableColor } from '@/features/turris/terms/core/format'
import { iconMarkStyle } from '@/features/turris/terms/termMarks'
import type { TermTip } from '@/features/turris/terms/tips/termTip'
import FieldText from '@/features/turris/fields/FieldText.vue'

defineOptions({ name: 'TermSegs' })

/** 风味染色参数 → 内联字色（readableColor 按深/浅底自动提亮/压暗，保证可读）。
 *  无参数返回 undefined = 走默认引注色变量。 */
function flavorColorStyle(color: string | undefined): Record<string, string> | undefined {
  if (!color) return undefined
  return { color: readableColor(color, false), '--rt-flavor-color-fixed': '1' }
}

const props = withDefaults(
  defineProps<{
    segs: Seg[]
    /** 词条格式按浅底适配（卡面浅色时由调用方传） */
    onLight?: boolean
    /** 未收录词条不标虚线（词典页描述、面板描述用） */
    unknownPlain?: boolean
    /** 词条前加小圆点标记（忏悔主题） */
    termMarker?: boolean
    /** 是否挂悬浮交互；面板内部渲染时为 false，避免面板套面板 */
    hoverable?: boolean
    /** 主题默认调色板取浅色一档（忏悔主题） */
    light?: boolean
    /** 段文字里的 `字段 :: 实例` 画成字段印章（忏悔主题） */
    fieldStamp?: boolean
  }>(),
  { onLight: false, unknownPlain: false, termMarker: false, hoverable: false, light: false, fieldStamp: false },
)

const emit = defineEmits<{
  (e: 'enter', tip: TermTip | undefined, ev: MouseEvent): void
  (e: 'leave'): void
}>()

function onTermEnter(tip: TermTip | undefined, ev: MouseEvent): void {
  if (props.hoverable) emit('enter', tip, ev)
}

function onTermLeave(): void {
  if (props.hoverable) emit('leave')
}

/** 这一段要不要画字段印章：开关打开且文字里确实写了 `::`。 */
function hasField(text: string | undefined): boolean {
  return props.fieldStamp && !!text && text.includes('::')
}
</script>

<template>
  <span class="rt" :class="{ 'rt--light': light }">
    <template v-for="(s, i) in segs" :key="i">
      <span
        v-if="s.type === 'term'"
        class="rt-term"
        :class="{ 'rt-term--marker': termMarker, 'rt-term--tip': !!s.tip && hoverable }"
        :style="formatToCss(s.format, onLight)"
        @mouseenter="onTermEnter(s.tip, $event)"
        @mouseleave="onTermLeave"
        ><span
          v-if="termMarker"
          class="rt-term__mark"
          :class="`rt-term__mark--${s.mark?.kind ?? 'dot'}`"
          :style="iconMarkStyle(s.mark)"
          aria-hidden="true"
        ><template v-if="s.mark?.kind === 'emoji'">{{ s.mark.value }}</template></span><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template></span>
      <span
        v-else-if="s.type === 'unknown' && !unknownPlain"
        class="rt-unknown"
        title="未收录于词典"
      ><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template></span>
      <span v-else-if="s.type === 'ref'" class="rt-ref" :class="`rt-ref--${s.refKind}`">
        <template v-if="s.refKind === 'card'">『<i class="rt-ico">🎴</i><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template>』</template>
        <template v-else-if="s.refKind === 'unit'"><i class="rt-ico">🚩</i><span v-if="s.title" class="rt-unit-title">{{ s.title }}</span><FieldText v-if="hasField(s.short ?? s.text)" mode="inline" :text="s.short ?? s.text" /><template v-else>{{ s.short }}</template></template>
        <template v-else-if="s.refKind === 'passive'">〈<i class="rt-ico">🏷️</i><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template>〉</template>
        <template v-else>【<i class="rt-ico">🏰</i><span class="rt-ref--faction__inner"><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template></span>】</template>
      </span>
      <!-- 风味文本（2026-11 v2：淡底适配）。短文本 = 行内淡底胶囊（跨行逐行克隆底色）；
           长文本 = 淡底面板 + grid 双列（图标列 + 正文列，第 2 行起严格对齐首行文字）。 -->
      <span
        v-else-if="s.type === 'flavor'"
        class="rt-ref rt-ref--quote rt-flavor"
        :class="{ 'rt-flavor--multi': s.text.includes('\n'), 'rt-flavor--colored': !!s.color }"
        :style="flavorColorStyle(s.color)"
      ><i class="rt-ico rt-flavor__ico">🗨️</i><span class="rt-flavor__pill"><TermSegs
        :segs="s.segs"
        :on-light="onLight"
        :unknown-plain="true"
        :term-marker="termMarker"
        :hoverable="false"
        :light="light"
        :field-stamp="fieldStamp"
      /></span></span>
      <!-- 长风味（/* … */）：淡底面板 + 图标列/正文列两列，正文从第二行起对齐首行文字 -->
      <span
        v-else-if="s.type === 'flavorBlock'"
        class="rt-ref rt-ref--quote rt-flavor-block"
        :class="{ 'rt-flavor--colored': !!s.color }"
        :style="flavorColorStyle(s.color)"
      ><i class="rt-ico">🗨️</i><span class="rt-flavor-block__body"><TermSegs
        :segs="s.segs"
        :on-light="onLight"
        :unknown-plain="true"
        :term-marker="termMarker"
        :hoverable="false"
        :light="light"
        :field-stamp="fieldStamp"
      /></span></span>
      <template v-else><FieldText v-if="hasField(s.text)" mode="inline" :text="s.text" /><template v-else>{{ s.text }}</template></template>
    </template>
  </span>
</template>

<style scoped>
/* 主题默认引注调色板：深色主题一档（默认）/ 浅色主题一档（.rt--light）。
   卡面 refPalette 内联的 --ref-* 优先级更高，会盖掉这里的 --rt-*。 */
.rt {
  --rt-ref-card: #eee2cb;
  --rt-ref-unit: #e8927c;
  --rt-ref-passive: #bda4e0;
  --rt-ref-faction: #a9b6c4;
  --rt-ref-quote: #9b9184;
}
.rt--light {
  --rt-ref-card: #7a5a1f;
  --rt-ref-unit: #a63a26;
  --rt-ref-passive: #6b4e93;
  --rt-ref-faction: #4e5a66;
  --rt-ref-quote: #7d7266;
}

.rt-term {
  /* 未带格式的词条兜底色：优先消费卡面本地墨色（StsCard 注入 --c-ink*），卡外回落全局 token */
  color: var(--c-ink, var(--color-ink));
}
/* ── 词条前缀标记（忏悔主题） ───────────────────────────────────────────────
   四个可调参数统一在 `app/styles/tokens.css` 的 `--rt-term-mark-*`（:root），
   正文 / 悬浮面板 / 词典页三处共用同一套值；这里只消费，不再写死数字。
   兜底圆点走 `.rt-term__mark--dot`，不受这几个变量影响。 */
.rt-term__mark {
  /* 等宽槽位：1em = 标记自身字号下的一个 em 宽，emoji 字面宽度差异被吸收 */
  display: inline-block;
  width: 1em;
  text-align: center;
  font-style: normal;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  /* 1em = 词条自身字号；× 无单位 scale 得到图标字号（同一套值在别的字号场景也成立） */
  font-size: calc(1em * var(--rt-term-mark-scale, 0.9));
  font-weight: 400;
  line-height: 1;
  margin-left: var(--rt-term-mark-gap-left, 0.2em);
  margin-right: var(--rt-term-mark-gap, 0.2em);
  vertical-align: var(--rt-term-mark-shift, 0.038em);
  text-decoration: none;
}
/* 图片标记（规则表里写 I('/art/turris/icons/x.webp')）：背景图铺满 1em 方槽，
   不用 <img> 是为了不参与基线计算（见 termMarks.iconMarkStyle 的注释）。
 *
 * 几何必须显式：`height` 不能靠槽内零宽空格撑——那高度取决于字体 strut，
 * 换字号/换字体/换主题缩放就会失真（2026-12 的「图标整体上浮」事故）。
 * 有 height 且无内容时，inline-block 的基线 = 盒底，比 emoji 的文本基线低一个 descent，
 * 所以用 `--rt-term-mark-icon-drop` 把整盒压回去（值怎么来的见 tokens.css 注释）。 */
.rt-term__mark--icon {
  height: 1em;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
  vertical-align: calc(-1 * var(--rt-term-mark-icon-drop, 0.06em));
  /* 左右间距都走图标专用 token（emoji 用 --rt-term-mark-gap / -gap-left，两者互不影响） */
  margin-left: var(--rt-term-mark-icon-gap-left, 0.05em);
  margin-right: var(--rt-term-mark-icon-gap, 0.2em);
}
/* 兜底圆点：没有 emoji 时的旧观感（不占 1em 槽位，恢复 4px） */
.rt-term__mark--dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
  margin-left: 3px;
  margin-right: 3px;
  vertical-align: 2px;
}
.rt-term--tip {
  cursor: help;
}
.rt-unknown {
  color: var(--c-ink-faint, var(--color-ink-faint));
  text-decoration: underline dotted;
  text-underline-offset: 2px;
}

.rt-ref {
  font-weight: 700;
  text-shadow: var(--ref-shadow, none);
}
.rt-ref--card {
  color: var(--ref-card, var(--rt-ref-card));
}
.rt-ref--unit {
  color: var(--ref-unit, var(--rt-ref-unit));
}
.rt-ref--passive {
  color: var(--ref-passive, var(--rt-ref-passive));
  font-style: italic;
}
/* 阵营：颜色/加粗在外层，双下划线只画在内层文字上——emoji 替代字形的字形盒与
   基线和普通文字不同，装饰线延伸到图标处会断开一截（🏰 与阵营名之间的空隙）。
   线画在文字部分（不含图标），两端自然连续，图标处无线是合理观感。 */
.rt-ref--faction {
  color: var(--ref-faction, var(--rt-ref-faction));
}
.rt-ref--faction__inner {
  text-decoration-line: underline;
  text-decoration-style: double;
  text-underline-offset: 2px;
}
.rt-ico {
  font-style: normal;
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  margin-right: 2px;
  font-size: 0.92em;
  font-weight: 400;
}
.rt-unit-title {
  opacity: 0.58;
  font-weight: 400;
  font-size: 0.9em;
  margin-right: 0.26em;
}

/* 风味文本（2026-11 v2）：淡底适配。
   底色不写死色值——统一从引注字色变量（卡面内联 --ref-quote / 主题默认 --rt-ref-quote）
   用 color-mix 派生：12% 透明度叠进当前背景。深色主题下是「亮字色稀释出的淡亮灰」、
   浅色主题/浅底卡面下是「深字色稀释出的淡暗灰」，任何主题换色都自动跟随，无需另维护色板。
   卡面（Card.vue 等场景）可把 --rt-flavor-cap-bg 置为 transparent 关闭底色——
   卡上字号小，淡底反而损伤可读性；正文页保持淡底。 */
.rt {
  --rt-flavor-bg: color-mix(in srgb, var(--ref-quote, var(--rt-ref-quote)) 12%, transparent);
}

.rt-flavor {
  white-space: pre-wrap;
}
/* 短文本胶囊：行内淡底；跨行时 box-decoration-break: clone 让每一行都带完整的底 + 圆角。
   默认值直接写进 var() 的 fallback 槽——不能在 .rt 上声明 --rt-flavor-cap-bg 默认值，
   否则中间元素的声明会洗掉卡面内联的 transparent（继承链被截断，开关失效）。 */
.rt-flavor__pill {
  background: var(--rt-flavor-cap-bg, var(--rt-flavor-bg));
  border-radius: 6px;
  padding: 1px 7px;
  margin: 0 2px;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
/* 多行兜底（理论上短文本切分器已拦跨行）：转为 grid 双列，图标列 + 正文列。 */
.rt-flavor--multi {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: start;
}
.rt-ref--quote {
  color: var(--ref-quote, var(--rt-ref-quote));
  font-style: italic;
  font-weight: 400;
}
/* 风味染色段：内联 style 已带 color（readableColor 校正过），这里用
   --rt-flavor-color-fixed 标记关闭引注色变量兜底，避免优先级歧义。 */
.rt-ref--quote.rt-flavor--colored {
  color: inherit;
}
/* 长风味（源码用块记号包裹）：inline-grid 淡底面板收住内容宽度（底色只包到文字右缘，
   不再延伸到容器右缘），图标列 + 正文列两列，正文第 2 行起严格对齐首行文字左缘
   （缩进天然等于图标+间距，零测量）。 */
.rt-flavor-block {
  display: inline-grid;
  grid-template-columns: auto 1fr;
  align-items: start;
  background: var(--rt-flavor-cap-bg, var(--rt-flavor-bg));
  border-radius: 6px;
  padding: 6px 12px 6px 10px;
  margin: 4px 0;
}
.rt-flavor-block > .rt-ico {
  display: inline;
  margin-right: 6px;
}
.rt-flavor-block__body {
  display: block;
  white-space: pre-wrap;
}
</style>
