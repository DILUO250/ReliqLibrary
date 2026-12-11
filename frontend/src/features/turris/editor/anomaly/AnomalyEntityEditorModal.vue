<script setup lang="ts">
import { computed, nextTick, onMounted, reactive } from 'vue'
import type { AnomalyEntity, AnomalySheet, BattleCard, EgoCard, Mechanism, TermFormat } from '@rtl/shared'
import {
  ANOMALY_ENTITY_PAGE_MAX,
  emptyEgoCard,
  emptyAnomalyPage,
  emptyAnomalySheet,
  emptyPageCard,
  normalizeCard,
  normalizeCardFinish,
  parseAnomalySheet,
  BATTLE_SYSTEMS,
} from '@rtl/shared'
import Modal from '../../../../app/pages/utility/shared/Modal.vue'
import CardEditor from '../card/CardEditor.vue'
import FormatEditor from '../controls/FormatEditor.vue'
import MarkInserter from '../controls/MarkInserter.vue'
import TermEmojiPicker from '../controls/TermEmojiPicker.vue'
import TermMarkIcon from '@/app/pages/utility/turris/terms/TermMarkIcon.vue'
import { formatToCss } from '@/features/turris/terms/core/format'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { privateTermFromMind, privateTermsFromMechanisms } from '@/features/turris/terms/privateTerms'
import { ensureTermIndex } from '@/features/turris/terms/core/renderer'
import { useTermsStore } from '@/features/turris/store/terms'
import FieldNameHint from '@/features/turris/fields/FieldNameHint.vue'
import { supportsCardFinish } from '@/app/theme/resolve'

const props = defineProps<{
  entity: AnomalyEntity | null
  floorId: number | null
  floorLabel?: string
  saving?: boolean
}>()

const emit = defineEmits<{
  (e: 'save', payload: Record<string, unknown>): void
  (e: 'close'): void
}>()

function resolveSheet(entity: AnomalyEntity | null): AnomalySheet {
  if (entity) {
    const parsed = parseAnomalySheet(entity.sheet)
    if (parsed) return parsed
  }
  return emptyAnomalySheet()
}

const form = reactive({
  code: props.entity?.code ?? '',
  name: props.entity?.name ?? '',
  finish: normalizeCardFinish(props.entity?.finish),
  sheet: resolveSheet(props.entity),
})

const saveError = reactive<{ msg: string | null }>({ msg: null })

/* ---------- 情感书页（1~9 张） ---------- */
function addPage(): void {
  if (form.sheet.pages.length >= ANOMALY_ENTITY_PAGE_MAX) return
  form.sheet.pages.push(emptyAnomalyPage())
}
function removePage(i: number): void {
  if (form.sheet.pages.length <= 1) return
  form.sheet.pages.splice(i, 1)
}
function duplicatePage(i: number): void {
  if (form.sheet.pages.length >= ANOMALY_ENTITY_PAGE_MAX) return
  const clone = JSON.parse(JSON.stringify(form.sheet.pages[i])) as AnomalySheet['pages'][number]
  form.sheet.pages.splice(i + 1, 0, clone)
}
function movePage(i: number, dir: -1 | 1): void {
  const j = i + dir
  if (j < 0 || j >= form.sheet.pages.length) return
  const [p] = form.sheet.pages.splice(i, 1)
  form.sheet.pages.splice(j, 0, p!)
}
/* ---------- 特殊机制（与馆员 Mechanism 同构；机制名纳入实体私人词典） ---------- */
// 机制分类下拉 = 术语词典的「状态标签」分区（SQLite 经 store 缓存，单一术语源）。
const termsStore = useTermsStore()
const mechTypes = computed(
  () =>
    termsStore.sections
      .find((s) => s.id === '状态标签' && s.visible)
      ?.groups.flatMap((g) => g.entries.map((e) => e.name)) ?? [],
)

/** 实体私人词典：全部书页机制名+格式，EGO 卡牌预览渲染时优先于通用词典。 */
function editorPrivateTerms(): PrivateTerm[] {
  const list: PrivateTerm[] = []
  for (const p of form.sheet.pages) {
    list.push(...privateTermsFromMechanisms(p.mechanisms))
  }
  return list
}

