<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { TermFormat } from '@rtl/shared'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import Modal from '@/app/pages/utility/shared/Modal.vue'
import FormatEditor from '@/features/turris/editor/controls/FormatEditor.vue'
import type { DictEntry, DictSection } from '@/features/turris/store/terms'
import { DEFAULT_TAG_COLOR, TAG_PRESETS, tagPresetFormat, type TagPreset } from '../tagStyles'
import { formatToCss, readableColor } from '../core/format'

const props = withDefaults(defineProps<{
  open: boolean
  entry: DictEntry | null
  /** 仅现行词典传入；旧版继续保留原有纯编辑界面。 */
  sections?: DictSection[]
  defaultSectionId?: number | null
}>(), {
  sections: () => [],
  defaultSectionId: null,
})
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved'): void }>()

const DEFAULT_TAG_FORMAT: TermFormat = { color: DEFAULT_TAG_COLOR, bold: false, italic: false, underline: 'none' }

const form = reactive({
  sectionId: 0,
  groupTitle: '',
  name: '',
  desc: '',
  hasParam: false,
  tags: [] as string[],
  tagColors: [] as string[],
  tagFormats: [] as TermFormat[],
  format: { color: '#eee2cb', bold: false, italic: false, underline: 'none' } as TermFormat,
})

const managed = computed(() => props.sections.length > 0)
const currentSection = computed(() => props.sections.find((section) => section.rowId === form.sectionId) ?? null)
const movingSection = computed(() => !!props.entry && form.sectionId !== props.entry.sectionId)

/** 子分类面板：当前分区的全部分类（含条数），名称去重后按词典页自然顺序排列。 */
const groupChips = computed(() =>
  (currentSection.value?.groups ?? [])
    .filter((group) => group.title.trim())
    .map((group) => ({ title: group.title, count: group.entries.length })),
)

/** 预设按分组拆开展示（状态 / 机制）。 */
const presetGroups = computed(() => {
  const groups: { title: string; items: TagPreset[] }[] = []
  for (const item of TAG_PRESETS) {
    let bucket = groups.find((g) => g.title === item.group)
    if (!bucket) {
      bucket = { title: item.group, items: [] }
      groups.push(bucket)
    }
    bucket.items.push(item)
  }
  return groups
})

/**
 * 库内已用标签（动态）：不在预设表里、但已被其他词条用过的标签，按次数降序取前 12。
 * 预设表不会因为运营新增标签而过时——手输一次，之后自动出现在候选面板。
 */
const usedTagExtras = computed(() => {
  if (!props.sections.length) return []
  const presetNames = new Set(TAG_PRESETS.map((p) => p.name))
  const stats = new Map<string, { count: number; format?: TermFormat }>()
  for (const section of props.sections) {
    for (const group of section.groups) {
      for (const entry of group.entries) {
        entry.tags.forEach((tag, i) => {
          const name = tag.trim()
          if (!name || presetNames.has(name)) return
          const cur = stats.get(name) ?? { count: 0 }
          cur.count += 1
          cur.format ??= entry.tagFormats?.[i]
          stats.set(name, cur)
        })
      }
    }
  }
  return [...stats.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([name, s]) => ({ name, count: s.count, format: { ...(s.format ?? tagPresetFormat(name) ?? DEFAULT_TAG_FORMAT) } }))
})

const tagFormatOpen = ref<number | null>(null)

watch(
  () => [props.open, props.entry, props.defaultSectionId] as const,
  ([open, entry, defaultSectionId]) => {
    if (!open) return
    saveError.value = null
    tagFormatOpen.value = null
    const fallbackSection = props.sections.find((section) => section.rowId === defaultSectionId) ?? props.sections[0]
    form.sectionId = entry?.sectionId ?? fallbackSection?.rowId ?? 0
    form.groupTitle = entry?.groupTitle ?? ''
    form.name = entry?.name ?? ''
    form.desc = entry?.desc ?? ''
    form.hasParam = entry?.hasParam ?? false
    // 三列同步：历史词条可能只有 tags、没有 tagFormats（旧版编辑器只存颜色），
    // 打开时按「预设 → 默认灰」补齐，保存即把格式固化回库，顺带修好一直显示灰标签的旧词条。
    const tags = entry ? [...entry.tags] : []
    form.tags = tags
    form.tagFormats = tags.map((tag, i) => ({
      ...(entry?.tagFormats?.[i] ?? tagPresetFormat(tag) ?? DEFAULT_TAG_FORMAT),
    }))
    form.tagColors = tags.map((tag, i) => entry?.tagColors?.[i] ?? form.tagFormats[i]?.color ?? DEFAULT_TAG_COLOR)
    form.format = entry ? { ...entry.format } : { color: '#eee2cb', bold: false, italic: false, underline: 'none' }
  },
  { immediate: true },
)

