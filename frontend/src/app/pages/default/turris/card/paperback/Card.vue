<script setup lang="ts">
import { computed } from 'vue'
import type { BattleCard } from '@rtl/shared'
import { diceEffects, diceRangeLabel, diceSpecials, pkmTypeColor, parseCardZones } from '@rtl/shared'
import RenderedText from '../../terms/RenderedText.vue'
import SpecialZone from '@/app/pages/utility/turris/card/SpecialZone.vue'
import DiceSpecialTag from '@/app/pages/utility/turris/terms/DiceSpecialTag.vue'
import { refPalette } from '@/app/pages/utility/turris/card/refPalette'
import { formatToCss, readableColor } from '@/features/turris/terms/core/format'
import { useSpecialDiceMap } from '@/features/turris/terms/useSpecialDice'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'

const props = withDefaults(defineProps<{
  card: BattleCard
  height?: number
  renderTerms?: boolean
  privateTerms?: PrivateTerm[]
  // 与新版 VisualCard 对齐的费用标签，便于 <component :is> 按 ui-version 二选一
  costLabel?: string
}>(), { costLabel: '费用', renderTerms: false })

const TYPE_COLOR: Record<string, string> = {
  近战: 'var(--turris)',
  远程: 'var(--armarium)',
  法术: 'var(--collegium)',
  先制近战: 'var(--turris)',
  能力: 'var(--color-gold)',
  守备: 'var(--color-gold)',
  群体攻击: 'var(--turris)',
  装备: 'var(--color-gold)',
  变化: 'var(--color-gold)',
  状态: 'var(--color-ink-faint)',
  诅咒: 'var(--color-ink-faint)',
}

const accent = computed(() => TYPE_COLOR[props.card.type] ?? 'var(--color-gold)')

// 特殊卡牌前缀 → 卡面主题（普通/未注明的前缀沿用默认）
const PREFIX_THEME: Record<
  string,
  { from: string; to: string; border: string; glow: string; tint: string; light?: boolean }
> = {
  'V.': {
    from: '#1E1826',
    to: '#7B4B9A',
    border: 'rgba(184,138,255,0.42)',
    glow: '#B88AFF',
    tint: 'rgba(184,138,255,0.14)',
  },
  'EGO.': {
    from: '#0e3b34',
    to: '#1d6b5a',
    border: '#12466b',
    glow: '#4fd1c5',
    tint: 'rgba(79,209,197,0.14)',
  },
  'DST.': {
    from: '#4A0E0E',
    to: '#B91C1C',
    border: '#5a2a2a',
    glow: '#ef4444',
    tint: 'rgba(185,28,28,0.18)',
  },
  'SHM.': {
    from: '#8B7500',
    to: '#E8A317',
    border: '#a8801f',
    glow: '#FBBF24',
    tint: 'rgba(251,191,36,0.16)',
    light: true,
  },
  'ELIT1.': {
    from: '#0F2733',
    to: '#2D5F8E',
    border: '#3a7d99',
    glow: '#6FC3E0',
    tint: 'rgba(111,195,224,0.14)',
  },
  'ELIT2.': {
    from: '#332106',
    to: '#A06A12',
    border: '#8a6d1e',
    glow: '#E0A83C',
    tint: 'rgba(224,168,60,0.16)',
  },
}
const prefix = computed(() => props.card.prefix?.trim() ?? '')
const theme = computed(() => PREFIX_THEME[prefix.value] ?? null)
const isLight = computed(() => !!theme.value?.light)
/** 卡名染色（二级卡牌）：只作用在卡名文字，类型色不受影响；走 readableColor 保证暗底可读。 */
const nameStyle = computed(() => formatToCss(props.card.nameFormat, isLight.value))

// 属性标签颜色：命中 18 属性词典则用属性色（过暗自动提亮），否则沿用 --glow。
const attrColor = computed(() => {
  const c = pkmTypeColor(props.card.attr ?? '')
  return c ? readableColor(c, isLight.value) : undefined
})

