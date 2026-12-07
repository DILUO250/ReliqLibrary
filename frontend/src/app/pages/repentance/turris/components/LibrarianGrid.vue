<script setup lang="ts">
import { ref } from 'vue'
import type { Librarian } from '@rtl/shared'
import { BATTLE_SYSTEMS, parseSheet, countDeckCards, elementAttributeDisplay, elementIconUrl, formAttributes, isSecondaryUnit } from '@rtl/shared'
import LibrarianStars from '@/app/pages/utility/turris/components/LibrarianStars.vue'

withDefaults(defineProps<{
  librarians: Librarian[]
  romanMap: Map<number, string>
  reorderMode?: boolean
  emptyText?: string
}>(), { reorderMode: false, emptyText: '本楼层暂无正式馆员' })

const emit = defineEmits<{
  edit: [librarian: Librarian]
  preview: [librarian: Librarian]
  remove: [librarian: Librarian]
  reorder: [sourceId: number, targetId: number]
}>()
const draggedId = ref<number | null>(null)

/** 卡组图标（QOL #8）：每个形态一张，最多 4 个形态 → 4 张图。 */
const DECK_ICONS = [
  '/art/turris/deck_icons/deck1.webp',
  '/art/turris/deck_icons/deck2.webp',
  '/art/turris/deck_icons/deck3.webp',
  '/art/turris/deck_icons/deck4.webp',
]

