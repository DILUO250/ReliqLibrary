<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import { useAnomaliesStore } from '@/features/armarium/store/anomalies'
import ReportPaper from '@/features/armarium/entities/ReportPaper.vue'
import { usePrintPageStyle } from '@/shared/paper/printPageStyle'
import {
  anomalyExportFilename,
  anomalyLevelText,
  emptyAnomalyReport,
  parseAnomalyReport,
  type Anomaly,
  type AnomalyReport,
  type AnomalyWarningAnchor,
  type Floor,
} from '@rtl/shared'
import { sanitizeAnomalyReport, upgradeAnomalyReport } from './richText'
import { mountEntityEditor } from './entityEditor'
import type { EditorDocument, EditorReport, EditorSaveResult, EntityEditorHandle } from './entityEditor'
import './editor-v2.css'
import './editor-v2-custom.css'
import './paper.css'

const route = useRoute()
const router = useRouter()
const store = useAnomaliesStore()
usePrintPageStyle()

const host = ref<HTMLElement | null>(null)
const loading = ref(true)
const missing = ref(false)
const initError = ref('')
const dirty = ref(false)
const initialDocument = ref<EditorDocument | null>(null)
const floors = ref<Array<{ id: number; label: string }>>([])
const editorUid = (): string => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
const newStorageKey = `new-${editorUid()}`
let editor: EntityEditorHandle | null = null
let savedNewRoute = false

const printEntity = ref<Anomaly | null>(null)
const printReport = ref<AnomalyReport | null>(null)
let pendingPrint = false

function paragraphs(values: string[]): Array<{ _id: string; html: string }> {
  return values.map((html) => ({ _id: editorUid(), html }))
}

function toEditorDocument(entity: Anomaly | null): EditorDocument {
  const parsed = entity ? parseAnomalyReport(entity.report) : emptyAnomalyReport()
  if (entity) {
    if (!parsed.description.length && entity.appearance) parsed.description = [entity.appearance]
    if (!parsed.containment.length && entity.containment) parsed.containment = [entity.containment]
    if (!parsed.appendices.length && entity.appendix) parsed.appendices = [{ source: '', body: [entity.appendix] }]
  }
  const report = upgradeAnomalyReport(parsed)
  return {
    id: entity?.id ?? null,
    meta: entity ? {
      code: entity.code,
      name: entity.name,
      level: entity.level,
      subLevel: entity.subLevel,
      status: entity.status,
    } : {
      code: '', name: '', level: 'safe', subLevel: 'safe-stable', status: 'discovered',
    },
    report: {
      ...report,
      description: paragraphs(report.description),
      containment: paragraphs(report.containment),
      appendices: report.appendices.map((item) => ({ source: item.source, body: paragraphs(item.body) })),
      files: report.files.map((item) => ({ source: item.source, quoted: item.quoted, body: paragraphs(item.body) })),
      attachments: report.attachments.map((item) => ({ body: paragraphs(item.body) })),
      figures: report.figures.map((item) => ({ ...item })),
    },
    _removedUrls: [],
  }
}

function toSharedReport(report: EditorReport): AnomalyReport {
  return sanitizeAnomalyReport({
    ...report,
    warnings: report.warnings.map((warning) => ({ sl: warning.sl, anchor: warning.anchor as AnomalyWarningAnchor })),
    description: report.description.map((item) => item.html),
    containment: report.containment.map((item) => item.html),
    appendices: report.appendices.map((item) => ({ source: item.source, body: item.body.map((p) => p.html) })),
    files: report.files.map((item) => ({ source: item.source, quoted: item.quoted, body: item.body.map((p) => p.html) })),
    attachments: report.attachments.map((item) => ({ body: item.body.map((p) => p.html) })),
    figures: report.figures.map((item) => ({ caption: item.caption, url: item.url })),
  })
}

function printEntityOf(document: EditorDocument): Anomaly {
  return {
    id: document.id ?? 0,
    ...document.meta,
    appearance: '', containment: '', appendix: '', worldId: null, note: '', report: '',
  }
}

