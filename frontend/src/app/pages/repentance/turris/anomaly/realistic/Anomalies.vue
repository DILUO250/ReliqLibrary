<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AnomalyEntity, BattleCard, Mechanism } from '@rtl/shared'
import { parseAnomalySheet } from '@rtl/shared'
import RenderedText from '../../terms/RenderedText.vue'
import TermMarkIcon from '@/app/pages/utility/turris/terms/TermMarkIcon.vue'
import FieldText from '@/features/turris/fields/FieldText.vue'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { privateTermsFromMechanisms } from '@/features/turris/terms/privateTerms'
import { formatToCss } from '@/features/turris/terms/core/format'
import ResponsiveVisualCard from '../../card/shared/ResponsiveVisualCard.vue'
import CardHoverPreview from '@/app/pages/utility/turris/card/CardHoverPreview.vue'
import CardCarousel from '@/app/pages/utility/turris/card/CardCarousel.vue'
import CarouselNav from '@/app/pages/utility/turris/card/CarouselNav.vue'
import { useCarousel } from '@/app/pages/utility/turris/card/useCarousel'
import Modal from '@/app/pages/utility/shared/Modal.vue'
import { useSurfaceLight } from '../../layout/useSurfaceLight'
import { miniCardComponent, secondaryCardComponent } from '@/app/theme/resolve'
import '@/app/pages/repentance/turris/card/expressionist/expressionist.css'
import EmotionSigil from './EmotionSigil.vue'
import { entityColor, parseEmotionCost } from './emotion'

const props = withDefaults(defineProps<{ entities: AnomalyEntity[]; floorLabel: string; variant?: 'realistic' | 'expressionist'; selectedId?: number | null }>(), { variant: 'realistic', selectedId: null })
const emit = defineEmits<{ create: []; edit: [entity: AnomalyEntity]; 'update:selectedId': [number | null] }>()
const MiniCard = computed(() => miniCardComponent(props.variant))
const SecondaryCard = computed(() => secondaryCardComponent(props.variant))
const query = ref('')
const selectedId = computed({
  get: () => props.selectedId ?? props.entities[0]?.id ?? null,
  set: (value: number | null) => emit('update:selectedId', value),
})
const workspace = ref<'pages' | 'ego'>('pages')
const { onLight } = useSurfaceLight()
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase()
  return !q ? props.entities : props.entities.filter((entity) => `${entity.code} ${entity.name}`.toLocaleLowerCase().includes(q))
})
const current = computed(() => props.entities.find((entity) => entity.id === selectedId.value) ?? props.entities[0] ?? null)
const currentSheet = computed(() => current.value ? parseAnomalySheet(current.value.sheet) : null)
const privateTerms = computed<PrivateTerm[]>(() => {
  const list: PrivateTerm[] = []
  for (const page of currentSheet.value?.pages ?? []) list.push(...privateTermsFromMechanisms(page.mechanisms))
  return list
})
const currentColor = computed(() => entityColor(current.value?.name ?? ''))
const currentCode = computed(() => current.value?.code || `RTL-A${String(current.value?.id ?? 0).padStart(3, '0')}`)
const egoCards = computed(() => currentSheet.value?.egoCards ?? [])
const egoNav = useCarousel(() => egoCards.value.length)
const egoCurrentName = computed(() => egoCards.value[egoNav.index.value]?.name ?? '未命名')
const egoSection = ref<HTMLElement | null>(null)
const egoWidth = ref(300)
function fitEgoCard(): void {
  const availableHeight = Math.max(420, window.innerHeight - 32)
  const sectionWidth = egoSection.value?.clientWidth ?? 720
  const availableWidth = window.innerWidth > 800 ? Math.max(220, sectionWidth - 220) : sectionWidth
  egoWidth.value = Math.round(Math.min(360, availableHeight / 1.91, availableWidth))
}
function scheduleEgoFit(): void {
  void nextTick(fitEgoCard)
}
onMounted(() => {
  scheduleEgoFit()
  window.addEventListener('resize', scheduleEgoFit)
})
onBeforeUnmount(() => window.removeEventListener('resize', scheduleEgoFit))
watch(current, () => {
  egoNav.reset()
  workspace.value = 'pages'
})
watch(workspace, scheduleEgoFit)

