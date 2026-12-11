<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import { useTermsStore, type DictEntry, type DictGroup, type DictSection } from '@/features/turris/store/terms'
import { TAG_STYLES } from '@/features/turris/terms/tagStyles'
import { readableColor, formatToCss, mergedFormat } from '@/features/turris/terms/core/format'
import { ensureTermIndex } from '@/features/turris/terms/core/renderer'
import { resolveTermMark, type TermMark } from '@/features/turris/terms/termMarks'
import TermMarkIcon from '@/app/pages/utility/turris/terms/TermMarkIcon.vue'
import TermEditModal from '@/features/turris/terms/editor/TermEditModal.vue'
import TermAdminPanel from '@/features/turris/terms/editor/TermAdminPanel.vue'
import RenderedText from './RenderedText.vue'
import FieldsView from '../fields/FieldsView.vue'
import type { TermEntry, TermSection } from '@rtl/shared'
import { downloadBoth, renderTermDictionary, renderTermHtml, stampText, termSectionFilename, type ExportFormat } from '@/features/turris/export'
import ExportMenu from '@/features/turris/export/ExportMenu.vue'

interface GroupView { section: DictSection; group: DictGroup; entries: DictEntry[]; id: string; sectionNumber: number; groupNumber: number }
const termsStore = useTermsStore()
const query = ref('')
/** 页签：词条字典 / 字段字典（字段 = 名字里 `字段 :: 实例` 的那一段） */
const tab = ref<'terms' | 'fields'>('terms')
const tabLabels = [{ key: 'terms' as const, label: '词条字典', sub: 'THESAURUS' }, { key: 'fields' as const, label: '字段字典', sub: 'FIELD INDEX' }]
const sectionFilter = ref('all')
const indexReady = ref(false)
const renderVersion = ref(0)
const editOpen = ref(false)
const editingEntry = ref<DictEntry | null>(null)
const reorderMode = ref(false)
const reorderSaving = ref(false)
const reorderError = ref<string | null>(null)
const reorderSectionId = ref<number | null>(null)
const reorderReturnView = ref<{ query: string; sectionFilter: string } | null>(null)
const reorderDraft = ref<Record<string, number[]>>({})
const draggedEntry = ref<{ sectionId: number; groupTitle: string; id: number } | null>(null)
const activeId = ref('')
const indexOpen = ref(false)
const onLight = ref(false)
/** 导出（2026-12 导出功能大更新）：词典数据直接拉原始表，不经过渲染层，保证与库一致。 */
const exporting = ref(false)

async function exportTerms(scope: 'all' | 'section', format: ExportFormat = 'both'): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  try {
    const [sections, entries] = await Promise.all([
      api.list<TermSection>('term_sections'),
      api.list<TermEntry>('term_entries'),
    ])
    const stamp = stampText(new Date())
    const build = (opts: { section?: number; stamp: string }) => ({
      md: renderTermDictionary(sections, entries, opts),
      html: renderTermHtml(sections, entries, opts),
    })

    if (scope === 'section') {
      const id = Number(sectionFilter.value)
      const target = sections.find((sec) => sec.id === id)
      if (!target) {
        showToast('请先选择一个分区', 2500)
        return
      }
      downloadBoth(termSectionFilename(target.title), build({ section: id, stamp }), format)
      showToast(`已导出分区「${target.title}」`)
      return
    }
    downloadBoth('术语词典-全部', build({ stamp }), format)
    showToast('术语词典已导出')
  } catch (e) {
    showToast(`导出失败：${e instanceof Error ? e.message : String(e)}`, 3000)
  } finally {
    exporting.value = false
  }
}
let observer: IntersectionObserver | null = null
let themeObserver: MutationObserver | null = null

