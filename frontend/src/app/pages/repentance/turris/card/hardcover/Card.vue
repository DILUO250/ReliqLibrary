<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { BattleCard } from '@rtl/shared'
import { diceEffects, parseCardZones, splitFieldName } from '@rtl/shared'
import RenderedText from '../../terms/RenderedText.vue'
import SpecialZone from '@/app/pages/utility/turris/card/SpecialZone.vue'
import CardArtwork from '../CardArtwork.vue'
import CardHeader from './CardHeader.vue'
import DiceChip from './DiceChip.vue'
import FieldIcon from '@/features/turris/fields/FieldIcon.vue'
import { useFieldRegistry, PRIVATE_FIELD_COLOR, PRIVATE_FIELD_ICON } from '@/features/turris/fields/registry'
import { refPalette } from '@/app/pages/utility/turris/card/refPalette'
import { formatToCss, readableColor } from '@/features/turris/terms/format'
import { extractFlavorEffects, presentEffect, resolveCardVisual } from '@/app/pages/utility/turris/card/cardPresentation'
import { pkmTypeColor } from '@rtl/shared'
import type { PrivateTerm } from '@/features/turris/terms/renderer'
import { useTermsStore } from '@/features/turris/store/terms'
import { materialForPrefix } from './materials'
import './hardcover.css'

const props = withDefaults(defineProps<{
  card: BattleCard
  costLabel?: string
  width?: number
  minHeight?: number
  renderTerms?: boolean
  privateTerms?: PrivateTerm[]
}>(), { costLabel: '费用', width: 300, minHeight: 510, renderTerms: false })

const root = ref<HTMLElement | null>(null)
const frontBody = ref<HTMLElement | null>(null)
const backBody = ref<HTMLElement | null>(null)
const frontFlavor = ref<HTMLElement | null>(null)
const diefxEl = ref<HTMLElement | null>(null)
const isBack = ref(false)
const flavorBack = ref(false)
const diefxCols = ref(1)
const stage = ref('none')
const termsStore = useTermsStore()
const { fieldNames, ensureFields, lookup } = useFieldRegistry()
void ensureFields()

const visual = computed(() => resolveCardVisual(props.card))
const material = computed(() => materialForPrefix(props.card.prefix))
const zoneParse = computed(() => parseCardZones(props.card.effects ?? [], props.card.tags ?? []))
const flavorSplit = computed(() => extractFlavorEffects(zoneParse.value.rest))
const displayEffects = computed(() => flavorSplit.value.rules)
const hasEffects = computed(() => displayEffects.value.some((effect) => effect.trim()))
const shortFlavors = computed(() => flavorSplit.value.flavors.filter((line) => !line.trim().startsWith('/*')))
const blockFlavors = computed(() => flavorSplit.value.flavors.filter((line) => line.trim().startsWith('/*')))
const fieldSplit = computed(() => splitFieldName(props.card.name || '', fieldNames.value))
const displayName = computed(() => (fieldSplit.value.split ? fieldSplit.value.name : props.card.name || '未命名'))
const nameStyle = computed(() => formatToCss(props.card.nameFormat, visual.value.light))
const primaryField = computed(() => fieldSplit.value.fields[0])
const fieldInfo = computed(() => primaryField.value ? lookup(primaryField.value.key) : undefined)
const fieldColor = computed(() => fieldInfo.value?.color ?? PRIVATE_FIELD_COLOR)
const fieldIcon = computed(() => fieldInfo.value?.icon ?? PRIVATE_FIELD_ICON)
const attrColor = computed(() => {
  const color = pkmTypeColor(props.card.attr ?? '')
  return color ? readableColor(color, visual.value.light) : undefined
})
const diceGroups = computed(() => props.card.dice
  .map((die, index) => ({ no: index + 1, effects: diceEffects(die).filter((effect) => effect.trim()) }))
  .filter((group) => group.effects.length))
const hasBack = computed(() => blockFlavors.value.length > 0 || flavorBack.value)

