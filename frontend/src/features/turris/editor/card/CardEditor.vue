<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import type { BattleCard, CardFinishId, DiceSpecial } from '@rtl/shared'
import { DICE_SPECIAL_MAX, diceSpecials, normalizeCard, normalizeCardFinish, parseCardZones, PKM_TYPES } from '@rtl/shared'
import type { ZoneModel } from '@rtl/shared'
import MarkInserter from '../controls/MarkInserter.vue'
import SpecialZoneEditor from './SpecialZoneEditor.vue'
import { cardComponent, supportsCardFinish } from '@/app/theme/resolve'
import { ensureTermIndex } from '@/features/turris/terms/core/renderer'
import { useTermsStore } from '@/features/turris/store/terms'
import { formatToCss } from '@/features/turris/terms/core/format'
import { lookupSpecialDice, stripParamSuffix } from '@/features/turris/terms/diceSpecials'
import { useSpecialDiceMap } from '@/features/turris/terms/useSpecialDice'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import FieldNameHint from '@/features/turris/fields/FieldNameHint.vue'

const props = withDefaults(
  defineProps<{
    card: BattleCard
    renderTerms?: boolean
    privateTerms?: PrivateTerm[]
    /** 卡牌前缀白名单（按战斗系统过滤）；缺省 = 词典全部「卡牌前缀」。 */
    prefixes?: string[]
    /** 是否显示卡牌属性编辑（BASE/PKM 模板开放）。 */
    showAttr?: boolean
    /** 一级卡可独立选择装订版本；异常实体衍生卡与 EGO 由宿主统一决定。 */
    showFinish?: boolean
    costLabel?: string
    /** 卡牌在卡组中是否可上移/下移（首尾禁用对应箭头）。 */
    canMoveUp?: boolean
    canMoveDown?: boolean
  }>(),
  { prefixes: undefined, showAttr: false, showFinish: true, costLabel: '费用' },
)
const emit = defineEmits<{
  (e: 'duplicate'): void
  (e: 'remove'): void
  (e: 'move-up'): void
  (e: 'move-down'): void
}>()

// 一级卡按自身 finish 渲染；二级卡由调用方显式关闭独立选择并改传宿主版本。
const CardComponent = computed(() => cardComponent(props.card.finish))
const showFinishPicker = computed(() => props.showFinish && supportsCardFinish())
const FINISHES: Array<{ id: CardFinishId; label: string }> = [
  { id: 'paperback', label: '平装' },
  { id: 'realistic', label: '现实主义' },
  { id: 'expressionist', label: '表现主义' },
]
if (props.showFinish) props.card.finish = normalizeCardFinish(props.card.finish)

// 表单选项统一从术语词典（SQLite 经 store 缓存）读取 —— 单一术语源。
const termsStore = useTermsStore()
onMounted(() => {
  void ensureTermIndex()
})

function sectionNames(slug: string): string[] {
  return (
    termsStore.sections
      .find((s) => s.id === slug && s.visible)
      ?.groups.flatMap((g) => g.entries.map((e) => e.name)) ?? []
  )
}
const typeNames = computed(() => sectionNames('卡牌分类'))
const prefixNames = computed(() => {
  const allow = props.prefixes
  if (!allow || !allow.length) return sectionNames('卡牌前缀')
  return allow
})
const baseDiceNames = computed(() => sectionNames('基础骰子'))
/**
 * 特殊骰子下拉选项：**去参数位后缀**的名字（`多重攻击 X次` → `多重攻击`）。
 * 落库与显示都按去后缀的名字走，否则会出现「多重攻击 X次x2」（QOL #17）。
 */
const specialDiceNames = computed(() => sectionNames('特殊骰子').map((n) => stripParamSuffix(n)))
const tagNames = computed(() => [...sectionNames('基础标签'), ...sectionNames('泛用标签')])