const hover = ref<{ card: BattleCard; x: number; y: number; source: string } | null>(null)
const hoverEnabled = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches !== false
let hoverTimer: number | undefined
const HOVER_DELAY = 140
const zoom = ref<{ card: BattleCard; pageName: string; width: number } | null>(null)
function sourceFor(pageName: string): string {
  return `${current.value?.name || '未命名'} / ${pageName || '未命名书页'}`
}
function openZoom(card: BattleCard, pageName: string): void {
  hoverEnd()
  zoom.value = { card, pageName, width: Math.max(240, Math.min(360, window.innerWidth - 96)) }
}
function hoverStart(card: BattleCard, x: number, y: number, source: string): void {
  if (!hoverEnabled) return
  window.clearTimeout(hoverTimer)
  hoverTimer = window.setTimeout(() => { hover.value = { card, x, y, source } }, HOVER_DELAY)
}
function hoverMove(x: number, y: number): void {
  if (hover.value) {
    hover.value.x = x
    hover.value.y = y
  }
}
function hoverEnd(): void {
  window.clearTimeout(hoverTimer)
  hover.value = null
}
function hoverFocus(card: BattleCard, event: FocusEvent, source: string): void {
  const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect()
  if (!rect) return
  hoverStart(card, rect.right, rect.top + rect.height / 2, source)
}
onBeforeUnmount(() => window.clearTimeout(hoverTimer))
watch(() => props.entities, (entities) => {
  if (!entities.some((entity) => entity.id === selectedId.value)) selectedId.value = entities[0]?.id ?? null
}, { immediate: true })
function mechNameStyle(mechanism: Mechanism): Record<string, string> {
  return formatToCss(mechanism.format ?? { color: '#e6c15a', bold: false, italic: false, underline: 'none' }, true)
}
function pageCount(entity: AnomalyEntity): number {
  return parseAnomalySheet(entity.sheet)?.pages.length ?? 0
}
function glyphRadius(entity: AnomalyEntity): number {
  return 10 + entity.id % 4 * 2
}
</script>

