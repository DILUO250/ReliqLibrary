<script setup lang="ts">
/**
 * 楼层管理面板（2026-11 导出 QOL）：挂在楼层详情页「管理」按钮下。
 * 两个功能：
 * 1. 一键显示/隐藏隐藏属性：批量 PUT 本楼层全部馆员（含附加单位）的 showHiddenAttrs；
 * 2. 导出楼层数据：复用 features/turris/export/floorExport.ts 生成 Markdown 并下载
 *    （口径同 backend/data/export_floors.py 单楼层输出，含异常实体小节）。
 */
import { computed, ref } from 'vue'
import type { AnomalyEntity, Floor, Librarian } from '@rtl/shared'
import Modal from '@/app/pages/utility/shared/Modal.vue'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import { downloadBoth, renderFloorHtml, renderFloorMarkdown, stampText, type ExportFormat } from '@/features/turris/export'
import ExportMenu from '@/features/turris/export/ExportMenu.vue'

const props = defineProps<{
  floor: Floor
  librarians: Librarian[]
  anomalies: AnomalyEntity[]
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const floorLibs = computed(() => props.librarians.filter((l) => l.floorId === props.floor.id))
const floorAnoms = computed(() => props.anomalies.filter((a) => a.floorId === props.floor.id))

const busy = ref(false)
const progress = ref('')

/** 批量设置本楼层全部馆员的 showHiddenAttrs（含附加单位）。 */
async function setAllHidden(hidden: 0 | 1): Promise<void> {
  if (busy.value) return
  const targets = floorLibs.value.filter((l) => l.showHiddenAttrs !== hidden)
  if (!targets.length) {
    showToast(hidden ? '本楼层所有单位已是「显示隐藏属性」' : '本楼层所有单位已是「隐藏隐藏属性」')
    return
  }
  busy.value = true
  let ok = 0
  try {
    for (const lib of targets) {
      progress.value = `${ok + 1}/${targets.length} · ${lib.name}`
      try {
        await api.update('librarians', lib.id, { showHiddenAttrs: hidden })
        ok += 1
      } catch { /* 单个失败不中断，最后统一报告 */ }
    }
    showToast(`隐藏属性已${hidden ? '开启' : '关闭'}（${ok}/${targets.length} 个单位）`)
  } finally {
    busy.value = false
    progress.value = ''
  }
}

/** 导出本楼层（HTML / Markdown / 两份都要）。 */
function exportFloor(format: ExportFormat = 'both'): void {
  if (busy.value) return
  const input = {
    code: props.floor.code || `F${props.floor.id}`,
    name: props.floor.name || '未命名楼层',
    latinName: props.floor.latinName,
    battleSystem: props.floor.battleSystem,
    theme: props.floor.theme,
    attributes: props.floor.attributes,
    description: props.floor.description,
    librarians: floorLibs.value,
    // 楼层里的「异常实体」= 情感书页（anomaly_entities.sheet：书页 + EGO 卡牌）
    anomalies: [],
    emotionalPages: floorAnoms.value,
  }
  downloadBoth(
    `${props.floor.code || `F${props.floor.id}`}_${props.floor.name || '未命名楼层'}`,
    {
      md: renderFloorMarkdown(input),
      html: renderFloorHtml(input, { stamp: stampText(new Date()) }),
    },
    format,
  )
  showToast(format === 'both' ? '楼层数据已导出（HTML + Markdown）' : format === 'md' ? '楼层数据已导出（Markdown）' : '楼层数据已导出（HTML）')
}
</script>

<template>
  <Modal :title="`楼层管理 · ${floor.code || floor.name}`" @close="emit('close')">
    <div class="fm-body">
      <section class="fm-sec">
        <h4>隐藏属性</h4>
        <p class="fm-hint">对本楼层全部 {{ floorLibs.length }} 个单位（含附加单位）批量设置「隐藏属性」显示开关。</p>
        <div class="fm-actions">
          <button type="button" :disabled="busy" @click="setAllHidden(1)">全部显示</button>
          <button type="button" :disabled="busy" @click="setAllHidden(0)">全部隐藏</button>
        </div>
      </section>
      <section class="fm-sec">
        <h4>数据导出</h4>
        <p class="fm-hint">
          导出本楼层完整 Markdown（{{ floorLibs.length }} 个单位{{ floorAnoms.length ? ` + ${floorAnoms.length} 个异常实体清单` : '' }}）。
          体例：<code>## I 书页名</code> 一级单位、<code>### 分区：</code>、<code>①条目</code>；附加单位单列在「附加单位」下；异常实体只出清单与摘要，完整报告见 SCL 报告单。
        </p>
        <div class="fm-actions">
          <ExportMenu :disabled="busy" label="导出楼层数据" @pick="exportFloor" />
        </div>
      </section>
      <p v-if="progress" class="fm-progress">{{ progress }}</p>
    </div>
  </Modal>
</template>

<style scoped>
.fm-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 320px;
}
.fm-sec h4 {
  margin: 0 0 4px;
  font-size: 13px;
}
.fm-hint {
  margin: 0 0 8px;
  font-size: 11px;
  opacity: 0.72;
  line-height: 1.5;
}
.fm-actions {
  display: flex;
  gap: 8px;
}
.fm-actions button {
  padding: 5px 14px;
  border: 1px solid rgba(128, 128, 128, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}
.fm-actions button:hover:not(:disabled) {
  border-color: var(--color-gold, #c9a53c);
}
.fm-actions button:disabled {
  opacity: 0.5;
  cursor: default;
}
.fm-progress {
  margin: 0;
  font-size: 11px;
  opacity: 0.7;
}
</style>