// ── 特殊骰子（QOL #17）：一颗骰子至多 2 个，格式取词典（见 terms/diceSpecials.ts）──
const specialDiceMap = useSpecialDiceMap()
/** 词条是否带参数位（带参数才出数值输入框）。 */
function specialHasParam(name: string): boolean {
  return !!lookupSpecialDice(specialDiceMap.value, name)?.hasParam
}
/** 该词条在词典里的颜色预览（给下拉旁边的色块用）。 */
function specialPreviewCss(name: string): Record<string, string> {
  const e = lookupSpecialDice(specialDiceMap.value, name)
  return e ? formatToCss(e.format, false) : {}
}
/** 骰子当前的特殊骰子列表（读口径统一走 diceSpecials；编辑时写回 specials）。 */
function diceSpecialSlots(d: BattleCard['dice'][number]): DiceSpecial[] {
  const list = diceSpecials(d)
  // 补足到 2 个空槽，让「加第二个」的入口始终存在
  return [list[0] ?? { name: '', param: '' }, list[1] ?? { name: '', param: '' }]
}
/** 写回：空槽不落库，全空则删掉 specials（保持老数据形态）。 */
function syncDiceSpecials(d: BattleCard['dice'][number], slots: DiceSpecial[]): void {
  const filled = slots
    .map((sp) => ({
      // 名字一律去参数位后缀落库 —— 显示是 `多重攻击×3`，库里也存 `多重攻击`。
      name: stripParamSuffix((sp.name ?? '').trim()),
      param: (sp.param ?? '').toString().trim(),
    }))
    .filter((sp) => sp.name)
    .slice(0, DICE_SPECIAL_MAX)
  if (filled.length) d.specials = filled
  else delete d.specials
  // 旧字段同步保留（导出/旧读取路径仍认它）：取第一个
  d.specialType = filled[0]?.name ?? ''
}
/** 改某个槽位的词条名；换了词条就清掉旧参数（参数语义随词条变）。 */
function setSpecialName(d: BattleCard['dice'][number], slot: number, rawName: string): void {
  const slots = diceSpecialSlots(d)
  const cur = slots[slot]
  if (!cur) return
  // 兜底剥一次参数位后缀：任何路径传进来的都不该是 `多重攻击 X次` 这种词典原名。
  const name = stripParamSuffix(rawName)
  slots[slot] = { name, param: cur.name === name ? cur.param : '' }
  syncDiceSpecials(d, slots)
}
function setSpecialParam(d: BattleCard['dice'][number], slot: number, param: string): void {
  const slots = diceSpecialSlots(d)
  const cur = slots[slot]
  if (!cur) return
  slots[slot] = { name: cur.name, param }
  syncDiceSpecials(d, slots)
}

const zoneParse = computed(() => parseCardZones(props.card.effects ?? [], props.card.tags ?? []))
const zoneEditorKey = computed(() => `${props.card.name}|${props.card.prefix ?? ''}`)
const isZoneBlock = (text: string): boolean => /^\s*(⋈|⇄|⟳)/.test(text)
const effectRows = computed(() =>
  props.card.effects
    .map((text, index) => ({ text, index }))
    .filter((row) => !isZoneBlock(row.text)),
)

/** 特殊区变化：重写区块文本 + 同步 连携-* / 二元性 / 切换 标签（子类框与标签联动）。 */
function syncZones(zones: ZoneModel[], text: string): void {
  const kept = props.card.effects.filter((e) => !isZoneBlock(e))
  if (text.trim()) kept.push(text)
  props.card.effects.splice(0, props.card.effects.length, ...kept)

  const wanted = zones.map((z) => {
    if (z.id === 'link') return `连携-${z.sub || '共鸣'}`
    if (z.id === 'switch') return '切换'
    return '二元性'
  })
  const tags = props.card.tags
  const others = tags.filter((t) => !t.startsWith('连携') && t !== '二元性' && t !== '切换')
  const firstZoneTag = tags.findIndex((t) => t.startsWith('连携') || t === '二元性' || t === '切换')
  const next = [...others]
  if (firstZoneTag >= 0 && firstZoneTag <= others.length) next.splice(firstZoneTag, 0, ...wanted)
  else next.push(...wanted)
  tags.splice(0, tags.length, ...next)
}

