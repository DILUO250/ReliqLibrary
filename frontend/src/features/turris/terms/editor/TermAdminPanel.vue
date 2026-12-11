<script setup lang="ts">
/**
 * 术语字典 · 管理员面板（左侧「编目分区」下侧常驻）。
 *
 * 目前两个可用按钮：
 *  1. 快照同步 —— POST /api/backup/sync，立刻把当前 SQLite 状态写成
 *     db-snapshot.json（并重生成 termSeed.generated.ts）。原有两条触发路径
 *     （启动时一次 / 写后防抖）全是被动的，这里补一个即时入口。
 *  2. 修改历史 —— 打开近 48 小时的字典改动清单（TermHistoryModal）。
 *
 * 其余按钮：新增词条、组内排序；排序时提供保存与取消。
 */
import { computed, onMounted, ref } from 'vue'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import TermHistoryModal from '@/features/turris/terms/editor/TermHistoryModal.vue'

/** 保留一个后续扩展位；排序模式下让位给“取消排序”。 */
const RESERVED_SLOTS = 1

withDefaults(defineProps<{ reorderMode?: boolean; reorderSaving?: boolean }>(), {
  reorderMode: false,
  reorderSaving: false,
})
const emit = defineEmits<{
  (e: 'create'): void
  (e: 'start-reorder'): void
  (e: 'save-reorder'): void
  (e: 'cancel-reorder'): void
}>()

const syncing = ref(false)
const syncError = ref<string | null>(null)
const lastSyncedAt = ref<string | null>(null)
const historyOpen = ref(false)