/* ---------- textarea 自动增高（与馆员编辑器对齐）：打开时按已有内容初始化，输入时实时撑高 ---------- */
function autoGrow(target: Event | HTMLTextAreaElement): void {
  const el = target instanceof HTMLTextAreaElement ? target : (target.target as HTMLTextAreaElement)
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}
onMounted(() => {
  void ensureTermIndex()
  void nextTick(() => {
    document.querySelectorAll<HTMLTextAreaElement>('.modal .auto-grow').forEach((el) => autoGrow(el))
  })
})

function addMechanism(i: number): void {
  form.sheet.pages[i]?.mechanisms.push({ name: '', stack: '', type: '', desc: '' })
}
function removeMechanism(i: number, mi: number): void {
  form.sheet.pages[i]?.mechanisms.splice(mi, 1)
}
function duplicateMechanism(i: number, mi: number): void {
  const page = form.sheet.pages[i]
  if (!page) return
  const clone = JSON.parse(JSON.stringify(page.mechanisms[mi])) as Mechanism
  page.mechanisms.splice(mi + 1, 0, clone)
}
function insertAtMechanismDesc(i: number, mi: number, text: string): void {
  const m = form.sheet.pages[i]?.mechanisms[mi]
  if (m) m.desc += text
}
function mechFormat(m: Mechanism): TermFormatOf {
  if (!m.format) {
    m.format = { color: '#e6c15a', bold: false, italic: false, underline: 'none' }
  }
  return m.format
}
type TermFormatOf = NonNullable<Mechanism['format']>
function insertAtPageEffect(i: number, text: string): void {
  const p = form.sheet.pages[i]
  if (p) p.effect += text
}

/* ---------- 二级卡牌（书页内附加卡牌：预览按小卡渲染，结构与常规卡牌一致） ---------- */
// 折叠账本：只有展开的那张才挂 CardEditor —— 一页挂 3 个完整编辑器会把弹窗撑爆。
const openCardKeys = reactive(new Set<string>())
function cardKey(pageIndex: number, cardIndex: number): string {
  return `${pageIndex}:${cardIndex}`
}
function isCardOpen(pageIndex: number, cardIndex: number): boolean {
  return openCardKeys.has(cardKey(pageIndex, cardIndex))
}
function toggleCard(pageIndex: number, cardIndex: number): void {
  const key = cardKey(pageIndex, cardIndex)
  if (openCardKeys.has(key)) openCardKeys.delete(key)
  else openCardKeys.add(key)
}
function addPageCard(pageIndex: number): void {
  const page = form.sheet.pages[pageIndex]
  if (!page) return
  page.cards = page.cards ?? []
  page.cards.push(emptyPageCard())
  openCardKeys.add(cardKey(pageIndex, page.cards.length - 1))
}
function removePageCard(pageIndex: number, cardIndex: number): void {
  const page = form.sheet.pages[pageIndex]
  if (!page?.cards) return
  page.cards.splice(cardIndex, 1)
  openCardKeys.delete(cardKey(pageIndex, cardIndex))
}
function duplicatePageCard(pageIndex: number, cardIndex: number): void {
  const list = form.sheet.pages[pageIndex]?.cards
  const source = list?.[cardIndex]
  if (!list || !source) return
  const clone = JSON.parse(JSON.stringify(source)) as BattleCard
  list.splice(cardIndex + 1, 0, clone)
  openCardKeys.add(cardKey(pageIndex, cardIndex + 1))
}
function movePageCard(pageIndex: number, cardIndex: number, dir: -1 | 1): void {
  const list = form.sheet.pages[pageIndex]?.cards
  if (!list) return
  const j = cardIndex + dir
  if (j < 0 || j >= list.length) return
  const [card] = list.splice(cardIndex, 1)
  if (card) list.splice(j, 0, card)
}

/* ---------- 二级卡牌：卡名染色（自由取色，与特殊机制同构） ---------- */
// 默认**不启用**：不写 nameFormat 就是卡面原色，避免打开编辑器就把所有卡刷成金色。
function setCardNameFormat(card: BattleCard, on: boolean): void {
  if (!on) {
    card.nameFormat = undefined
    return
  }
  card.nameFormat = { color: '#e6c15a', bold: false, italic: false, underline: 'none' }
}
function cardNameFormat(card: BattleCard): TermFormat {
  if (!card.nameFormat) card.nameFormat = { color: '#e6c15a', bold: false, italic: false, underline: 'none' }
  return card.nameFormat
}

