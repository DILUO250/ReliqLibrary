<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAnomaliesStore } from '@/features/armarium/store/anomalies'
import {
  anomalyFullCode,
  anomalyLevelText,
  parseAnomalyReport,
  type AnomalyLevel,
} from '@rtl/shared'
import { anomalyParagraphPlainText } from '@/features/armarium/entities/richText'

const router = useRouter()
const store = useAnomaliesStore()

onMounted(() => {
  void store.reload()
  window.addEventListener('message', onMessage)
})

onUnmounted(() => {
  window.removeEventListener('message', onMessage)
})

function onMessage(event: MessageEvent): void {
  if (event.origin !== window.location.origin) return
  if (event.data === 'rtl:anomalies-updated') void store.reload()
}

/* ---------- 行数据（缩略图 + 摘要一次性预解析，与旧版同源） ---------- */
const rows = computed(() =>
  store.list
    .map((entity) => {
      const report = parseAnomalyReport(entity.report)
      return {
        entity,
        thumb: report.figures[0]?.url ?? '',
        summary: (entity.note || '').trim() || anomalyParagraphPlainText(report.description[0] ?? '', report, entity, anomalyLevelText(entity.level, entity.subLevel)),
      }
    })
    .sort((a, b) => {
      const da = Number(a.entity.code.replace(/\D/g, '')) || Number.MAX_SAFE_INTEGER
      const db = Number(b.entity.code.replace(/\D/g, '')) || Number.MAX_SAFE_INTEGER
      return da - db || a.entity.id - b.entity.id
    }),
)

const LEVEL_COLORS: Record<AnomalyLevel, string> = {
  safe: 'var(--level-safe, #8fc98f)',
  euclid: 'var(--level-euclid, #7b4f9e)',
  keter: 'var(--level-keter, #c0503a)',
}

function levelColor(level: string): string {
  return LEVEL_COLORS[level as AnomalyLevel] ?? LEVEL_COLORS.safe
}

/* ---------- 缩略图（后端按需小图，失败回退原图） ---------- */
const THUMB_WIDTH = 320

function thumbUrl(url: string): string {
  return `/api/armarium/anomaly-thumb?url=${encodeURIComponent(url)}&w=${THUMB_WIDTH}`
}

const thumbFailed = ref(new Set<number>())

function onThumbError(entityId: number): void {
  thumbFailed.value.add(entityId)
  thumbFailed.value = new Set(thumbFailed.value)
}

/* ---------- 搜索筛选 ---------- */
const query = ref('')
const levelFilter = ref<'all' | AnomalyLevel>('all')

function digitsOf(s: string): string {
  return (s || '').replace(/\D/g, '')
}

const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase()
  const qd = digitsOf(q)
  const lv = levelFilter.value
  return rows.value.filter(({ entity }) => {
    if (lv !== 'all' && entity.level !== lv) return false
    if (!q) return true
    const nameHit = (entity.name || '').toLowerCase().includes(q)
    const codeHit = qd ? digitsOf(entity.code).includes(qd) : anomalyFullCode(entity).toLowerCase().includes(q)
    return nameHit || codeHit
  })
})

const isFiltering = computed(() => query.value.trim() !== '' || levelFilter.value !== 'all')

const countText = computed(() =>
  isFiltering.value ? `${filteredRows.value.length}/${rows.value.length} 实体` : `${rows.value.length} 实体`,
)

function resetFilters(): void {
  query.value = ''
  levelFilter.value = 'all'
}

/* ---------- 预览 / 编辑（沿用独立窗口编辑器，不改编辑功能） ---------- */
function openReport(id: number): void {
  void router.push(`/armarium/entities/${id}`)
}

function openEditor(id: number): void {
  window.open(router.resolve(`/armarium/entities/${id}/edit`).href, '_blank')
}

function createEntity(): void {
  window.open(router.resolve('/armarium/entities/new/edit').href, '_blank')
}
</script>

