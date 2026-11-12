<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSpacesStore } from '@/features/armarium/store/spaces'
import { anomalyFullCode, parseSpaceReport, spaceLevelText, type SpaceLevel } from '@rtl/shared'
import { spaceParagraphPlainText } from '@/features/armarium/spaces/richText'

const router = useRouter()
const store = useSpacesStore()

onMounted(() => {
  void store.reload()
  window.addEventListener('message', onMessage)
})

onUnmounted(() => {
  window.removeEventListener('message', onMessage)
})

function onMessage(event: MessageEvent): void {
  if (event.origin !== window.location.origin) return
  if (event.data === 'rtl:spaces-updated') void store.reload()
}

/* ---------- 行数据（影像 + 摘要一次性预解析，与旧版同源） ---------- */
const rows = computed(() =>
  store.list
    .map((space) => {
      const report = parseSpaceReport(space.report)
      return {
        space,
        image: report.figures[0]?.url ?? '',
        summary: (space.note || '').trim() || spaceParagraphPlainText(report.description[0] ?? '', report, space, spaceLevelText(space.level, space.subLevel)),
      }
    })
    .sort((a, b) => {
      const da = Number(a.space.code.replace(/\D/g, '')) || Number.MAX_SAFE_INTEGER
      const db = Number(b.space.code.replace(/\D/g, '')) || Number.MAX_SAFE_INTEGER
      return da - db || a.space.id - b.space.id
    }),
)

const LEVEL_COLORS: Record<SpaceLevel, string> = {
  safe: 'var(--level-safe, #8fc98f)',
  euclid: 'var(--level-euclid, #7b4f9e)',
  keter: 'var(--level-keter, #c0503a)',
}

function levelColor(level: string): string {
  return LEVEL_COLORS[level as SpaceLevel] ?? LEVEL_COLORS.safe
}

function mainLevel(level: string): string {
  return level ? level.charAt(0).toUpperCase() + level.slice(1) : 'Safe'
}

function subLabel(subLevel: string): string {
  const sub = subLevel.split('-').slice(1).join('-')
  if (!sub) return '—'
  if (sub.length <= 2) return sub.toUpperCase()
  return sub.charAt(0).toUpperCase() + sub.slice(1)
}

const STATUS_TEXT: Record<string, string> = {
  discovered: '已发现',
  assessing: '评估中',
  controlled: '已控制',
  harvesting: '采集中',
  breached: '已失守',
}

function statusText(status: string): string {
  return STATUS_TEXT[status] ?? status
}

/* ---------- 影像（后端按需小图，失败回退原图） ---------- */
const THUMB_WIDTH = 320

function thumbUrl(url: string): string {
  return `/api/armarium/anomaly-thumb?url=${encodeURIComponent(url)}&w=${THUMB_WIDTH}`
}

const thumbFailed = ref(new Set<number>())

function onThumbError(spaceId: number): void {
  thumbFailed.value.add(spaceId)
  thumbFailed.value = new Set(thumbFailed.value)
}

/* ---------- 搜索筛选 ---------- */
const query = ref('')
const levelFilter = ref<'all' | SpaceLevel>('all')

function digitsOf(s: string): string {
  return (s || '').replace(/\D/g, '')
}

const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase()
  const qd = digitsOf(q)
  const lv = levelFilter.value
  return rows.value.filter(({ space }) => {
    if (lv !== 'all' && space.level !== lv) return false
    if (!q) return true
    const nameHit = (space.name || '').toLowerCase().includes(q)
    const codeHit = qd ? digitsOf(space.code).includes(qd) : anomalyFullCode(space).toLowerCase().includes(q)
    return nameHit || codeHit
  })
})

const isFiltering = computed(() => query.value.trim() !== '' || levelFilter.value !== 'all')

const countText = computed(() =>
  isFiltering.value ? `${filteredRows.value.length}/${rows.value.length} 空间` : `${rows.value.length} 空间`,
)

function resetFilters(): void {
  query.value = ''
  levelFilter.value = 'all'
}

/* ---------- 预览 / 编辑（沿用独立窗口编辑器，不改编辑功能） ---------- */
function openReport(id: number): void {
  void router.push(`/armarium/spaces/${id}`)
}

