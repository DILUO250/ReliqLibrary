<script setup lang="ts">
import { computed, type Component } from 'vue'
import { wrapZoneRef, type ZoneModel, type ZoneRef } from '@rtl/shared'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'

/**
 * 特殊区（V4 符文轨）。
 * 主题无关：文本渲染组件由调用方注入（三棵主题树各自的 RenderedText），
 * 这样词条悬浮与引注样式始终跟随当前主题。
 */
const props = defineProps<{
  zone: ZoneModel
  textComponent: Component
  privateTerms?: PrivateTerm[]
  light?: boolean
  /** 词条前缀标记（emoji / 圆点）。忏悔主题传 true；另两套主题的 RenderedText 没有这个开关，保持 false。 */
  termMarker?: boolean
}>()

const right = computed(() => {
  if (props.zone.id === 'link') {
    return props.zone.rows.length > 1 ? `${props.zone.rows.length} 条` : ''
  }
  if (props.zone.id === 'switch') return `${props.zone.rows.length} 形态`
  return '增益'
})

function refText(ref: ZoneRef): string {
  return wrapZoneRef(ref)
}
</script>

<template>
  <section class="sz" :class="[`sz--${zone.id}`, { 'sz--light': light }]">
    <header class="sz-head">
      <span class="sz-rune">{{ zone.id === 'link' ? '⋈' : zone.id === 'switch' ? '⟳' : '⇄' }}</span>
      <b>{{ zone.id === 'link' ? '连携' : zone.id === 'switch' ? '切换' : '二元性' }}</b>
      <span v-if="zone.id === 'link' && zone.sub" class="sz-sub">{{ zone.sub }}</span>
      <span class="sz-right">{{ right }}</span>
    </header>

    <div class="sz-body">
      <template v-if="zone.id === 'link'">
        <div v-for="(row, i) in zone.rows" :key="i" class="sz-row">
          <span class="sz-dot" />
          <div class="sz-content">
            <span class="sz-chain">
              <span v-if="row.mode === 'select'" class="sz-verb">选择</span>
              <template v-for="(p, pi) in row.partners" :key="pi">
                <span v-if="pi > 0" class="sz-and">与</span>
                <component
                  :is="textComponent"
                  :text="refText(p)"
                  :private-terms="privateTerms"
                  :on-light="light"
                  :term-marker="termMarker"
                />
              </template>
              <template v-if="row.card">
                <span class="sz-arrow">→</span>
                <component
                  :is="textComponent"
                  :text="refText(row.card)"
                  :private-terms="privateTerms"
                  :on-light="light"
                  :term-marker="termMarker"
                />
              </template>
            </span>
            <span v-if="row.payoff" class="sz-pay">
              <i class="sz-sep">⇒</i>
              <component
                :is="textComponent"
                :text="row.payoff"
                :private-terms="privateTerms"
                :on-light="light"
                :term-marker="termMarker"
              />
            </span>
          </div>
        </div>
      </template>

      <template v-else-if="zone.id === 'switch'">
        <div v-for="(row, i) in zone.rows" :key="`s${i}`" class="sw-row">
          <span class="sw-no"><span class="sw-kw">CASE</span><span class="sw-num">{{ row.index }}</span></span>
          <span class="sw-txt">
            <component
              :is="textComponent"
              :text="row.text"
              :private-terms="privateTerms"
              :on-light="light"
              :term-marker="termMarker"
            />
          </span>
        </div>
      </template>

      <template v-else>
        <div v-for="(line, i) in zone.lines" :key="`l${i}`" class="sz-row">
          <span class="sz-dot" />
          <div class="sz-content">
            <component
              :is="textComponent"
              :text="line"
              :private-terms="privateTerms"
              :on-light="light"
              :term-marker="termMarker"
            />
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
/* ── 尺寸策略：整块只有一个尺寸源 = `.sz` 的 font-size ──────────────────────
   忏悔主题的卡面根元素由 JS 注入 `font-size = 卡宽/300 × 12px`，内部全部用 em 等比缩放；
   本区块原来把根字号写死 12px、子尺寸全用 px，等于自建了一块「固定画布」，
   卡面放大时它纹丝不动（这正是「响应式对它无效」的原因）。
   现在：根字号默认 1em（= 卡面根字号，卡宽 300 时正好 12px，观感与旧版一致），
   其余全部换成相对 .sz 的 em —— 卡面怎么缩放，区块跟着怎么缩放。
   `--sz-font-size` 是给 default/legacy 那两套「固定 px 版式」的卡面用的兜底口，
   它们传 12px 即可保持原样，不参与等比缩放。 */
