<script setup lang="ts">
/**
 * 术语字典 · 修改历史（近 48 小时）。
 *
 * 数据源：GET /api/term-history（后端 db/termHistory.ts，48h 滚动窗口）。
 *
 * 实现取舍（2026-11-02 修复）：
 * 不复用 app/pages/utility/shared/Modal.vue —— 那个组件是 `position: fixed` 的普通
 * in-tree 弹窗，挂在「编目分区」这种 position:sticky + 固定高度 + 内部滚动条
 * 的容器里时，会被祖先的层叠/裁切/弹性高度吃掉，表现为"点开没东西"。
 * 这里用 <Teleport to="body"> 把窗口直接挂到 body，配合独立遮罩与 z-index，
 * 位置与可见性只由自己决定，不受任何祖先影响。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { api, type TermHistoryItem } from '@/app/services/api'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const items = ref<TermHistoryItem[]>([])
const windowHours = ref(48)
const loading = ref(false)
const error = ref<string | null>(null)
const expanded = ref<Set<number>>(new Set())

const ACTION_LABEL: Record<TermHistoryItem['action'], string> = {
  create: '新增',
  update: '修改',
  delete: '删除',
}

const pad = (n: number): string => String(n).padStart(2, '0')

function fmtTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function fmtDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '未知日期'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 后端字段缺省也不能让渲染炸掉：changes 一律兜底成数组。 */
const rows = computed(() =>
  items.value.map((item) => ({ ...item, changes: item.changes ?? [] })),
)

/** 按自然日分组：长列表滚动时不丢失时间感。 */
const grouped = computed(() => {
  const out: Array<{ day: string; rows: typeof rows.value }> = []
  for (const item of rows.value) {
    const day = fmtDay(item.at)
    const last = out[out.length - 1]
    if (last && last.day === day) last.rows.push(item)
    else out.push({ day, rows: [item] })
  }
  return out
})

const counts = computed(() => {
  const c = { create: 0, update: 0, delete: 0 }
  for (const item of rows.value) c[item.action] += 1
  return c
})

/** 只有后端未启动时才会 404（新表与新接口都在后端启动时创建）。 */
const notReady = computed(() => !!error.value && error.value.includes('404'))

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const res = await api.termHistory(48)
    items.value = res.items ?? []
    windowHours.value = res.windowHours ?? 48
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    items.value = []
  } finally {
    loading.value = false
  }
}