<template>
  <div class="anomaly-browser" :class="{ 'expressionist-anomaly': variant === 'expressionist' }">
    <aside class="anomaly-rail" aria-label="异常实体索引">
      <div class="anomaly-rail-head"><span>SCL / CONTAINMENT</span><b>异常编目 <i>{{ entities.length }}</i></b></div>
      <label class="anomaly-search"><span>⌕</span><input v-model="query" type="search" placeholder="检索编号或名称" /></label>
      <nav>
        <button v-for="entity in filtered" :key="entity.id" type="button" :class="{ active: current?.id === entity.id }" :aria-pressed="current?.id === entity.id" @click="selectedId = entity.id">
          <span>{{ entity.code || 'SCL-未编号' }}</span><b>&lt;{{ entity.name || '未命名' }}&gt;</b><i>{{ String(pageCount(entity)).padStart(2, '0') }}</i>
        </button>
        <p v-if="!filtered.length" class="entity-no-result">没有匹配的异常档案</p>
      </nav>
      <button type="button" class="entity-create" @click="emit('create')">＋ 新建异常档案</button>
    </aside>

    <div v-if="current" class="anomaly-file" :style="{ '--entity-color': currentColor }">
      <header class="anomaly-file-head">
        <div class="observation-window">
          <svg viewBox="0 0 120 120" aria-hidden="true"><path class="glyph-frame" d="M60 4 113 96 7 96Z" /><path class="glyph-line" d="M60 19v79M24 88h72M38 66l22-28 22 28M45 82l15-18 15 18" /><circle class="glyph-eye" cx="60" cy="66" :r="glyphRadius(current)" /><circle class="glyph-core" cx="60" cy="66" r="3" /><path class="glyph-tear" d="M13 102h30m34 0h30M60 4v13" /></svg>
          <span>OBSERVATION / 图像未归档</span>
        </div>
        <div class="anomaly-title"><span>{{ currentCode }} · ANOMALOUS ENTITY</span><h2>&lt;{{ current.name || '未命名' }}&gt;</h2><p>{{ floorLabel }} · 情感书页与异想体 EGO 档案</p><div><b>情感书页 {{ currentSheet?.pages.length ?? 0 }}</b><b>EGO {{ currentSheet?.egoCards.length ?? 0 }}</b><button type="button" @click="emit('edit', current)">编辑实体</button></div></div>
      </header>
      <div class="anomaly-warning"><span>档案阅读协议</span><i></i><p>书页效果保留原始编目文本；私人机制随所属实体一同阅读。</p></div>
      <div class="anomaly-workspaces" role="tablist" aria-label="异常档案工作区">
        <button type="button" role="tab" :aria-selected="workspace === 'pages'" :class="{ active: workspace === 'pages' }" @click="workspace = 'pages'">情感书页 <b>{{ currentSheet?.pages.length ?? 0 }}</b></button>
        <button type="button" role="tab" :aria-selected="workspace === 'ego'" :class="{ active: workspace === 'ego' }" @click="workspace = 'ego'">EGO 档案 <b>{{ egoCards.length }}</b></button>
      </div>

      <section v-if="workspace === 'pages'" class="emotion-workspace">
        <article v-for="(page, index) in currentSheet?.pages ?? []" :key="`${current.id}-page-${index}`" class="emotion-page" :class="[parseEmotionCost(page.cost).kind, { 'expressionist-anomaly-page': variant === 'expressionist' }]">
          <div class="anomaly-contamination" aria-hidden="true" />
          <header class="emotion-archive-head"><span>{{ currentCode }} <i>· EMOTIONAL PAGE</i></span><b>书页 {{ String(index + 1).padStart(2, '0') }}</b></header>
          <div class="emotion-layout">
            <aside class="emotion-identity">
              <EmotionSigil :cost="page.cost" />
              <div class="emotion-entity-label">异常实体</div>
              <h2>{{ current.name }}</h2>
              <div class="anomaly-cost"><small>{{ parseEmotionCost(page.cost).caption }}</small><b>{{ parseEmotionCost(page.cost).label }}</b></div>
              <div class="anomaly-seal">馆藏签发<br><b>RTL</b></div>
            </aside>
            <main class="emotion-rules">
              <div class="anomaly-kicker">异常实体书页 / RULE MASTER</div>
              <h1><FieldText mode="name" :text="page.name || '未命名书页'" /></h1>
              <section class="emotion-effect"><h3>书页效果</h3><div><RenderedText :text="page.effect" :private-terms="privateTerms" :on-light="true" term-marker /></div></section>
              <section v-if="page.mechanisms.length" class="emotion-mechanisms">
                <h3>私人机制 · {{ page.mechanisms.length }}</h3>
                <div v-for="(mechanism, mechanismIndex) in page.mechanisms" :key="mechanismIndex" class="emotion-mechanism">
                  <div class="emotion-mechanism-name"><TermMarkIcon :emoji="mechanism.emoji" dot-char="▪" /><b :style="mechNameStyle(mechanism)"><FieldText mode="name" :text="mechanism.name" :stamp-scale="0.76" /></b><small v-if="mechanism.stack">{{ mechanism.stack }} 层</small><i v-if="mechanism.type">{{ mechanism.type }}</i></div>
                  <div class="emotion-mechanism-desc"><RenderedText :text="mechanism.desc" :private-terms="privateTerms" :on-light="true" term-marker /></div>
                </div>
              </section>
            </main>
            <aside class="emotion-derivatives">
              <div class="emotion-derivatives-head"><span>衍生票根</span><b>{{ String(page.cards?.length ?? 0).padStart(2, '0') }}</b></div>
              <div v-if="page.cards?.length" class="emotion-ticket-list">
                <button
                  v-for="(card, cardIndex) in page.cards"
                  :key="cardIndex"
                  type="button"
                  class="emotion-ticket"
                  :aria-label="`查看卡牌 ${card.name || '未命名'} 的原尺寸`"
                  @click="openZoom(card, page.name)"
                  @pointerenter="hoverStart(card, $event.clientX, $event.clientY, sourceFor(page.name))"
                  @pointermove="hoverMove($event.clientX, $event.clientY)"
                  @pointerleave="hoverEnd()"
                  @focus="hoverFocus(card, $event, sourceFor(page.name))"
                  @blur="hoverEnd()"
                ><MiniCard :card="card" :source="sourceFor(page.name)" /></button>
              </div>
              <div v-else class="emotion-no-ticket">本页无衍生票根</div>
              <div class="emotion-issue-note">从母页签出的规则凭证<br>与二级卡共用同一来源编号</div>
            </aside>
          </div>
          <footer class="emotion-foot"><span>RELIQUIARUM · CONTAINMENT ARCHIVE</span><span>{{ currentCode }} / {{ String(index + 1).padStart(2, '0') }}</span></footer>
        </article>
        <div v-if="!currentSheet?.pages.length" class="anomaly-empty">尚未收录情感书页</div>
      </section>

      <section v-else ref="egoSection" class="ego-workspace">
        <div class="anomaly-section-title">
          <span>Ⅱ</span><h3>EGO 档案</h3>
          <CarouselNav :index="egoNav.index.value" :count="egoCards.length" @prev="egoNav.prev" @next="egoNav.next" />
        </div>
        <p class="sr-only" aria-live="polite">第 {{ Math.min(egoNav.index.value + 1, egoCards.length) }} 张，共 {{ egoCards.length }} 张：{{ egoCurrentName }}</p>
        <CardCarousel v-if="egoCards.length" :index="egoNav.index.value" :count="egoCards.length" tabindex="0" @keydown.left.prevent="egoNav.prev" @keydown.right.prevent="egoNav.next">
          <template #default="{ index }">
            <article class="ego-file">
              <div class="ego-card-frame" :style="{ width: `${egoWidth}px` }"><ResponsiveVisualCard v-if="egoCards[index]" :card="egoCards[index]!" :private-terms="privateTerms" :finish="variant" /></div>
              <footer v-if="egoCards[index]?.egoPassive && (egoCards[index]!.egoPassive!.name || egoCards[index]!.egoPassive!.effect)">
                <span>EGO 被动</span><b><FieldText mode="name" :text="egoCards[index]!.egoPassive!.name" :stamp-scale="0.76" /></b>
                <p><RenderedText :text="egoCards[index]!.egoPassive!.effect" :private-terms="privateTerms" :on-light="onLight" term-marker /></p>
              </footer>
            </article>
          </template>
        </CardCarousel>
        <div v-if="!egoCards.length" class="anomaly-empty">尚未收录 EGO 卡牌</div>
      </section>
    </div>
    <div v-else class="anomaly-file anomaly-file--empty"><span>∅</span><h2>本楼层暂无异常档案</h2><p>新建异常实体后，可在这里查阅情感书页与 EGO。</p><button type="button" @click="emit('create')">＋ 新建异常档案</button></div>

    <Teleport to="body">
      <Modal v-if="zoom" :title="`卡牌 · ${zoom.card.name || '未命名'}`" @close="zoom = null">
        <div class="zoom-card"><SecondaryCard :card="zoom.card" :source="sourceFor(zoom.pageName)" :width="zoom.width" :private-terms="privateTerms" /></div>
        <p class="zoom-card__hint">所属书页：{{ zoom.pageName }}</p>
      </Modal>
    </Teleport>
    <CardHoverPreview v-if="hover" :card="hover.card" :x="hover.x" :y="hover.y" :private-terms="privateTerms" :finish="variant" secondary :source="hover.source" />
  </div>