/**
 * 卡面墨色机制：前缀主题的卡面背景是写死的渐变，不随全局换肤变化，
 * 所以卡面上的文字/线条配色也必须跟卡面主题走，而不是跟全局主题走——
 * 否则全局切到浅色主题后，全局的深色文字会落进写死的深色卡面里（2026-10 实测事故）。
 * 无前缀主题的默认卡面，背景用的就是全局 surface token，墨色继续跟全局 token 走（返回空 = 不覆盖）。
 * 浅色卡面（SHM）配深棕色墨色；深色卡面配暖白墨色 + 半透明白线条 + 深色画面区。
 */
const inkVars = computed((): Record<string, string> => {
  if (!theme.value) return {}
  if (theme.value.light)
    return {
      '--c-ink': '#3d2c12',
      '--c-ink-dim': '#4a3818',
      '--c-ink-faint': '#5a441d',
      '--c-line': 'rgba(74, 56, 24, 0.35)',
      '--c-marker': '#7a5a1f',
      '--c-dice-special': '#6b4c1a',
    }
  return {
    '--c-ink': '#f4effa',
    '--c-ink-dim': 'rgba(255, 255, 255, 0.85)',
    '--c-ink-faint': 'rgba(255, 255, 255, 0.62)',
    '--c-line': 'rgba(255, 255, 255, 0.26)',
    '--c-art-bg': 'rgba(0, 0, 0, 0.28)',
  }
})

const refVars = computed(() => refPalette(!!theme.value?.light))

const fullName = computed(
  () => `${props.card.prefix ? props.card.prefix + ' ' : ''}${props.card.name}`,
)

import { extractFlavorEffects } from '@/app/pages/utility/turris/card/cardPresentation'

const hasDice = computed(() => props.card.dice && props.card.dice.length > 0)
const zoneParse = computed(() => parseCardZones(props.card.effects ?? [], props.card.tags ?? []))
// 整行纯风味 → 卡底脚注区；规则行留在效果列表（含行内混排行，原位渲染）
const flavorSplit = computed(() => extractFlavorEffects(zoneParse.value.rest))
const displayEffects = computed(() => flavorSplit.value.rules)
const hasEffects = computed(() => displayEffects.value.some((e) => e.trim()))
const hasFlavors = computed(() => flavorSplit.value.flavors.length > 0)

// 特殊骰子：颜色/下划线取词典「特殊骰子」分区（QOL #17），一颗骰子可挂多个。
const specialDiceMap = useSpecialDiceMap()
const diceSpecialList = (index: number) => diceSpecials(props.card.dice[index] ?? { baseType: '', specialType: '', effects: [] })
</script>