function hasTag(name: string): boolean {
  return form.tags.some((tag) => tag.trim() === name)
}

function pushTag(name: string, format: TermFormat): void {
  form.tags.push(name)
  form.tagFormats.push({ ...format })
  form.tagColors.push(format.color ?? DEFAULT_TAG_COLOR)
}

/** 预设 / 库内已用：点击即用，再点取消。 */
function togglePreset(name: string, format: TermFormat): void {
  const i = form.tags.findIndex((tag) => tag.trim() === name)
  if (i >= 0) {
    removeTag(i)
    return
  }
  pushTag(name, format)
}

function addTag(): void {
  pushTag('', { ...DEFAULT_TAG_FORMAT })
  tagFormatOpen.value = form.tags.length - 1
}
function removeTag(i: number): void {
  form.tags.splice(i, 1)
  form.tagColors.splice(i, 1)
  form.tagFormats.splice(i, 1)
  if (tagFormatOpen.value === i) tagFormatOpen.value = null
  else if (tagFormatOpen.value != null && tagFormatOpen.value > i) tagFormatOpen.value -= 1
}
function setTagColor(i: number, e: Event): void {
  const color = (e.target as HTMLInputElement).value
  form.tagColors[i] = color
  form.tagFormats[i] = { ...(form.tagFormats[i] ?? DEFAULT_TAG_FORMAT), color }
}
/** 手输的标签名命中预设时自动补上预设配色（仅当当前仍是默认灰，避免覆盖自定义）。 */
function applyPresetFormatIfDefault(i: number): void {
  const name = form.tags[i]?.trim() ?? ''
  const preset = name ? tagPresetFormat(name) : undefined
  if (!preset) return
  const cur = form.tagFormats[i] ?? DEFAULT_TAG_FORMAT
  if ((cur.color ?? '').toLowerCase() !== DEFAULT_TAG_COLOR && cur.color) return
  form.tagFormats[i] = { ...preset }
  form.tagColors[i] = preset.color ?? DEFAULT_TAG_COLOR
}
function tagChipStyle(format: TermFormat): Record<string, string> {
  const color = readableColor(format.color)
  return {
    ...formatToCss(format),
    color,
    borderColor: color,
    background: `color-mix(in srgb, ${color} 14%, transparent)`,
  }
}

const saving = ref(false)
const saveError = ref<string | null>(null)

