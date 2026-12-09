<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { Floor, Librarian, LibrarianSheet, BattleSystemId, FloorTabInfo } from '@rtl/shared'
import { BATTLE_SYSTEMS, parseSheet, parseAnomalySheet, toRoman, countDeckCards, parseFloorAttributes, elementAttributeDisplay } from '@rtl/shared'
import type { AnomalyEntity, AnomalySheet, Mechanism } from '@rtl/shared'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import cardIcon from '@/features/turris/assets/cardIcon.png'
import type { PrivateTerm } from '@/features/turris/terms/renderer'
import { privateTermFromMind, privateTermsFromMechanisms } from '@/features/turris/terms/privateTerms'
import { formatToCss } from '@/features/turris/terms/format'
import FloorEditorModal from './FloorEditorModal.vue'
import AnomalyCodeLink from '@/app/pages/utility/shared/AnomalyCodeLink.vue'
import LibrarianEditorModal from './LibrarianEditorModal.vue'
import AnomalyEntityEditorModal from './AnomalyEntityEditorModal.vue'
import { resolveCard, resolveMiniCard, resolvePreview, resolveTermsText } from '@/app/theme/resolve'
import CardCarousel from '@/app/pages/utility/turris/card/CardCarousel.vue'
import CarouselNav from '@/app/pages/utility/turris/card/CarouselNav.vue'