function toggleDiff(id: number): void {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

function preview(item: TermHistoryItem & { changes: unknown[] }): string {
  const labels = (item.changes as Array<{ label: string }>).map((c) => c.label)
  if (!labels.length) return '无字段变更'
  const head = labels.slice(0, 2).join(' · ')
  return labels.length > 2 ? `${head} 等 ${labels.length} 项` : head
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      expanded.value = new Set()
      void load()
      window.addEventListener('keydown', onKeydown)
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="th-overlay" @click.self="emit('close')">
      <section class="th" role="dialog" aria-modal="true" aria-label="术语字典修改历史">
        <header class="th__head">
          <div>
            <h2>修改历史</h2>
            <p>THESAURUS MUTATION LOG · 近 {{ windowHours }} 小时</p>
          </div>
          <button type="button" class="th__close" aria-label="关闭" @click="emit('close')">✕</button>
        </header>

        <div class="th__meta">
          <span>共 <b>{{ rows.length }}</b> 条操作</span>
          <span class="th__tally">
            <i class="is-create">新增 {{ counts.create }}</i>
            <i class="is-update">修改 {{ counts.update }}</i>
            <i class="is-delete">删除 {{ counts.delete }}</i>
          </span>
        </div>

        <div class="th__body">
          <p v-if="error" class="th__note is-error">
            读取历史失败：{{ error }}
            <em v-if="notReady">后端还没加载新接口——重启后端（或让它自动重启）后重试。</em>
          </p>
          <p v-else-if="loading" class="th__note">正在读取修改历史…</p>
          <p v-else-if="!rows.length" class="th__note">
            近 {{ windowHours }} 小时内没有字典改动记录。<br />
            <em>保存任意词条后就会出现在这里。</em>
          </p>

          <template v-else>
            <template v-for="group in grouped" :key="group.day">
              <h3 class="th__day">{{ group.day }}</h3>
              <article v-for="item in group.rows" :key="item.id" class="th-row">
                <button type="button" class="th-row__head" @click="toggleDiff(item.id)">
                  <time>{{ fmtTime(item.at) }}</time>
                  <span class="th-act" :class="`is-${item.action}`">{{ ACTION_LABEL[item.action] }}</span>
                  <span class="th-kind">{{ item.target === 'term_section' ? '分区' : '词条' }}</span>
                  <strong>{{ item.targetName || '（无名称）' }}</strong>
                  <span v-if="item.sectionTitle" class="th-sec">{{ item.sectionTitle }}</span>
                  <span class="th-sum">{{ preview(item) }}</span>
                  <i class="th-toggle">{{ expanded.has(item.id) ? '−' : '+' }}</i>
                </button>

                <ul v-if="expanded.has(item.id)" class="th-diff">
                  <li v-for="change in item.changes" :key="change.field">
                    <b>{{ change.label }}</b>
                    <span class="th-from" :title="change.from">{{ change.from || '（空）' }}</span>
                    <i>→</i>
                    <span class="th-to" :title="change.to">{{ change.to || '（空）' }}</span>
                  </li>
                </ul>
              </article>
            </template>
          </template>
        </div>

        <footer class="th__foot">
          <span>仅保留 48 小时内的记录</span>
          <button type="button" class="th-btn" :disabled="loading" @click="load">刷新</button>
          <button type="button" class="th-btn th-btn--primary" @click="emit('close')">关闭</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
/* Teleport 到 body 后已不在 .molten-shell 作用域内，这里只用全站 token，
   部门色用 --turris（迎书楼红），因此仍然随主题联动。 */
.th-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(10, 8, 6, 0.72);
  backdrop-filter: blur(2px);
}
.th {
  display: flex;
  flex-direction: column;
  width: min(58rem, 100%);
  max-height: min(86vh, 48rem);
  background: var(--color-surface);
  color: var(--color-ink);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-top: 2px solid var(--turris);
  border-radius: calc(var(--radius) * 1.5);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
  font-family: var(--font-sans);
}
.th__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px 12px;
  border-bottom: var(--bd-w) var(--bd-style) var(--bd-color);
}
.th__head h2 {
  margin: 0;
  color: var(--color-ink);
  font: 600 19px var(--font-serif);
  letter-spacing: 0.04em;
}
.th__head h2::before {
  content: '◆';
  margin-right: 8px;
  color: var(--turris);
  font-size: 0.6em;
  vertical-align: 0.18em;
}
.th__head p {
  margin: 4px 0 0;
  color: var(--color-ink-faint);
  font: 10px var(--font-display);
  letter-spacing: 0.16em;
}
.th__close {
  flex-shrink: 0;
  padding: 2px 6px;
  border: 0;
  color: var(--color-ink-faint);
  background: none;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.th__close:hover {
  color: var(--turris);
}
.th__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 10px 20px;
  border-bottom: var(--bd-w) var(--bd-style) var(--bd-color);
  background: var(--color-surface-2);
  color: var(--color-ink-dim);
  font-size: 12px;
}
.th__meta b {
  color: var(--color-ink);
}
.th__tally {
  display: flex;
  gap: 12px;
}
.th__tally i {
  font-style: normal;
}
.th__tally .is-create {
  color: var(--collegium);
}
.th__tally .is-update {
  color: var(--color-gold);
}
.th__tally .is-delete {
  color: var(--danger);
}
.th__body {
  min-height: 8rem;
  max-height: 60vh;
  overflow-y: auto;
  padding: 6px 12px 12px;
}
.th__note {
  margin: 0;
  padding: 32px 12px;
  color: var(--color-ink-faint);
  font-size: 13px;
  text-align: center;
}
.th__note.is-error {
  color: var(--error);
}
.th__note em {
  display: block;
  margin-top: 6px;
  color: var(--color-ink-faint);
  font-style: normal;
  font-size: 12px;
}
.th__day {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 8px 0 4px;
  padding: 5px 10px;
  background: var(--color-surface);
  border-left: 2px solid var(--color-gold);
  color: var(--color-ink-dim);
  font: 12px var(--font-display);
  letter-spacing: 0.12em;
}
.th__day:first-of-type {
  margin-top: 2px;
}
.th-row {
  border-bottom: 1px solid var(--color-line);
}
.th-row:hover {
  background: color-mix(in srgb, var(--color-gold) 6%, transparent);
}
.th-row__head {
  display: grid;
  grid-template-columns: 4.6rem 3rem 2.4rem minmax(4rem, auto) minmax(0, 6rem) minmax(0, 1fr) 1rem;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.th-row__head time {
  color: var(--color-ink-faint);
  font: 11px var(--font-display);
}
.th-act {
  padding: 1px 6px;
  border: 1px solid currentColor;
  font-size: 11px;
  text-align: center;
}
.th-act.is-create {
  color: var(--collegium);
}
.th-act.is-update {
  color: var(--color-gold);
}
.th-act.is-delete {
  color: var(--danger);
}
.th-kind {
  color: var(--color-ink-faint);
  font-size: 11px;
}
.th-row__head strong {
  overflow: hidden;
  color: var(--color-ink);
  font: 600 13px var(--font-serif);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.th-sec {
  overflow: hidden;
  color: var(--color-gold);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.th-sum {
  overflow: hidden;
  min-width: 0;
  color: var(--color-ink-faint);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.th-toggle {
  color: var(--color-ink-faint);
  font-style: normal;
  text-align: center;
}
.th-diff {
  margin: 0 0 8px;
  padding: 8px 10px 8px 5.2rem;
  list-style: none;
  background: var(--color-surface-2);
  border-left: 2px solid var(--color-line);
}
.th-diff li {
  display: grid;
  grid-template-columns: 5rem minmax(0, 1fr) 1rem minmax(0, 1fr);
  align-items: start;
  gap: 8px;
  padding: 4px 0;
  font-size: 12px;
}
.th-diff li + li {
  border-top: 1px dashed var(--color-line);
}
.th-diff b {
  color: var(--color-ink-dim);
  font-weight: 600;
}
.th-diff i {
  color: var(--color-ink-faint);
  font-style: normal;
  text-align: center;
}
.th-from,
.th-to {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.th-from {
  color: var(--color-ink-faint);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--danger) 55%, transparent);
}
.th-to {
  color: var(--color-ink);
}
.th__foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  border-top: var(--bd-w) var(--bd-style) var(--bd-color);
}
.th__foot > span {
  margin-right: auto;
  color: var(--color-ink-faint);
  font-size: 11px;
}
.th-btn {
  padding: 6px 14px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  background: var(--color-surface-2);
  font: 13px var(--font-sans);
  cursor: pointer;
}
.th-btn:hover:not(:disabled) {
  border-color: var(--turris);
  color: var(--turris);
}
.th-btn--primary {
  border-color: var(--turris);
  color: var(--on-accent);
  background: var(--turris);
}
.th-btn--primary:hover:not(:disabled) {
  color: var(--on-accent);
  filter: brightness(1.08);
}
@media (max-width: 52rem) {
  .th-overlay {
    padding: 12px;
  }
  .th-row__head {
    grid-template-columns: 4.6rem 3rem 1fr 1rem;
  }
  .th-kind,
  .th-sec,
  .th-sum {
    display: none;
  }
  .th-diff {
    padding-left: 10px;
  }
  .th-diff li {
    grid-template-columns: 4.4rem minmax(0, 1fr);
  }
  .th-diff i {
    display: none;
  }
}
</style>
