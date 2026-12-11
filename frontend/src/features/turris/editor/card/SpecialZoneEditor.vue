<script setup lang="ts">
import { ref, watch } from 'vue'
import { serializeZones, type LinkZone, type SwitchZone, type ZoneModel } from '@rtl/shared'
import MarkInserter from '../controls/MarkInserter.vue'
import FieldNameHint from '@/features/turris/fields/FieldNameHint.vue'

/**
 * 特殊区编辑区：编辑结构 → 序列化成区块文本。
 * 子组件不直接写卡牌，只把 { zones, text } 交给 CardEditor，
 * 由 CardEditor 统一改 effects 与标签。
 */
const props = defineProps<{
  initialZones?: ZoneModel[]
  cardKey?: string
}>()

const emit = defineEmits<{ (e: 'change', zones: ZoneModel[], text: string): void }>()

const clone = (list: readonly ZoneModel[]): ZoneModel[] =>
  JSON.parse(JSON.stringify(list)) as ZoneModel[]

const zones = ref<ZoneModel[]>(clone(props.initialZones ?? []))

watch(
  () => props.cardKey,
  () => {
    zones.value = clone(props.initialZones ?? [])
  },
)

watch(
  zones,
  () => emit('change', zones.value, serializeZones(zones.value)),
  { deep: true },
)

const SUBS = ['共鸣', '合力攻击', '组合技', '合击']

function addLink(): void {
  if (zones.value.length >= 3) return
  const zone: LinkZone = {
    id: 'link',
    tag: '连携-共鸣',
    sub: '共鸣',
    rows: [{ partners: [{ kind: 'unit', name: '' }], card: { kind: 'card', name: '' }, payoff: '', mode: 'use' }],
  }
  zones.value.push(zone)
}

function addDuality(): void {
  if (zones.value.length >= 3) return
  zones.value.push({ id: 'duality', tag: '二元性', lines: [''] })
}

/** 编号是导出契约的一部分：任何增删后立即重排成 0..n-1，避免 lint 报不连续。 */
function renumberSwitch(zone: SwitchZone): void {
  zone.rows.forEach((row, i) => (row.index = i))
}

function addSwitch(): void {
  if (zones.value.length >= 3) return
  const zone: SwitchZone = { id: 'switch', tag: '切换', rows: [{ index: 0, text: '' }] }
  zones.value.push(zone)
}

function addSwitchRow(zone: SwitchZone): void {
  zone.rows.push({ index: zone.rows.length, text: '' })
  renumberSwitch(zone)
}

function removeSwitchRow(zone: SwitchZone, index: number): void {
  zone.rows.splice(index, 1)
  renumberSwitch(zone)
}

function addRow(zone: LinkZone): void {
  zone.rows.push({ partners: [{ kind: 'unit', name: '' }], card: { kind: 'card', name: '' }, payoff: '', mode: 'use' })
}

function toggleMode(zone: LinkZone, index: number): void {
  const row = zone.rows[index]
  if (!row) return
  if (row.mode === 'use' && !row.card) row.card = { kind: 'card', name: '' }
}
</script>