const DICE_EFFECT_MAX = 3

const DICE_EFFECT_PREFIXES = [
  '[命中]',
  '[拼赢]',
  '[拼输]',
  '[平局]',
  '[拼赢]/[平局]',
  '[拼输]/[平局]',
  '[暴击]',
  '[击晕]',
  '[最大值-命中]',
  '[最小值-命中]',
  '[单方面-命中]',
  '[使用前]',
  '[被用]',
  '[未用]',
  '[斩杀]',
  '[斩杀]/[击晕]',
  '[未摧毁-命中]',
] as const
const DICE_EFFECT_PREFIXES_BY_LENGTH = [...DICE_EFFECT_PREFIXES].sort((a, b) => b.length - a.length)

function diceEffectPrefix(source: string): string {
  return DICE_EFFECT_PREFIXES_BY_LENGTH.find((prefix) => source.startsWith(prefix)) ?? ''
}
function diceEffectBody(source: string): string {
  const prefix = diceEffectPrefix(source)
  return prefix ? source.slice(prefix.length).trimStart() : source
}

const isShm = computed(() => (props.card.prefix || '').trim().startsWith('SHM'))

watch(
  () => props.card.prefix,
  (p) => {
    const shm = (p || '').trim().startsWith('SHM')
    if (shm) {
      if (!props.card.hope) props.card.hope = { count: 1, cost: '', effect: '' }
    } else if (props.card.hope) {
      props.card.hope = undefined
    }
  },
  { immediate: true },
)

function addEffect(): void {
  props.card.effects.push('')
}
function removeEffect(i: number): void {
  if (props.card.effects.length > 1) props.card.effects.splice(i, 1)
}

function addTag(): void {
  props.card.tags.push('')
}
function removeTag(i: number): void {
  props.card.tags.splice(i, 1)
}

function insertAtEffect(i: number, text: string): void {
  props.card.effects[i] += text
}

function addDice(): void {
  props.card.dice.push({ baseType: '', specialType: '', rangeMin: undefined, rangeMax: undefined, effects: ['[命中] '] })
}
function removeDice(i: number): void {
  props.card.dice.splice(i, 1)
}
function ensureEffects(d: (typeof props.card.dice)[number]): string[] {
  if (!Array.isArray(d.effects)) d.effects = d.effect ? [d.effect] : []
  return d.effects
}
function addDiceEffect(i: number): void {
  const d = props.card.dice[i]
  const effs = d && ensureEffects(d)
  if (effs && effs.length < DICE_EFFECT_MAX) effs.push('[命中] ')
}
function removeDiceEffect(i: number, j: number): void {
  const d = props.card.dice[i]
  const effs = d && ensureEffects(d)
  if (effs && effs.length > 1) effs.splice(j, 1)
}
function setDiceEffectPrefix(i: number, j: number, prefix: string): void {
  const effs = props.card.dice[i] && ensureEffects(props.card.dice[i]!)
  if (!effs) return
  const body = diceEffectBody(effs[j] ?? '').trimStart()
  effs[j] = prefix ? `${prefix} ${body}` : body
}
function setDiceEffectBody(i: number, j: number, body: string): void {
  const effs = props.card.dice[i] && ensureEffects(props.card.dice[i]!)
  if (!effs) return
  const prefix = diceEffectPrefix(effs[j] ?? '')
  effs[j] = prefix ? `${prefix}${body ? ` ${body}` : ''}` : body
}
function insertAtDiceEffect(i: number, j: number, text: string): void {
  const d = props.card.dice[i]
  const effs = d && ensureEffects(d)
  if (effs) effs[j] = (effs[j] ?? '') + text
}

