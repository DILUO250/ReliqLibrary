<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { BattleCard } from '@rtl/shared'
import { diceEffects, diceRangeLabel, diceSpecials, parseCardZones, splitFieldName } from '@rtl/shared'
import RenderedText from '../../terms/RenderedText.vue'
import SpecialZone from '@/app/pages/utility/turris/card/SpecialZone.vue'
import CardIcon from '@/app/pages/utility/turris/card/CardIcon.vue'
import DiceSpecialTag from '@/app/pages/utility/turris/terms/DiceSpecialTag.vue'
import { dieIcon, extractFlavorEffects, presentEffect, resolveCardVisual } from '@/app/pages/utility/turris/card/cardPresentation'
import { formatToCss, readableColor } from '@/features/turris/terms/core/format'
import { useSpecialDiceMap } from '@/features/turris/terms/useSpecialDice'
import { useFieldRegistry } from '@/features/turris/fields/registry'
import { useTermsStore } from '@/features/turris/store/terms'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import '@/app/pages/repentance/turris/card/expressionist/expressionist.css'

const props = withDefaults(defineProps<{
  card: BattleCard
  source?: string
  width?: number
  costLabel?: string
  renderTerms?: boolean
  privateTerms?: PrivateTerm[]
}>(), { source: 'undefined', width: 300, costLabel: '光芒', renderTerms: true })

const root = ref<HTMLElement | null>(null)
const main = ref<HTMLElement | null>(null)
const stub = ref<HTMLElement | null>(null)
const scale = ref(1)
const visual = computed(() => resolveCardVisual(props.card))
const zoneParse = computed(() => parseCardZones(props.card.effects ?? [], props.card.tags ?? []))
const flavorSplit = computed(() => extractFlavorEffects(zoneParse.value.rest))
const rules = computed(() => flavorSplit.value.rules.filter((line) => line.trim()))
const nameStyle = computed(() => formatToCss(props.card.nameFormat, true))
const nameInk = computed(() => props.card.nameFormat?.color ? readableColor(props.card.nameFormat.color, true) : 'var(--ticket-accent)')
const source = computed(() => props.source ?? 'undefined')
const { fieldNames, ensureFields } = useFieldRegistry()
void ensureFields()
const displayName = computed(() => {
  const split = splitFieldName(props.card.name || '', fieldNames.value)
  return split.split ? split.name : props.card.name || '未命名'
})
const specialDiceMap = useSpecialDiceMap()
const termsStore = useTermsStore()
const rootStyle = computed(() => ({
  width: `${props.width}px`,
  fontSize: `${(props.width / 300) * 12}px`,
  '--ticket-name-ink': nameInk.value,
  '--ticket-scale': scale.value,
}))

function visibleEffects(index: number): string[] {
  return diceEffects(props.card.dice[index] ?? { baseType: '', specialType: '', effects: [] }).filter((effect) => effect.trim())
}

async function fit(): Promise<void> {
  await nextTick()
  const el = root.value
  const mainEl = main.value
  const stubEl = stub.value
  if (!el || !mainEl || !stubEl) return
  el.classList.add('is-measuring')
  scale.value = 1
  delete el.dataset.ticketOverflow
  const over = () => Math.max(mainEl.scrollHeight - mainEl.clientHeight, stubEl.scrollHeight - stubEl.clientHeight)
  let next = 1
  for (let index = 0; index < 7 && over() > 0.5; index += 1) {
    const ratio = Math.min(mainEl.clientHeight / mainEl.scrollHeight, stubEl.clientHeight / stubEl.scrollHeight)
    next = Math.max(0.72, next * ratio * 0.985)
    scale.value = next
    await nextTick()
    if (next <= 0.72) break
  }
  if (over() > 0.5) el.dataset.ticketOverflow = String(Math.ceil(over()))
  el.classList.remove('is-measuring')
}

onMounted(() => {
  void fit()
  void document.fonts?.ready.then(() => void fit())
})
watch(() => [props.card, props.width, props.privateTerms, termsStore.loaded], () => void fit(), { deep: true, flush: 'post' })
</script>