function openEditor(id: number): void {
  window.open(router.resolve(`/armarium/spaces/${id}/edit`).href, '_blank')
}

function createSpace(): void {
  window.open(router.resolve('/armarium/spaces/new/edit').href, '_blank')
}
</script>

<template>
  <div class="am-page spaces">
    <div class="am-page-heading">
      <div>
        <span class="am-page-heading__eyebrow latin">Supernatural space control / 02</span>
        <h1>超自然空间库</h1>
        <p>以统一的数据卡片编目空间档案，编号、等级、分类与控制状态保持在固定位置；右侧影像用于辨认空间，也可直接打开详情。</p>
      </div>
      <button type="button" class="am-button am-button--primary" @click="createSpace">＋ 新建空间</button>
    </div>

    <div v-if="rows.length" class="am-filter-bar">
      <input
        v-model="query"
        type="search"
        class="am-filter-input"
        placeholder="搜索空间名称或 SCL 编号（如：前厅 / 1000000）"
        aria-label="搜索超自然空间"
      />
      <select v-model="levelFilter" class="am-filter-select" aria-label="筛选空间等级">
        <option value="all">全部等级</option>
        <option value="safe">SAFE</option>
        <option value="euclid">EUCLID</option>
        <option value="keter">KETER</option>
      </select>
      <span class="am-filter-count">{{ countText }}</span>
    </div>

    <p v-if="store.loading && !store.list.length" class="spaces__hint">读取空间档案中…</p>
    <div v-else-if="filteredRows.length" class="spaces__grid">
      <article v-for="(row, i) in filteredRows" :key="row.space.id" class="space-card">
        <div class="space-card__head">
          <button type="button" class="space-card__code" @click="openReport(row.space.id)">
            {{ anomalyFullCode(row.space) }}
          </button>
          <span class="space-card__index latin">SPACE / {{ String(i + 1).padStart(3, '0') }}</span>
        </div>

        <div class="space-card__main">
          <div class="space-card__info">
            <h3>{{ row.space.name || '未命名空间' }}</h3>
            <dl class="space-card__fields">
              <div>
                <dt>收容分级</dt>
                <dd><span class="space-card__level" :style="{ '--lv': levelColor(row.space.level) }">{{ mainLevel(row.space.level) }}</span></dd>
              </div>
              <div>
                <dt>次级分类</dt>
                <dd>{{ subLabel(row.space.subLevel) }}</dd>
              </div>
              <div>
                <dt>归档状态</dt>
                <dd><span class="space-card__state">{{ statusText(row.space.status) }}</span></dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            class="space-card__visual"
            :class="{ 'space-card__visual--empty': !row.image }"
            :aria-label="`查看${row.space.name || '未命名空间'}空间影像与档案`"
            @click="openReport(row.space.id)"
          >
            <img
              v-if="row.image"
              :src="thumbFailed.has(row.space.id) ? row.image : thumbUrl(row.image)"
              :alt="`${row.space.name}空间影像`"
              loading="lazy"
              decoding="async"
              @error="onThumbError(row.space.id)"
            />
            <span v-else class="space-card__visual-empty latin">暂无影像</span>
            <span v-if="row.image" class="space-card__visual-tag">SPACE IMAGE　↗</span>
          </button>
        </div>

        <div class="space-card__foot">
          <span class="latin">SPATIA / SCL</span>
          <div class="space-card__foot-actions">
            <button type="button" class="space-card__open" @click="openReport(row.space.id)">查看档案　↗</button>
            <button type="button" class="space-card__edit" @click="openEditor(row.space.id)">编辑</button>
          </div>
        </div>
      </article>
    </div>
    <div v-else-if="rows.length" class="am-empty">
      <p>无匹配的超自然空间，换个关键词试试。</p>
      <button type="button" class="am-button" @click="resetFilters">清空筛选</button>
    </div>
    <div v-else class="am-empty">
      <div class="am-empty__mark">空</div>
      <h2>暂无超自然空间档案</h2>
      <p>封锁锚点、垄断进出权，从第一份空间报告开始。</p>
      <button type="button" class="am-button am-button--primary" @click="createSpace">＋ 新建第一份空间报告</button>
    </div>
  </div>
</template>