function flavorChars(line: string): number {
  const text = line.trim()
  const inner = text.startsWith("'''") ? text.slice(3, Math.max(3, text.lastIndexOf("'''"))) : text
  return [...inner.replace(/^\{#[0-9a-fA-F]{3,6}\}/, '')].length
}
const flavorIsLong = computed(() => shortFlavors.value.reduce((total, line) => total + flavorChars(line), 0) > 60)

const rootStyle = computed(() => {
  const { recipe } = material.value
  const style: Record<string, string> = {
    width: `${props.width}px`,
    fontSize: `${(props.width / 300) * 12}px`,
    '--r5-card-em': `${(props.width / 300) * 12}px`,
    '--c-ink': visual.value.light ? '#302a22' : '#fff4df',
    '--c-ink-dim': visual.value.light ? '#5f5547' : '#dfcde8',
    '--c-ink-faint': visual.value.light ? '#6f6557' : '#c4b6c9',
    '--c-line': visual.value.light ? 'rgba(91,78,63,.26)' : 'rgba(238,211,248,.32)',
    '--rt-flavor-cap-bg': 'transparent',
    '--field-color': fieldColor.value,
  }
  for (const [slot, file] of Object.entries(recipe.textures)) {
    style[`--mat-${slot}-image`] = `url("/art/turris/card-materials/${recipe.directory}/${file}")`
  }
  for (const [name, value] of Object.entries(recipe.colors)) {
    style[`--mat-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`] = value
  }
  return { ...style, ...refPalette(visual.value.light) }
})

function fitNames(): void {
  const el = root.value
  const name = el?.querySelector('.r5-face--front .vc-name')
  if (!(el instanceof HTMLElement) || !(name instanceof HTMLElement)) return
  el.style.removeProperty('--r5-name-scale')
  delete el.dataset.r5NameOverflow
  const fits = () => {
    const lineHeight = parseFloat(getComputedStyle(name).lineHeight) || 1
    return name.scrollHeight <= lineHeight * 2 + 1 && name.scrollWidth <= name.clientWidth + 1
  }
  let scale = 1
  for (let index = 0; index < 12 && !fits(); index += 1) {
    const lineHeight = parseFloat(getComputedStyle(name).lineHeight) || 1
    const ratio = Math.min(0.92, (lineHeight * 2 / Math.max(1, name.scrollHeight)) * 0.98)
    const next = Math.max(0.2, scale * ratio)
    if (next >= scale - 0.001) break
    scale = next
    el.style.setProperty('--r5-name-scale', String(scale))
  }
  if (!fits()) el.dataset.r5NameOverflow = '1'
}

function fitFlavor(): void {
  flavorBack.value = flavorIsLong.value
  const el = frontFlavor.value
  if (!el || flavorIsLong.value) return
  const lines = [...el.querySelectorAll('.vc-flavor-line')].reduce((total, line) => {
    const lineHeight = parseFloat(getComputedStyle(line).lineHeight) || 1
    return total + Math.max(1, Math.round(line.getBoundingClientRect().height / lineHeight))
  }, 0)
  if (lines > 3) flavorBack.value = true
}

function fitDiceColumns(): void {
  const el = diefxEl.value
  if (!el || diceGroups.value.length < 2) {
    diefxCols.value = 1
    return
  }
  diefxCols.value = 1
  const oneHeight = el.getBoundingClientRect().height
  diefxCols.value = 2
  const twoHeight = el.getBoundingClientRect().height
  const near = Math.abs(oneHeight - twoHeight) <= 4
  const wide = (root.value?.getBoundingClientRect().width ?? 0) >= 300
  diefxCols.value = near ? (wide ? 2 : 1) : (twoHeight < oneHeight ? 2 : 1)
}

function fitFront(): void {
  const el = root.value
  const body = frontBody.value
  if (!el || !body) return
  const minScale = 0.45
  const diefxFloor = 1
  const over = () => body.scrollHeight - body.clientHeight
  const setScale = (scale: number) => {
    el.style.setProperty('--r5-body-scale', String(scale))
    el.style.setProperty('--r5-diefx-scale', String(Math.max(diefxFloor, scale)))
  }
  el.style.removeProperty('--r5-body-scale')
  el.style.removeProperty('--r5-diefx-scale')
  delete el.dataset.r5Overflow
  stage.value = 'none'
  if (over() <= 0.5) return
  stage.value = 'scale'
  let scale = 1
  for (let index = 0; index < 3; index += 1) {
    if (over() <= 0.5) return
    scale = Math.max(minScale, scale * (body.clientHeight / body.scrollHeight))
    setScale(scale)
    if (scale <= minScale + 1e-6) break
  }
  if (over() <= 0.5) return
  if (over() <= 8) {
    const original = scale
    for (let index = 0; index < 3; index += 1) {
      scale *= body.clientHeight / body.scrollHeight
      setScale(scale)
      if (over() <= 0.5) return
    }
    setScale(original)
  }
  stage.value = 'overflow'
  el.dataset.r5Overflow = String(Math.round(over()))
}

function fitBack(): void {
  const el = root.value
  const body = backBody.value
  if (!el || !body) return
  const over = () => body.scrollHeight - body.clientHeight
  el.style.removeProperty('--r5-back-scale')
  delete el.dataset.r5BackOverflow
  if (over() <= 0.5) return
  let scale = 1
  for (let index = 0; index < 3; index += 1) {
    if (over() <= 0.5) break
    scale = Math.max(0.45, scale * (body.clientHeight / body.scrollHeight))
    el.style.setProperty('--r5-back-scale', String(scale))
    if (scale <= 0.45 + 1e-6) break
  }
  if (over() > 0.5) el.dataset.r5BackOverflow = String(Math.round(over()))
}

let fitting = false
let queued = false
async function fitAll(): Promise<void> {
  if (fitting) {
    queued = true
    return
  }
  fitting = true
  await nextTick()
  fitNames()
  fitFlavor()
  await nextTick()
  fitDiceColumns()
  fitFront()
  fitBack()
  fitting = false
  if (queued) {
    queued = false
    void fitAll()
  }
}

function scheduleFit(): void {
  requestAnimationFrame(() => void fitAll())
}

onMounted(() => {
  scheduleFit()
  void document.fonts?.ready.then(scheduleFit)
})
watch(
  () => [props.card, props.width, props.privateTerms, fieldNames.value, termsStore.loaded],
  scheduleFit,
  { deep: true, flush: 'post' },
)
watch(hasBack, (value) => { if (!value) isBack.value = false })
onBeforeUnmount(() => { fitting = false })
</script>

<template>
  <article
    ref="root"
    class="visual-card r5 hardcover-card master-material"
    :class="[visual.special || 'standard', visual.typeClass, { 'is-back': isBack }]"
    :style="rootStyle"
    :data-material="material.id"
    :data-r5-back="hasBack ? '1' : '0'"
    :data-r5-stage="stage"
  >
    <div class="r5-face r5-face--front">
      <CardHeader
        :cost="card.cost"
        :cost-label="costLabel"
        :prefix="card.prefix"
        :fields="fieldSplit.fields"
        :display-name="displayName"
        :name-style="nameStyle"
      />
      <div class="vc-meta">
        <span class="vc-type">{{ card.type || '未分类' }}</span>
        <span v-if="card.attr" class="vc-tag vc-tag--attr" :style="attrColor ? { color: attrColor, borderColor: attrColor } : {}">{{ card.attr }}</span>
        <span v-for="(tag, index) in card.tags" :key="`${index}-${tag}`" class="vc-tag" :class="`vc-tag--${visual.tagKinds[index]}`">{{ tag }}</span>
      </div>
      <div class="r5-artregion" :class="{ 'no-track': !card.dice.length }">
        <div class="r5-artlayers">
          <CardArtwork :artwork="visual.artwork" :buffs="visual.buffs" :badges="visual.badges" badge-position="left" />
          <div v-if="primaryField" class="mat-field-watermark" aria-hidden="true"><FieldIcon :icon="fieldIcon" /></div>
          <div class="mat-art-finish" aria-hidden="true" />
        </div>
        <div v-if="card.dice.length" class="r5-track dc-track" data-component="dice-chip">
          <DiceChip v-for="(die, index) in card.dice" :key="index" :die="die" :index="index" :light="visual.light" />
        </div>
      </div>

      <div ref="frontBody" class="r5-body">
        <div v-if="hasEffects" class="r5-block" data-r5="effects">
          <div class="vc-label">卡牌效果</div>
          <div class="vc-effects">
            <div v-for="(effect, index) in displayEffects" :key="index" class="vc-effect" :class="presentEffect(effect).kind">
              <span class="vc-trigger">{{ presentEffect(effect).trigger }}</span>
              <span class="vc-effect-text">
                <RenderedText v-if="renderTerms" :text="presentEffect(effect).content" :private-terms="privateTerms" :on-light="visual.light" term-marker />
                <template v-else>{{ presentEffect(effect).content }}</template>
              </span>
            </div>
          </div>
        </div>
        <div v-if="zoneParse.zones.length" class="r5-block" data-r5="zones">
          <SpecialZone
            v-for="(zone, index) in zoneParse.zones"
            :key="index"
            :zone="zone"
            :text-component="RenderedText"
            :private-terms="privateTerms"
            :light="visual.light"
            term-marker
          />
        </div>
        <div v-if="diceGroups.length" class="r5-block" data-r5="diefx">
          <div class="vc-label">骰子效果</div>
          <div ref="diefxEl" class="r5-diefx" :class="{ 'is-cols': diefxCols > 1 }" :style="{ '--r5-diefx-cols': diefxCols }">
            <div v-for="group in diceGroups" :key="group.no" class="r5-diefx-g">
              <span class="r5-diefx-no">{{ '①②③④⑤⑥⑦⑧⑨⑩'[group.no - 1] ?? `(${group.no})` }}</span>
              <div class="r5-diefx-lines">
                <div v-for="(effect, index) in group.effects" :key="index" class="r5-diefx-line">
                  <RenderedText v-if="renderTerms" :text="effect" :private-terms="privateTerms" :on-light="visual.light" term-marker />
                  <template v-else>{{ effect }}</template>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-if="card.hope" class="r5-block" data-r5="hope">
          <div class="vc-hope">
            <div class="vc-hope-title"><span>望 · 自动强化</span><span>SHM 独立模块</span></div>
            <div class="vc-hope-grid">
              <div><small>生成上限</small><b>{{ card.hope.count }} 层</b></div>
              <div><small>每层消耗</small><b>{{ card.hope.cost }}</b></div>
              <div><small>每层增益</small><b><RenderedText v-if="renderTerms" :text="card.hope.effect" :private-terms="privateTerms" :on-light="true" term-marker /><template v-else>{{ card.hope.effect }}</template></b></div>
            </div>
          </div>
        </div>
        <div v-if="shortFlavors.length && !flavorBack" ref="frontFlavor" class="r5-block" data-r5="flavor">
          <div class="vc-flavor">
            <div v-for="(line, index) in shortFlavors" :key="index" class="vc-flavor-line">
              <RenderedText v-if="renderTerms" :text="line" :private-terms="privateTerms" :on-light="visual.light" />
              <template v-else>{{ line }}</template>
            </div>
          </div>
        </div>
      </div>
      <footer v-if="!shortFlavors.length || flavorBack" class="vc-foot r5-front-foot"><span>{{ visual.special ? card.prefix + ' · 特殊机制' : '常规分类' }}</span><span>{{ card.type || '未分类' }}</span></footer>
      <button v-if="hasBack" class="r5-flip" type="button" aria-label="翻到卡背" title="翻到卡背" @click="isBack = true" />
    </div>

    <div class="r5-face r5-face--back">
      <CardHeader
        :cost="card.cost"
        :cost-label="costLabel"
        :prefix="card.prefix"
        :fields="fieldSplit.fields"
        :display-name="displayName"
        :name-style="nameStyle"
      />
      <div ref="backBody" class="r5-body r5-back-body">
        <div class="r5-block" data-r5="back-flavor">
          <div class="vc-label">风味</div>
          <div v-if="blockFlavors.length" class="r5-back-block">
            <div class="vc-flavor"><div v-for="(line, index) in blockFlavors" :key="index" class="vc-flavor-line"><RenderedText v-if="renderTerms" :text="line" :private-terms="privateTerms" :on-light="visual.light" /><template v-else>{{ line }}</template></div></div>
          </div>
          <div v-if="shortFlavors.length && flavorBack" class="r5-back-short">
            <div class="vc-flavor"><div v-for="(line, index) in shortFlavors" :key="index" class="vc-flavor-line"><RenderedText v-if="renderTerms" :text="line" :private-terms="privateTerms" :on-light="visual.light" /><template v-else>{{ line }}</template></div></div>
          </div>
        </div>
      </div>
      <footer class="vc-foot"><span>卡背 · 风味</span><span>{{ card.type || '未分类' }}</span></footer>
      <button v-if="hasBack" class="r5-flip r5-flip--back" type="button" aria-label="翻回正面" title="翻回正面" @click="isBack = false" />
    </div>
  </article>
</template>