async function save(): Promise<void> {
  if (!props.entry && !managed.value) return
  if (!form.name.trim()) {
    saveError.value = '词条名称不能为空'
    return
  }
  if (managed.value && !currentSection.value) {
    saveError.value = '请选择有效的所属分区'
    return
  }
  const name = form.name.trim()
  if (managed.value && currentSection.value?.groups.some((group) => group.entries.some((entry) => entry.id !== props.entry?.id && entry.name.trim() === name))) {
    saveError.value = '同一分区内已存在同名词条'
    return
  }

  // 名称与格式成对清洗：空标签名直接丢弃（避免词典页出现空 chip），颜色由格式统一推导。
  const tagPairs = form.tags
    .map((tag, i) => ({ name: tag.trim(), format: { ...(form.tagFormats[i] ?? DEFAULT_TAG_FORMAT) } }))
    .filter((pair) => pair.name)
  const tagFormats = tagPairs.map((pair) => pair.format)
  const payload: Record<string, unknown> = {
    name,
    description: form.desc,
    tags: JSON.stringify(tagPairs.map((pair) => pair.name)),
    tagColors: JSON.stringify(tagFormats.map((f) => f.color ?? DEFAULT_TAG_COLOR)),
    tagFormats: JSON.stringify(tagFormats),
    format: JSON.stringify(form.format),
  }
  if (managed.value) {
    payload.sectionId = form.sectionId
    payload.groupTitle = form.groupTitle.trim()
    payload.hasParam = form.hasParam ? 1 : 0
  }

  saveError.value = null
  saving.value = true
  try {
    if (props.entry) await api.update('term_entries', props.entry.id, payload)
    else await api.create('term_entries', payload)
    showToast(props.entry ? '词条已保存' : '词条已创建')
    emit('saved')
    emit('close')
  } catch (e) {
    saveError.value = `保存失败：${e instanceof Error ? e.message : String(e)}`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    v-if="open && (entry || managed)"
    :title="entry ? `编辑词条 · ${entry.name}` : '新增词条'"
    wide
    @close="emit('close')"
  >
    <div class="term-edit">
      <template v-if="managed">
        <div class="field">
          <label for="term-section">所属分区</label>
          <select id="term-section" v-model.number="form.sectionId">
            <option v-for="section in sections" :key="section.rowId" :value="section.rowId">{{ section.title }}</option>
          </select>
          <p v-if="movingSection" class="field-hint">移动到其他分区后，词条会先追加到目标分区末尾，可再通过“词条排序”调整组内位置。</p>
        </div>

        <!-- 子分类：面板铺开（不再用下拉/自动补全逐项滑） -->
        <div class="field">
          <label>
            子分类
            <span class="field-count">{{ groupChips.length }} 个</span>
          </label>
          <div class="group-panel">
            <div class="group-panel__grid">
              <button
                type="button"
                class="group-chip"
                :class="{ 'is-on': !form.groupTitle.trim() }"
                @click="form.groupTitle = ''"
              >未分组</button>
              <button
                v-for="g in groupChips"
                :key="g.title"
                type="button"
                class="group-chip"
                :class="{ 'is-on': form.groupTitle.trim() === g.title }"
                @click="form.groupTitle = g.title"
              >
                <span>{{ g.title }}</span>
                <b>{{ g.count }}</b>
              </button>
            </div>
            <input
              v-model="form.groupTitle"
              class="group-panel__input"
              placeholder="或输入新子分类（保存时自动创建）"
            />
          </div>
        </div>
      </template>

      <div class="field">
        <label for="term-name">名称</label>
        <input id="term-name" v-model="form.name" />
      </div>

      <div v-if="managed" class="field">
        <label class="param-toggle">
          <input v-model="form.hasParam" type="checkbox" />
          <span>带参数位（术语插入面板将在名称后追加“X层”，不会修改词条名称本身）</span>
        </label>
      </div>

      <div class="field">
        <label>字体格式（作用于词典页词条名与渲染器命中样式）</label>
        <FormatEditor :format="form.format" />
      </div>

      <div class="field">
        <label>
          属性标签
          <span class="field-count">{{ form.tags.length }} 个已选</span>
        </label>

        <!-- 预设：点击即套用名称 + 配色 + 格式 -->
        <div class="preset-panel">
          <div class="preset-panel__head"><span>预设标签</span><b>一键套用</b></div>
          <div v-for="g in presetGroups" :key="g.title" class="preset-group">
            <span class="preset-group__title">{{ g.title }}</span>
            <div class="preset-group__grid">
              <button
                v-for="p in g.items"
                :key="p.name"
                type="button"
                class="preset-chip"
                :class="{ 'is-on': hasTag(p.name) }"
                :style="tagChipStyle(p.format)"
                :title="`${p.name} · ${p.format.color}`"
                @click="togglePreset(p.name, p.format)"
              >{{ p.name }}</button>
            </div>
          </div>
          <div v-if="usedTagExtras.length" class="preset-group">
            <span class="preset-group__title">库内已用</span>
            <div class="preset-group__grid">
              <button
                v-for="t in usedTagExtras"
                :key="t.name"
                type="button"
                class="preset-chip"
                :class="{ 'is-on': hasTag(t.name) }"
                :style="tagChipStyle(t.format)"
                :title="`${t.name} · 已用 ${t.count} 次`"
                @click="togglePreset(t.name, t.format)"
              >{{ t.name }}<b>{{ t.count }}</b></button>
            </div>
          </div>
        </div>

        <div class="tags">
          <p v-if="!form.tags.length" class="tags-empty">尚未选择标签：点上方预设，或在下面新增自定义标签。</p>
          <div v-for="(tag, i) in form.tags" :key="i" class="tag-row">
            <input
              v-model="form.tags[i]"
              class="tag-text"
              :placeholder="`标签 ${i + 1}`"
              @change="applyPresetFormatIfDefault(i)"
            />
            <input
              type="color"
              class="tag-color"
              :value="form.tagFormats[i]?.color ?? form.tagColors[i]"
              @input="setTagColor(i, $event)"
            />
            <button
              type="button"
              class="tag-format-btn"
              :class="{ 'is-on': tagFormatOpen === i }"
              title="展开完整格式（粗体 / 斜体 / 下划线 / 背景色）"
              @click="tagFormatOpen = tagFormatOpen === i ? null : i"
            >Aa</button>
            <button type="button" class="tag-remove" @click="removeTag(i)">×</button>
            <FormatEditor v-if="tagFormatOpen === i" class="tag-format" :format="form.tagFormats[i]!" />
          </div>
          <button type="button" class="tag-add" @click="addTag">+ 添加自定义标签</button>
        </div>
      </div>

      <div class="field">
        <label for="term-description">效果描述</label>
        <textarea id="term-description" v-model="form.desc" rows="5"></textarea>
      </div>

      <p v-if="saveError" class="error">{{ saveError }}</p>
    </div>

    <template #footer>
      <button type="button" class="btn" :disabled="saving" @click="emit('close')">取消</button>
      <button type="button" class="btn btn--primary" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : entry ? '保存' : '创建词条' }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.term-edit {
  display: grid;
  gap: 18px;
}
.field {
  display: grid;
  gap: 8px;
}
.field > label {
  font-size: 12px;
  color: var(--color-ink-dim);
  letter-spacing: 0.04em;
}
.field-count {
  margin-left: 6px;
  color: var(--color-ink-faint);
  font-size: 11px;
}
.field-hint {
  margin: 0;
  color: var(--color-ink-faint);
  font-size: 12px;
  line-height: 1.6;
}
.field input[type='text'],
.field input:not([type]),
.field select,
.field textarea {
  width: 100%;
  box-sizing: border-box;
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 8px 10px;
  font-family: inherit;
  font-size: 14px;
}
.field textarea {
  resize: vertical;
  line-height: 1.8;
}
.field > .param-toggle {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  line-height: 1.6;
  cursor: pointer;
}
.param-toggle input {
  flex: 0 0 auto;
  margin-top: 3px;
}

/* ---------- 子分类面板 ---------- */
.group-panel {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: calc(var(--radius) * 1.5);
  background: color-mix(in srgb, var(--accent) 4%, var(--color-bg));
}
.group-panel__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 168px;
  overflow-y: auto;
  scrollbar-width: thin;
  padding-right: 4px;
}
.group-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-ink-dim);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.group-chip b {
  color: var(--color-ink-faint);
  font: 10px var(--font-latin, monospace);
}
.group-chip:hover {
  color: var(--color-ink);
  border-color: var(--accent);
}
.group-chip.is-on {
  background: var(--accent);
  border-color: var(--accent);
  color: #1b1408;
  font-weight: 600;
}
.group-chip.is-on b {
  color: rgba(27, 20, 8, 0.62);
}
.group-panel__input {
  width: 100%;
  box-sizing: border-box;
  background: var(--color-bg);
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 7px 10px;
  font-family: inherit;
  font-size: 13px;
}