const totalCount = computed(() => termsStore.visibleSections.reduce((n, s) => n + s.groups.reduce((m, g) => m + g.entries.length, 0), 0))
const reorderSection = computed(() => termsStore.visibleSections.find((section) => section.rowId === reorderSectionId.value) ?? null)
const defaultSectionId = computed(() => {
  if (reorderSectionId.value != null) return reorderSectionId.value
  return termsStore.visibleSections.find((section) => section.id === sectionFilter.value)?.rowId ?? termsStore.visibleSections[0]?.rowId ?? null
})
function draftKey(sectionId: number, groupTitle: string): string { return `${sectionId}:${groupTitle}` }
function entriesForView(section: DictSection, group: DictGroup, queryText: string): DictEntry[] {
  if (reorderMode.value && section.rowId === reorderSectionId.value) {
    const byId = new Map(group.entries.map((entry) => [entry.id, entry]))
    return (reorderDraft.value[draftKey(section.rowId, group.title)] ?? []).map((id) => byId.get(id)).filter((entry): entry is DictEntry => !!entry)
  }
  if (!queryText) return group.entries
  return group.entries.filter((entry) => [entry.name, entry.desc, ...entry.tags, group.title, section.title].join('\n').toLocaleLowerCase().includes(queryText))
}
const groupViews = computed<GroupView[]>(() => {
  const q = query.value.trim().toLocaleLowerCase()
  const result: GroupView[] = []
  termsStore.visibleSections.forEach((section, si) => {
    if (sectionFilter.value !== 'all' && sectionFilter.value !== section.id) return
    section.groups.forEach((group, gi) => {
      const entries = entriesForView(section, group, q)
      if (entries.length) result.push({ section, group, entries, id: `molten-term-${si + 1}-${gi + 1}`, sectionNumber: si + 1, groupNumber: gi + 1 })
    })
  })
  return result
})
const visibleCount = computed(() => groupViews.value.reduce((n, g) => n + g.entries.length, 0))
const sectionCount = computed(() => new Set(groupViews.value.map((g) => g.section.id)).size)