<template>
  <article ref="root" class="ticket-master expressionist-ticket" :class="visual.typeClass" :style="rootStyle">
    <div ref="main" class="ticket-main">
      <div class="ticket-head">
        <div class="ticket-stamp"><CardIcon :name="visual.typeClass" /></div>
        <div class="ticket-title">
          <div class="ticket-no">SUB. CARD · {{ card.type || '未分类' }}</div>
          <div class="ticket-name" :style="nameStyle">{{ displayName }}</div>
        </div>
      </div>
      <div class="ticket-source"><span>衍生卡牌</span><b>{{ source }}</b></div>
      <div class="ticket-meta">
        <b>{{ card.prefix || '常规' }}</b>
        <span v-if="card.attr">{{ card.attr }}</span>
        <span v-for="(tag, index) in card.tags" :key="index">{{ tag }}</span>
      </div>
      <div class="ticket-effects">
        <template v-if="rules.length">
          <div v-for="(effect, index) in rules" :key="index" class="ticket-effect" :class="{ 'no-key': !presentEffect(effect).trigger }">
            <span v-if="presentEffect(effect).trigger" class="ticket-trigger">{{ presentEffect(effect).trigger }}</span>
            <span class="ticket-body">
              <RenderedText v-if="renderTerms" :text="presentEffect(effect).content" :private-terms="privateTerms" :on-light="true" term-marker />
              <template v-else>{{ presentEffect(effect).content }}</template>
            </span>
          </div>
        </template>
        <div v-else class="ticket-empty">无独立卡效 · 以撕根记录结算</div>
      </div>
      <SpecialZone
        v-for="(zone, index) in zoneParse.zones"
        :key="index"
        :zone="zone"
        :text-component="RenderedText"
        :private-terms="privateTerms"
        light
        term-marker
      />
      <div v-if="flavorSplit.flavors.length" class="ticket-flavor">
        <template v-for="(line, index) in flavorSplit.flavors" :key="index">
          <RenderedText v-if="renderTerms" :text="line" :private-terms="privateTerms" :on-light="true" />
          <template v-else>{{ line }}</template>
        </template>
      </div>
    </div>
    <aside ref="stub" class="ticket-stub">
      <div class="ticket-cost"><b>{{ card.cost }}</b><small>{{ costLabel }}</small></div>
      <div class="ticket-stub-label">结算联</div>
      <template v-if="card.dice.length">
        <div v-for="(die, index) in card.dice" :key="index" class="ticket-die">
          <div class="ticket-die-top"><span><CardIcon :name="dieIcon(die.baseType)" /></span><b>{{ diceRangeLabel(die) || '—' }}</b></div>
          <small>{{ die.baseType || '未设骰子' }}</small>
          <div v-if="diceSpecials(die).length" class="ticket-die-specials">
            <DiceSpecialTag v-for="(special, specialIndex) in diceSpecials(die)" :key="specialIndex" :special="special" :map="specialDiceMap" on-light />
          </div>
          <div v-if="visibleEffects(index).length" class="ticket-die-effects">
            <div v-for="(effect, effectIndex) in visibleEffects(index)" :key="effectIndex">
              <RenderedText v-if="renderTerms" :text="effect" :private-terms="privateTerms" :on-light="true" term-marker />
              <template v-else>{{ effect }}</template>
            </div>
          </div>
        </div>
      </template>
      <div v-else class="ticket-no-dice">无数值骰</div>
      <div class="ticket-stub-end">RTL · DERIVED</div>
    </aside>
  </article>
</template>