</template>

<style scoped>
.anomaly-browser { --gold:var(--color-gold); display:grid; grid-template-columns:minmax(10rem,12rem) minmax(0,1fr); min-height:42rem; background:var(--color-bg); }
.anomaly-rail { min-width:0; display:flex; flex-direction:column; border-right:1px solid var(--molten-line); background:linear-gradient(180deg,var(--color-surface-2),var(--color-bg)); }
.anomaly-rail-head { padding:.9rem .8rem .7rem; border-bottom:1px solid var(--molten-line); }
.anomaly-rail-head > span { color:var(--molten-red-bright); font:.46rem var(--font-display); letter-spacing:.12em; }
.anomaly-rail-head > b { display:flex; justify-content:space-between; margin-top:.25rem; font:600 .78rem var(--font-serif); }
.anomaly-rail-head i { color:var(--color-ink-faint); font:.6rem var(--font-display); font-style:normal; }
.anomaly-search { display:flex; align-items:center; margin:.65rem .65rem .45rem; border:1px solid var(--molten-line); background:var(--color-surface); color:var(--color-ink-faint); }
.anomaly-search span { padding-left:.45rem; }
.anomaly-search input { width:100%; min-width:0; padding:.45rem; border:0; outline:0; background:transparent; color:var(--color-ink); font-size:.58rem; }
.anomaly-rail nav { max-height:39rem; overflow:auto; scrollbar-width:thin; scrollbar-color:var(--molten-red) var(--color-bg); }
.anomaly-rail nav button { position:relative; width:100%; display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.1rem .4rem; padding:.6rem .7rem; text-align:left; border:0; border-bottom:1px solid var(--molten-line); background:transparent; color:var(--color-ink-dim); cursor:pointer; }
.anomaly-rail nav button > span { grid-column:1/-1; color:var(--color-ink-faint); font:.45rem var(--font-display); overflow-wrap:anywhere; }
.anomaly-rail nav button > b { min-width:0; font:500 .65rem var(--font-serif); overflow-wrap:anywhere; }
.anomaly-rail nav button > i { color:var(--color-ink-faint); font:.48rem var(--font-display); font-style:normal; }
.anomaly-rail nav button.active { background:var(--molten-red); color:var(--on-accent); }
.entity-create { margin:auto .65rem .65rem; padding:.5rem; border:1px solid var(--molten-line); background:transparent; color:var(--molten-red-bright); font-size:.58rem; cursor:pointer; }
.entity-no-result { padding:1rem; color:var(--color-ink-faint); font-size:.58rem; }
.anomaly-file { position:relative; min-width:0; background:var(--color-surface); }
.anomaly-file-head { position:relative; display:grid; grid-template-columns:minmax(8rem,10rem) minmax(0,1fr); min-height:11rem; border-bottom:1px solid var(--molten-line); background:linear-gradient(105deg,color-mix(in srgb,var(--molten-red) 8%,var(--color-surface-2)),var(--color-surface) 60%); }
.observation-window { display:grid; place-items:center; align-content:center; gap:.4rem; margin:1rem; border:1px solid var(--molten-line); background:var(--molten-dark); color:var(--molten-red-bright); }
.observation-window svg { width:min(7rem,80%); height:auto; }
.observation-window > span { color:var(--molten-muted); font:.38rem var(--font-display); }
.glyph-frame,.glyph-line,.glyph-tear { fill:none; stroke:currentColor; stroke-width:1; }
.glyph-line { opacity:.4; }.glyph-eye { fill:none; stroke:currentColor; stroke-width:1.4; }.glyph-core { fill:currentColor; }.glyph-tear { opacity:.6; }
.anomaly-title { align-self:center; min-width:0; padding:1rem 1rem 1rem 0; }
.anomaly-title > span { color:var(--molten-red-bright); font:.5rem var(--font-display); letter-spacing:.1em; }
.anomaly-title h2 { margin:.35rem 0; font:600 clamp(1.3rem,2.3vw,1.9rem) var(--font-serif); overflow-wrap:anywhere; }
.anomaly-title > p { margin:0; color:var(--color-ink-faint); font-size:.7rem; }
.anomaly-title > div { display:flex; align-items:center; gap:.45rem; margin-top:.9rem; }
.anomaly-title > div > b { padding:.2rem .4rem; border:1px solid var(--molten-line); color:var(--color-ink-dim); font-size:.6rem; font-weight:500; }
.anomaly-title > div > button { margin-left:auto; padding:.35rem .5rem; border:1px solid var(--molten-red); background:transparent; color:var(--molten-red-bright); font-size:.62rem; cursor:pointer; }
.anomaly-warning { display:flex; align-items:center; gap:.7rem; padding:.55rem .9rem; border-bottom:1px solid var(--molten-line); color:var(--color-ink-faint); }
.anomaly-warning > span { color:var(--gold); font-size:.6rem; }.anomaly-warning i { width:1px; height:.8rem; background:var(--molten-line); }.anomaly-warning p { margin:0; font-size:.62rem; }
.anomaly-workspaces { display:flex; gap:0; border-bottom:1px solid var(--molten-line); }
.anomaly-workspaces button { display:flex; align-items:center; gap:.5rem; padding:.75rem 1rem; border:0; border-right:1px solid var(--molten-line); background:transparent; color:var(--color-ink-dim); cursor:pointer; }
.anomaly-workspaces button.active { color:var(--molten-red-bright); background:color-mix(in srgb,var(--molten-red) 8%,transparent); box-shadow:inset 0 -2px var(--molten-red); }
.anomaly-workspaces button b { font:.55rem var(--font-display); }
.emotion-workspace { display:grid; gap:1rem; padding:1rem; }
.emotion-page { position:relative; min-height:25.5em; color:#29302e; background:#e6e4da; border:1px solid #575d56; border-radius:.25em; overflow:hidden; isolation:isolate; font-family:var(--font-sans); line-height:1.5; box-shadow:0 1em 2em rgba(0,0,0,.34),0 .16em .22em rgba(0,0,0,.24),inset 0 0 0 .2em rgba(70,76,67,.2); }
.emotion-page::before { content:''; position:absolute; inset:0; z-index:-2; pointer-events:none; background-image:url('/art/turris/card-materials/shared/paper-grain.svg'),repeating-linear-gradient(0deg,transparent 0 1.55em,rgba(44,55,49,.04) 1.55em calc(1.55em + 1px)),linear-gradient(120deg,rgba(255,255,255,.28),transparent 45%,rgba(40,47,42,.07)); background-blend-mode:soft-light,normal,normal; }
.emotion-page::after { content:''; position:absolute; left:0; top:0; bottom:0; z-index:4; width:.48em; background:url('/art/turris/card-materials/shared/bookcloth.svg'),#3e463f; background-blend-mode:soft-light,normal; box-shadow:.12em 0 .2em rgba(0,0,0,.22),inset -1px 0 rgba(255,255,255,.12); }
.anomaly-contamination { position:absolute; inset:0; z-index:-1; pointer-events:none; opacity:.7; background:radial-gradient(ellipse at 4% 75%,color-mix(in srgb,var(--entity-color) 35%,transparent),transparent 34%),radial-gradient(ellipse at 95% 0%,color-mix(in srgb,var(--entity-color) 18%,transparent),transparent 28%); }
.emotion-archive-head { display:flex; justify-content:space-between; align-items:center; padding:.65em 1.1em .5em 1.35em; border-bottom:1px solid rgba(47,57,50,.3); }
.emotion-archive-head > span { color:#3f4b43; font:700 .75em var(--font-display); letter-spacing:.12em; }.emotion-archive-head i { color:#778077; font-style:normal; font-weight:500; }.emotion-archive-head > b { color:#6d766d; font-size:.65em; letter-spacing:.12em; }
.emotion-layout { display:grid; grid-template-columns:10.8em minmax(0,1fr) 12.4em; min-height:21.5em; }
.emotion-identity { position:relative; display:flex; flex-direction:column; align-items:center; min-width:0; padding:1em .8em .8em 1.15em; border-right:1px solid rgba(47,57,50,.25); text-align:center; }
.emotion-entity-label { margin-top:.4em; color:#737c72; font-size:.58em; letter-spacing:.25em; }
.emotion-identity h2 { margin:.25em 0 .8em; font:600 1.22em/1.3 var(--font-serif); overflow-wrap:anywhere; }
.anomaly-cost { display:grid; gap:.12em; padding:.42em .8em; color:#f2eee1; background:#56675a; border:1px solid rgba(255,255,255,.25); border-radius:50%; min-width:5.5em; min-height:5.5em; place-content:center; box-shadow:0 .16em .25em rgba(0,0,0,.22),inset 0 1px rgba(255,255,255,.18); }
.negative .anomaly-cost { background:#76453f; }.positive .anomaly-cost { background:#506b58; }.neutral .anomaly-cost { background:#596b64; }.dual .anomaly-cost { background:linear-gradient(135deg,#506b58 48%,#76453f 52%); }
.anomaly-cost small { font-size:.52em; letter-spacing:.1em; opacity:.8; }.anomaly-cost b { font:600 .9em var(--font-serif); }
.anomaly-seal { margin-top:auto; padding:.3em .6em; color:color-mix(in srgb,var(--entity-color) 70%,#4b514b); border:2px solid currentColor; border-radius:.2em; transform:rotate(-5deg); font-size:.55em; line-height:1.25; letter-spacing:.12em; opacity:.75; }.anomaly-seal b { font:700 1.35em Georgia,serif; }
.emotion-rules { min-width:0; padding:1em 1.15em .85em; }
.anomaly-kicker { color:#788077; font-size:.58em; letter-spacing:.16em; }
.emotion-rules > h1 { margin:.18em 0 .75em; color:#29312d; font:600 1.65em/1.25 var(--font-serif); overflow-wrap:anywhere; }
.emotion-rules h3 { display:flex; align-items:center; gap:.5em; margin:0 0 .35em; color:#687269; font-size:.63em; letter-spacing:.12em; font-weight:600; }.emotion-rules h3::after { content:''; flex:1; height:1px; background:rgba(47,57,50,.2); }
.emotion-effect { padding:.55em .65em .65em; background:rgba(255,255,250,.25); border:1px solid rgba(47,57,50,.22); border-top-color:rgba(31,39,33,.38); box-shadow:inset 0 .35em .55em -.2em rgba(38,46,40,.3),0 1px rgba(255,255,255,.25); font-size:.86em; line-height:1.65; }.emotion-effect > div { white-space:pre-wrap; overflow-wrap:anywhere; }
.emotion-mechanisms { margin-top:.65em; }.emotion-mechanism { padding:.4em .05em; border-bottom:1px dotted rgba(47,57,50,.24); }.emotion-mechanism:last-child { border-bottom:0; }.emotion-mechanism-name { display:flex; align-items:baseline; flex-wrap:wrap; gap:.3em; font-size:.82em; }.emotion-mechanism-name small,.emotion-mechanism-name i { color:#737c72; font-size:.72em; font-style:normal; }.emotion-mechanism-desc { margin-top:.18em; color:#4e5851; font-size:.72em; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; }
.emotion-derivatives { display:flex; flex-direction:column; min-width:0; padding:1em .85em .8em; background:rgba(64,74,65,.055); border-left:1px dashed rgba(47,57,50,.3); }
.emotion-derivatives-head { display:flex; justify-content:space-between; align-items:baseline; padding-bottom:.45em; color:#59645b; border-bottom:1px solid rgba(47,57,50,.25); font-size:.7em; letter-spacing:.12em; }.emotion-derivatives-head b { font:600 1.2em Georgia,serif; }
.emotion-ticket-list { display:grid; gap:.5em; margin-top:.65em; }.emotion-ticket { padding:0; border:0; background:transparent; color:inherit; font:inherit; text-align:left; cursor:zoom-in; }.emotion-ticket:hover { outline:1px solid color-mix(in srgb,var(--entity-color) 55%,#746b55); }
.emotion-no-ticket { margin-top:.65em; padding:.8em .2em; color:#81887e; border-top:1px dotted rgba(47,57,50,.2); border-bottom:1px dotted rgba(47,57,50,.2); font-size:.65em; text-align:center; }.emotion-issue-note { margin-top:auto; padding-top:.65em; color:#7a8278; font-size:.55em; line-height:1.55; }
.emotion-foot { display:flex; justify-content:space-between; gap:1em; padding:.5em 1.1em .55em 1.35em; color:#737c72; border-top:1px solid rgba(47,57,50,.25); font:600 .52em Georgia,serif; letter-spacing:.1em; }
.ego-workspace { max-width:72rem; margin:0 auto; padding:1.25rem; }.anomaly-section-title { display:flex; align-items:baseline; gap:.5rem; margin-bottom:.8rem; padding-bottom:.45rem; border-bottom:1px solid var(--molten-line); }.anomaly-section-title > span { color:var(--molten-red-bright); font:.78rem var(--font-display); }.anomaly-section-title h3 { margin:0; font:600 .95rem var(--font-serif); }
.ego-file { display:grid; grid-template-columns:auto minmax(0,1fr); gap:1.25rem; align-items:start; }.ego-card-frame { flex:none; }.ego-file > footer { margin-top:0; padding:.7rem .8rem; border-left:3px solid var(--gold); background:color-mix(in srgb,var(--gold) 5%,transparent); }.ego-file > footer > span { display:block; color:var(--gold); font:.48rem var(--font-display); }.ego-file > footer > b { display:block; margin:.2rem 0; font:600 .85rem var(--font-serif); }.ego-file > footer > p { margin:0; color:var(--color-ink-dim); font-size:.76rem; line-height:1.8; }
.anomaly-empty { padding:2rem 1rem; border:1px dashed var(--molten-line); color:var(--color-ink-faint); text-align:center; font-size:.65rem; }.anomaly-file--empty { display:grid; place-content:center; justify-items:center; min-height:32rem; padding:2rem; text-align:center; color:var(--color-ink-faint); }.anomaly-file--empty > span { font:2rem var(--font-display); }.anomaly-file--empty h2 { color:var(--color-ink); font:600 1.1rem var(--font-serif); }.anomaly-file--empty p { font-size:.65rem; }.anomaly-file--empty button { padding:.5rem .7rem; border:1px solid var(--molten-red); background:transparent; color:var(--molten-red-bright); cursor:pointer; }
.zoom-card { width:max-content; margin:0 auto; }.zoom-card__hint { margin:.7rem 0 0; text-align:center; color:var(--color-ink-faint); font-size:.62rem; }.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
@media (max-width:78rem) { .emotion-layout { grid-template-columns:9em minmax(0,1fr); }.emotion-derivatives { grid-column:1/-1; border-left:0; border-top:1px dashed rgba(47,57,50,.3); }.emotion-issue-note { margin-top:.5em; } }
@media (max-width:50rem) { .anomaly-browser { grid-template-columns:1fr; }.anomaly-rail { border-right:0; border-bottom:1px solid var(--molten-line); }.anomaly-rail nav { display:flex; max-height:none; overflow:auto; }.anomaly-rail nav button { flex:0 0 10rem; }.entity-create { margin-top:.4rem; }.emotion-workspace { padding:.6rem; }.ego-file { grid-template-columns:1fr; }.ego-card-frame { margin:0 auto; } }
@media (max-width:34rem) { .anomaly-file-head { grid-template-columns:6.5rem minmax(0,1fr); min-height:9rem; }.observation-window { margin:.65rem; }.observation-window > span { display:none; }.anomaly-title { padding-right:.6rem; }.anomaly-title h2 { font-size:1rem; }.anomaly-title > div { flex-wrap:wrap; }.anomaly-title > div > button { margin-left:0; }.emotion-layout { grid-template-columns:1fr; }.emotion-identity { border-right:0; border-bottom:1px solid rgba(47,57,50,.25); }.anomaly-seal { margin-top:.7em; } }
</style>