<template>
  <div class="zs">
    <div class="zs-head">
      <span class="zs-title">特殊区</span>
      <span class="zs-cap">最多 3 个</span>
      <button type="button" class="mini" :disabled="zones.length >= 3" @click="addLink">+ 连携</button>
      <button type="button" class="mini" :disabled="zones.length >= 3" @click="addDuality">+ 二元性</button>
      <button type="button" class="mini" :disabled="zones.length >= 3" @click="addSwitch">+ 切换</button>
      <span class="zs-count">{{ zones.length }} / 3</span>
    </div>

    <datalist id="zone-subs">
      <option v-for="s in SUBS" :key="s" :value="s" />
    </datalist>

    <div v-for="(zone, zi) in zones" :key="zi" class="zs-zone" :class="`zs-zone--${zone.id}`">
      <header class="zs-zone-head">
        <span class="zs-rune">{{ zone.id === 'link' ? '⋈' : zone.id === 'switch' ? '⟳' : '⇄' }}</span>
        <b>{{ zone.id === 'link' ? '连携' : zone.id === 'switch' ? '切换' : '二元性' }}</b>
        <input
          v-if="zone.id === 'link'"
          v-model="zone.sub"
          class="zs-sub"
          list="zone-subs"
          placeholder="子类"
        />
        <span class="zs-zone-right">
          {{ zone.id === 'link' ? `${zone.rows.length} 行` : zone.id === 'switch' ? `${zone.rows.length} 形态` : `增益 ${zone.lines.length}` }}
        </span>
        <button type="button" class="x" @click="zones.splice(zi, 1)">删除</button>
      </header>

      <template v-if="zone.id === 'link'">
        <div v-for="(row, ri) in zone.rows" :key="ri" class="zs-row">
          <select v-model="row.mode" class="zs-mode" @change="toggleMode(zone, ri)">
            <option value="use">使用</option>
            <option value="select">选择</option>
          </select>

          <div class="zs-partners">
            <template v-for="(p, pi) in row.partners" :key="pi">
              <span v-if="pi > 0" class="zs-and">与</span>
              <select v-model="p.kind" class="zs-kind">
                <option value="unit">单</option>
                <option value="faction">阵</option>
              </select>
              <input v-model="p.name" class="zs-name" placeholder="连携者" />
              <button
                v-if="row.partners.length > 1"
                type="button"
                class="x"
                @click="row.partners.splice(pi, 1)"
              >
                ×
              </button>
            </template>
            <button type="button" class="mini mini--tiny" @click="row.partners.push({ kind: 'unit', name: '' })">
              + 人
            </button>
          </div>

          <template v-if="row.mode === 'use'">
            <span class="zs-arrow">→</span>
            <input v-if="row.card" v-model="row.card.name" class="zs-card" placeholder="卡牌" />
            <FieldNameHint v-if="row.card" :name="row.card.name" />
          </template>

          <input v-model="row.payoff" class="zs-pay" placeholder="连携成功后的收益" />
          <MarkInserter @insert="(t) => (row.payoff += t)" />
          <button type="button" class="x" @click="zone.rows.splice(ri, 1)">×</button>
        </div>
        <button type="button" class="mini" @click="addRow(zone)">+ 连携行</button>
      </template>

      <template v-else-if="zone.id === 'switch'">
        <div v-for="(row, ri) in zone.rows" :key="`s${ri}`" class="zs-row">
          <span class="zs-switch-tab"><span class="zs-switch-kw">CASE</span><span class="zs-switch-num">{{ row.index }}</span></span>
          <input v-model="row.text" class="zs-switch-text" placeholder="该形态的效果（0 号 = 默认形态）" />
          <MarkInserter @insert="(t) => (row.text += t)" />
          <button type="button" class="x" @click="removeSwitchRow(zone, ri)">×</button>
        </div>
        <div class="zs-addrow">
          <button type="button" class="mini" @click="addSwitchRow(zone)">+ 形态行</button>
        </div>
      </template>

      <template v-else>
        <div v-for="(line, li) in zone.lines" :key="`l${li}`" class="zs-line">
          <span class="zs-tag">增益</span>
          <input v-model="zone.lines[li]" placeholder="对友方单位的效果" />
          <MarkInserter @insert="(t) => (zone.lines[li] += t)" />
          <button type="button" class="x" @click="zone.lines.splice(li, 1)">×</button>
        </div>
        <div class="zs-addrow">
          <button type="button" class="mini" @click="zone.lines.push('')">+ 增益行</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.zs {
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, rgba(128, 128, 128, 0.3));
  border-radius: 8px;
  padding: 10px;
  background: var(--color-surface-2, rgba(255, 255, 255, 0.03));
}
.zs-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.zs-title {
  font-weight: 600;
}
.zs-cap {
  font-size: 11px;
  opacity: 0.6;
}
.zs-count {
  margin-left: auto;
  font-family: var(--mono, monospace);
  font-size: 11px;
  opacity: 0.7;
}
.zs-zone {
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-left: 2px solid #b08a30;
  border-radius: 7px;
  padding: 8px;
  margin-top: 8px;
  background: rgba(255, 255, 255, 0.02);
}
.zs-zone--duality {
  border-left-color: #a8749b;
}
.zs-zone--switch {
  border-left-color: #3f7f96;
}
/* 切换形态题签：与卡面同构（小号 CASE + 阿拉伯数字，同一基线） */
.zs-switch-tab {
  flex: none;
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 0 4px 4px 0;
  background: #9cc9dc;
  color: #0d2a36;
  white-space: nowrap;
}
.zs-switch-kw {
  font: 700 9px var(--font-display, serif);
  letter-spacing: 0.12em;
  opacity: 0.82;
}
.zs-switch-num {
  font: 700 12px var(--font-display, serif);
  /* 与卡面同规则：固定 2 位宽，增删形态时题签不伸缩 */
  min-width: 2ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.zs-switch-text {
  flex: 1;
  min-width: 0;
}
.zs-zone-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.zs-rune {
  color: #c9a53c;
}
.zs-zone input,
.zs-zone select {
  background: var(--color-surface, #12161d);
  border: var(--bd-w, 1px) var(--bd-style, solid) var(--bd-color, rgba(128, 128, 128, 0.28));
  border-radius: 6px;
  color: var(--color-ink, #e9e3d6);
  font: inherit;
  font-size: 12px;
  padding: 4px 7px;
  min-width: 0;
}
.zs-zone input:focus,
.zs-zone select:focus {
  outline: none;
  border-color: var(--color-gold, #c9a53c);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-gold, #c9a53c) 35%, transparent);
}
.zs-zone input::placeholder {
  color: var(--color-ink-faint, #6f6a5f);
}
.zs-zone select option {
  background: var(--color-surface, #12161d);
  color: var(--color-ink, #e9e3d6);
}
.zs-sub {
  width: 110px;
}
.zs-zone-right {
  margin-left: auto;
  font-size: 11px;
  opacity: 0.65;
}
.zs-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 4px 0;
  border-top: 1px dashed rgba(128, 128, 128, 0.2);
}
.zs-mode {
  width: 64px;
}
.zs-partners {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.zs-kind {
  width: 48px;
}
.zs-name {
  width: 110px;
}
.zs-card {
  width: 110px;
}
.zs-pay {
  flex: 1;
  min-width: 160px;
}
.zs-line {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0;
}
.zs-line input {
  flex: 1;
  min-width: 120px;
}
.zs-tag {
  font-size: 10.5px;
  color: #c9a53c;
  flex: none;
}
.zs-tag--th {
  color: #b07a5a;
}
.zs-arrow {
  color: #c9a53c;
}
.zs-and {
  opacity: 0.6;
  font-size: 11px;
}
.zs-addrow {
  display: flex;
  gap: 6px;
  margin-top: 4px;
}
.x {
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0.55;
  cursor: pointer;
}
.x:hover {
  opacity: 1;
  color: #e2705c;
}
.mini {
  font-size: 11.5px;
  padding: 2px 8px;
  border: 1px dashed rgba(128, 128, 128, 0.35);
  border-radius: 5px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.mini:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.mini--tiny {
  padding: 0 5px;
}
</style>