function hhmm(iso: string | null): string {
  if (!iso) return '尚未同步'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '尚未同步'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const syncNote = computed(() => {
  if (syncing.value) return '同步中…'
  if (syncError.value) return syncError.value
  return `上次 ${hhmm(lastSyncedAt.value)}`
})

async function refreshStatus(): Promise<void> {
  try {
    const s = await api.backupStatus()
    lastSyncedAt.value = s.lastBackupAt
  } catch {
    // 状态读取失败不影响按钮可用性，静默保留原值。
  }
}

async function onSync(): Promise<void> {
  if (syncing.value) return
  syncing.value = true
  syncError.value = null
  try {
    const res = await api.syncSnapshot()
    lastSyncedAt.value = res.syncedAt || res.generatedAt
    showToast(`快照已同步 · ${res.tables} 表 ${res.rows} 行`)
  } catch (e) {
    syncError.value = e instanceof Error ? e.message : String(e)
    showToast(`快照同步失败：${syncError.value}`)
  } finally {
    syncing.value = false
  }
}

onMounted(() => void refreshStatus())
</script>

<template>
  <div class="admin-panel" aria-label="管理员面板">
    <div class="admin-panel__head">
      <span>管理员面板</span>
      <b>ADMIN</b>
    </div>

    <div class="admin-panel__actions">
      <button
        type="button"
        class="admin-btn"
        :class="{ 'is-busy': syncing }"
        :disabled="syncing"
        title="立刻把当前库内容写入 db-snapshot.json（并重生成术语种子）"
        @click="onSync"
      >
        <span class="admin-btn__label">快照同步</span>
        <span class="admin-btn__note" :class="{ 'is-error': !!syncError }">{{ syncNote }}</span>
      </button>

      <button
        type="button"
        class="admin-btn"
        title="查看近 48 小时字典改动记录"
        @click="historyOpen = true"
      >
        <span class="admin-btn__label">修改历史</span>
        <span class="admin-btn__note">近 48 小时</span>
      </button>

      <button
        type="button"
        class="admin-btn"
        :disabled="reorderMode || reorderSaving"
        title="在所属分区末尾新增一个术语词条"
        @click="emit('create')"
      >
        <span class="admin-btn__label">新增词条</span>
        <span class="admin-btn__note">CREATE ENTRY</span>
      </button>

      <button
        type="button"
        class="admin-btn"
        :class="{ 'is-busy': reorderMode }"
        :disabled="reorderSaving"
        title="仅在同一子分类内调整顺序，保存时归一化整个分区"
        @click="reorderMode ? emit('save-reorder') : emit('start-reorder')"
      >
        <span class="admin-btn__label">{{ reorderSaving ? '保存中…' : reorderMode ? '保存排序' : '词条排序' }}</span>
        <span class="admin-btn__note">{{ reorderMode ? '提交当前分区' : 'REORDER IN GROUP' }}</span>
      </button>

      <button
        v-if="reorderMode"
        type="button"
        class="admin-btn"
        :disabled="reorderSaving"
        @click="emit('cancel-reorder')"
      >
        <span class="admin-btn__label">取消排序</span>
        <span class="admin-btn__note">丢弃本地草稿</span>
      </button>

      <button
        v-for="n in reorderMode ? 0 : RESERVED_SLOTS"
        :key="`reserved-${n}`"
        type="button"
        class="admin-btn admin-btn--reserved"
        disabled
        aria-disabled="true"
      >
        <span class="admin-btn__label">预留位</span>
        <span class="admin-btn__note">待定</span>
      </button>
    </div>

    <TermHistoryModal :open="historyOpen" @close="historyOpen = false" />
  </div>
</template>

<style scoped>
/* 字体 / 背景 / 描边全部取全站主题 token + 迎书楼 molten 变量，
   与「编目分区」侧栏同一套语言；不写死任何颜色。 */
.admin-panel {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  /* 独立面板：自己的四边框 + 淡底。与上方「编目分区」的空隙由父容器 .dictionary-side
     的 gap 提供，这里不再放 margin —— 面板必须是"另一个盒子"，而不是同一盒子里的尾巴。 */
  border: 1px solid var(--molten-line);
  background: color-mix(in srgb, var(--molten-red) 5%, var(--color-surface));
}
.admin-panel__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0.6rem 0.7rem 0.5rem;
  color: var(--color-ink-dim);
  font: 0.66rem var(--font-serif);
  letter-spacing: 0.04em;
}
.admin-panel__head span::before {
  content: '◆';
  margin-right: 0.4rem;
  color: var(--molten-red);
  font-size: 0.55em;
  vertical-align: 0.15em;
}
.admin-panel__head b {
  color: var(--color-ink-faint);
  font: 0.45rem var(--font-display);
  letter-spacing: 0.16em;
}
.admin-panel__actions {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0 0.55rem 0.6rem;
}
.admin-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  width: 100%;
  padding: 0.42rem 0.5rem 0.42rem 0.62rem;
  border: 1px solid var(--molten-line);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.admin-btn::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 0.14rem;
  background: var(--molten-red);
  opacity: 0.55;
  transition: opacity 0.15s ease;
}
.admin-btn:hover:not(:disabled) {
  border-color: var(--molten-red);
  background: color-mix(in srgb, var(--molten-red) 12%, var(--color-surface));
}
.admin-btn:hover:not(:disabled)::before {
  opacity: 1;
}
.admin-btn:focus-visible {
  outline: 2px solid var(--molten-red-bright);
  outline-offset: 2px;
}
.admin-btn:disabled {
  cursor: default;
}
.admin-btn.is-busy {
  border-color: var(--molten-red);
}
.admin-btn__label {
  font: 600 0.66rem var(--font-serif);
  letter-spacing: 0.03em;
  line-height: 1.3;
}
.admin-btn__note {
  color: var(--color-ink-faint);
  font: 0.5rem var(--font-display);
  letter-spacing: 0.05em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-btn__note.is-error {
  color: var(--error);
}
.admin-btn--reserved {
  border-style: dashed;
  background: transparent;
  opacity: 0.42;
}
.admin-btn--reserved::before {
  opacity: 0.2;
}
/* 窄屏：编目分区变成横向两列，面板按钮同步转横排，避免把侧栏撑长。 */
@media (max-width: 52rem) {
  .admin-panel {
    border-top: 1px solid var(--molten-line);
  }
  .admin-panel__actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr));
  }
}
</style>