async function dataUrlToFile(dataUrl: string, index: number): Promise<File> {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  return new File([blob], `report-figure-${index + 1}.${blob.type.split('/')[1] ?? 'png'}`, { type: blob.type || 'image/png' })
}

async function saveDocument(document: EditorDocument): Promise<EditorSaveResult> {
  const digits = document.meta.code.replace(/\D/g, '')
  if (!digits) throw new Error('请先填写 SCL 数字编号')
  if (!document.meta.name.trim()) throw new Error('请先填写实体名称')
  const uploadedUrls: string[] = []
  const originalFigures = document.report.figures.map((figure) => ({ ...figure }))
  try {
    for (let index = 0; index < document.report.figures.length; index++) {
      const figure = document.report.figures[index]
      if (!figure || !figure.url.startsWith('data:')) continue
      const response = await api.uploadAnomalyImage(await dataUrlToFile(figure.url, index), `SCL-${digits}`)
      figure.url = response.url
      uploadedUrls.push(response.url)
    }
    const payload = {
      ...document.meta,
      code: digits,
      name: document.meta.name.trim(),
      report: JSON.stringify(toSharedReport(document.report)),
    }
    const id = document.id ?? Number((await api.create<{ id: number }>('anomalies', payload)).id)
    if (document.id != null) await api.update('anomalies', document.id, payload)
    const retained = new Set(document.report.figures.map((figure) => figure.url))
    for (const url of document._removedUrls) {
      if (!retained.has(url)) await api.removeAnomalyImage(url).catch(() => undefined)
    }
    document._removedUrls = []
    document.id = id
    await store.reload().catch(() => undefined)
    window.opener?.postMessage('rtl:anomalies-updated', window.location.origin)
    if (!savedNewRoute && String(route.params.id) === 'new') {
      savedNewRoute = true
      dirty.value = false
      await router.replace(`/armarium/entities/${id}/edit`)
    }
    return { id, document, storageKey: String(id) }
  } catch (error) {
    document.report.figures = originalFigures
    for (const url of uploadedUrls) await api.removeAnomalyImage(url).catch(() => undefined)
    throw error
  }
}

async function exportDocument(document: EditorDocument): Promise<EditorSaveResult> {
  const downloadWindow = window.open('', '_blank')
  const result = await saveDocument(document)
  try {
    const { fileUrl } = await api.exportAnomalyReport(result.id)
    if (!downloadWindow) showToast('PDF 已生成，但弹窗被浏览器拦截，请允许本站弹窗后重试')
    else {
      downloadWindow.location.href = fileUrl
      window.setTimeout(() => downloadWindow.close(), 2500)
    }
  } catch (error) {
    downloadWindow?.close()
    showToast(`档案已保存，PDF 导出失败：${error instanceof Error ? error.message : String(error)}`, 5000)
  }
  return result
}

function printDocument(document: EditorDocument): void {
  printEntity.value = printEntityOf(document)
  printReport.value = toSharedReport(document.report)
  pendingPrint = true
}

function onPrintPaginated(): void {
  if (!pendingPrint || !printEntity.value) return
  pendingPrint = false
  const previousTitle = document.title
  document.title = anomalyExportFilename(printEntity.value)
  window.addEventListener('afterprint', () => { document.title = previousTitle }, { once: true })
  window.print()
}

async function deleteDocument(id: number | null): Promise<void> {
  if (id != null) {
    await api.remove('anomalies', id)
    await store.reload().catch(() => undefined)
    window.opener?.postMessage('rtl:anomalies-updated', window.location.origin)
  }
  goBack()
}

function goBack(): void {
  if (window.opener && !window.opener.closed) { window.close(); return }
  if (window.history.state?.back) void router.back()
  else void router.push('/armarium/entities')
}

onBeforeRouteLeave(() => {
  if (!dirty.value) return true
  return window.confirm('有尚未写入档案的修改。确定离开？本地草稿仍会保留在当前浏览器。')
})