/** 每个形态的卡组张数 + 对应图标（形态名只进 tooltip，不再占正文）。 */
interface DeckEntry {
  idx: number
  count: number
  icon: string
  tip: string
}
function deckEntries(row: Librarian): DeckEntry[] {
  const sheet = parseSheet(row.sheet)
  if (!sheet) return []
  const zones = BATTLE_SYSTEMS[sheet.battleSystem]?.deckZones?.map((z) => z.key) ?? []
  const forms = sheet.forms ?? []
  return forms.map((f, i) => {
    const count = countDeckCards(f.cards, zones)
    const formName = forms.length >= 2 ? f.name || `形态 ${i + 1}` : ''
    return {
      idx: i,
      count,
      icon: DECK_ICONS[i] ?? DECK_ICONS[DECK_ICONS.length - 1]!,
      tip: formName ? `${formName} · ${count} 张` : `${count} 张`,
    }
  })
}
function systemCode(row: Librarian): string {
  const sheet = parseSheet(row.sheet)
  return sheet ? BATTLE_SYSTEMS[sheet.battleSystem]?.code ?? '' : ''
}
/** 单位的元素属性（列表按形态 I 展示；过滤留空）。 */
function libAttrs(row: Librarian): string[] {
  const sheet = parseSheet(row.sheet)
  return elementAttributeDisplay(sheet ? formAttributes(sheet, 0) : [])
}
/** 属性图标是否显示：BASE/PKM 常态显示；非 BASE/PKM 依赖 showHiddenAttrs。 */
/** 召唤物容量（QOL #15）：仅二级单位、且形态 I 填了有效数字时返回数值，其余 null（→ 不渲染绿圆）。 */
function capacityOf(row: Librarian): number | null {
  if (!isSecondaryUnit(row)) return null
  const v = parseSheet(row.sheet)?.forms?.[0]?.summonCapacity
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function showLibAttrs(row: Librarian): boolean {
  const sheet = parseSheet(row.sheet)
  const sys = sheet?.battleSystem ?? 'base'
  const isHidden = sys !== 'base' && sys !== 'pkm'
  return !isHidden || row.showHiddenAttrs === 1
}
</script>

<template>
  <div v-if="!librarians.length" class="molten-empty">
    <span>∅</span><h3>{{ emptyText }}</h3><p>可通过上方的新建入口补充编制。</p>
  </div>
  <div v-else class="librarian-grid" :class="{ 'is-sorting': reorderMode }">
    <article
      v-for="lib in librarians"
      :key="lib.id"
      class="librarian-card"
      :draggable="reorderMode"
      @dragover.prevent
      @drop.prevent="draggedId != null && emit('reorder', draggedId, lib.id); draggedId = null"
      @dragstart="draggedId = lib.id"
      @dragend="draggedId = null"
    >
      <div class="librarian-art">
        <img v-if="lib.portraitPreview || lib.portrait" :src="lib.portraitPreview || lib.portrait" :alt="lib.name" />
        <div v-else class="portrait-fallback"><span>{{ lib.name.slice(0, 1) || '?' }}</span><small>PORTRAIT<br />NOT FILED</small></div>
        <span class="librarian-order">{{ romanMap.get(lib.id) || '—' }}</span>
        <div class="librarian-art-badges">
          <span v-if="lib.rarity" class="librarian-rarity">{{ lib.rarity }}</span>
          <span v-if="showLibAttrs(lib) && libAttrs(lib).length" class="librarian-elements">
            <img v-for="t in libAttrs(lib)" :key="t" class="librarian-element" :src="elementIconUrl(t)" :alt="t" :title="t" />
          </span>
        </div>
      </div>
      <div class="librarian-info">
        <div class="librarian-copy">
          <span class="librarian-system">
            <span class="librarian-system__code">{{ systemCode(lib) || 'CORE PAGE' }}</span>
            <span class="librarian-decks">
              <span v-for="d in deckEntries(lib)" :key="d.idx" class="librarian-deck" :title="d.tip">
                <img :src="d.icon" alt="" aria-hidden="true" />
                <b>{{ d.count }}</b>
              </span>
            </span>
          </span>
          <h3>{{ lib.name }}</h3>
          <p>{{ lib.title || '核心书页未填写' }}</p>
          <LibrarianStars :stars="lib.stars" :rarity="lib.rarity" :capacity="capacityOf(lib)" />
        </div>
        <div class="librarian-actions">
          <button type="button" @click="emit('preview', lib)">卡组 <span>↗</span></button>
          <button type="button" @click="emit('edit', lib)">编辑</button>
          <button type="button" class="danger" @click="emit('remove', lib)">删除</button>
        </div>
      </div>
      <span v-if="reorderMode" class="sort-hint">拖到目标卡片调整顺序</span>
    </article>
  </div>
</template>

<style scoped>
.librarian-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: .85rem; padding: clamp(.8rem, 1.5vw, 1.2rem); }
.librarian-card { position: relative; display: grid; grid-template-columns: minmax(7rem, .78fr) minmax(0, 1fr); min-width: 0; border: 1px solid var(--molten-line); background: var(--color-surface-2); overflow: hidden; }
.librarian-card[draggable="true"] { cursor: grab; outline: 1px dashed var(--molten-red); outline-offset: -.25rem; }
.librarian-art { position: relative; min-height: 13rem; background: var(--color-bg); overflow: hidden; }
.librarian-art > img { width: 100%; height: 100%; object-fit: contain; object-position: center bottom; }
.librarian-order { position: absolute; top: .5rem; left: .55rem; color: var(--molten-light); font: 1.1rem var(--font-display); text-shadow: 0 1px .4rem var(--molten-dark); }
.librarian-art-badges { position: absolute; top: .45rem; right: .45rem; display: flex; flex-direction: column; align-items: flex-end; gap: .3rem; }
.librarian-rarity { padding: .15rem .35rem; color: var(--molten-light); background: var(--molten-red); font: .55rem var(--font-display); }
.librarian-elements { display: flex; gap: .25rem; }
.librarian-element { width: 28px; height: 28px; display: block; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
.portrait-fallback { height: 100%; display: grid; place-content: center; gap: .5rem; text-align: center; color: var(--color-ink-faint); }
.portrait-fallback span { font: 2rem var(--font-serif); }.portrait-fallback small { font: .45rem var(--font-display); letter-spacing: .12em; }
.librarian-info { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: .75rem; padding: 1rem; border-left: 1px solid var(--molten-line); }
/* 系统码 + 卡组图标/张数（QOL #8）：单行不换行，形态多时靠缩小与省略兜住 */
.librarian-system {
  display: flex;
  align-items: center;
  gap: .3rem;
  min-width: 0;
  color: var(--molten-red-bright);
  font: .5rem var(--font-display);
  letter-spacing: .06em;
  white-space: nowrap;
}
.librarian-system__code {
  flex-shrink: 0;
}
.librarian-decks {
  display: inline-flex;
  align-items: center;
  gap: .24rem;
  min-width: 0;
  overflow: hidden;
}
.librarian-deck {
  display: inline-flex;
  align-items: center;
  gap: .1rem;
  flex-shrink: 0;
}
.librarian-deck img {
  width: 13px;
  height: 13px;
  display: block;
  object-fit: contain;
}
.librarian-deck b {
  font: 600 .5rem var(--font-display);
  letter-spacing: 0;
  color: inherit;
}
.librarian-copy h3 { margin: .3rem 0; font: 600 1rem var(--font-serif); overflow-wrap: anywhere; }
.librarian-copy p { margin: 0; color: var(--color-ink-dim); font-size: .65rem; line-height: 1.65; overflow-wrap: anywhere; }
.librarian-actions { display: flex; flex-wrap: wrap; gap: .35rem; }
.librarian-actions button { padding: .35rem .45rem; border: 1px solid var(--molten-line); background: transparent; color: var(--color-ink-dim); font-size: .55rem; cursor: pointer; }
.librarian-actions button:first-child { margin-left: auto; color: var(--molten-red-bright); }
.librarian-actions button:hover { border-color: var(--molten-red); color: var(--color-ink); }.librarian-actions .danger:hover { color: var(--error); border-color: var(--error); }
.sort-hint { position: absolute; inset: auto 0 0; padding: .2rem; text-align: center; color: var(--on-accent); background: var(--molten-red); font-size: .5rem; pointer-events: none; }
.molten-empty { margin: 1rem; padding: 3rem 1rem; text-align: center; border: 1px dashed var(--molten-line); color: var(--color-ink-faint); }
.molten-empty span { font: 2rem var(--font-display); }.molten-empty h3 { color: var(--color-ink); font: 600 1rem var(--font-serif); }.molten-empty p { font-size: .7rem; }
@media (max-width: 72rem) { .librarian-card { grid-template-columns: 1fr; }.librarian-art { min-height: 15rem; }.librarian-info { border-left: 0; border-top: 1px solid var(--molten-line); } }
@media (max-width: 34rem) { .librarian-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; padding: .65rem; }.librarian-art { min-height: 10rem; }.librarian-info { padding: .55rem; }.librarian-copy h3 { font-size: .78rem; }.librarian-copy p { font-size: .52rem; }.librarian-system { gap: .2rem; font-size: .42rem; }.librarian-deck img { width: 11px; height: 11px; }.librarian-deck b { font-size: .42rem; }.librarian-actions button { padding: .3rem; font-size: .48rem; }.librarian-actions button:first-child { margin-left: 0; } }
</style>
