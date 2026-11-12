<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { TermFormat } from '@rtl/shared'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import Modal from '@/features/turris/editor/Modal.vue'
import FormatEditor from '@/features/turris/editor/FormatEditor.vue'
import type { DictEntry, DictSection } from '@/features/turris/store/terms'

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

const DEFAULT_TAG_COLOR = '#8a8a8a'
const DEFAULT_TAG_FORMAT: TermFormat = { color: '#8a8a8a', bold: false, italic: false, underline: 'none' }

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
const groupOptions = computed(() => currentSection.value?.groups.map((group) => group.title).filter((title, index, all) => all.indexOf(title) === index) ?? [])

watch(
  () => [props.open, props.entry, props.defaultSectionId] as const,
  ([open, entry, defaultSectionId]) => {
    if (!open) return
    saveError.value = null
    const fallbackSection = props.sections.find((section) => section.rowId === defaultSectionId) ?? props.sections[0]
    form.sectionId = entry?.sectionId ?? fallbackSection?.rowId ?? 0
    form.groupTitle = entry?.groupTitle ?? ''
    form.name = entry?.name ?? ''
    form.desc = entry?.desc ?? ''
    form.hasParam = entry?.hasParam ?? false
    form.tags = entry ? [...entry.tags] : []
    form.tagColors = entry ? [...entry.tagColors] : []
    form.tagFormats = entry ? entry.tagFormats.map((f) => ({ ...f })) : []
    form.format = entry ? { ...entry.format } : { color: '#eee2cb', bold: false, italic: false, underline: 'none' }
  },
  { immediate: true },
)

function addTag(): void {
  form.tags.push('')
  form.tagColors.push(DEFAULT_TAG_COLOR)
  form.tagFormats.push({ ...DEFAULT_TAG_FORMAT })
}
function removeTag(i: number): void {
  form.tags.splice(i, 1)
  form.tagColors.splice(i, 1)
  form.tagFormats.splice(i, 1)
}
function setTagColor(i: number, e: Event): void {
  const color = (e.target as HTMLInputElement).value
  form.tagColors[i] = color
  form.tagFormats[i] = { ...(form.tagFormats[i] ?? DEFAULT_TAG_FORMAT), color }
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

  const payload: Record<string, unknown> = {
    name,
    description: form.desc,
    tags: JSON.stringify(form.tags),
    tagColors: JSON.stringify(form.tagColors),
    tagFormats: JSON.stringify(form.tagFormats),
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
        <div class="field-grid">
          <div class="field">
            <label for="term-section">所属分区</label>
            <select id="term-section" v-model.number="form.sectionId">
              <option v-for="section in sections" :key="section.rowId" :value="section.rowId">{{ section.title }}</option>
            </select>
            <p v-if="movingSection" class="field-hint">移动到其他分区后，词条会先追加到目标分区末尾，可再通过“词条排序”调整组内位置。</p>
          </div>
          <div class="field">
            <label for="term-group">子分类</label>
            <input id="term-group" v-model="form.groupTitle" list="term-group-options" placeholder="留空为未分组，可输入新分类" />
            <datalist id="term-group-options">
              <option v-for="title in groupOptions" :key="title" :value="title" />
            </datalist>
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
        <label>属性标签</label>
        <div class="tags">
          <div v-for="(tag, i) in form.tags" :key="i" class="tag-row">
            <input v-model="form.tags[i]" class="tag-text" :placeholder="`标签 ${i + 1}`" />
            <input type="color" class="tag-color" :value="form.tagColors[i]" @input="setTagColor(i, $event)" />
            <button type="button" class="tag-remove" @click="removeTag(i)">×</button>
          </div>
          <button type="button" class="tag-add" @click="addTag">+ 添加标签</button>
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
.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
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
.tags {
  display: grid;
  gap: 8px;
}
.tag-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tag-text {
  flex: 1;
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
@media (max-width: 40rem) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}
</style>