function sectionCountOf(section: DictSection): number { return section.groups.reduce((n, g) => n + g.entries.length, 0) }
function selectSection(id: string): void {
  if (reorderMode.value) return
  sectionFilter.value = id
  indexOpen.value = false
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
function resetView(): void {
  if (reorderMode.value) return
  query.value = ''
  sectionFilter.value = 'all'
}
function groupColor(title: string): string { return readableColor(TAG_STYLES[title]?.color ?? '#c04a32', onLight.value) }
function chipStyle(e: DictEntry, i: number): Record<string, string> {
  const f = e.tagFormats?.[i]
  const color = readableColor(f?.color ?? '#8a8a8a', onLight.value)
  return { ...(f ? formatToCss(f, onLight.value) : {}), color, borderColor: color, background: `color-mix(in srgb, ${color} 12%, transparent)` }
}
/** 词条分类图标（与正文渲染同一套规则，见 terms/termMarks.ts）。词典页列出来方便核对对照表。 */
function entryMark(section: string, group: string, e: DictEntry): TermMark | undefined {
  return resolveTermMark({ section, group, tags: e.tags, name: e.name })
}
function openCreate(): void {
  if (reorderMode.value) return
  editingEntry.value = null
  editOpen.value = true
}
function openEdit(e: DictEntry): void {
  if (reorderMode.value) return
  editingEntry.value = e
  editOpen.value = true
}
async function onSaved(): Promise<void> {
  await termsStore.reload()
  await ensureTermIndex()
  renderVersion.value++
  await nextTick()
  observeGroups()
}

function startReorder(): void {
  const section = termsStore.visibleSections.find((item) => item.id === sectionFilter.value) ?? termsStore.visibleSections[0]
  if (!section) return
  if (sectionCountOf(section) === 0) {
    reorderError.value = '当前分区没有可排序的词条'
    return
  }
  reorderReturnView.value = { query: query.value, sectionFilter: sectionFilter.value }
  query.value = ''
  sectionFilter.value = section.id
  reorderSectionId.value = section.rowId
  const draft: Record<string, number[]> = {}
  for (const group of section.groups) draft[draftKey(section.rowId, group.title)] = group.entries.map((entry) => entry.id)
  reorderDraft.value = draft
  reorderError.value = null
  draggedEntry.value = null
  reorderMode.value = true
  indexOpen.value = false
}
function restoreReorderView(): void {
  const previous = reorderReturnView.value
  if (previous) {
    query.value = previous.query
    sectionFilter.value = previous.sectionFilter
  }
  reorderReturnView.value = null
}
function cancelReorder(): void {
  if (reorderSaving.value) return
  reorderMode.value = false
  reorderSectionId.value = null
  reorderDraft.value = {}
  draggedEntry.value = null
  reorderError.value = null
  restoreReorderView()
  void nextTick(observeGroups)
}
function isReorderView(view: GroupView): boolean {
  return reorderMode.value && view.section.rowId === reorderSectionId.value
}
function moveEntry(view: GroupView, entryId: number, step: number): void {
  if (!isReorderView(view) || reorderSaving.value) return
  const key = draftKey(view.section.rowId, view.group.title)
  const list = [...(reorderDraft.value[key] ?? [])]
  const from = list.indexOf(entryId)
  const to = from + step
  if (from < 0 || to < 0 || to >= list.length) return
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved!)
  reorderDraft.value = { ...reorderDraft.value, [key]: list }
}
function onEntryDragStart(view: GroupView, entry: DictEntry, event: DragEvent): void {
  if (!isReorderView(view) || reorderSaving.value) {
    event.preventDefault()
    return
  }
  draggedEntry.value = { sectionId: view.section.rowId, groupTitle: view.group.title, id: entry.id }
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(entry.id))
  }
}
function onEntryDrop(view: GroupView, targetEntry: DictEntry, event: DragEvent): void {
  const source = draggedEntry.value
  draggedEntry.value = null
  if (!source || !isReorderView(view) || reorderSaving.value) return
  if (source.sectionId !== view.section.rowId || source.groupTitle !== view.group.title || source.id === targetEntry.id) return
  const key = draftKey(view.section.rowId, view.group.title)
  const list = [...(reorderDraft.value[key] ?? [])]
  const from = list.indexOf(source.id)
  if (from < 0) return
  const [moved] = list.splice(from, 1)
  const targetIndex = list.indexOf(targetEntry.id)
  if (targetIndex < 0) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const insertAfter = event.clientY > rect.top + rect.height / 2
  list.splice(targetIndex + (insertAfter ? 1 : 0), 0, moved!)
  reorderDraft.value = { ...reorderDraft.value, [key]: list }
}
async function saveReorder(): Promise<void> {
  const section = reorderSection.value
  if (!section || reorderSaving.value) return
  const ordered: DictEntry[] = []
  for (const group of section.groups) {
    const byId = new Map(group.entries.map((entry) => [entry.id, entry]))
    const ids = reorderDraft.value[draftKey(section.rowId, group.title)] ?? group.entries.map((entry) => entry.id)
    for (const id of ids) {
      const entry = byId.get(id)
      if (entry) ordered.push(entry)
    }
  }
  if (ordered.length !== sectionCountOf(section)) {
    reorderError.value = '排序草稿不完整，请取消后重新进入排序模式'
    return
  }
  reorderSaving.value = true
  reorderError.value = null
  try {
    await api.reorder('term_entries', ordered.map((entry, index) => ({ id: entry.id, sortOrder: index + 1 })))
    await termsStore.reload()
    showToast(`已保存 ${section.title} 的词条顺序`)
    reorderMode.value = false
    reorderSectionId.value = null
    reorderDraft.value = {}
    restoreReorderView()
    await nextTick()
    observeGroups()
  } catch (reason) {
    reorderError.value = `排序保存失败：${reason instanceof Error ? reason.message : String(reason)}`
    // store 在拖拽期间从未被修改；重新拉取同时覆盖“请求失败但服务端已提交”的情况。
    await termsStore.reload()
    reorderMode.value = false
    reorderSectionId.value = null
    reorderDraft.value = {}
    restoreReorderView()
    await nextTick()
    observeGroups()
  } finally {
    reorderSaving.value = false
    draggedEntry.value = null
  }
}
function scrollToGroup(id: string): void {
  activeId.value = id
  indexOpen.value = false
  // content-visibility:auto 会让未进入视口的分组用估算高度（contain-intrinsic-size）占位，
  // 直接 scrollIntoView 会因中间分区真实高度与估算不符而停偏。这里先临时禁用 content-visibility
  // 让所有分组按真实高度参与布局，等两帧布局稳定后再滚动，滚动后恢复。
  const groups = Array.from(document.querySelectorAll<HTMLElement>('.term-group'))
  groups.forEach((el) => (el.style.contentVisibility = 'visible'))
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      groups.forEach((el) => (el.style.contentVisibility = ''))
    })
  })
}
function backToTop(): void { window.scrollTo({ top: 0, behavior: 'smooth' }) }
function observeGroups(): void {
  observer?.disconnect()
  const elements = groupViews.value.map((g) => document.getElementById(g.id)).filter((el): el is HTMLElement => !!el)
  if (!elements.length) return
  observer = new IntersectionObserver((records) => {
    const visible = records.filter((r) => r.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
    if (visible[0]?.target.id) activeId.value = visible[0].target.id
  }, { rootMargin: '-12% 0px -68% 0px', threshold: 0 })
  elements.forEach((el) => observer?.observe(el))
  if (!groupViews.value.some((g) => g.id === activeId.value)) activeId.value = elements[0]!.id
}
function updateSurface(): void {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim()
  const values = raw.match(/[\d.]+/g)?.map(Number) ?? []
  if (raw.startsWith('#') && (raw.length === 7 || raw.length === 4)) {
    const hex = raw.length === 4 ? raw.slice(1).split('').map((c) => c + c).join('') : raw.slice(1)
    onLight.value = (parseInt(hex.slice(0, 2), 16) * .2126 + parseInt(hex.slice(2, 4), 16) * .7152 + parseInt(hex.slice(4, 6), 16) * .0722) > 150
  } else if (values.length >= 3) onLight.value = (values[0]! * .2126 + values[1]! * .7152 + values[2]! * .0722) > 150
}
watch(groupViews, () => void nextTick(observeGroups))
onMounted(async () => {
  updateSurface()
  themeObserver = new MutationObserver(updateSurface)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-color', 'data-design'] })
  await ensureTermIndex()
  indexReady.value = true
  await nextTick()
  observeGroups()
})
onBeforeUnmount(() => { observer?.disconnect(); themeObserver?.disconnect() })
</script>

<template>
  <div class="molten-page dictionary">
    <section class="dictionary-command molten-panel">
      <div class="molten-heading"><div><h2>术语连续编目</h2><p>THESAURUS VERBORUM · 全部可见分区动态接入</p></div><span>{{ tab === 'terms' ? `${totalCount} ENTRIES` : 'FIELD INDEX' }}</span></div>
      <nav class="dictionary-tabs" aria-label="字典类型">
        <button v-for="t in tabLabels" :key="t.key" type="button" :class="{ 'is-active': tab === t.key }" @click="tab = t.key"><b>{{ t.label }}</b><small>{{ t.sub }}</small></button>
      </nav>
      <div class="dictionary-tools">
        <label class="dictionary-search"><span>检索</span><input v-model="query" type="search" :disabled="reorderMode" :placeholder="tab === 'fields' ? '字段名、简介或分组…' : reorderMode ? '排序模式下不可检索' : '词条、属性、效果或引用术语…'" /><b>{{ tab === 'fields' ? '' : visibleCount }}</b></label>
        <button v-if="tab === 'terms'" type="button" class="index-toggle molten-button" @click="indexOpen = !indexOpen">{{ indexOpen ? '收起子分区' : '子分区索引' }}</button>
        <ExportMenu
          v-if="tab === 'terms'"
          class="molten-button"
          :label="exporting ? '导出中…' : '导出词典'"
          :disabled="exporting"
          @pick="(f) => exportTerms('all', f)"
        />
        <ExportMenu
          v-if="tab === 'terms' && sectionFilter !== 'all'"
          class="molten-button"
          label="导出本分区"
          :disabled="exporting"
          @pick="(f) => exportTerms('section', f)"
        />
      </div>
      <div v-if="tab === 'terms'" class="dictionary-status"><span><i />{{ reorderMode ? `正在排序：${reorderSection?.title ?? ''}` : query || sectionFilter !== 'all' ? '筛选结果' : '连续编目中' }}</span><p>{{ reorderMode ? '拖拽或使用上下按钮，仅限同一子分类内' : `${sectionCount} 个分区 · ${groupViews.length} 个子分类 · ${visibleCount} 条词条` }}</p><button type="button" :disabled="reorderMode" @click="resetView">重置视图</button></div>
    </section>

    <!-- 字段字典：13 个公共字段按 FUN / SORT / CT / KV 分卡 -->
    <FieldsView v-if="tab === 'fields'" v-model:query="query" :on-light="onLight" />

    <template v-else>
    <div v-if="reorderError" class="molten-error">{{ reorderError }}</div>
    <div v-if="termsStore.error" class="molten-error">{{ termsStore.error }}</div>
    <div v-else-if="!indexReady" class="dictionary-loading">正在建立术语渲染索引…</div>
    <div v-else class="dictionary-layout">
      <div class="dictionary-side">
        <aside class="dictionary-sections" aria-label="术语编目分区">
        <div class="dictionary-index__head"><span>编目分区</span><b>{{ termsStore.visibleSections.length }} / {{ totalCount }}</b></div>
        <nav>
          <button type="button" :disabled="reorderMode" :class="{ 'is-active': sectionFilter === 'all' }" @click="selectSection('all')"><span>全部分区</span><b>{{ totalCount }}</b></button>
          <button v-for="section in termsStore.visibleSections" :key="section.id" type="button" :disabled="reorderMode" :class="{ 'is-active': sectionFilter === section.id }" @click="selectSection(section.id)">
            <span>{{ section.title }}</span><b>{{ sectionCountOf(section) }}</b>
          </button>
        </nav>
        <footer><span>DATABASE INDEX</span><b>{{ sectionCount }} / {{ termsStore.visibleSections.length }}</b></footer>
        </aside>
        <!-- 管理员面板：与「编目分区」是两个独立面板，靠容器 gap 分隔，不共用边框。 -->
        <TermAdminPanel
          :reorder-mode="reorderMode"
          :reorder-saving="reorderSaving"
          @create="openCreate"
          @start-reorder="startReorder"
          @save-reorder="saveReorder"
          @cancel-reorder="cancelReorder"
        />
      </div>
      <main class="dictionary-stream" aria-live="polite">
        <template v-for="(view, index) in groupViews" :key="view.id">
          <h2 v-if="index === 0 || view.section.id !== groupViews[index - 1]?.section.id" class="section-title"><span>{{ String(view.sectionNumber).padStart(2, '0') }}</span>{{ view.section.title }}<small>SECTION</small></h2>
          <section :id="view.id" class="term-group" :aria-label="`${view.section.title} ${view.group.title}`">
            <header class="term-group__header"><span>{{ String(view.sectionNumber).padStart(2, '0') }}.{{ String(view.groupNumber).padStart(2, '0') }}</span><h3 :style="{ color: groupColor(view.group.title) }">{{ view.group.title || '未分组' }}</h3><p>{{ view.section.title }}</p><b>{{ view.entries.length }} 条</b></header>
            <div class="term-list">
              <article
                v-for="entry in view.entries"
                :key="`${entry.id}-${renderVersion}`"
                class="term-row"
                :class="{ 'is-sorting': isReorderView(view), 'is-dragging': draggedEntry?.id === entry.id }"
                :draggable="isReorderView(view) && !reorderSaving"
                @dragstart="onEntryDragStart(view, entry, $event)"
                @dragend="draggedEntry = null"
                @dragover.prevent
                @drop.prevent="onEntryDrop(view, entry, $event)"
              >
                <span class="term-row__id"><i v-if="isReorderView(view)" class="term-row__handle" aria-hidden="true">⋮⋮</i>{{ String(entry.id).padStart(3, '0') }}</span>
                <div class="term-row__name"><h4 :style="formatToCss(mergedFormat(entry), onLight)"><TermMarkIcon :mark="entryMark(view.section.id, view.group.title, entry)" :dot="false" />{{ entry.name }}</h4><span>{{ view.group.title || view.section.title }}</span></div>
                <div class="term-row__tags"><span v-for="(tag, i) in entry.tags" :key="`${tag}-${i}`" :style="chipStyle(entry, i)">{{ tag }}</span></div>
                <p class="term-row__desc"><RenderedText :text="entry.desc" :on-light="onLight" term-marker unknown-plain /></p>
                <div v-if="isReorderView(view)" class="term-row__sort">
                  <button type="button" :disabled="reorderSaving || view.entries[0]?.id === entry.id" :aria-label="`上移词条 ${entry.name}`" @click="moveEntry(view, entry.id, -1)">↑</button>
                  <button type="button" :disabled="reorderSaving || view.entries[view.entries.length - 1]?.id === entry.id" :aria-label="`下移词条 ${entry.name}`" @click="moveEntry(view, entry.id, 1)">↓</button>
                </div>
                <button v-else type="button" class="term-row__edit" :aria-label="`编辑词条 ${entry.name}`" @click="openEdit(entry)">编辑</button>
              </article>
            </div>
          </section>
        </template>
        <div v-if="!groupViews.length" class="dictionary-empty"><strong>没有匹配的词条</strong><p>尝试缩短关键词，或恢复全部分区。</p><button type="button" class="molten-button" @click="resetView">清除筛选</button></div>
      </main>

      <aside class="dictionary-index" :class="{ 'is-open': indexOpen }" aria-label="连续编目索引">
        <div class="dictionary-index__head"><span>子分区索引</span><button type="button" title="回到顶部" @click="backToTop">↑</button></div>
        <nav>
          <template v-for="(view, index) in groupViews" :key="view.id">
            <p v-if="index === 0 || view.section.id !== groupViews[index - 1]?.section.id">{{ String(view.sectionNumber).padStart(2, '0') }} / {{ view.section.title }}</p>
            <button type="button" :class="{ 'is-active': activeId === view.id }" :aria-current="activeId === view.id ? 'location' : undefined" @click="scrollToGroup(view.id)">
              <span :style="{ background: groupColor(view.group.title) }" />
              <b>{{ String(view.sectionNumber).padStart(2, '0') }}.{{ String(view.groupNumber).padStart(2, '0') }}</b>
              <strong>{{ view.group.title || '未分组' }}</strong><small>{{ view.entries.length }}</small>
            </button>
          </template>
        </nav>
        <footer><span>INDEX DYNAMIC</span><b>{{ visibleCount }} / {{ totalCount }}</b></footer>
      </aside>
    </div>
    </template>
    <TermEditModal
      :open="editOpen"
      :entry="editingEntry"
      :sections="termsStore.visibleSections"
      :default-section-id="defaultSectionId"
      @close="editOpen = false"
      @saved="onSaved"
    />
  </div>
</template>

<style scoped>
.dictionary-command { padding: clamp(1rem, 2vw, 1.5rem); }
/* 词条字典 / 字段字典 页签 */
.dictionary-tabs { display: flex; gap: 0; margin-top: 1rem; border-bottom: 1px solid var(--molten-line); }
.dictionary-tabs button { display: flex; align-items: baseline; gap: .5rem; margin-bottom: -1px; padding: .55rem .95rem; border: 0; border-bottom: 2px solid transparent; color: var(--color-ink-faint); background: none; cursor: pointer; }
.dictionary-tabs button b { font: 600 .8rem var(--font-serif); }
.dictionary-tabs button small { font: .5rem var(--font-display); letter-spacing: .12em; }
.dictionary-tabs button:hover { color: var(--color-ink-dim); }
.dictionary-tabs button.is-active { color: var(--color-ink); border-bottom-color: var(--molten-red); box-shadow: inset 0 -1px var(--molten-red); }
.dictionary-tools { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .75rem; margin-top: 1rem; }
.dictionary-search { display: flex; align-items: center; min-width: 0; border: 1px solid var(--molten-line); background: var(--color-bg); }
.dictionary-search > span { padding-inline: .8rem; color: var(--molten-red-bright); font-size: .65rem; white-space: nowrap; }
.dictionary-search input { width: 100%; min-width: 0; padding: .7rem; border: 0; outline: 0; color: var(--color-ink); background: transparent; font: .78rem var(--font-sans); }
.dictionary-search input:focus { box-shadow: inset 0 -2px var(--molten-red); }
.dictionary-search b { padding-inline: .8rem; color: var(--color-ink-faint); font: .7rem var(--font-display); }
.dictionary-status { display: flex; align-items: center; gap: 1rem; margin-top: .85rem; color: var(--color-ink-faint); font-size: .65rem; }
.dictionary-status > span { color: var(--molten-red-bright); }
.dictionary-status i { display: inline-block; width: .35rem; height: .35rem; margin-right: .4rem; border-radius: 50%; background: currentColor; }
.dictionary-status p { margin: 0; }
.dictionary-status button { margin-left: auto; padding: 0; border: 0; color: var(--color-ink-dim); background: none; cursor: pointer; }
.index-toggle { display: none; }
.dictionary-loading, .dictionary-empty { padding: 4rem 1rem; color: var(--color-ink-faint); text-align: center; }
.dictionary-layout { display: grid; grid-template-columns: minmax(8.5rem, 11rem) minmax(0, 1fr) minmax(9rem, 11.5rem); gap: 1rem; align-items: start; }
.dictionary-side { position: sticky; top: calc(var(--header-h) + 1rem); max-height: calc(100vh - var(--header-h) - 2rem); display: flex; flex-direction: column; gap: 16px; min-height: 0; }
.dictionary-sections { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--molten-line); background: var(--color-surface); }
.dictionary-index { position: sticky; top: calc(var(--header-h) + 1rem); max-height: calc(100vh - var(--header-h) - 2rem); display: flex; flex-direction: column; border: 1px solid var(--molten-line); background: var(--color-surface); }
.dictionary-sections nav { min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--molten-red) transparent; }
.dictionary-sections nav button { display: flex; justify-content: space-between; align-items: center; gap: .35rem; width: 100%; padding: .62rem .7rem; border: 0; border-bottom: 1px solid var(--color-line); color: var(--color-ink-dim); background: transparent; text-align: left; cursor: pointer; }
.dictionary-sections nav button span { font-size: .66rem; }
.dictionary-sections nav button b { color: var(--color-ink-faint); font: .5rem var(--font-display); }
.dictionary-sections nav button:hover, .dictionary-sections nav button.is-active { color: var(--color-ink); background: color-mix(in srgb, var(--molten-red) 12%, transparent); }
.dictionary-sections nav button.is-active { box-shadow: inset .16rem 0 var(--molten-red); }
.dictionary-sections footer { display: flex; justify-content: space-between; gap: .4rem; padding: .65rem; border-top: 1px solid var(--molten-line); color: var(--color-ink-faint); font: .45rem var(--font-display); }
.dictionary-stream { min-width: 0; }
.section-title { display: flex; align-items: center; gap: .8rem; margin: 2rem 0 .75rem; font: 600 1.25rem var(--font-serif); }
.section-title:first-child { margin-top: 0; }
.section-title > span { color: var(--molten-red-bright); font: .65rem var(--font-display); }
.section-title small { margin-left: auto; color: var(--color-ink-faint); font: .5rem var(--font-display); letter-spacing: .15em; }
.term-group { scroll-margin-top: calc(var(--header-h) + 1rem); margin-bottom: 1.25rem; content-visibility: auto; contain-intrinsic-size: auto 30rem; }
.term-group__header { display: grid; grid-template-columns: 2.5rem auto 1fr auto; align-items: baseline; gap: .7rem; padding: .7rem .85rem; border-left: .18rem solid var(--molten-red); background: color-mix(in srgb, var(--molten-red) 7%, var(--color-surface)); }
.term-group__header > span { color: var(--color-ink-faint); font: .55rem var(--font-display); }
.term-group__header h3 { margin: 0; font: 600 1rem var(--font-serif); }
.term-group__header p { margin: 0; color: var(--color-ink-faint); font-size: .62rem; }
.term-group__header b { color: var(--color-ink-faint); font-size: .6rem; font-weight: 400; }
.term-list { border-inline: 1px solid var(--color-line); }
.term-row { display: grid; grid-template-columns: 2.8rem minmax(6rem, 10rem) minmax(4.5rem, 8rem) minmax(0, 1fr) 2.5rem; gap: .85rem; align-items: start; padding: .85rem .75rem; border-bottom: 1px solid var(--color-line); background: var(--color-surface); }
.term-row:nth-child(even) { background: color-mix(in srgb, var(--molten-red) 2%, var(--color-surface)); }
.term-row:hover { background: color-mix(in srgb, var(--molten-red) 7%, var(--color-surface)); }
.term-row.is-sorting { cursor: grab; }
.term-row.is-sorting:active { cursor: grabbing; }
.term-row.is-dragging { opacity: .45; }
.term-row__id { display: flex; align-items: center; gap: .35rem; padding-top: .2rem; color: var(--color-ink-faint); font: .55rem var(--font-display); }
.term-row__handle { color: var(--molten-red-bright); font-style: normal; letter-spacing: -.18em; }
.term-row__name { min-width: 0; }
.term-row__name h4 { margin: 0; font: 600 .88rem/1.5 var(--font-serif); overflow-wrap: anywhere; }
/* 词条分类图标：统一由 TermMarkIcon 渲染（emoji / 自制图标同一套几何，见 tokens.css 的 --rt-term-mark-*） */
.term-row__name > span { color: var(--color-ink-faint); font-size: .55rem; }
.term-row__tags { display: flex; flex-wrap: wrap; gap: .3rem; }
.term-row__tags span { padding: .12rem .35rem; border: 1px solid; font-size: .58rem; white-space: nowrap; }
.term-row__desc { margin: 0; color: var(--color-ink-dim); font-size: .75rem; line-height: 1.8; white-space: pre-line; overflow-wrap: anywhere; }
.term-row__desc :deep(.rt-term__mark--dot) { vertical-align: .12em; }
.term-row__edit { padding: .2rem 0; border: 0; border-bottom: 1px solid transparent; color: var(--color-ink-faint); background: none; font-size: .6rem; cursor: pointer; }
.term-row__edit:hover { color: var(--molten-red-bright); border-color: currentColor; }
.term-row__sort { display: flex; flex-direction: column; gap: .25rem; }
.term-row__sort button { width: 1.8rem; height: 1.55rem; padding: 0; border: 1px solid var(--molten-line); color: var(--color-ink-dim); background: var(--color-surface); font: .7rem var(--font-sans); cursor: pointer; }
.term-row__sort button:hover:not(:disabled) { border-color: var(--molten-red); color: var(--molten-red-bright); }
.term-row__sort button:disabled { opacity: .35; cursor: default; }
.dictionary-search input:disabled { opacity: .55; }
.dictionary-status button:disabled, .dictionary-sections nav button:disabled { cursor: default; }
.dictionary-index__head { display: flex; justify-content: space-between; padding: .8rem; border-bottom: 1px solid var(--molten-line); color: var(--color-ink-dim); font: .65rem var(--font-serif); }
.dictionary-index__head button { border: 0; color: var(--molten-red-bright); background: none; cursor: pointer; }
.dictionary-index nav { min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--molten-red) transparent; }
.dictionary-index nav p { margin: .8rem .65rem .3rem; color: var(--color-ink-faint); font: .5rem var(--font-display); letter-spacing: .06em; }
.dictionary-index nav button { display: grid; grid-template-columns: .3rem 2.1rem 1fr auto; align-items: center; gap: .45rem; width: 100%; padding: .5rem .65rem; border: 0; color: var(--color-ink-dim); background: transparent; text-align: left; cursor: pointer; }
.dictionary-index nav button > span { width: .25rem; height: .65rem; }
.dictionary-index nav button b { color: var(--color-ink-faint); font: .48rem var(--font-display); }
.dictionary-index nav button strong { font-size: .65rem; font-weight: 400; }
.dictionary-index nav button small { color: var(--color-ink-faint); font-size: .5rem; }
.dictionary-index nav button:hover, .dictionary-index nav button.is-active { color: var(--color-ink); background: color-mix(in srgb, var(--molten-red) 12%, transparent); }
.dictionary-index nav button.is-active { box-shadow: inset .14rem 0 var(--molten-red); }
.dictionary-index footer { display: flex; justify-content: space-between; gap: .4rem; padding: .65rem; border-top: 1px solid var(--molten-line); color: var(--color-ink-faint); font: .45rem var(--font-display); }
@media (max-width: 68rem) { .dictionary-layout { grid-template-columns: minmax(7rem, 9rem) minmax(0, 1fr) minmax(7.5rem, 9rem); gap: .6rem; } .term-row { grid-template-columns: 2.2rem minmax(5rem, 8rem) minmax(0, 1fr) 2rem; } .term-row__tags { grid-column: 2; } .term-row__desc { grid-column: 3; grid-row: 1 / 3; } .term-row__edit, .term-row__sort { grid-column: 4; grid-row: 1 / 3; } }
@media (max-width: 52rem) { .dictionary-tools { grid-template-columns: 1fr auto; } .index-toggle { display: inline-flex; } .dictionary-layout { grid-template-columns: 1fr; } .dictionary-side { position: static; max-height: none; } .dictionary-sections { max-height: 15rem; } .dictionary-sections nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .dictionary-sections nav button { border-right: 1px solid var(--color-line); } .dictionary-index { position: fixed; z-index: 40; inset: var(--header-h) 0 0 auto; display: none; width: min(85vw, 20rem); max-height: none; box-shadow: -1rem 0 3rem rgba(0,0,0,.35); } .dictionary-index.is-open { display: flex; } }
@media (max-width: 40rem) { .dictionary-tools { grid-template-columns: 1fr auto; } .dictionary-search { grid-column: 1 / -1; } .dictionary-status p { display: none; } .term-row { grid-template-columns: 2rem minmax(0, 1fr) 2rem; gap: .45rem .65rem; } .term-row__name { grid-column: 2; } .term-row__tags { grid-column: 2; grid-row: 2; } .term-row__desc { grid-column: 2 / 4; grid-row: 3; } .term-row__edit, .term-row__sort { grid-column: 3; grid-row: 1; } .term-group__header { grid-template-columns: 2.5rem auto 1fr; } .term-group__header p { display: none; } .term-group__header b { text-align: right; } }

/* 左栏：上面「编目分区」框、下面「管理员面板」框，兄弟节点，由 gap(14px) 分隔。 */
.dictionary-layout > .dictionary-side { height: calc(100vh - var(--header-h) - 2rem); }
.dictionary-side > .dictionary-sections { flex: 1 1 auto; min-height: 0; }
.dictionary-sections > nav { flex: 1 1 auto; }
@media (max-width: 52rem) {
  .dictionary-layout > .dictionary-side { height: auto; max-height: none; }
}
</style>