<template>
  <div class="am-page entities">
    <div class="am-page-heading">
      <div>
        <span class="am-page-heading__eyebrow latin">Abnormalities containment / 01</span>
        <h1>异常实体库</h1>
        <p>高密度编目列表：缩略图、编号、摘要和等级始终对齐，长列表不需要在卡片之间猜测信息位置。</p>
      </div>
      <button type="button" class="am-button am-button--primary" @click="createEntity">＋ 新建实体</button>
    </div>

    <div v-if="rows.length" class="am-filter-bar">
      <input
        v-model="query"
        type="search"
        class="am-filter-input"
        placeholder="搜索名称或 SCL 编号（如：焦化 / 88889 / SCL-88889）"
        aria-label="搜索异常实体"
      />
      <select v-model="levelFilter" class="am-filter-select" aria-label="筛选实体等级">
        <option value="all">全部等级</option>
        <option value="safe">SAFE</option>
        <option value="euclid">EUCLID</option>
        <option value="keter">KETER</option>
      </select>
      <span class="am-filter-count">{{ countText }}</span>
    </div>

    <p v-if="store.loading && !store.list.length" class="entities__hint">读取实体档案中…</p>
    <div v-else-if="filteredRows.length" class="entities__list">
      <article v-for="(row, i) in filteredRows" :key="row.entity.id" class="entity-row">
        <span class="entity-row__index">{{ String(i + 1).padStart(3, '0') }}</span>
        <button
          type="button"
          class="entity-row__thumb"
          :class="{ 'entity-row__thumb--empty': !row.thumb }"
          @click="openReport(row.entity.id)"
        >
          <img
            v-if="row.thumb"
            :src="thumbFailed.has(row.entity.id) ? row.thumb : thumbUrl(row.thumb)"
            :alt="row.entity.name"
            loading="lazy"
            decoding="async"
            @error="onThumbError(row.entity.id)"
          />
          <span v-else class="latin">IMG</span>
        </button>
        <div class="entity-row__identity">
          <button type="button" class="entity-row__title" @click="openReport(row.entity.id)">
            <h3>{{ row.entity.name || '未命名实体' }}</h3>
            <span class="latin">{{ anomalyFullCode(row.entity) }}</span>
          </button>
        </div>
        <p class="entity-row__desc">{{ row.summary }}</p>
        <span class="entity-row__level" :style="{ '--lv': levelColor(row.entity.level) }">
          {{ anomalyLevelText(row.entity.level, row.entity.subLevel) }}
        </span>
        <div class="entity-row__actions">
          <button type="button" class="entity-row__btn" @click="openReport(row.entity.id)">预览</button>
          <button type="button" class="entity-row__btn entity-row__btn--edit" @click="openEditor(row.entity.id)">编辑</button>
        </div>
      </article>
    </div>
    <div v-else-if="rows.length" class="am-empty">
      <p>无匹配的异常实体，换个关键词试试。</p>
      <button type="button" class="am-button" @click="resetFilters">清空筛选</button>
    </div>
    <div v-else class="am-empty">
      <div class="am-empty__mark">异</div>
      <h2>暂无异常实体档案</h2>
      <p>从发现、研究到提取产物，从第一份实体报告开始。</p>
      <button type="button" class="am-button am-button--primary" @click="createEntity">＋ 新建第一份异常实体报告</button>
    </div>
  </div>
</template>

<style scoped>
.entities__hint {
  color: var(--color-ink-faint);
  font-size: 0.78rem;
}
.entities__list {
  border-top: 2px solid var(--color-ink);
}
.entity-row {
  display: grid;
  grid-template-columns: 40px 110px minmax(160px, 1fr) minmax(160px, 1.2fr) 120px 64px;
  align-items: center;
  gap: 1rem;
  min-height: 126px;
  padding: 0.75rem 0.5rem;
  border-bottom: 1px solid var(--am-line);
}
.entity-row:hover {
  background: color-mix(in srgb, var(--armarium) 5%, transparent);
}
.entity-row__index {
  color: var(--color-ink-faint);
  font: 0.6rem var(--font-display);
  letter-spacing: 0.06em;
}
.entity-row__thumb {
  width: 110px;
  height: 92px;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: var(--color-surface-2);
  cursor: pointer;
}
.entity-row__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.22s ease;
}
.entity-row:hover .entity-row__thumb img {
  transform: scale(1.04);
}
.entity-row__thumb--empty {
  display: grid;
  place-items: center;
  color: var(--color-ink-faint);
  font-size: 0.6rem;
}
.entity-row__identity button {
  display: block;
  min-height: 44px;
  padding: 0;
  border: 0;
  color: var(--color-ink);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.entity-row__identity h3 {
  margin: 0 0 0.3rem;
  font: 600 1rem var(--font-serif);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.entity-row__identity span {
  color: var(--am-blue-bright);
  font: 0.6rem var(--font-display);
  letter-spacing: 0.08em;
}
.entity-row__desc {
  margin: 0;
  color: var(--color-ink-dim);
  font: 0.72rem var(--font-kai);
  line-height: 1.7;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.entity-row__level {
  justify-self: start;
  padding: 0.15rem 0.55rem;
  border: 1px solid color-mix(in srgb, var(--lv) 60%, transparent);
  color: var(--lv);
  font: 0.62rem var(--font-sans);
  letter-spacing: 0.06em;
}
.entity-row__actions {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.entity-row__btn {
  min-height: 30px;
  border: 1px solid var(--am-line);
  background: transparent;
  color: var(--color-ink);
  cursor: pointer;
  font: 0.7rem var(--font-sans);
}
.entity-row__btn:hover {
  color: var(--on-accent);
  background: var(--am-blue);
}
.entity-row__btn--edit {
  border-style: dashed;
}
@media (max-width: 64rem) {
  .entity-row {
    grid-template-columns: 30px 92px minmax(150px, 1fr) 120px 64px;
  }
  .entity-row__thumb {
    width: 92px;
    height: 82px;
  }
  .entity-row__desc {
    display: none;
  }
}
@media (max-width: 47rem) {
  .entity-row {
    grid-template-columns: 72px 1fr 58px;
    gap: 0.75rem;
  }
  .entity-row__index,
  .entity-row__level {
    display: none;
  }
  .entity-row__thumb {
    width: 72px;
    height: 72px;
  }
  .entity-row__actions {
    flex-direction: row;
  }
}
</style>