<template>
  <article
    class="sts-card"
    :style="{
      ...inkVars,
      ...refVars,
      '--acc': accent,
      '--glow': theme ? theme.glow : accent,
      '--bg-from': theme ? theme.from : 'var(--color-surface-2)',
      '--bg-to': theme ? theme.to : 'var(--color-surface)',
      '--card-border': theme ? theme.border : 'var(--color-line)',
      '--frame-tint': theme ? theme.tint : 'rgba(201, 165, 60, 0.08)',
      '--card-h': height ? `${height}px` : 'auto',
      /* 卡面关闭风味底色：字号小，淡底损伤可读性（正文页不受影响） */
      '--rt-flavor-cap-bg': 'transparent',
      /* 本主题卡面是固定 px 版式（不做等比缩放），特殊区沿用旧版 12px 基准 */
      '--sz-font-size': '12px',
    }"
  >
    <div class="sts-card__frame">
      <div class="sts-card__cost">{{ card.cost }}</div>

      <div class="sts-card__name">
        <span v-if="card.prefix" class="sts-card__prefix">{{ card.prefix }}</span>
        <span class="sts-card__name-text" :style="nameStyle">{{ card.name || '未命名' }}</span>
      </div>

      <div class="sts-card__art">
        <span class="sts-card__art-type">{{ card.type || '—' }}</span>
        <span v-if="card.attr" class="sts-card__attr" :style="attrColor ? { color: attrColor, borderColor: attrColor } : {}">{{ card.attr }}</span>
        <span v-if="card.tags && card.tags.length" class="sts-card__art-tags">
          <i v-for="t in card.tags" :key="t" class="tag-chip">{{ t }}</i>
        </span>
      </div>

      <SpecialZone
        v-for="(zone, zi) in zoneParse.zones"
        :key="zi"
        :zone="zone"
        :text-component="RenderedText"
        :private-terms="privateTerms"
        :light="isLight"
      />

      <div class="sts-card__body">
        <ul v-if="hasEffects" class="sts-card__effects">
          <li v-for="(eff, i) in displayEffects" :key="i">
            <RenderedText v-if="renderTerms" :text="eff" :private-terms="privateTerms" :on-light="isLight" />
            <template v-else>{{ eff }}</template>
          </li>
        </ul>

        <div v-if="card.hope" class="shi-hop">
          <span class="shi-hop__val">【望】：{{ card.hope.count }}层</span>
          <span class="shi-hop__sep">|</span>
          <span class="shi-hop__val">{{ card.hope.cost }}</span>
          <span class="shi-hop__sep">|</span>
          <span class="shi-hop__val">
            <RenderedText v-if="renderTerms" :text="card.hope.effect" :private-terms="privateTerms" />
            <template v-else>{{ card.hope.effect }}</template>
          </span>
        </div>

        <div v-if="hasDice" class="sts-card__dice">
          <div v-for="(d, i) in card.dice" :key="i" class="dice-item">
            <div class="dice-row">
              <span class="dice-base">{{ d.baseType }}</span>
              <DiceSpecialTag
                v-for="(sp, si) in diceSpecialList(i)"
                :key="si"
                :special="sp"
                :map="specialDiceMap"
                :on-light="isLight"
              />
              <span v-if="diceRangeLabel(d)" class="dice-range">{{ diceRangeLabel(d) }}</span>
            </div>
            <div v-if="diceEffects(d).length" class="dice-effects">
              <div v-for="(eff, j) in diceEffects(d)" :key="j" class="dice-tail">
                <span v-if="eff.trim()" class="dice-effect">
                  <RenderedText v-if="renderTerms" :text="eff" :private-terms="privateTerms" :on-light="isLight" />
                  <template v-else>{{ eff }}</template>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 风味脚注区（2026-11）：整行纯风味从效果列表抽出后在此堆叠，footer 之上 -->
      <div v-if="hasFlavors" class="sts-card__flavor">
        <div v-for="(fv, i) in flavorSplit.flavors" :key="i" class="sts-card__flavor-line">
          <RenderedText v-if="renderTerms" :text="fv" :private-terms="privateTerms" :on-light="isLight" />
          <template v-else>{{ fv }}</template>
        </div>
      </div>

      <div class="sts-card__footer">
        <span class="sts-card__footer-type">{{ card.type }}</span>
        <span class="sts-card__footer-cost">{{ card.cost }} 点 · {{ costLabel }}</span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.sts-card {
  --acc: var(--color-gold);
  --glow: var(--acc);
  --bg-from: var(--color-surface-2);
  --bg-to: var(--color-surface);
  --card-border: var(--color-line);
  --frame-tint: rgba(201, 165, 60, 0.08);
  --card-h: auto;
  /* 卡面本地墨色（默认跟随全局主题 token；有前缀主题时由 inkVars 内联覆盖） */
  --c-ink: var(--color-ink);
  --c-ink-dim: var(--color-ink-dim);
  --c-ink-faint: var(--color-ink-faint);
  --c-line: var(--color-line);
  --c-art-bg: var(--color-bg);
  --c-marker: var(--glow);
  --c-dice-special: var(--glow);
  width: 200px;
  box-sizing: border-box;
}
.sts-card__frame {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: var(--card-h);
  border-radius: 10px;
  border: 1px solid var(--card-border);
  background:
    linear-gradient(160deg, var(--frame-tint), transparent 55%),
    linear-gradient(180deg, var(--bg-from), var(--bg-to));
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.35),
    0 8px 22px rgba(0, 0, 0, 0.35);
  overflow: hidden;
  padding: 34px 12px 10px;
}
.sts-card__cost {
  position: absolute;
  top: 6px;
  left: 6px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 15px;
  color: #1b1408;
  background: radial-gradient(circle at 35% 30%, #ffe9a8, var(--color-gold) 60%, #8a6d1e);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
}
.sts-card__name {
  position: absolute;
  top: 10px;
  left: 40px;
  right: 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 18px;
}
.sts-card__prefix {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--glow);
  letter-spacing: 0.05em;
}
.sts-card__name-text {
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: 13px;
  color: var(--c-ink);
  line-height: 1.2;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.sts-card__art {
  height: 92px;
  margin: 4px 0 10px;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background:
    radial-gradient(circle at 50% 20%, color-mix(in srgb, var(--glow) 40%, transparent), transparent 70%),
    var(--c-art-bg);
  border: 1px solid var(--c-line);
}
.sts-card__art-type {
  font-family: var(--font-kai);
  font-size: 20px;
  color: var(--glow);
  font-weight: 600;
}
.sts-card__attr {
  font-size: 11px;
  font-weight: 700;
  color: var(--glow);
  border: 1px solid var(--glow);
  border-radius: 999px;
  padding: 1px 8px;
  letter-spacing: 0.08em;
}
.sts-card__art-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: center;
  max-width: 90%;
}
.tag-chip {
  font-style: normal;
  font-size: 10px;
  color: var(--c-ink-dim);
  border: 1px solid var(--c-line);
  border-radius: 999px;
  padding: 1px 6px;
  white-space: nowrap;
}
.sts-card__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--c-ink-dim);
}
.sts-card__effects {
  margin: 0;
  padding: 0 2px 0 14px;
}
.sts-card__effects li {
  white-space: pre-wrap;
}
.sts-card__effects li::marker {
  color: var(--c-marker);
}
.sts-card__flavor {
  border-top: 1px dashed var(--c-line);
  padding-top: 5px;
  margin-top: 2px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sts-card__flavor-line {
  font-size: 10px;
  font-style: italic;
  opacity: 0.88;
  line-height: 1.4;
  color: var(--ref-quote, var(--rt-ref-quote));
  white-space: pre-wrap;
}
.shi-hop {
  display: block;
  background: rgba(20, 14, 6, 0.85);
  border: 1px solid rgba(251, 191, 36, 0.3);
  border-radius: 6px;
  padding: 6px 8px;
  margin: 2px 0;
  color: var(--glow);
  font-size: 10.5px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.shi-hop__sep {
  margin: 0 4px;
  opacity: 0.7;
}
.sts-card__dice {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dice-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px dashed var(--c-line);
  border-radius: 6px;
  padding: 4px 6px;
}
.dice-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
.dice-base {
  font-weight: 700;
  color: var(--c-ink);
}
/* 特殊骰子的颜色/下划线改由 DiceSpecialTag 取词典格式（QOL #17），
   这里只管间距 —— 多个特殊骰子并排时用 flex gap，不再靠 margin。 */
.dice-row > .dice-special + .dice-special {
  margin-left: 4px;
}
.dice-range {
  font-family: var(--font-display);
  color: var(--c-ink);
}
.dice-effects {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dice-tail {
  display: block;
}
.dice-effect {
  color: var(--c-ink-faint);
}
.sts-card__footer {
  margin-top: 10px;
  padding-top: 6px;
  border-top: 1px solid var(--c-line);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 10px;
  color: var(--c-ink-faint);
}
.sts-card__footer-type {
  color: var(--glow);
  font-weight: 600;
}
</style>