<style scoped>
.spaces__hint {
  color: var(--color-ink-faint);
  font-size: 0.78rem;
}
.spaces__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;
}
.space-card {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 300px;
  flex-direction: column;
  padding: 1.1rem 1.25rem 1rem;
  border: 1px solid var(--am-line);
  background: var(--color-surface);
  transition: box-shadow 0.22s ease, transform 0.22s ease;
}
.space-card::before {
  position: absolute;
  inset: -1px auto auto -1px;
  width: 48px;
  height: 3px;
  background: var(--am-blue);
  content: '';
}
.space-card:hover {
  box-shadow: 0 10px 24px color-mix(in srgb, var(--color-ink) 10%, transparent);
  transform: translateY(-2px);
}
.space-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}
.space-card__code {
  min-height: 44px;
  padding: 0;
  border: 0;
  color: var(--am-blue-bright);
  background: transparent;
  cursor: pointer;
  font: 700 0.75rem var(--font-display);
  letter-spacing: 0.06em;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.space-card__index {
  flex: none;
  color: var(--color-ink-faint);
  font-size: 0.5rem;
  letter-spacing: 0.08em;
}
.space-card__main {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(88px, 0.85fr);
  align-items: stretch;
  gap: 0.85rem;
  margin-top: 0.4rem;
}
.space-card__info {
  min-width: 0;
}
.space-card h3 {
  margin: 0 0 1rem;
  font: 800 1.3rem var(--font-serif);
  letter-spacing: 0.04em;
}
.space-card__fields {
  display: grid;
  gap: 0.7rem;
  margin: 0;
}
.space-card__fields > div {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 0.7rem;
}
.space-card__fields dt {
  color: var(--color-ink);
  font-size: 0.68rem;
  font-weight: 650;
}
.space-card__fields dd {
  margin: 0;
  color: var(--color-ink-dim);
  font-size: 0.68rem;
}
.space-card__level {
  padding: 0.1rem 0.5rem;
  border: 1px solid color-mix(in srgb, var(--lv) 60%, transparent);
  color: var(--lv);
  font: 0.62rem var(--font-sans);
  letter-spacing: 0.05em;
}
.space-card__state {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--am-blue-bright);
}
.space-card__state::before {
  width: 6px;
  height: 6px;
  background: currentColor;
  content: '';
  transform: rotate(45deg);
}
.space-card__visual {
  position: relative;
  min-height: 150px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--am-line);
  background: var(--color-surface-2);
  cursor: pointer;
}
.space-card__visual img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.22s ease;
}
.space-card__visual::after {
  position: absolute;
  inset: 55% 0 0;
  background: linear-gradient(0deg, color-mix(in srgb, var(--color-bg) 78%, transparent), transparent);
  content: '';
  pointer-events: none;
}
.space-card__visual:hover img {
  transform: scale(1.045);
}
.space-card__visual--empty {
  display: grid;
  place-items: center;
}
.space-card__visual-empty {
  color: var(--color-ink-faint);
  font-size: 0.6rem;
}
.space-card__visual-tag {
  position: absolute;
  right: 8px;
  bottom: 8px;
  left: 8px;
  z-index: 1;
  color: var(--color-ink);
  font: 0.5rem var(--font-display);
  letter-spacing: 0.08em;
  text-align: left;
}
.space-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 0.85rem;
  border-top: 1px solid var(--am-line-soft);
}
.space-card__foot > span {
  color: var(--color-ink-faint);
  font-size: 0.5rem;
  letter-spacing: 0.1em;
}
.space-card__foot-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.space-card__open {
  min-height: 44px;
  padding: 0;
  border: 0;
  color: var(--am-blue-bright);
  background: transparent;
  cursor: pointer;
  font: 0.68rem var(--font-sans);
  font-weight: 650;
}
.space-card__open:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.space-card__edit {
  min-height: 30px;
  padding: 0 0.6rem;
  border: 1px dashed var(--am-line);
  background: transparent;
  color: var(--color-ink-dim);
  cursor: pointer;
  font: 0.68rem var(--font-sans);
}
.space-card__edit:hover {
  color: var(--on-accent);
  background: var(--am-blue);
  border-style: solid;
}
@media (max-width: 47rem) {
  .space-card__main {
    grid-template-columns: 1fr;
  }
  .space-card__visual {
    min-height: 130px;
  }
}
</style>