onMounted(async () => {
  let entity: Anomaly | null = null
  try {
    const floorRows = await api.list<Floor>('floors').catch(() => [] as Floor[])
    floors.value = floorRows.map((floor) => ({ id: floor.id, label: `迎书楼 – ${floor.name}` }))
    entity = String(route.params.id) === 'new' ? null : await api.get<Anomaly>('anomalies', String(route.params.id))
    initialDocument.value = toEditorDocument(entity)
  } catch {
    loading.value = false
    missing.value = true
    return
  }
  loading.value = false
  await nextTick()
  try {
    if (host.value && initialDocument.value) {
      editor = mountEntityEditor(host.value, {
        storageKey: String(route.params.id) === 'new' ? newStorageKey : String(route.params.id),
        initialDocument: initialDocument.value,
        floors: floors.value,
        onDirty: (value) => { dirty.value = value },
        onToast: (message) => showToast(message),
        onSave: saveDocument,
        onExport: exportDocument,
        onPrint: printDocument,
        onDelete: deleteDocument,
      })
    }
  } catch (error) {
    console.error('Entity editor initialization failed:', error)
    initError.value = `编辑器初始化失败：${error instanceof Error ? error.message : String(error)}`
  }
})

onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
})
</script>

<template>
  <div class="entity-editor-v2">
    <p v-if="loading" class="entity-editor-v2__hint">读取档案中…</p>
    <p v-else-if="missing" class="entity-editor-v2__hint">未找到该异常实体档案，可能已被删除。</p>
    <p v-else-if="initError" class="entity-editor-v2__hint">{{ initError }}</p>
    <div v-else ref="host" class="ed-app" id="app" data-intensity="system" data-panel="closed" data-mode="edit" data-tab="editor" data-grid="on" data-ops="auto">
      <div class="ed-body">
        <nav class="ed-rail" aria-label="编辑器导航">
          <div class="ed-rail__logo" title="藏书阁">R</div>
          <button class="ed-rail__btn" id="navEdit" aria-current="true" title="编辑文档" aria-label="编辑文档">✎</button>
          <button class="ed-rail__btn" id="navStructure" title="文档结构" aria-label="文档结构">☷</button>
          <button class="ed-rail__btn" id="navTags" title="标签库" aria-label="标签库">⌁</button>
          <button class="ed-rail__btn" id="navSettings" title="设置" aria-label="设置">设</button>
          <div class="ed-rail__foot">SCL · CATALOG</div>
        </nav>

        <main class="ed-main">
          <header class="ed-header">
            <div class="ed-crumb"><span>藏书阁</span><i>/</i><span>异常实体</span><i>/</i><span>报告单</span></div>
            <div class="ed-titlebar">
              <button class="ed-btn ed-btn--ghost" type="button" @click="goBack">← 返回</button>
              <h1 class="ed-title" id="docTitle" title="双击改名"></h1>
              <div class="ed-menuwrap">
                <button class="ed-iconbtn" id="moreBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="moreMenu">•••</button>
                <div class="ed-menu" id="moreMenu" role="menu" hidden>
                  <button role="menuitem" type="button" id="resetBtn">放弃本地草稿</button>
                  <button role="menuitem" type="button" class="is-danger" id="deleteBtn">删除档案</button>
                </div>
              </div>
              <div class="ed-titlebar__spacer"></div>
              <button class="ed-panelToggle ed-iconbtn" id="panelToggle" aria-expanded="false" title="属性面板">▤</button>
              <button class="ed-btn ed-btn--ghost" id="exportBtn">导出 PDF</button>
              <button class="ed-btn ed-btn--action" id="saveBtn"><span class="ed-btn__label">保存</span></button>
            </div>
            <div class="ed-meta">
              <span>等级 <b id="metaLevel" title="点击修改">—</b></span><span>状态 <b id="metaStatus" title="点击切换">—</b></span>
              <span>编码 <b id="metaCode" data-dp="实体编号" title="点击修改">—</b></span><span>存档 <b id="metaVersion">—</b></span>
              <span>警告线 <b id="metaWarn">0</b></span><span>数据点 <b id="metaFields">8</b></span>
            </div>
            <div class="ed-tabs" role="tablist" aria-label="文档视图">
              <button class="ed-tab" role="tab" id="tab-editor" aria-selected="true" aria-controls="pane-editor"><span class="ed-tab__no">01</span>编辑器</button>
              <button class="ed-tab" role="tab" id="tab-attach" aria-selected="false" aria-controls="pane-attach"><span class="ed-tab__no">02</span>附件</button>
              <button class="ed-tab" role="tab" id="tab-version" aria-selected="false" aria-controls="pane-version"><span class="ed-tab__no">03</span>版本</button>
              <span class="ed-tabnote" id="tabNote"></span>
            </div>
          </header>

          <div class="ed-toolbar" role="toolbar" aria-label="排版工具栏">
            <div class="ed-group"><select class="ed-select" id="styleSel" aria-label="段落样式"><option value="p">正文</option><option value="H3">小标题</option><option value="blockquote">引用</option></select></div>
            <span class="ed-toolbar__sep"></span>
            <div class="ed-group"><button class="ed-iconbtn" data-cmd="bold" title="加粗">B</button><button class="ed-iconbtn" data-cmd="italic" title="斜体"><i>I</i></button><button class="ed-iconbtn" data-cmd="underline" title="下划线"><u>U</u></button><button class="ed-iconbtn" data-cmd="strikeThrough" title="删除线"><s>S</s></button></div>
            <span class="ed-toolbar__sep"></span>
            <div class="ed-group"><button class="ed-iconbtn" data-cmd="justifyLeft" title="左对齐">⇤</button><button class="ed-iconbtn" data-cmd="justifyCenter" title="居中">↔</button><button class="ed-iconbtn" data-cmd="justifyRight" title="右对齐">⇥</button><button class="ed-iconbtn" data-cmd="justifyFull" title="两端对齐">☰</button></div>
            <span class="ed-toolbar__sep"></span>
            <div class="ed-group"><button class="ed-iconbtn" data-cmd="insertUnorderedList" title="无序列表">•≡</button><button class="ed-iconbtn" data-cmd="insertOrderedList" title="有序列表">1≡</button></div>
            <span class="ed-toolbar__sep"></span>
            <div class="ed-group"><button class="ed-iconbtn" id="linkBtn" title="插入链接">↗</button><button class="ed-iconbtn" id="imgBtn" title="添加图片">▧</button><button class="ed-iconbtn" id="tagBtn" title="插入数据点引用">#</button><button class="ed-iconbtn" id="condBtn" title="插入权限警告线">≣</button></div>
            <div class="ed-toolbar__end"><button class="ed-btn ed-btn--ghost" id="printBtn">浏览器打印</button><button class="ed-btn ed-btn--ghost" id="previewBtn"><span id="previewLabel">预览</span></button></div>
          </div>

          <div class="ed-canvas" id="canvas">
            <div id="pane-editor" role="tabpanel" aria-labelledby="tab-editor"><article class="ed-stack" id="paper" aria-label="报告单正文"></article></div>
            <div id="pane-attach" role="tabpanel" aria-labelledby="tab-attach" hidden><div class="ed-record-list" id="attachList"></div></div>
            <div id="pane-version" role="tabpanel" aria-labelledby="tab-version" hidden><div class="ed-record-list" id="versionList"></div></div>
            <div id="flow" aria-hidden="true"></div>
          </div>
          <div class="ed-status"><span class="ed-status__dot" id="statusDot"></span><span id="statusText">已读取档案</span><span id="paperStat" style="margin-left:auto"></span></div>
        </main>

        <aside class="ed-panel" aria-label="属性面板">
          <button class="ed-iconbtn ed-panel__close" id="panelClose" aria-label="关闭属性面板">×</button>
          <div class="ed-panel__scroll">
            <section class="ed-sec"><button class="ed-sec__head" aria-expanded="true" aria-controls="sec-warn"><span class="ed-sec__no">01</span><h2>权限警告线</h2><span class="ed-sec__count" id="warnCount"></span><span class="ed-caret">▾</span></button><div class="ed-sec__body" id="sec-warn"><p class="ed-sec__note">每条警告线闭合上一个受限区，并开启自己的权限区间。</p><div id="warnList"></div><button class="ed-btn ed-btn--sm ed-btn--ghost" id="addWarn">＋ 警告线（≤6）</button></div></section>
            <section class="ed-sec"><button class="ed-sec__head" aria-expanded="true" aria-controls="sec-points"><span class="ed-sec__no">02</span><h2>数据点</h2><span class="ed-sec__count" id="pointCount"></span><span class="ed-caret">▾</span></button><div class="ed-sec__body" id="sec-points"><p class="ed-sec__note">字段值与纸面同步；「⤓」把联动引用插入光标处。</p><div class="ed-points" id="pointList"></div></div></section>
            <section class="ed-sec"><button class="ed-sec__head" aria-expanded="true" aria-controls="sec-facts"><span class="ed-sec__no">03</span><h2>文档属性</h2><span class="ed-caret">▾</span></button><div class="ed-sec__body" id="sec-facts"><dl class="ed-facts"><div><dt>页数</dt><dd id="factPages">1</dd></div><div><dt>字数</dt><dd id="factChars">—</dd></div><div><dt>警告线</dt><dd id="factWarn">0</dd></div><div><dt>收容状态</dt><dd id="factStatus">—</dd></div></dl></div></section>
          </div>
        </aside>
        <div class="ed-scrim" id="scrim" aria-hidden="true"></div>
      </div>

      <div class="export-modal" id="structureModal" hidden role="dialog" aria-modal="true" aria-labelledby="structureTitle"><div class="export-card"><div class="export-card__head"><h3 id="structureTitle">文档结构</h3><span style="margin-left:auto"></span><button class="ed-btn ed-btn--sm" data-close-modal>关闭</button></div><div class="export-card__body"><p class="ed-modal__intro">点击条目返回编辑器并定位到对应内容。</p><div id="structureList" class="ed-record-list"></div></div></div></div>
      <div class="export-modal" id="tagModal" hidden role="dialog" aria-modal="true" aria-labelledby="tagTitle"><div class="export-card"><div class="export-card__head"><h3 id="tagTitle">数据点标签库</h3><span style="margin-left:auto"></span><button class="ed-btn ed-btn--sm" data-close-modal>关闭</button></div><div class="export-card__body"><p class="ed-modal__intro">编辑态显示字段名和当前值；预览与 PDF 只显示当前值。</p><input class="ed-search" id="tagSearch" type="search" placeholder="搜索数据点……" /><div id="tagList" class="ed-record-list"></div></div></div></div>
      <div class="export-modal" id="settingsModal" hidden role="dialog" aria-modal="true" aria-labelledby="settingsTitle"><div class="export-card"><div class="export-card__head"><h3 id="settingsTitle">编辑器设置</h3><span style="margin-left:auto"></span><button class="ed-btn ed-btn--sm" data-close-modal>关闭</button></div><div class="export-card__body"><label class="ed-setting"><input id="settingAutosave" type="checkbox" /><span><b>自动保存本地草稿</b><span>只保存到当前浏览器；手动保存才会写入档案。</span></span></label><label class="ed-setting"><input id="settingGrid" type="checkbox" /><span><b>显示画布网格</b><span>不影响纸面、预览和 PDF。</span></span></label><label class="ed-setting"><input id="settingOps" type="checkbox" /><span><b>始终显示段落操作</b><span>持续显示上移、下移和删除按钮。</span></span></label></div></div></div>
    </div>

    <div v-if="printEntity && printReport" class="entity-editor-v2__print">
      <ReportPaper :entity="printEntity" :report="printReport" @paginated="onPrintPaginated" />
    </div>
  </div>
</template>