/* ---------- EGO 卡牌 ---------- */
function addEgo(): void {
  form.sheet.egoCards.push(emptyEgoCard())
}
function removeEgo(i: number): void {
  form.sheet.egoCards.splice(i, 1)
}
function duplicateEgo(i: number): void {
  const clone = JSON.parse(JSON.stringify(form.sheet.egoCards[i])) as EgoCard
  form.sheet.egoCards.splice(i + 1, 0, clone)
}
function moveEgo(i: number, dir: -1 | 1): void {
  const list = form.sheet.egoCards
  const j = i + dir
  if (j < 0 || j >= list.length) return
  const tmp = list[i]!
  list[i] = list[j]!
  list[j] = tmp
}
function insertAtEgoPassive(i: number, text: string): void {
  const c = form.sheet.egoCards[i]
  if (!c) return
  c.egoPassive = c.egoPassive ?? { name: '', effect: '' }
  c.egoPassive.effect += text
}
for (const c of form.sheet.egoCards) normalizeCard(c)

function submit(): void {
  if (!form.name.trim()) {
    saveError.msg = '异常实体名称不能为空'
    return
  }
  saveError.msg = null
  emit('save', {
    floorId: props.floorId,
    code: form.code,
    name: form.name,
    finish: form.finish,
    sheet: JSON.stringify(form.sheet),
  })
}
</script>