/* ---------- 预设标签面板 ---------- */
.preset-panel {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: calc(var(--radius) * 1.5);
  background: color-mix(in srgb, var(--accent) 4%, var(--color-bg));
}
.preset-panel__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 11px;
  color: var(--color-ink-faint);
}
.preset-panel__head b {
  font-size: 10px;
  letter-spacing: 0.08em;
}
.preset-group {
  display: grid;
  grid-template-columns: 3.2rem minmax(0, 1fr);
  align-items: start;
  gap: 8px;
}
.preset-group__title {
  padding-top: 5px;
  font-size: 11px;
  color: var(--color-ink-faint);
}
.preset-group__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.preset-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font-size: 12px;
  cursor: pointer;
  background: transparent;
  opacity: 0.9;
}
.preset-chip:hover {
  opacity: 1;
  filter: brightness(1.18);
}
.preset-chip.is-on {
  opacity: 1;
  font-weight: 700;
  box-shadow: inset 0 0 0 1px currentColor;
}
.preset-chip b {
  font-size: 10px;
  opacity: 0.72;
}

/* ---------- 标签行 ---------- */
.tags {
  display: grid;
  gap: 8px;
}
.tags-empty {
  margin: 0;
  color: var(--color-ink-faint);
  font-size: 12px;
}
.tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.tag-text {
  flex: 1 1 8rem;
}
.tag-color {
  width: 36px;
  height: 26px;
  padding: 0;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: none;
  cursor: pointer;
}
.tag-format-btn {
  background: none;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink-dim);
  min-width: 30px;
  height: 26px;
  font-size: 12px;
  cursor: pointer;
}
.tag-format-btn.is-on {
  color: var(--accent);
  border-color: var(--accent);
}
.tag-format {
  flex: 1 0 100%;
  padding: 6px 8px;
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: var(--radius);
}
.tag-remove {
  background: none;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink-dim);
  width: 26px;
  height: 26px;
  cursor: pointer;
}
.tag-remove:hover {
  color: var(--danger);
  border-color: var(--danger);
}
.tag-add {
  justify-self: start;
  background: none;
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: 999px;
  color: var(--color-ink-dim);
  padding: 4px 14px;
  font-size: 12px;
  cursor: pointer;
}
.tag-add:hover {
  color: var(--accent);
  border-color: var(--accent);
}
.btn {
  background: none;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 7px 16px;
  font-size: 13px;
  cursor: pointer;
}
.btn--primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #1b1408;
  font-weight: 600;
}
.btn:disabled {
  opacity: 0.6;
  cursor: default;
}
.error {
  margin: 0;
  color: var(--danger);
  font-size: 13px;
}
</style>