<style scoped>
.ticket-master {
  --ticket-accent:#9b3f35; --ticket-range:#7a2f27;
  position:relative; display:grid; grid-template-columns:minmax(0,1fr) 7.4em; height:22em; min-height:0;
  color:#2d2821; background:#eee3cb; border:0; border-radius:.28em; overflow:hidden; isolation:isolate;
  font-family:var(--font-sans); line-height:1.5;
  box-shadow:0 .9em 1.8em rgba(0,0,0,.34),0 .15em .2em rgba(0,0,0,.28),inset 0 0 0 1px rgba(86,60,35,.2);
}
.ticket-master::before {
  content:''; position:absolute; inset:0; z-index:-1; pointer-events:none;
  background-image:repeating-linear-gradient(0deg,transparent 0 1.3em,rgba(74,52,31,.045) 1.3em calc(1.3em + 1px)),url('/art/turris/card-materials/shared/paper-grain.svg'),linear-gradient(115deg,rgba(255,255,255,.35),transparent 45%,rgba(90,58,30,.08));
  background-blend-mode:normal,soft-light,normal;
}
.ticket-master.melee { --ticket-accent:#9b3f35;--ticket-range:#7a2f27; }
.ticket-master.ranged { --ticket-accent:#376f78;--ticket-range:#285c64; }
.ticket-master.spell { --ticket-accent:#735a86;--ticket-range:#5c456e; }
.ticket-master.preempt { --ticket-accent:#9a573b;--ticket-range:#79432e; }
.ticket-master.ability { --ticket-accent:#8a702d;--ticket-range:#6c5722; }
.ticket-master.guard { --ticket-accent:#4e6f7d;--ticket-range:#3d5a65; }
.ticket-master.aoe { --ticket-accent:#a06037;--ticket-range:#7e4c2c; }
.ticket-master.equip { --ticket-accent:#766748;--ticket-range:#5d5038; }
.ticket-master.change { --ticket-accent:#52765e;--ticket-range:#405d4a; }
.ticket-master.heal { --ticket-accent:#43816f;--ticket-range:#336557; }
.ticket-master.status { --ticket-accent:#766f60;--ticket-range:#5d574b; }
.ticket-master.curse { --ticket-accent:#79537d;--ticket-range:#5e3f63; }
.ticket-main { position:relative; display:grid; gap:.48em; align-content:start; min-width:0; padding:.85em .85em .75em; font-size:calc(1em * var(--ticket-scale,1)); }
.ticket-head { display:grid; grid-template-columns:auto minmax(0,1fr); gap:.65em; align-items:center; }
.ticket-stamp { width:3.15em; height:3.15em; display:grid; place-items:center; padding:.43em; color:var(--ticket-accent); border:2px solid var(--ticket-accent); border-radius:.35em; transform:rotate(-4deg); background:color-mix(in srgb,var(--ticket-accent) 6%,transparent); box-shadow:inset 0 0 0 1px rgba(255,255,255,.25); opacity:.9; }
.ticket-stamp svg { width:100%; height:100%; }
.ticket-title { min-width:0; }
.ticket-no { color:var(--ticket-name-ink,var(--ticket-accent)); font:700 .58em var(--font-display); letter-spacing:.16em; }
.ticket-name { font-family:var(--font-serif); font-size:1.42em; font-weight:600; line-height:1.2; letter-spacing:1px; overflow-wrap:anywhere; }
.ticket-source { display:flex; align-items:baseline; gap:.45em; min-width:0; padding-bottom:.35em; color:#736856; border-bottom:1px solid rgba(70,50,30,.22); font-size:.62em; }
.ticket-source span { flex:none; color:var(--ticket-name-ink,var(--ticket-accent)); letter-spacing:.1em; }
.ticket-source b { min-width:0; font-weight:500; overflow-wrap:anywhere; }
.ticket-meta { display:flex; gap:.32em; flex-wrap:wrap; align-items:center; color:#6e6251; font-size:.68em; }
.ticket-meta b { color:#302920; letter-spacing:.08em; }
.ticket-meta span { padding:.01em .32em; border-bottom:1px dotted rgba(70,50,30,.35); }
.ticket-effects { display:grid; gap:0; padding:.1em; }
.ticket-effect { display:grid; grid-template-columns:4.5em minmax(0,1fr); gap:.45em; padding:.3em 0; border-bottom:1px dotted rgba(70,50,30,.18); font-size:.86em; line-height:1.5; }
.ticket-effect:last-child { border-bottom:0; }
.ticket-effect.no-key .ticket-body { grid-column:1/-1; }
.ticket-trigger { color:var(--ticket-accent); font-size:.84em; font-weight:700; white-space:nowrap; }
.ticket-body { min-width:0; white-space:pre-wrap; overflow-wrap:anywhere; }
.ticket-empty { padding:.5em 0; color:#857965; font-size:.7em; font-style:italic; }
.ticket-flavor { padding-top:.35em; color:#7d7266; border-top:1px dotted rgba(70,50,30,.24); font-size:.7em; font-style:italic; line-height:1.45; }
.ticket-stub { position:relative; display:grid; gap:.28em; align-content:start; min-width:0; padding:.85em .55em .7em .8em; background:rgba(115,84,48,.09); border-left:2px dashed rgba(70,50,30,.3); font-size:calc(1em * var(--ticket-scale,1)); box-shadow:inset .25em 0 .45em -.3em rgba(57,39,23,.5); }
.ticket-stub::before,.ticket-stub::after { content:''; position:absolute; left:-.7em; width:1.2em; height:1.2em; background:var(--studio-bg,#17150f); border-radius:50%; box-shadow:inset .12em 0 .16em rgba(0,0,0,.25); }
.ticket-stub::before { top:-.62em; }
.ticket-stub::after { bottom:-.62em; }
.ticket-master.is-measuring .ticket-stub::before,.ticket-master.is-measuring .ticket-stub::after { display:none; }
.ticket-cost { justify-self:center; width:3.15em; height:3.15em; display:grid; place-items:center; align-content:center; color:#f1e5ce; background:radial-gradient(circle at 35% 26%,color-mix(in srgb,var(--ticket-accent) 70%,#fff),var(--ticket-accent) 58%,color-mix(in srgb,var(--ticket-accent) 75%,#21150f)); border:1px solid color-mix(in srgb,var(--ticket-accent) 72%,#f4dfae); border-radius:50%; box-shadow:0 .15em .22em rgba(52,32,19,.3),inset 0 1px 1px rgba(255,255,255,.25),inset 0 -.14em .22em rgba(0,0,0,.18); }
.ticket-cost b { font:600 1.5em Georgia,serif; line-height:1; }
.ticket-cost small { margin-top:.15em; font-size:.52em; letter-spacing:.08em; }
.ticket-stub-label { color:var(--ticket-accent); font-size:.52em; letter-spacing:.18em; text-align:center; }
.ticket-die { display:grid; justify-items:center; gap:.1em; padding:.34em .05em; border-bottom:1px dotted rgba(70,50,30,.26); text-align:center; }
.ticket-die-top { display:flex; align-items:center; justify-content:center; gap:.28em; }
.ticket-die-top > span { width:1.35em; height:1.35em; color:var(--ticket-accent); }
.ticket-die-top > span svg { width:100%; height:100%; }
.ticket-die-top b { color:var(--ticket-range); font:600 1.12em Georgia,serif; font-variant-numeric:tabular-nums; white-space:nowrap; }
.ticket-die > small { color:#736654; font-size:.58em; line-height:1.25; overflow-wrap:anywhere; }
.ticket-die-specials { font-size:.6em; line-height:1.25; }
.ticket-die-effects { display:grid; gap:.15em; color:#675b49; font-size:.6em; font-style:normal; line-height:1.32; overflow-wrap:anywhere; }
.ticket-no-dice { padding:1em 0; color:#837763; font-size:.62em; text-align:center; }
.ticket-stub-end { margin-top:.35em; color:#8d7e68; font:600 .46em Georgia,serif; letter-spacing:.12em; text-align:center; }
.ticket-master :deep(.sz) { font-size:.8em; }
@media (max-width:480px) { .ticket-master { grid-template-columns:minmax(0,1fr) 7em; } }
</style>