normalizeCard(props.card)
</script>

<template>
  <div class="card-editor">
    <div class="card-editor__preview">
      <component :is="CardComponent" :card="card" :cost-label="costLabel" :render-terms="renderTerms" :private-terms="privateTerms" />
    </div>

    <div class="card-editor__form">
      <div class="ce-ops">
        <button type="button" class="mini" @click="emit('duplicate')">复制此卡</button>
        <button type="button" class="mini mini--danger" @click="emit('remove')">删除此卡</button>
      </div>
      <div v-if="showFinishPicker" class="finish-picker" role="group" aria-label="装订版本">
        <span>装订版本</span>
        <button
          v-for="finish in FINISHES"
          :key="finish.id"
          type="button"
          :class="{ active: card.finish === finish.id }"
          @click="card.finish = finish.id"
        >{{ finish.label }}</button>
      </div>
      <div class="row">
        <select v-model="card.prefix" class="mw-sm">
          <option value="">前缀</option>
          <option v-for="p in prefixNames" :key="p" :value="p">{{ p }}</option>
        </select>
        <select v-if="showAttr" v-model="card.attr" class="mw-sm">
          <option value="">属性</option>
          <option v-for="t in PKM_TYPES" :key="t" :value="t">{{ t }}</option>
        </select>
        <input v-model="card.name" placeholder="卡牌名称" />
        <input v-model.number="card.cost" type="number" class="mw-sm" placeholder="费用" />
      </div>
      <FieldNameHint :name="card.name" />

      <div class="row">
        <select v-model="card.type" class="mw-lg">
          <option value="">类型</option>
          <option v-for="t in typeNames" :key="t" :value="t">{{ t }}</option>
        </select>
        <!-- 卡牌排序：在卡组内上移/下移（调序不改变卡牌内容）。 -->
        <span v-if="canMoveUp || canMoveDown" class="move-pair">
          <button
            type="button"
            class="move-btn"
            :disabled="!canMoveUp"
            title="上移此卡"
            @click="emit('move-up')"
          >
            ▲
          </button>
          <button
            type="button"
            class="move-btn"
            :disabled="!canMoveDown"
            title="下移此卡"
            @click="emit('move-down')"
          >
            ▼
          </button>
        </span>
      </div>

      <div class="field">
        <label>标签</label>
        <div class="chips">
          <span v-for="(t, i) in card.tags" :key="i" class="chip">
            <input v-model="card.tags[i]" list="tag-options" :placeholder="`标签 ${i + 1}`" />
            <button type="button" class="x" @click="removeTag(i)">×</button>
          </span>
          <button type="button" class="mini" @click="addTag">+</button>
        </div>
        <datalist id="tag-options">
          <option v-for="t in tagNames" :key="t" :value="t" />
        </datalist>
      </div>

      <div class="field">
        <label class="field__head">🧩 特殊区</label>
        <SpecialZoneEditor
          :initial-zones="zoneParse.zones"
          :card-key="zoneEditorKey"
          @change="syncZones"
        />
      </div>

      <div class="field field--effect">
        <label class="field__head">📜 效果</label>
        <div v-for="row in effectRows" :key="row.index" class="line">
          <textarea v-model="card.effects[row.index]" rows="2" :placeholder="`效果 ${row.index + 1}`"></textarea>
          <MarkInserter @insert="(t) => insertAtEffect(row.index, t)" />
          <button
            v-if="effectRows.length > 1"
            type="button"
            class="x"
            @click="removeEffect(row.index)"
          >
            ×
          </button>
        </div>
        <button type="button" class="mini" @click="addEffect">+ 添加效果</button>

        <div v-if="isShm && card.hope" class="hop-block">
          <label class="field__head">🌟 望</label>
          <div class="hop-grid">
            <label>最多触发次数</label>
            <input v-model.number="card.hope.count" type="number" min="0" />
            <label>每次触发消耗</label>
            <input v-model="card.hope.cost" placeholder="如：2点失衡抗性" />
            <label>每次触发效果</label>
            <input v-model="card.hope.effect" placeholder="如：卡牌造成的伤害+35%" />
          </div>
        </div>
      </div>

      <div class="field field--dice">
        <label class="field__head">🎲 骰子</label>
        <div v-for="(d, i) in card.dice" :key="i" class="dice-line">
          <div class="dice-head">
            <select v-model="d.baseType" class="bw">
              <option value="">基础骰</option>
              <option v-for="n in baseDiceNames" :key="n" :value="n">{{ n }}</option>
            </select>
            <!-- 特殊骰子：至多 2 个（不可摧毁 + 重复投掷 这类叠加）；颜色/下划线取词典 -->
            <span v-for="(sp, slot) in diceSpecialSlots(d)" :key="slot" class="special-slot">
              <select
                :value="sp.name"
                class="bw"
                @change="setSpecialName(d, slot, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">{{ slot === 0 ? '特殊' : '+ 第二特殊' }}</option>
                <option v-for="n in specialDiceNames" :key="n" :value="n">{{ n }}</option>
              </select>
              <span v-if="sp.name" class="special-chip" :style="specialPreviewCss(sp.name)">{{ sp.name }}</span>
              <input
                v-if="sp.name && specialHasParam(sp.name)"
                :value="sp.param"
                class="special-param"
                type="text"
                inputmode="numeric"
                placeholder="次数"
                title="参数值，如 3 → 显示为 ×3"
                @input="setSpecialParam(d, slot, ($event.target as HTMLInputElement).value)"
              />
            </span>
            <div class="rng-wrap">
              <input v-model.number="d.rangeMin" type="number" class="rng" placeholder="最小" />
              <span class="rng-sep">-</span>
              <input v-model.number="d.rangeMax" type="number" class="rng" placeholder="最大" />
            </div>
            <button type="button" class="x" @click="removeDice(i)">×</button>
          </div>
          <div v-for="(eff, j) in d.effects" :key="j" class="dice-eff">
            <select
              :value="diceEffectPrefix(d.effects[j] ?? '')"
              class="dice-effect-prefix"
              title="骰子效果前置条件"
              @change="setDiceEffectPrefix(i, j, ($event.target as HTMLSelectElement).value)"
            >
              <option value="">无前缀 / 自定义</option>
              <option v-for="prefix in DICE_EFFECT_PREFIXES" :key="prefix" :value="prefix">{{ prefix }}</option>
            </select>
            <input
              :value="diceEffectBody(d.effects[j] ?? '')"
              :placeholder="`效果正文 ${j + 1}`"
              class="w-full"
              @input="setDiceEffectBody(i, j, ($event.target as HTMLInputElement).value)"
            />
            <MarkInserter @insert="(t) => insertAtDiceEffect(i, j, t)" />
            <button
              v-if="d.effects.length > 1"
              type="button"
              class="x"
              @click="removeDiceEffect(i, j)"
            >
              ×
            </button>
          </div>
          <button
            v-if="d.effects.length < DICE_EFFECT_MAX"
            type="button"
            class="mini"
            @click="addDiceEffect(i)"
          >
            + 添加骰子效果
          </button>
        </div>
        <button type="button" class="mini" @click="addDice">+ 添加骰子</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card-editor {
  display: flex;
  gap: 20px;
  padding: 16px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-surface);
  margin-bottom: 14px;
}
.card-editor__preview {
  flex-shrink: 0;
}
.card-editor__preview:has(.expressionist-card) { margin-right: 24px; }
.card-editor__form {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.row {
  display: flex;
  gap: 10px;
}
.ce-ops {
  display: flex;
  justify-content: flex-end;
}
.mw-sm {
  width: 140px;
  flex-shrink: 0;
}
.mw-lg {
  width: 260px;
}
.move-pair {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.move-btn {
  width: 34px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  color: var(--color-ink-dim);
  font-size: 13px;
  cursor: pointer;
}
.move-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}
.move-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field > label {
  font-size: 14px;
  color: var(--color-ink-dim);
}
.field__head {
  font-size: 15px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-ink) !important;
}
.field--effect {
  border-left: 3px solid #7fae6b;
  background: rgba(127, 174, 107, 0.06);
  padding: 10px 12px;
  border-radius: var(--radius);
}
.field--dice {
  border-left: 3px solid #6ba7ae;
  background: rgba(107, 167, 174, 0.06);
  padding: 10px 12px;
  border-radius: var(--radius);
}
.hop-block {
  margin-top: 8px;
  border-left: 3px solid var(--color-gold);
  background: rgba(201, 165, 60, 0.08);
  padding: 10px 12px;
  border-radius: var(--radius);
}
.hop-grid {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 8px 12px;
  align-items: center;
}
.hop-grid label {
  font-size: 12px;
  color: var(--color-ink-dim);
}
.chips,
.line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.dice-line {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  padding: 8px 10px;
  margin-bottom: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dice-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.dice-eff {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.dice-effect-prefix {
  flex: 0 0 164px;
  box-sizing: border-box;
  width: 164px;
}
.dice-eff:first-child {
  margin-top: 2px;
}
.rng-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.rng-sep {
  color: var(--color-ink-dim);
  font-family: var(--font-display);
}
.bw {
  width: 150px;
}
/* 特殊骰子槽（QOL #17）：下拉 + 词典色预览 chip + 参数输入框 */
.special-slot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.special-chip {
  font-size: 12px;
  white-space: nowrap;
  /* 颜色/下划线由内联 style 取词典格式；这里只保证在深底上可读 */
  color: var(--color-ink);
}
.special-param {
  width: 56px;
}
.rng {
  width: 72px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: 999px;
  padding: 3px 5px 3px 10px;
}
.chip input {
  border: none;
  background: transparent;
  color: var(--color-ink);
  font-size: 14px;
  outline: none;
  width: 120px;
}
.line textarea,
.hop-grid input,
.dice-line input,
.row input,
.row select,
.card-editor select {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  background: var(--color-bg);
  color: var(--color-ink);
  border-radius: var(--radius);
  padding: 9px 11px;
  font-size: 15px;
  font-family: inherit;
}
.card-editor select {
  cursor: pointer;
  min-height: 42px;
}
.card-editor select:focus,
.card-editor input:focus,
.card-editor textarea:focus {
  border-color: var(--accent);
  outline: none;
}
.line textarea {
  flex: 1;
  resize: vertical;
  min-height: 52px;
  line-height: 1.6;
}
.w-full {
  flex: 1;
  min-width: 150px;
  margin-top: 2px;
}
.x {
  background: none;
  border: none;
  color: var(--color-ink-faint);
  cursor: pointer;
  font-size: 16px;
}
.mini {
  background: transparent;
  border: var(--bd-w) dashed var(--bd-color);
  color: var(--color-ink-dim);
  border-radius: var(--radius);
  padding: 4px 14px;
  font-size: 13px;
  cursor: pointer;
}
.mini:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.mini--danger {
  color: #d9766a;
  border-color: rgba(217, 118, 106, 0.4);
}
.mini--danger:hover {
  border-color: #d9766a;
  color: #e28074;
}


.finish-picker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.finish-picker > span {
  margin-right: 4px;
  color: var(--color-ink-dim);
  font-size: 12px;
}
.finish-picker button {
  padding: 5px 9px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  background: transparent;
  color: var(--color-ink-dim);
  font-size: 12px;
  cursor: pointer;
}
.finish-picker button.active {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
}

</style>