.sz {
  --accent: var(--sz-accent, #b08a30);
  --sz-ink: rgba(255, 255, 255, 0.88);
  --sz-muted: rgba(255, 255, 255, 0.55);
  --sz-bg: rgba(255, 255, 255, 0.05);
  --sz-line: rgba(201, 165, 60, 0.28);
  border: 1px solid var(--sz-line);
  border-left: 2px solid var(--accent);
  border-radius: 0.58em;
  background: var(--sz-bg);
  font-size: var(--sz-font-size, 1em);
  line-height: 1.55;
  overflow: hidden;
  margin: 0.67em 0;
}
.sz--duality {
  --accent: var(--sz-accent-dual, #a8749b);
}
.sz--switch {
  --accent: var(--sz-accent-switch, #9cc9dc);
}
.sz--light.sz--switch {
  --accent: var(--sz-accent-switch, #3f7f96);
}
.sz--light {
  --accent: var(--sz-accent, #8a6a24);
  --sz-ink: #3a3328;
  --sz-muted: #6a5d47;
  --sz-bg: rgba(255, 255, 255, 0.34);
  --sz-line: rgba(122, 92, 28, 0.3);
}
.sz--light.sz--duality {
  --accent: var(--sz-accent-dual, #7d4b6b);
}
.sz-head {
  display: flex;
  align-items: center;
  gap: 0.42em;
  padding: 0.33em 0.67em;
  font-size: 0.875em;
  letter-spacing: 0.08em;
  color: var(--accent);
}
.sz-head b {
  font-weight: 600;
  letter-spacing: 0.12em;
}
.sz-sub {
  font-size: 0.79em;
  padding: 0 0.42em;
  border-radius: 0.25em;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
}
.sz-right {
  margin-left: auto;
  font-size: 0.79em;
  opacity: 0.72;
}
.sz-body {
  position: relative;
  padding: 0.25em 0.67em 0.5em 1.67em;
}
.sz-body::before {
  content: '';
  position: absolute;
  left: 0.83em;
  top: 0.5em;
  bottom: 0.58em;
  width: 1px;
  background: linear-gradient(180deg, var(--accent), transparent);
}
.sz-row {
  position: relative;
  display: flex;
  gap: 0.5em;
  padding: 0.25em 0;
  color: var(--sz-ink);
}
.sz-dot {
  position: absolute;
  left: -1.08em;
  top: 0.75em;
  width: 0.42em;
  height: 0.42em;
  border-radius: 50%;
  background: var(--accent);
}
.sz-dot--th {
  background: transparent;
  border: 1px solid var(--accent);
}
.sz-content {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.17em 0.67em;
  min-width: 0;
}
.sz-chain {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25em;
}
.sz-arrow {
  color: var(--accent);
  font-size: 0.875em;
}
.sz-and {
  color: var(--sz-muted);
  font-size: 0.83em;
}
.sz-verb {
  color: var(--sz-muted);
  font-size: 0.83em;
  letter-spacing: 0.08em;
}
.sz-pay {
  display: inline-flex;
  gap: 0.33em;
  align-items: baseline;
}
.sz-sep {
  font-style: normal;
  color: var(--accent);
  font-size: 0.83em;
}

/* ── 切换机制（S2 索引题签） ────────────────────────────────────────────────
   题签块贴左边框连成「书脊」，块内 = 小号 CASE + 阿拉伯数字（同一基线）；
   两列 grid：题签列 max-content 自动 = 本区最宽题签，正文列吃剩余宽度。
   V4 竖轨在这里让位给题签块本身，关掉。 */
.sz--switch .sz-body {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: baseline;
  column-gap: 0.55em;
  padding: 0.2em 0.67em 0.45em 0;
}
.sz--switch .sz-body::before {
  display: none;
}
/* 行本身不参与布局，两个子元素直接进 grid */
.sz--switch .sw-row {
  display: contents;
}
.sz--switch .sw-no {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.3em;
  padding: 0.08em 0.4em;
  white-space: nowrap;
  color: var(--sz-tab-ink, #0d2a36);
  background: var(--accent);
  border-radius: 0 0.35em 0.35em 0;
}
.sz--switch .sw-kw {
  font: 700 0.6em var(--font-display);
  letter-spacing: 0.12em;
  opacity: 0.82;
}
.sz--switch .sw-num {
  font: 700 0.95em var(--font-display);
  /* 固定 2 位宽：编号 1 位↔2 位时题签块不伸缩，正文起点不位移 */
  min-width: 2ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}
.sz--switch .sw-txt {
  min-width: 0;
}
</style>