const floors = ref<Floor[]>([])
const librarians = ref<Librarian[]>([])
const anomalyEntities = ref<AnomalyEntity[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

const expandedId = ref<number | null>(null)

// 卡牌/预览/词条样式叶子由解析器按当前主题注入。
const CardComponent = defineAsyncComponent(resolveCard())
const MiniCard = defineAsyncComponent(resolveMiniCard())
const PreviewModal = defineAsyncComponent(resolvePreview())
const RenderedText = defineAsyncComponent(resolveTermsText())

const saving = ref(false)
const saveError = ref<string | null>(null)

const floorModal = ref<{ open: boolean; floor: Floor | null }>({ open: false, floor: null })
const libModal = ref<{ open: boolean; librarian: Librarian | null; floorId: number | null }>({
  open: false,
  librarian: null,
  floorId: null,
})
const entityModal = ref<{ open: boolean; entity: AnomalyEntity | null; floorId: number | null }>({
  open: false,
  entity: null,
  floorId: null,
})
const preview = ref<{ open: boolean; librarian: Librarian | null }>({ open: false, librarian: null })

const dragFloorId = ref<number | null>(null)
const dragLibId = ref<number | null>(null)

/* 楼层展开区的二级折叠菜单：key 形如 `libs-3` / `extra-3` / `anom-3`。 */
const openPanels = reactive(new Set<string>())
function togglePanel(key: string): void {
  if (openPanels.has(key)) openPanels.delete(key)
  else openPanels.add(key)
}
/* 展开的异常实体行。 */
const openEntities = reactive(new Set<number>())
function toggleEntity(id: number): void {
  if (openEntities.has(id)) openEntities.delete(id)
  else openEntities.add(id)
}

const floorsSorted = computed(() =>
  [...floors.value].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
)

function libSort<T extends { sortOrder: number; id: number }>(a: T, b: T): number {
  return a.sortOrder - b.sortOrder || a.id - b.id
}

const libsByFloor = computed<Map<number, Librarian[]>>(() => {
  const map = new Map<number, Librarian[]>()
  for (const l of librarians.value) {
    if (l.floorId == null) continue
    const arr = map.get(l.floorId) ?? []
    arr.push(l)
    map.set(l.floorId, arr)
  }
  for (const arr of map.values()) arr.sort(libSort)
  return map
})

/** 常规馆员（rarity 为空）。 */
const regLibsByFloor = computed<Map<number, Librarian[]>>(() => {
  const map = new Map<number, Librarian[]>()
  for (const [floorId, arr] of libsByFloor.value) {
    const reg = arr.filter((l) => !l.rarity)
    if (reg.length) map.set(floorId, reg)
  }
  return map
})

/** 附加单位（带稀有度前缀）。 */
const extraLibsByFloor = computed<Map<number, Librarian[]>>(() => {
  const map = new Map<number, Librarian[]>()
  for (const [floorId, arr] of libsByFloor.value) {
    const extra = arr.filter((l) => !!l.rarity)
    if (extra.length) map.set(floorId, extra)
  }
  return map
})

const orphanLibs = computed<Librarian[]>(() =>
  librarians.value.filter((l) => l.floorId == null).sort(libSort),
)

const entitiesByFloor = computed<Map<number, AnomalyEntity[]>>(() => {
  const map = new Map<number, AnomalyEntity[]>()
  for (const e of anomalyEntities.value) {
    if (e.floorId == null) continue
    const arr = map.get(e.floorId) ?? []
    arr.push(e)
    map.set(e.floorId, arr)
  }
  for (const arr of map.values()) arr.sort(libSort)
  return map
})

const romanMap = computed<Map<number, string>>(() => {
  const map = new Map<number, string>()
  // 每楼层独立计数（orphan 区用 -1 作为楼层键）；附加单位不占编号
  const counters = new Map<number, number>()
  const assign = (floorId: number, arr: Librarian[]) => {
    for (const l of arr) {
      if (l.rarity) continue
      const next = (counters.get(floorId) ?? 0) + 1
      counters.set(floorId, next)
      map.set(l.id, toRoman(next))
    }
  }
  for (const f of floorsSorted.value) assign(f.id, libsByFloor.value.get(f.id) ?? [])
  assign(-1, orphanLibs.value)
  return map
})

/* ---------- 解析缓存：同一份 sheet 文本只解析一次，行数据未变则直接复用 ---------- */
interface MemoEntry<T> {
  raw: string
  parsed: T
}
const libSheetMemo = new Map<number, MemoEntry<LibrarianSheet | null>>()
const entSheetMemo = new Map<number, MemoEntry<AnomalySheet | null>>()
const privateTermsMemo = new Map<number, MemoEntry<PrivateTerm[]>>()

function memoized<T>(store: Map<number, MemoEntry<T>>, id: number, raw: string, parse: () => T): T {
  const hit = store.get(id)
  if (hit && hit.raw === raw) return hit.parsed
  const parsed = parse()
  store.set(id, { raw, parsed })
  return parsed
}

/** 清理已删除行的缓存项（load 成功后调用；Map 迭代中删除当前项是安全的）。 */
function pruneMemos<T>(store: Map<number, MemoEntry<T>>, ids: Set<number>): void {
  for (const id of store.keys()) if (!ids.has(id)) store.delete(id)
}

function sheetOf(row: Librarian): LibrarianSheet | null {
  return memoized(libSheetMemo, row.id, row.sheet, () => parseSheet(row.sheet))
}

function anomalySheetOf(e: AnomalyEntity) {
  return memoized(entSheetMemo, e.id, e.sheet, () => parseAnomalySheet(e.sheet))
}

/** 实体私人词典：全部书页的特殊机制名+字体格式（渲染时优先于通用词典）。 */
function privateTermsOf(e: AnomalyEntity): PrivateTerm[] {
  return memoized(privateTermsMemo, e.id, e.sheet, () => {
    const list: PrivateTerm[] = []
    for (const p of anomalySheetOf(e)?.pages ?? []) {
      list.push(...privateTermsFromMechanisms(p.mechanisms))
    }
    return list
  })
}

/** 机制名的展示样式（无 format 时回退默认金色）。 */
function mechNameStyle(m: Mechanism): Record<string, string> {
  return formatToCss(m.format ?? { color: '#e6c15a', bold: false, italic: false, underline: 'none' })
}

/* ---------- 异常实体 EGO 卡牌轮播（每个实体各自记一个下标，互不干扰） ---------- */
const egoIndexMap = reactive(new Map<number, number>())
function egoIndexOf(entityId: number): number {
  return egoIndexMap.get(entityId) ?? 0
}
function egoGo(entityId: number, count: number, dir: 1 | -1): void {
  if (count <= 1) return
  const cur = egoIndexOf(entityId)
  egoIndexMap.set(entityId, (cur + dir + count) % count)
}

function floorLabelOf(floorId: number | null): string {
  if (floorId == null) return '（无楼层）'
  const f = floors.value.find((x) => x.id === floorId)
  if (!f) return ''
  return `${f.code ? f.code + ' · ' : ''}${f.designation || f.name}`
}

/** 成本胶囊样式：正面=黄 · 负面=白 · 双极=黄白。 */
function costClass(cost: string): string {
  const hasPos = cost.includes('正面')
  const hasNeg = cost.includes('负面')
  if (hasPos && hasNeg) return 'cost--dual'
  if (hasPos) return 'cost--pos'
  if (hasNeg) return 'cost--neg'
  return 'cost--dual'
}

function coreName(row: Librarian): string {
  return row.title?.trim() || '核心书页未填写'
}

function deckCount(row: Librarian): number {
  const s = sheetOf(row)
  if (!s) return 0
  const zones = BATTLE_SYSTEMS[s.battleSystem]?.deckZones?.map((z) => z.key) ?? []
  const form = s.forms?.[0]
  return form ? countDeckCards(form.cards, zones) : 0
}

/** 卡组容量显示标签：多形态按形态列出卡组总卡数（如「文学少女 13 崇血者 9」），单形态为总卡数。 */
function deckCountLabel(row: Librarian): string {
  const s = sheetOf(row)
  if (!s) return '0'
  const zones = BATTLE_SYSTEMS[s.battleSystem]?.deckZones?.map((z) => z.key) ?? []
  const forms = s.forms ?? []
  if (forms.length >= 2) {
    return forms.map((f, i) => `${f.name || `形态 ${i + 1}`} ${countDeckCards(f.cards, zones)}`).join(' ')
  }
  return String(deckCount(row))
}

function systemCode(row: Librarian): string {
  const s = sheetOf(row)
  return s ? BATTLE_SYSTEMS[s.battleSystem]?.code ?? '' : ''
}

/** 楼层子模块：按楼层战斗系统取 floorTabs 配置；配置缺失时回退为通用两区 + 预留占位。 */
function floorTabsOf(f: Floor): FloorTabInfo[] {
  return (
    BATTLE_SYSTEMS[f.battleSystem]?.floorTabs ?? [
      { key: 'librarians', label: '馆员列表', icon: '📖' },
      { key: 'extras', label: '附加单位', icon: '⭐' },
      { key: 'reserved', label: '预留', icon: '🗃', hint: '该系统的专属子模块将在后续版本补充' },
    ]
  )
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const [fl, lib, ent] = await Promise.all([
      api.list<Floor>('floors'),
      api.list<Librarian>('librarians'),
      api.list<AnomalyEntity>('anomaly_entities'),
    ])
    floors.value = fl.map((f) => ({ ...f, attributes: parseFloorAttributes(f.attributes) }))
    librarians.value = lib
    anomalyEntities.value = ent
    // 楼层 Tab 预展开：总览页塔楼横带 ?floor=<id> 跳转直达
    if (!Number.isNaN(presetFloorId) && fl.some((f) => f.id === presetFloorId)) {
      expandedId.value = presetFloorId
    }
    // 馆员预览直达：?librarian=<id>（战斗模拟器结算页「了解详情」跳转过来）。
    // 展开该馆员所属楼层并自动打开预览弹窗；参数非法时静默忽略。
    const presetLibId = Number.parseInt(String(route.query.librarian ?? ''), 10)
    if (!Number.isNaN(presetLibId)) {
      const target = lib.find((l) => l.id === presetLibId)
      if (target) {
        if (target.floorId != null) expandedId.value = target.floorId
        // 等下一帧（楼层展开渲染出馆员列表）再打开预览，确保弹窗正常挂载
        setTimeout(() => {
          preview.value = { open: true, librarian: target }
        }, 0)
      }
    }
    // 清理已删除行的缓存项
    pruneMemos(libSheetMemo, new Set(lib.map((l) => l.id)))
    const entIds = new Set(ent.map((x) => x.id))
    pruneMemos(entSheetMemo, entIds)
    pruneMemos(privateTermsMemo, entIds)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

function toggleFloor(id: number): void {
  expandedId.value = expandedId.value === id ? null : id
}

/* ---------- floor CRUD ---------- */
function openFloorCreate(): void {
  floorModal.value = { open: true, floor: null }
}
function openFloorEdit(f: Floor): void {
  floorModal.value = { open: true, floor: f }
}
async function saveFloor(payload: Record<string, unknown>): Promise<void> {
  saving.value = true
  saveError.value = null
  try {
    if (floorModal.value.floor) {
      await api.update('floors', floorModal.value.floor.id, payload)
    } else {
      await api.create('floors', payload)
    }
    showToast(floorModal.value.floor ? '楼层已保存' : '楼层已创建')
    await load()
    floorModal.value = { open: false, floor: null }
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e)
  } finally {
    saving.value = false
  }
}
async function removeFloor(f: Floor): Promise<void> {
  if (!window.confirm(`确定删除楼层「${f.code || f.name}」及其馆员吗？`)) return
  try {
    await api.remove('floors', f.id)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

/* ---------- librarian CRUD ---------- */
function openLibCreate(floorId: number | null, rarity = ''): void {
  libModal.value = { open: true, librarian: null, floorId }
  libModalRarity.value = rarity
}
function openLibEdit(l: Librarian): void {
  libModal.value = { open: true, librarian: l, floorId: l.floorId }
  libModalRarity.value = l.rarity
}
/** 新建时给编辑器预选的稀有度。 */
const libModalRarity = ref('')
async function saveLibrarian(payload: Record<string, unknown>): Promise<void> {
  saving.value = true
  saveError.value = null
  try {
    const raw = (payload.sortOrder as number) ?? null
    if (libModal.value.librarian) {
      await api.update('librarians', libModal.value.librarian.id, payload)
    } else {
      const floorId = payload.floorId as number | null
      const group = payload.rarity ? extraLibsByFloor.value : regLibsByFloor.value
      const order = floorId != null ? (group.get(floorId)?.length ?? 0) : orphanLibs.value.length
      const withOrder = { ...payload, sortOrder: raw ?? order }
      await api.create('librarians', withOrder)
    }
    showToast(libModal.value.librarian ? '馆员已保存' : '馆员已创建')
    await load()
    libModal.value = { open: false, librarian: null, floorId: null }
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e)
  } finally {
    saving.value = false
  }
}
async function removeLibrarian(l: Librarian): Promise<void> {
  if (!window.confirm(`确定删除馆员「${l.name}」吗？`)) return
  try {
    await api.remove('librarians', l.id)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

/** 附加单位继承宿主私人词库：取宿主（正式单位）的解析后 sheet。 */
function hostSheetOf(lib: Librarian): LibrarianSheet | null {
  if (lib.hostLibrarianId == null) return null
  const host = librarians.value.find((x) => x.id === lib.hostLibrarianId)
  return host ? sheetOf(host) : null
}

function openPreview(l: Librarian): void {
  preview.value = { open: true, librarian: l }
}
function onPreviewClose(adapt?: number, hidden?: number): void {
  const lib = preview.value.librarian
  if (lib) {
    const target = librarians.value.find((x) => x.id === lib.id)
    if (target) {
      if (adapt != null) target.portraitAdapt = adapt
      if (hidden != null) target.showHiddenAttrs = hidden
    }
  }
  preview.value = { open: false, librarian: null }
}

/* ---------- anomaly entity CRUD ---------- */
function openEntityCreate(floorId: number | null): void {
  entityModal.value = { open: true, entity: null, floorId }
}
function openEntityEdit(e: AnomalyEntity): void {
  entityModal.value = { open: true, entity: e, floorId: e.floorId }
}
async function saveEntity(payload: Record<string, unknown>): Promise<void> {
  saving.value = true
  saveError.value = null
  try {
    if (entityModal.value.entity) {
      await api.update('anomaly_entities', entityModal.value.entity.id, payload)
    } else {
      const floorId = payload.floorId as number | null
      const order =
        floorId != null
          ? (entitiesByFloor.value.get(floorId)?.length ?? 0)
          : anomalyEntities.value.filter((e) => e.floorId == null).length
      await api.create('anomaly_entities', { ...payload, sortOrder: order })
    }
    showToast(entityModal.value.entity ? '异常实体已保存' : '异常实体已创建')
    await load()
    entityModal.value = { open: false, entity: null, floorId: null }
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e)
  } finally {
    saving.value = false
  }
}
async function removeEntity(e: AnomalyEntity): Promise<void> {
  if (!window.confirm(`确定删除异常实体「${e.name || '未命名'}」吗？`)) return
  try {
    await api.remove('anomaly_entities', e.id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}

/* ---------- drag reorder ---------- */
function reorderFloors(srcId: number, targetId: number): void {
  const list = [...floorsSorted.value]
  const from = list.findIndex((f) => f.id === srcId)
  const to = list.findIndex((f) => f.id === targetId)
  if (from < 0 || to < 0 || from === to) return
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved!)
  list.forEach((f, i) => (f.sortOrder = i + 1))
  floors.value = list
  persistFloorsOrder(list)
}

async function persistFloorsOrder(list: Floor[]): Promise<void> {
  try {
    await api.reorder(
      'floors',
      list.map((f) => ({ id: f.id, sortOrder: f.sortOrder })),
    )
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
    await load()
  }
}

function reorderLibs(srcId: number, targetId: number): void {
  const srcFloor = librarians.value.find((l) => l.id === srcId)?.floorId ?? null
  const tgtFloor = librarians.value.find((l) => l.id === targetId)?.floorId ?? null
  if (srcFloor == null || srcFloor !== tgtFloor) return
  const list = [...(libsByFloor.value.get(srcFloor) ?? [])]
  const from = list.findIndex((l) => l.id === srcId)
  const to = list.findIndex((l) => l.id === targetId)
  if (from < 0 || to < 0 || from === to) return
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved!)
  list.forEach((l, i) => (l.sortOrder = i + 1))
  // mutate main array to reflect new order for that floor
  const others = librarians.value.filter((l) => l.floorId !== srcFloor || !list.some((x) => x.id === l.id))
  librarians.value = [...others, ...list.map((l) => ({ ...l }))]
  persistLibsOrder(list)
}

async function persistLibsOrder(list: Librarian[]): Promise<void> {
  try {
    await api.reorder(
      'librarians',
      list.map((l) => ({ id: l.id, sortOrder: l.sortOrder })),
    )
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
    await load()
  }
}

function onFloorDrop(id: number): void {
  if (dragFloorId.value != null && dragFloorId.value !== id) {
    reorderFloors(dragFloorId.value, id)
  }
  dragFloorId.value = null
}

function onLibDrop(id: number): void {
  if (dragLibId.value != null && dragLibId.value !== id) {
    reorderLibs(dragLibId.value, id)
  }
  dragLibId.value = null
}

/* 新建馆员时的默认编号：目标楼层现有常规馆员数 + 1（未分配楼层同样独立计数）。 */
const nextRoman = computed(() => {
  const floorId = libModal.value.floorId
  const list = floorId == null ? orphanLibs.value : (libsByFloor.value.get(floorId) ?? [])
  return toRoman(list.filter((l) => !l.rarity).length + 1)
})

onMounted(load)

// 总览页塔楼横带点击带过来的 ?floor=<id>：加载完成后预展开对应楼层。
// 参数非法或指向不存在的楼层时静默忽略（保持全部收起）。
const route = useRoute()
const presetFloorId = Number.parseInt(String(route.query.floor ?? ''), 10)
</script>

<template>
  <div>
    <header class="page-header">
      <div class="page-header__eyebrow latin">Contignationes</div>
      <h1 class="page-header__title">楼层</h1>
      <p class="page-header__desc">
        点击楼层卡片展开该楼层馆员，拖动卡片角落的小三角可调整排序，编号会随展示顺序动态变化。
      </p>
    </header>

    <div class="toolbar">
      <button class="btn btn--primary" @click="openFloorCreate">＋ 新建楼层</button>
      <span v-if="error" class="error">{{ error }}</span>
    </div>

    <div v-if="saveError" class="error banner">{{ saveError }}</div>

    <div v-if="!loading && floors.length === 0 && librarians.length === 0" class="empty-state">
      <div class="empty-state__title">还没有楼层</div>
      <p class="kai" style="font-size: 13px">点击「新建楼层」开始录入。</p>
    </div>

    <!-- 加载骨架屏：形状与楼层卡一致，加载完成后由真实列表替换 -->
    <div v-if="loading && floorsSorted.length === 0" class="floors" aria-hidden="true">
      <div v-for="i in 4" :key="i" class="floor-skel">
        <div class="floor-skel__art skel-shimmer"></div>
        <div class="floor-skel__body">
          <div class="skel-shimmer floor-skel__chip"></div>
          <div class="skel-shimmer floor-skel__chip floor-skel__chip--sm"></div>
          <div class="skel-shimmer floor-skel__line"></div>
        </div>
      </div>
    </div>

    <div v-else class="floors">
      <section v-for="f in floorsSorted" :key="f.id" class="floor" :class="{ 'is-open': expandedId === f.id }">
        <article
          class="floor-card"
          @click="toggleFloor(f.id)"
          @dragover.prevent
          @drop.prevent="onFloorDrop(f.id)"
        >
          <button
            type="button"
            class="drag-handle"
            draggable="true"
            title="按住拖动调整楼层顺序"
            @click.stop
            @dragstart.prevent="dragFloorId = f.id"
            @dragend="dragFloorId = null"
          ></button>
          <div class="floor-card__art">
            <img v-if="f.artwork" :src="f.artwork" :alt="f.designation || f.name" />
            <div v-else class="art-ph">无背景图</div>
            <div class="art-shade"></div>
          </div>
          <div class="floor-card__body">
            <div class="floor-card__meta">
              <span class="chip chip--accent">{{ f.code || '未编号' }}</span>
              <span class="chip">{{ BATTLE_SYSTEMS[f.battleSystem]?.code ?? f.battleSystem }}</span>
              <span class="chip">馆员 {{ regLibsByFloor.get(f.id)?.length ?? 0 }}</span>
              <span class="chip">附加单位 {{ extraLibsByFloor.get(f.id)?.length ?? 0 }}</span>
              <span class="chip">异常实体 {{ entitiesByFloor.get(f.id)?.length ?? 0 }}</span>
            </div>
            <h2 class="floor-card__name">{{ f.designation || f.name }}</h2>
            <p class="floor-card__theme">{{ f.theme || '（未填写风格）' }}</p>
            <p v-if="elementAttributeDisplay(f.attributes).length" class="floor-card__attrs">元素属性：{{ elementAttributeDisplay(f.attributes).join(' · ') }}</p>
          </div>
          <button type="button" class="chevron" @click.stop="toggleFloor(f.id)">
            {{ expandedId === f.id ? '▲' : '▼' }}
          </button>
        </article>

        <Transition name="fd-fade">
          <div
            v-if="expandedId === f.id"
            class="floor-detail"
            @dragover.prevent
            @drop.prevent="onFloorDrop(f.id)"
          >
            <div class="floor-actions">
              <button class="btn" @click="openFloorEdit(f)">编辑楼层</button>
              <button class="btn btn--danger" @click="removeFloor(f)">删除楼层</button>
            </div>

            <div class="subnav">
              <!-- 楼层子模块：按战斗系统 floorTabs 配置渲染（librarians/extras 通用，abnormalEntities=LOB，其余预留） -->
              <template v-for="tab in floorTabsOf(f)" :key="tab.key + '-' + f.id">
              <!-- ===== 子模块：馆员列表 ===== -->
              <div v-if="tab.key === 'librarians'" class="submenu">
                <button type="button" class="submenu__head" @click="togglePanel(`libs-${f.id}`)">
                  <span class="submenu__icon">{{ tab.icon }}</span>
                  <span class="submenu__title">{{ tab.label }}</span>
                  <span class="submenu__count">
                    <span class="chip">{{ regLibsByFloor.get(f.id)?.length ?? 0 }}</span>
                    <span class="submenu__arrow">{{ openPanels.has(`libs-${f.id}`) ? '▼' : '▶' }}</span>
                  </span>
                </button>
                <div v-show="openPanels.has(`libs-${f.id}`)" class="submenu__body">
                  <div class="submenu__actions">
                    <button class="btn btn--primary btn--sm" @click="openLibCreate(f.id)">＋ 添加馆员</button>
                    <span class="submenu__note">常规馆员 · 拖动卡片可调整顺序 · 编号动态生成</span>
                  </div>
                  <div v-if="(regLibsByFloor.get(f.id)?.length ?? 0) === 0" class="empty-state empty-state--sm">
                    <div class="empty-state__title">本楼层暂无馆员</div>
                  </div>
                  <div v-else class="lib-grid">
                    <article
                      v-for="l in regLibsByFloor.get(f.id)"
                      :key="l.id"
                      class="lib-card"
                      @dragover.prevent
                      @drop.prevent="onLibDrop(l.id)"
                    >
                      <button
                        type="button"
                        class="drag-handle drag-handle--sm"
                        draggable="true"
                        title="按住拖动调整馆员顺序"
                        @click.stop
                        @dragstart.prevent="dragLibId = l.id"
                        @dragend="dragLibId = null"
                      ></button>
                      <div class="lib-roman">{{ romanMap.get(l.id) }}</div>
                      <div class="lib-top">
                        <div class="lib-portrait">
                          <img v-if="l.portraitPreview" :src="l.portraitPreview" :alt="l.name" />
                          <img v-else-if="l.portrait" :src="l.portrait" :alt="l.name" />
                          <span v-else class="ph">无立绘</span>
                        </div>
                        <div class="lib-head">
                          <div class="lib-chips">
                            <span v-if="systemCode(l)" class="chip chip--accent">{{ systemCode(l) }}</span>
                            <span v-if="sheetOf(l)" class="chip">
                              <img class="chip-icon" :src="cardIcon" alt="卡牌" />
                              卡组容量 {{ deckCountLabel(l) }}
                            </span>
                          </div>
                          <h3 class="lib-name">{{ l.name }}</h3>
                        </div>
                      </div>
                      <div class="lib-bottom">
                        <p class="lib-core">{{ coreName(l) }}</p>
                        <div class="lib-actions">
                          <button class="btn btn--sm" @click="openLibEdit(l)">编辑</button>
                          <button class="btn btn--sm" @click="openPreview(l)">预览</button>
                          <button class="btn btn--sm btn--danger" @click="removeLibrarian(l)">删除</button>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>
              </div>

              <!-- ===== 子模块：附加单位 ===== -->
              <div v-else-if="tab.key === 'extras'" class="submenu submenu--extra">
                <button type="button" class="submenu__head" @click="togglePanel(`extra-${f.id}`)">
                  <span class="submenu__icon">{{ tab.icon }}</span>
                  <span class="submenu__title">{{ tab.label }}</span>
                  <span class="submenu__count">
                    <span class="chip">{{ extraLibsByFloor.get(f.id)?.length ?? 0 }}</span>
                    <span class="submenu__arrow">{{ openPanels.has(`extra-${f.id}`) ? '▼' : '▶' }}</span>
                  </span>
                </button>
                <div v-show="openPanels.has(`extra-${f.id}`)" class="submenu__body">
                  <div class="submenu__actions">
                    <button class="btn btn--primary btn--sm" @click="openLibCreate(f.id, 'RR')">＋ 添加附加单位</button>
                    <span class="submenu__note">带稀有度前缀的馆员 · 被动/机制/卡组编辑与常规馆员完全一致</span>
                  </div>
                  <div v-if="(extraLibsByFloor.get(f.id)?.length ?? 0) === 0" class="empty-state empty-state--sm">
                    <div class="empty-state__title">本楼层暂无附加单位</div>
                  </div>
                  <div v-else class="lib-grid">
                    <article v-for="l in extraLibsByFloor.get(f.id)" :key="l.id" class="lib-card lib-card--extra">
                      <div class="lib-top">
                        <div class="lib-portrait">
                          <img v-if="l.portraitPreview" :src="l.portraitPreview" :alt="l.name" />
                          <img v-else-if="l.portrait" :src="l.portrait" :alt="l.name" />
                          <span v-else class="ph">无立绘</span>
                        </div>
                        <div class="lib-head">
                          <div class="lib-chips">
                            <span class="rarity-badge" :class="`rarity--${l.rarity}`">{{ l.rarity }}</span>
                            <span v-if="systemCode(l)" class="chip">{{ systemCode(l) }}</span>
                            <span v-if="sheetOf(l)" class="chip">卡组容量 {{ deckCountLabel(l) }}</span>
                          </div>
                          <h3 class="lib-name">{{ l.name }}</h3>
                        </div>
                      </div>
                      <div class="lib-bottom">
                        <p class="lib-core"><em>{{ l.rarity }}</em> {{ coreName(l) }}</p>
                        <div class="lib-actions">
                          <button class="btn btn--sm" @click="openLibEdit(l)">编辑</button>
                          <button class="btn btn--sm" @click="openPreview(l)">预览</button>
                          <button class="btn btn--sm btn--danger" @click="removeLibrarian(l)">删除</button>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>
              </div>

              <!-- ===== 子模块：情感书页（LOB） ===== -->
              <div v-else-if="tab.key === 'abnormalEntities'" class="submenu" :class="{ 'submenu--anomaly': f.battleSystem === 'lob' }">
                <button type="button" class="submenu__head" @click="togglePanel(`anom-${f.id}`)">
                  <span class="submenu__icon">{{ tab.icon }}</span>
                  <span class="submenu__title">{{ tab.label }}</span>
                  <span class="submenu__count">
                    <span class="chip">{{ BATTLE_SYSTEMS[f.battleSystem]?.code ?? f.battleSystem }}</span>
                    <span class="chip">{{ entitiesByFloor.get(f.id)?.length ?? 0 }}</span>
                    <span class="submenu__arrow">{{ openPanels.has(`anom-${f.id}`) ? '▼' : '▶' }}</span>
                  </span>
                </button>
                <div v-show="openPanels.has(`anom-${f.id}`)" class="submenu__body">
                  <!-- LOB：异常实体列表 -->
                  <template v-if="f.battleSystem === 'lob'">
                    <div class="submenu__actions">
                      <button class="btn btn--primary btn--sm" @click="openEntityCreate(f.id)">＋ 新建异常实体</button>
                      <span class="submenu__note">每个实体 = 异常实体名称 + 1~9 张情感书页 + EGO卡牌（含EGO被动）</span>
                    </div>
                    <div v-if="(entitiesByFloor.get(f.id)?.length ?? 0) === 0" class="empty-state empty-state--sm">
                      <div class="empty-state__title">本楼层暂无异常实体</div>
                    </div>
                    <div v-else class="entity-list">
                      <div v-for="e in entitiesByFloor.get(f.id)" :key="e.id" class="entity-row">
                        <button type="button" class="entity-row__head" @click="toggleEntity(e.id)">
                          <AnomalyCodeLink :code="e.code || 'SCL-'" />
                          <span class="entity-name">&lt;{{ e.name || '未命名' }}&gt;</span>
                          <span class="entity-summary">
                            <span class="chip">书页 {{ anomalySheetOf(e)?.pages.length ?? 0 }}</span>
                            <span class="chip">EGO {{ anomalySheetOf(e)?.egoCards.length ?? 0 }}</span>
                          </span>
                          <span class="entity-arrow">{{ openEntities.has(e.id) ? '▼' : '▶' }}</span>
                        </button>
                        <div v-if="openEntities.has(e.id)" class="entity-row__body">
                          <div class="entity-col">
                            <p class="entity-col__title">情感书页</p>
                            <div v-for="(p, pi) in anomalySheetOf(e)?.pages ?? []" :key="pi" class="epage">
                              <div class="epage__head">
                                <span class="epage__idx">{{ pi + 1 }}.</span>
                                <span class="epage__name">{{ p.name || '未命名' }}</span>
                                <span class="epage__cost">
                                  <span class="cost-chip" :class="costClass(p.cost)">{{ p.cost || '—' }}</span>
                                </span>
                              </div>
                              <p class="epage__effect"><RenderedText :text="p.effect" :private-terms="privateTermsOf(e)" /></p>
                              <p v-for="(m, mi) in p.mechanisms" :key="mi" class="epage__mech">
                                <span class="sq">▪️</span>
                                <span v-if="m.name" class="mech-name" :style="mechNameStyle(m)">
                                  {{ m.name }}<template v-if="m.stack">&nbsp;{{ m.stack }}层</template>
                                </span>
                                <RenderedText :text="m.desc" :private-terms="privateTermsOf(e)" />
                              </p>
                              <!-- 二级卡牌：书页效果产出的附加卡牌（小卡） -->
                              <div v-if="p.cards?.length" class="epage-cards">
                                <span class="epage-cards__label">关联卡牌</span>
                                <div class="epage-cards__row">
                                  <MiniCard v-for="(pc, pci) in p.cards" :key="pci" :card="pc" :source="`${e.name} / ${p.name}`" />
                                </div>
                              </div>
                            </div>
                          </div>
                          <div class="entity-col">
                            <p class="entity-col__title">
                              EGO卡牌
                              <CarouselNav
                                :index="egoIndexOf(e.id)"
                                :count="anomalySheetOf(e)?.egoCards.length ?? 0"
                                @prev="egoGo(e.id, anomalySheetOf(e)?.egoCards.length ?? 0, -1)"
                                @next="egoGo(e.id, anomalySheetOf(e)?.egoCards.length ?? 0, 1)"
                              />
                              <button class="btn btn--sm entity-edit-btn" @click="openEntityEdit(e)">✎ 编辑实体</button>
                            </p>
                            <CardCarousel
                              v-if="(anomalySheetOf(e)?.egoCards.length ?? 0) > 0"
                              :index="egoIndexOf(e.id)"
                              :count="anomalySheetOf(e)?.egoCards.length ?? 0"
                              tabindex="0"
                              @keydown.left.prevent="egoGo(e.id, anomalySheetOf(e)?.egoCards.length ?? 0, -1)"
                              @keydown.right.prevent="egoGo(e.id, anomalySheetOf(e)?.egoCards.length ?? 0, 1)"
                            >
                              <template #default="{ index }">
                                <div v-if="anomalySheetOf(e)?.egoCards[index]" class="ego-wrap">
                                  <component :is="CardComponent" :card="anomalySheetOf(e)!.egoCards[index]!" cost-label="光芒" :render-terms="true" :private-terms="privateTermsOf(e)" />
                                  <div v-if="anomalySheetOf(e)!.egoCards[index]!.egoPassive && (anomalySheetOf(e)!.egoCards[index]!.egoPassive!.name || anomalySheetOf(e)!.egoCards[index]!.egoPassive!.effect)" class="ego-passive">
                                    <span class="ego-passive__label">EGO被动</span>
                                    <span class="ego-passive__name">{{ anomalySheetOf(e)!.egoCards[index]!.egoPassive!.name }}</span>
                                    <span class="ego-passive__desc"><RenderedText :text="anomalySheetOf(e)!.egoCards[index]!.egoPassive!.effect" :private-terms="privateTermsOf(e)" /></span>
                                  </div>
                                </div>
                              </template>
                            </CardCarousel>
                            <p v-else class="ego-empty">尚未收录 EGO 卡牌</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </template>
                  <!-- 其他系统：占位 -->
                  <div v-else class="sys-placeholder">
                    <div class="sys-placeholder__title">
                      「{{ BATTLE_SYSTEMS[f.battleSystem]?.zh ?? f.battleSystem }}」系统的书页编辑器尚未设计
                    </div>
                    <p>此处将按楼层战斗系统分发到对应的书页编辑器。</p>
                  </div>
                </div>
              </div>

              <!-- ===== 子模块：预留占位（未设计的系统专属区） ===== -->
              <div v-else class="submenu submenu--reserve">
                <button type="button" class="submenu__head" @click="togglePanel(`reserved-${f.id}`)">
                  <span class="submenu__icon">{{ tab.icon }}</span>
                  <span class="submenu__title">{{ tab.label }}</span>
                  <span class="submenu__count">
                    <span class="chip">{{ BATTLE_SYSTEMS[f.battleSystem]?.code ?? f.battleSystem }}</span>
                    <span class="submenu__arrow">{{ openPanels.has(`reserved-${f.id}`) ? '▼' : '▶' }}</span>
                  </span>
                </button>
                <div v-show="openPanels.has(`reserved-${f.id}`)" class="submenu__body">
                  <div class="sys-placeholder">
                    <div class="sys-placeholder__title">
                      「{{ BATTLE_SYSTEMS[f.battleSystem]?.zh ?? f.battleSystem }}」系统的专属子模块尚未设计
                    </div>
                    <p>{{ tab.hint || '此处已预留位置，将在设计完成后分发到对应的子编辑器。' }}</p>
                  </div>
                </div>
              </div>
              </template>
            </div>
          </div>
        </Transition>
      </section>

      <section v-if="orphanLibs.length" class="floor">
        <article class="floor-card floor-card--orphan" @click="toggleFloor(-1)">
          <div class="floor-card__art art-ph md">未分配楼层</div>
          <div class="floor-card__body">
            <div class="floor-card__meta">
              <span class="chip chip--accent">未分配</span>
              <span class="chip">馆员 {{ orphanLibs.length }}</span>
            </div>
            <h2 class="floor-card__name">未分配楼层</h2>
          </div>
          <button type="button" class="chevron" @click.stop="toggleFloor(-1)">
            {{ expandedId === -1 ? '▲' : '▼' }}
          </button>
        </article>
        <Transition name="fd-fade">
          <div v-if="expandedId === -1" class="floor-detail">
            <div class="floor-actions">
              <button class="btn btn--primary" @click="openLibCreate(null)">＋ 添加馆员</button>
            </div>
            <div class="lib-grid">
              <article v-for="l in orphanLibs" :key="l.id" class="lib-card">
                <div class="lib-roman">{{ romanMap.get(l.id) }}</div>
                <div class="lib-top">
                  <div class="lib-portrait">
                    <img v-if="l.portraitPreview" :src="l.portraitPreview" :alt="l.name" />
                    <img v-else-if="l.portrait" :src="l.portrait" :alt="l.name" />
                    <span v-else class="ph">无立绘</span>
                  </div>
                  <div class="lib-head">
                    <div class="lib-chips">
                      <span v-if="l.rarity" class="rarity-badge" :class="`rarity--${l.rarity}`">{{ l.rarity }}</span>
                    </div>
                    <h3 class="lib-name">{{ l.name }}</h3>
                  </div>
                </div>
                <div class="lib-bottom">
                  <p class="lib-core">{{ coreName(l) }}</p>
                  <div class="lib-actions">
                    <button class="btn btn--sm" @click="openLibEdit(l)">编辑</button>
                    <button class="btn btn--sm" @click="openPreview(l)">预览</button>
                    <button class="btn btn--sm btn--danger" @click="removeLibrarian(l)">删除</button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </Transition>
      </section>
    </div>

    <FloorEditorModal
      v-if="floorModal.open"
      :floor="floorModal.floor"
      :saving="saving"
      @save="saveFloor"
      @close="floorModal = { open: false, floor: null }"
    />

    <LibrarianEditorModal
      v-if="libModal.open"
      :librarian="libModal.librarian"
      :floors="floorsSorted"
      :default-floor-id="libModal.floorId"
      :default-system="(libModal.floorId != null ? floors.find((f) => f.id === libModal.floorId)?.battleSystem : 'base') as BattleSystemId"
      :default-rarity="libModalRarity"
      :roman="libModal.librarian ? romanMap.get(libModal.librarian.id) ?? '' : nextRoman"
      :saving="saving"
      @save="saveLibrarian"
      @close="libModal = { open: false, librarian: null, floorId: null }"
    />

    <AnomalyEntityEditorModal
      v-if="entityModal.open"
      :entity="entityModal.entity"
      :floor-id="entityModal.floorId"
      :floor-label="floorLabelOf(entityModal.floorId)"
      :saving="saving"
      @save="saveEntity"
      @close="entityModal = { open: false, entity: null, floorId: null }"
    />

    <PreviewModal
      v-if="preview.open && preview.librarian"
      :librarian="preview.librarian"
      :roman="romanMap.get(preview.librarian.id) ?? ''"
      :host-sheet="hostSheetOf(preview.librarian)"
      @close="onPreviewClose"
    />
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.btn {
  padding: 8px 16px;
  border-radius: var(--radius);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  background: var(--color-surface);
  color: var(--color-ink);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.btn:hover {
  border-color: var(--accent);
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn--sm {
  padding: 4px 12px;
  font-size: 12px;
}
.btn--primary {
  background: var(--accent);
  color: var(--on-accent);
  border-color: var(--accent);
  font-weight: 600;
}
.btn--danger {
  color: #d9766a;
  background: transparent;
  border-color: rgba(217, 118, 106, 0.4);
}
.floors {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
/* ---------- 骨架屏 ---------- */
.floor-skel {
  display: flex;
  align-items: stretch;
  gap: 16px;
  min-height: 130px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: calc(var(--radius) + 4px);
  background: var(--color-surface);
  overflow: hidden;
}
.floor-skel__art {
  width: 240px;
  flex-shrink: 0;
  min-height: 130px;
}
.floor-skel__body {
  flex: 1;
  padding: 24px 12px 24px 0;
  align-self: center;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.floor-skel__chip {
  height: 20px;
  width: 45%;
  border-radius: 999px;
}
.floor-skel__chip--sm {
  width: 28%;
}
.floor-skel__line {
  height: 26px;
  width: 62%;
  border-radius: 6px;
}
.skel-shimmer {
  position: relative;
  background: var(--color-surface-2);
  overflow: hidden;
}
.skel-shimmer::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, rgba(233, 221, 198, 0.08), transparent);
  animation: skel-sweep 1.4s ease-in-out infinite;
}
@keyframes skel-sweep {
  100% {
    transform: translateX(100%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .skel-shimmer::after {
    animation: none;
  }
}
/* ---------- 展开面板淡入（纯 CSS，不再逐帧测高） ---------- */
.fd-fade-enter-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.fd-fade-leave-active {
  transition: opacity 0.14s ease;
}
.fd-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.fd-fade-leave-to {
  opacity: 0;
}
.floor {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: calc(var(--radius) + 4px);
  background: var(--color-surface);
  overflow: hidden;
}
.floor-card {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 16px;
  min-height: 130px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.floor-card:hover {
  background: color-mix(in srgb, var(--accent) 6%, transparent);
}
.floor-card__art {
  position: relative;
  width: 240px;
  flex-shrink: 0;
  min-height: 130px;
  overflow: hidden;
  background: var(--color-surface-2);
}
.floor-card__art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.art-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 40%, var(--color-surface));
}
.art-ph {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--color-ink-faint);
  font-size: 13px;
}
.art-ph.md {
  min-height: 130px;
}
.floor-card__body {
  flex: 1;
  min-width: 0;
  padding: 18px 12px 18px 0;
  align-self: center;
}
.floor-card__meta {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
.chip {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  color: var(--color-ink-dim);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.chip-icon {
  width: 14px;
  height: 14px;
  object-fit: contain;
  display: block;
}
.chip--accent {
  color: var(--accent);
  border-color: var(--accent);
}
.floor-card__name {
  margin: 0 0 4px;
  font-size: 22px;
  font-weight: 700;
}
.floor-card__theme {
  margin: 0;
  font-size: 13px;
  color: var(--color-ink-dim);
}
.floor-card__attrs {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-ink-faint);
}
.chevron {
  align-self: center;
  margin-right: 16px;
  background: none;
  border: none;
  color: var(--color-ink-dim);
  font-size: 16px;
  cursor: pointer;
}
.drag-handle {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 5;
  width: 0;
  height: 0;
  border-top: 14px solid var(--color-gold);
  border-right: 14px solid transparent;
  border-left: 14px solid transparent;
  cursor: grab;
  opacity: 0.65;
  background: transparent;
  padding: 0;
}
.drag-handle:hover {
  opacity: 1;
}
.drag-handle--sm {
  border-top: 11px solid var(--color-gold);
  border-right: 11px solid var(--color-gold);
  border-bottom: 11px solid transparent;
  border-left: 11px solid transparent;
  top: 0;
  left: auto;
  right: 0;
}
.floor-detail {
  border-top: var(--bd-w) var(--bd-style) var(--bd-color);
  padding: 16px 18px 20px;
  background: var(--color-surface-2);
}
.floor-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

/* ========== 楼层展开区 · 二级折叠菜单 ========== */
.subnav {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.submenu {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-surface);
  overflow: hidden;
}
.submenu__head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 14px;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--color-ink);
  font-size: 15px;
  font-family: var(--font-serif);
  text-align: left;
}
.submenu__head:hover {
  background: var(--color-surface-2);
}
.submenu__icon {
  font-size: 16px;
  width: 22px;
  text-align: center;
}
.submenu__title {
  font-weight: 600;
}
.submenu__count {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
.submenu__arrow {
  color: var(--color-ink-faint);
  font-size: 12px;
}
.submenu__body {
  border-top: var(--bd-w) var(--bd-style) var(--bd-color);
  padding: 14px;
  background: var(--color-surface-2);
}
.submenu__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.submenu__note {
  color: var(--color-ink-faint);
  font-size: 12px;
  font-family: var(--font-kai);
}

/* --- 附加单位：鲜明血红主题 --- */
.submenu--extra {
  border: 1.5px solid rgba(224, 58, 32, 0.55);
}
.submenu--extra .submenu__head:hover {
  background: rgba(224, 58, 32, 0.16);
}
.submenu--extra .submenu__body {
  background: linear-gradient(180deg, rgba(122, 16, 8, 0.35), rgba(52, 6, 3, 0.5));
}
.lib-card--extra {
  border: 1.5px dashed rgba(240, 72, 42, 0.55);
  background: linear-gradient(160deg, #4a120a, #2a0a05);
}
.lib-card--extra:hover {
  border-color: rgba(255, 90, 55, 0.8);
  box-shadow: 0 0 14px rgba(214, 40, 18, 0.4);
}
.lib-card--extra .lib-core {
  color: #e8a794;
}
.lib-card--extra .lib-core em {
  color: #ff6a42;
  font-style: normal;
  margin-right: 4px;
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.06em;
}
.lib-card--extra .lib-portrait {
  background: linear-gradient(160deg, #57160c, #331008);
}
.rarity-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  line-height: 18px;
  border-radius: 4px;
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.06em;
  border: var(--bd-w) var(--bd-style);
  white-space: nowrap;
}
.rarity--N {
  color: #a99f8e;
  border-color: rgba(169, 159, 142, 0.4);
  background: rgba(169, 159, 142, 0.08);
}
.rarity--R {
  color: #6fa3e0;
  border-color: rgba(111, 163, 224, 0.4);
  background: rgba(111, 163, 224, 0.08);
}
.rarity--SR {
  color: #b48ae0;
  border-color: rgba(180, 138, 224, 0.4);
  background: rgba(180, 138, 224, 0.08);
}
.rarity--SSR {
  color: var(--color-gold);
  border-color: rgba(224, 181, 100, 0.4);
  background: rgba(224, 181, 100, 0.08);
}
.rarity--RR {
  color: #ff5a35;
  border-color: rgba(255, 90, 53, 0.53);
  background: rgba(255, 90, 53, 0.1);
}
.rarity--UR {
  color: #f3dfa2;
  border-color: rgba(243, 223, 162, 0.67);
  background: linear-gradient(100deg, rgba(224, 181, 100, 0.13), rgba(192, 74, 50, 0.13));
  text-shadow: 0 0 8px rgba(224, 181, 100, 0.53);
}

/* --- 情感书页：黑 / 灰 / 黄 / 白 高对比主题（异常实体警示风） --- */
.submenu--anomaly {
  border-color: rgba(233, 221, 198, 0.22);
}
.submenu--anomaly .submenu__head:hover {
  background: rgba(224, 181, 100, 0.08);
}
.submenu--anomaly .submenu__body {
  background: #0d0c0a;
}
.submenu--reserve {
  border-style: dashed;
  opacity: 0.75;
}
.submenu--reserve .submenu__head:hover {
  background: rgba(233, 221, 198, 0.05);
}
.submenu--anomaly .entity-list {
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.entity-row {
  border: 2px solid rgba(233, 221, 198, 0.38);
  border-radius: var(--radius);
  background: #14120e;
  overflow: hidden;
}
.entity-row__head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 12px;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  color: #f5f1e6;
  font-family: var(--font-serif);
  font-size: 14px;
}
.entity-row__head:hover {
  background: rgba(224, 181, 100, 0.08);
}
.entity-code {
  font-family: var(--font-display);
  font-size: 11px;
  color: #f0c75e;
  letter-spacing: 0.08em;
}
.entity-name {
  font-size: 14.5px;
  color: #f5f1e6;
}
.entity-summary {
  display: flex;
  gap: 6px;
  margin-left: 8px;
}
.entity-arrow {
  margin-left: auto;
  color: rgba(245, 241, 230, 0.55);
  font-size: 11px;
}
.entity-row__body {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  border-top: var(--bd-w) dashed rgba(233, 221, 198, 0.3);
  padding: 14px;
  background: rgba(0, 0, 0, 0.35);
}
@media (max-width: 900px) {
  .entity-row__body {
    grid-template-columns: 1fr;
  }
}
.entity-col {
  min-width: 0;
}
.entity-col__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 12px;
  color: #f0c75e;
  font-family: var(--font-kai);
}
.entity-col__title::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(233, 221, 198, 0.16);
}
.entity-edit-btn {
  margin-left: auto;
}
.epage {
  border: var(--bd-w) var(--bd-style) rgba(233, 221, 198, 0.26);
  border-radius: var(--radius);
  background: #1b1a17;
  padding: 9px 12px 10px;
  margin-bottom: 8px;
}
.epage:last-child {
  margin-bottom: 0;
}
.epage__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 4px;
}
.epage__idx {
  font-family: var(--font-display);
  font-size: 12px;
  color: #f0c75e;
}
.epage__name {
  font-family: var(--font-serif);
  font-size: 14.5px;
  color: #ffffff;
}
.epage__cost {
  margin-left: auto;
}
.cost-chip {
  display: inline-flex;
  align-items: center;
  padding: 0 8px;
  line-height: 18px;
  border-radius: 999px;
  font-size: 11px;
  border: var(--bd-w) var(--bd-style);
  white-space: nowrap;
}
.cost--pos {
  color: #f5d87e;
  border-color: rgba(240, 199, 94, 0.53);
  background: rgba(240, 199, 94, 0.1);
}
.cost--neg {
  color: #f2eee2;
  border-color: rgba(242, 238, 226, 0.33);
  background: rgba(242, 238, 226, 0.05);
}
.cost--dual {
  color: #ffffff;
  border-color: rgba(240, 199, 94, 0.53);
  background: linear-gradient(90deg, rgba(240, 199, 94, 0.13), rgba(242, 238, 226, 0.13));
}
.epage__effect {
  margin: 2px 0 0;
  /* 悬挂缩进：首行顶格，第二行起缩进 2 字符（与馆员预览对齐） */
  padding-left: 2em;
  text-indent: -2em;
  white-space: pre-wrap;
  font-size: 13px;
  font-family: var(--font-kai);
  color: #e8e4da;
}
.epage__mech {
  margin: 5px 0 0;
  /* 竖线缩进 10px + 悬挂缩进：首行贴竖线，第二行起再缩 2 字符 */
  padding-left: calc(10px + 2em);
  text-indent: -2em;
  border-left: 2px solid rgba(240, 199, 94, 0.5);
  font-size: 12.5px;
  color: #b8b2a4;
  font-family: var(--font-kai);
}
.epage__mech .sq {
  color: #f0c75e;
  margin-right: 4px;
}
.epage__mech .mech-name {
  margin-right: 4px;
}
/* 二级卡牌（书页附加卡牌）：小卡横排，点不开放大——编辑器内以看结构为主 */
.epage-cards {
  margin: 6px 0 0;
  padding-left: 10px;
  border-left: 2px solid rgba(230, 91, 91, 0.45);
}
.epage-cards__label {
  display: block;
  margin-bottom: 4px;
  color: rgba(230, 91, 91, 0.9);
  font-size: 11px;
  font-family: var(--font-kai);
}
.epage-cards__row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ego-empty {
  margin: 0;
  font-size: 12px;
  color: var(--color-ink-faint, #8a8478);
}
.ego-wrap {
  /* EGO 卡牌在右侧容器内水平居中；EGO被动条保持全宽 */
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 10px;
}
.ego-wrap .ego-passive {
  align-self: stretch;
  margin-top: 6px;
}
.ego-passive {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 8px 12px;
  border: var(--bd-w) var(--bd-style) #f0c75e;
  border-radius: var(--radius);
  background: linear-gradient(90deg, rgba(240, 199, 94, 0.16), rgba(240, 199, 94, 0.04));
  font-size: 13px;
}
.ego-passive__label {
  font-family: var(--font-display);
  font-size: 11px;
  color: #f0c75e;
  letter-spacing: 0.08em;
  white-space: nowrap;
}
.ego-passive__name {
  font-family: var(--font-serif);
  font-weight: 600;
  white-space: nowrap;
  color: #ffffff;
}
.ego-passive__desc {
  display: block;
  flex: 1;
  min-width: 0;
  color: #d8d2c2;
  font-family: var(--font-kai);
}
.sys-placeholder {
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: var(--radius);
  padding: 18px 16px;
  text-align: center;
  color: var(--color-ink-faint);
  background: repeating-linear-gradient(
    -45deg,
    transparent 0 10px,
    rgba(233, 221, 198, 0.02) 10px 20px
  );
}
.sys-placeholder__title {
  font-family: var(--font-serif);
  font-size: 14px;
  color: var(--color-ink-dim);
  margin-bottom: 4px;
}
.sys-placeholder p {
  margin: 0;
  font-size: 12.5px;
  font-family: var(--font-kai);
}

/* ========== 馆员卡片网格（原有） ========== */
.lib-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
@media (max-width: 1280px) {
  .lib-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
@media (max-width: 980px) {
  .lib-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 640px) {
  .lib-grid {
    grid-template-columns: 1fr;
  }
}
.lib-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-surface);
}
/* 上块：立绘 + （系统/稀有度 chips + 姓名） */
.lib-top {
  display: flex;
  gap: 12px;
}
.lib-head {
  flex: 1;
  min-width: 0;
}
/* 下块：核心书页名 + 操作按钮 */
.lib-bottom {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-top: var(--bd-w) dashed var(--bd-color);
  padding-top: 8px;
}
.lib-roman {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 1;
  font-family: var(--font-display);
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  padding: 1px 5px 2px;
  border-radius: 4px;
  background: rgba(16, 13, 9, 0.62);
}
.lib-portrait {
  width: 70px;
  height: 88px;
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--color-surface-2);
  flex-shrink: 0;
}
.lib-portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ph {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--color-ink-faint);
  font-size: 12px;
}
.lib-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 4px;
}
.lib-name {
  margin: 0;
  font-size: 17px;
  overflow-wrap: anywhere;
}
.lib-core {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--color-ink-dim);
  overflow-wrap: anywhere;
}
.lib-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.empty-state--sm {
  padding: 18px;
  font-size: 13px;
  margin-bottom: 4px;
}
.banner {
  display: block;
  margin-bottom: 14px;
}
.hint {
  font-size: 12px;
  color: var(--color-ink-faint);
}
.error {
  color: #e07a6b;
  font-size: 13px;
}
</style>