<template>
  <Modal
    :title="entity ? `编辑异常实体 · ${entity.name}` : '新建异常实体'"
    wide
    @close="emit('close')"
  >
    <p v-if="floorLabel" class="floor-label">隶属楼层：{{ floorLabel }}</p>

    <div class="head-grid">
      <label>实体编号</label>
      <input v-model="form.code" placeholder="如：SCL-88892（可留空）" />
      <label>异常实体名称</label>
      <input v-model="form.name" placeholder="如：欢乐泰迪" />
      <label v-if="supportsCardFinish()">装订版本</label>
      <select v-if="supportsCardFinish()" v-model="form.finish" title="整个实体的规则母页、衍生二级卡与 EGO 工作区共用">
        <option value="expressionist">表现主义版</option>
        <option value="realistic">现实主义版</option>
        <option value="paperback">平装版</option>
      </select>
    </div>

    <!-- 情感书页 -->
    <div class="section">
      <div class="section__head">
        <h3>📙 情感书页（1~{{ ANOMALY_ENTITY_PAGE_MAX }} 张）</h3>
        <button type="button" class="btn btn--sm" :disabled="form.sheet.pages.length >= ANOMALY_ENTITY_PAGE_MAX" @click="addPage">
          ＋ 添加书页
        </button>
      </div>

      <div v-for="(p, i) in form.sheet.pages" :key="i" class="page-block">
        <div class="page-block__head">
          <span class="page-block__no">{{ i + 1 }}.</span>
          <div class="page-block__ops">
            <button type="button" class="mini" :disabled="i === 0" @click="movePage(i, -1)">↑</button>
            <button type="button" class="mini" :disabled="i === form.sheet.pages.length - 1" @click="movePage(i, 1)">↓</button>
            <button type="button" class="mini" @click="duplicatePage(i)">复制</button>
            <button
              type="button"
              class="mini mini--danger"
              :disabled="form.sheet.pages.length <= 1"
              @click="removePage(i)"
            >
              删除
            </button>
          </div>
        </div>
        <div class="page-grid">
          <label>书页名称</label>
          <input v-model="p.name" placeholder="如：思念的拥抱" />
          <label>所需情感点数</label>
          <input v-model="p.cost" placeholder="如：正面Ⅰ / 负面Ⅱ / 正面Ⅱ/负面Ⅱ" />
        </div>
        <div class="effect-field">
          <label>效果</label>
          <textarea v-model="p.effect" rows="2" class="auto-grow" placeholder="【选择一名馆员】…" @input="autoGrow"></textarea>
          <MarkInserter @insert="(t: string) => insertAtPageEffect(i, t)" />
        </div>
        <div class="mech-field">
          <div class="mech-field__head">
            <label><span class="sq">▪️</span> 特殊机制（0~n 条 · 机制名纳入私人词典）</label>
            <button type="button" class="mini" @click="addMechanism(i)">＋ 添加机制</button>
          </div>
          <div v-for="(m, mi) in p.mechanisms" :key="mi" class="mech-item">
            <div class="mech-item__head">
              <input v-model="m.name" placeholder="机制名称" class="mech-item__name" />
              <FieldNameHint :name="m.name" />
              <input v-model="m.stack" placeholder="层数" class="mw-sm" />
              <select v-model="m.type" class="mw-lg">
                <option value="">分类</option>
                <option v-for="t in mechTypes" :key="t" :value="t">{{ t }}</option>
              </select>
              <TermEmojiPicker v-model="m.emoji" />
              <button type="button" class="mini" @click="duplicateMechanism(i, mi)">复制</button>
              <button type="button" class="x" @click="removeMechanism(i, mi)">×</button>
            </div>
            <div class="mech-item__desc">
              <textarea v-model="m.desc" rows="2" class="auto-grow" placeholder="机制描述（可用「插入术语」）" @input="autoGrow"></textarea>
              <MarkInserter @insert="(t: string) => insertAtMechanismDesc(i, mi, t)" />
            </div>
            <div class="mech-item__format">
              <span class="mech-preview" :style="formatToCss(mechFormat(m))"><TermMarkIcon :emoji="m.emoji" :dot="false" />{{ m.name || '机制名' }}</span>
              <FormatEditor :format="mechFormat(m)" />
            </div>
          </div>
        </div>

        <!-- 二级卡牌：书页效果产出的附加卡牌，预览里按小卡渲染 -->
        <div class="card-field">
          <div class="mech-field__head">
            <label><span class="sq">🎴</span> 二级卡牌（0~n 张 · 预览按小卡渲染）</label>
            <button type="button" class="mini" @click="addPageCard(i)">＋ 添加卡牌</button>
          </div>
          <div v-for="(c, ci) in p.cards ?? []" :key="ci" class="page-card-item">
            <div class="page-card-item__head">
              <button type="button" class="page-card-item__toggle" @click="toggleCard(i, ci)">
                <span class="page-card-item__arrow">{{ isCardOpen(i, ci) ? '▾' : '▸' }}</span>
                <span class="page-card-item__name">{{ c.name || '（未命名卡牌）' }}</span>
                <span class="page-card-item__meta">{{ c.cost }} 费 · {{ c.type || '未分类' }}</span>
              </button>
              <button type="button" class="mini" :disabled="ci === 0" @click="movePageCard(i, ci, -1)">↑</button>
              <button type="button" class="mini" :disabled="ci === (p.cards?.length ?? 0) - 1" @click="movePageCard(i, ci, 1)">↓</button>
              <button type="button" class="mini" @click="duplicatePageCard(i, ci)">复制</button>
              <button type="button" class="x" @click="removePageCard(i, ci)">×</button>
            </div>
            <!-- 卡名染色：与特殊机制同构的自由取色；只染卡名，类型色不变 -->
            <div class="page-card-item__name">
              <label class="name-toggle">
                <input
                  type="checkbox"
                  :checked="!!c.nameFormat"
                  @change="setCardNameFormat(c, ($event.target as HTMLInputElement).checked)"
                />
                卡名染色
              </label>
              <template v-if="c.nameFormat">
                <span class="name-preview" :style="formatToCss(cardNameFormat(c), false)">{{ c.name || '卡牌名称' }}</span>
                <FormatEditor :format="cardNameFormat(c)" />
              </template>
            </div>
            <div v-if="isCardOpen(i, ci)" class="page-card-item__editor">
              <CardEditor
                :card="c"
                :show-finish="false"
                cost-label="费用"
                :render-terms="true"
                :private-terms="editorPrivateTerms()"
                :prefixes="BATTLE_SYSTEMS.lob.cardPrefixes"
                @duplicate="duplicatePageCard(i, ci)"
                @remove="removePageCard(i, ci)"
              />
            </div>
          </div>
          <p v-if="!(p.cards && p.cards.length)" class="hint">
            书页效果若会发放附加卡牌（如蕾蒂希娅「礼物」），在这里建卡，并把原来那条同名机制删掉。
          </p>
        </div>
      </div>
    </div>

    <!-- EGO 卡牌 -->
    <div class="section section--ego">
      <div class="section__head">
        <h3 class="ego-title">⚔️ EGO卡牌（默认 1 张，可增删）</h3>
        <button type="button" class="btn btn--sm" @click="addEgo">＋ 添加EGO卡牌</button>
      </div>
      <p class="hint">卡牌格式与常规战斗卡牌一致；每张 EGO 卡牌下方各带一条 EGO被动。</p>

      <div v-for="(c, i) in form.sheet.egoCards" :key="i" class="ego-block">
        <div class="ego-block__head">
          <span class="ego-block__no">EGO {{ i + 1 }}</span>
        </div>
        <CardEditor :card="c" :show-finish="false" cost-label="光芒" :render-terms="true" :private-terms="editorPrivateTerms()" :prefixes="BATTLE_SYSTEMS.lob.cardPrefixes" :can-move-up="i > 0" :can-move-down="i < form.sheet.egoCards.length - 1" @duplicate="duplicateEgo(i)" @remove="removeEgo(i)" @move-up="moveEgo(i, -1)" @move-down="moveEgo(i, 1)" />
        <div class="passive-block">
          <div class="passive-grid">
            <label>EGO被动 · 名称</label>
            <input v-model="c.egoPassive!.name" placeholder="如：涌出的爱意" />
            <label>EGO被动 · 描述</label>
            <input v-model="c.egoPassive!.effect" placeholder="如：卡牌降低的费用可以跨舞台继承" />
          </div>
          <MarkInserter @insert="(t: string) => insertAtEgoPassive(i, t)" />
        </div>
      </div>
    </div>

    <template #footer>
      <span v-if="saveError.msg" class="error">{{ saveError.msg }}</span>
      <button type="button" class="btn btn--ghost" @click="emit('close')">取消</button>
      <button type="button" class="btn btn--primary" :disabled="saving" @click="submit">
        {{ saving ? '保存中…' : '保存实体' }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.floor-label {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--color-ink-faint);
}
.head-grid {
  display: grid;
  grid-template-columns: 110px 1fr 110px 1fr;
  gap: 10px 14px;
  align-items: center;
  margin-bottom: 16px;
}
.head-grid label,
.page-grid label,
.effect-field > label,
.mech-field label,
.passive-grid label {
  font-size: 13px;
  color: var(--color-ink-dim);
  white-space: nowrap;
}
.head-grid input,
.head-grid select,
.page-grid input,
.effect-field textarea,
.passive-grid input {
  width: 100%;
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 8px 10px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
}
.head-grid input:focus,
.head-grid select:focus,
.page-grid input:focus,
.effect-field textarea:focus,
.passive-grid input:focus {
  border-color: var(--accent);
}
.section {
  margin-bottom: 18px;
}
.section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.section__head h3 {
  margin: 0;
  font-size: 15px;
  color: var(--color-ink);
}
.ego-title {
  color: #f5d87e;
}
.ego-block {
  border: var(--bd-w) var(--bd-style) rgba(240, 199, 94, 0.35);
  border-radius: var(--radius);
  background: linear-gradient(150deg, rgba(38, 30, 10, 0.35), rgba(20, 17, 10, 0.5));
  padding: 12px;
  margin-bottom: 14px;
}
.ego-block__head {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}
.ego-block__no {
  font-family: var(--font-display);
  font-size: 12px;
  color: #f0c75e;
  letter-spacing: 0.08em;
}
.passive-block {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  border-top: var(--bd-w) dashed rgba(240, 199, 94, 0.35);
  padding-top: 10px;
}
.passive-grid {
  flex: 1;
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 8px 12px;
  align-items: center;
}
.page-block {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  padding: 12px;
  margin-bottom: 10px;
}
.page-block__head {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}
.page-block__no {
  font-family: var(--font-display);
  font-size: 13px;
  color: var(--accent);
}
.page-block__ops {
  margin-left: auto;
  display: flex;
  gap: 6px;
}
.page-grid {
  display: grid;
  grid-template-columns: 110px 1fr 110px 1fr;
  gap: 10px 14px;
  align-items: center;
  margin-bottom: 10px;
}
.effect-field {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
}
.effect-field textarea {
  flex: 1;
  min-width: 260px;
  overflow-y: hidden;
  line-height: 1.6;
}
.mech-field {
  margin-top: 10px;
  border-left: 3px solid rgba(240, 199, 94, 0.5);
  padding: 6px 10px;
  background: rgba(240, 199, 94, 0.04);
  border-radius: var(--radius);
}
.mech-field__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.mech-field__head label {
  font-size: 12.5px;
}
/* 二级卡牌编辑块：与特殊机制同栏位、同密度；默认折叠成一行摘要 */
.card-field {
  margin-top: 10px;
  border-left: 3px solid rgba(230, 91, 91, 0.5);
  padding: 6px 10px;
  background: rgba(230, 91, 91, 0.04);
  border-radius: var(--radius);
}
.page-card-item {
  margin-top: 8px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-surface);
}
.page-card-item__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
}
.page-card-item__toggle {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: var(--color-ink);
  text-align: left;
  cursor: pointer;
}
.page-card-item__arrow {
  color: var(--accent);
  font-size: 11px;
}
.page-card-item__name {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.page-card-item__meta {
  color: var(--color-ink-faint);
  font-size: 11.5px;
  white-space: nowrap;
}
.page-card-item__editor {
  padding: 4px 10px 10px;
  border-top: var(--bd-w) var(--bd-style) var(--bd-color);
}
.page-card-item__name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 4px 10px 8px;
  border-top: var(--bd-w) var(--bd-style) var(--bd-color);
}
.name-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-ink-dim);
  font-size: 12px;
  white-space: nowrap;
}
.name-preview {
  min-width: 4em;
  padding: 2px 8px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  font-size: 14px;
}
.sq {
  color: var(--accent);
}
/* 特殊机制编辑块（与馆员机制编辑器同构） */
.mech-item {
  margin-top: 8px;
  padding: 8px 10px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-surface);
}
.mech-item__head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.mech-item__name {
  flex: 1;
  min-width: 140px;
}
.mw-sm {
  width: 90px;
  flex-shrink: 0;
}
.mw-lg {
  width: 150px;
  flex-shrink: 0;
}
.mech-item__head input,
.mech-item__head select,
.mech-item__desc textarea {
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 6px 10px;
  font-size: 13px;
  font-family: inherit;
  outline: none;
}
.mech-item__head input:focus,
.mech-item__head select:focus,
.mech-item__desc textarea:focus {
  border-color: var(--accent);
}
.mech-item__desc {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
  margin-top: 8px;
}
.mech-item__desc textarea {
  flex: 1;
  min-width: 240px;
  overflow-y: hidden;
  line-height: 1.6;
}
/* 自动增高文本域（与馆员编辑器同款）：高度由 JS 按内容撑开 */
.auto-grow {
  resize: none;
}
.mech-item__format {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 8px;
}
.mech-preview {
  font-size: 14px;
}
.btn {
  padding: 8px 16px;
  border-radius: var(--radius);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  background: var(--color-surface);
  color: var(--color-ink);
  font-size: 14px;
  cursor: pointer;
}
.btn--sm {
  padding: 4px 12px;
  font-size: 12px;
}
.btn:hover {
  border-color: var(--accent);
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.btn--primary {
  background: var(--accent);
  color: #1b1408;
  border-color: var(--accent);
  font-weight: 600;
}
.btn--ghost {
  background: transparent;
}
.mini {
  background: transparent;
  border: var(--bd-w) dashed var(--bd-color);
  color: var(--color-ink-dim);
  border-radius: var(--radius);
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
}
.mini:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.mini:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.mini--danger {
  color: #d9766a;
  border-color: rgba(217, 118, 106, 0.4);
}
.x {
  background: none;
  border: none;
  color: var(--color-ink-faint);
  cursor: pointer;
  font-size: 15px;
}
.hint {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--color-ink-faint);
}
.error {
  color: #e07a6b;
  font-size: 13px;
}
</style>
