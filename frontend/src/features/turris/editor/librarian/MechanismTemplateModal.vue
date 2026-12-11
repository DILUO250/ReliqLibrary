<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Mechanism, TermFormat } from '@rtl/shared'
import Modal from '../../../../app/pages/utility/shared/Modal.vue'
import { formatToCss } from '@/features/turris/terms/core/format'

type TemplateId = 'distortion' | 'ego' | 'erosion' | 'overclock' | 'assimilation'
type TemplatePosition = 'first' | 'last'

const props = withDefaults(defineProps<{
  unitName?: string
  distortionName?: string
  egoManifest?: string
  existingNames?: string[]
}>(), { unitName: '', distortionName: '', egoManifest: '', existingNames: () => [] })

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'apply', value: { mechanism: Mechanism; position: TemplatePosition }): void
}>()

const definitions: Array<{ id: TemplateId; label: string; variable: string }> = [
  { id: 'distortion', label: '扭曲的自我', variable: '扭曲形态名' },
  { id: 'ego', label: '绽放EGO', variable: '绽放形态名' },
  { id: 'erosion', label: '侵蚀', variable: '侵蚀目标' },
  { id: 'overclock', label: '超频', variable: '超频目标' },
  { id: 'assimilation', label: '同化', variable: '同化目标' },
]

const selected = ref<TemplateId>('distortion')
const name = ref('')
const prefix = ref('')
const error = ref('')
const definition = computed(() => definitions.find((item) => item.id === selected.value)!)

function sourceName(id: TemplateId): string {
  if (id === 'distortion') return props.distortionName.trim()
  if (id === 'ego') return props.egoManifest.trim()
  return props.unitName.trim()
}

function resetInput(): void {
  name.value = sourceName(selected.value)
  prefix.value = ''
  error.value = ''
}
watch(selected, resetInput)
resetInput()

function format(color: string, bold = false): TermFormat {
  return { color, bold, italic: false, underline: 'none' }
}

function transformationDescription(id: 'erosion' | 'overclock' | 'assimilation', target: string): string {
  if (id === 'assimilation') {
    return `3回合之内获得以下效果：\n- 战斗卡牌切换为<${target}>的卡组；\n- 追加<${target}>的被动能力；\n- 无法使用EGO卡牌\n- 继承使用者之前的伤害抗性与状态`
  }
  const erosionLine = id === 'erosion' ? '\n- 该回合开始时自动装备战斗卡牌，所有卡牌获得[“无差别攻击”]；' : ''
  return `1回合之内获得以下效果：\n- 战斗卡牌切换为<${target}>的卡组；\n- 原本的被动能力被替换为<${target}>的被动能力；${erosionLine}\n- 继承使用者之前的伤害抗性与状态`
}

const generated = computed<{ mechanism: Mechanism; position: TemplatePosition }>(() => {
  const target = name.value.trim()
  if (selected.value === 'distortion') {
    const suffix = '- 获得标签【扭曲】与“理智槽”\n- 解锁特殊被动能力'
    return {
      mechanism: {
        name: `扭曲的自我 :: ${target}`,
        stack: '',
        type: '能力',
        desc: [prefix.value.trim(), suffix].filter(Boolean).join('\n'),
        format: format('#e65b5b', true),
        emoji: '🪞',
      },
      position: 'first',
    }
  }
  if (selected.value === 'ego') {
    return {
      mechanism: { name: `绽放EGO :: ${target}`, stack: '', type: '能力', desc: '', format: format('#e6c15a') },
      position: 'first',
    }
  }
  const id = selected.value
  const labels = { erosion: '侵蚀', overclock: '超频', assimilation: '同化' } as const
  const icons = { erosion: '🧠', overclock: '⏫', assimilation: '⚖️' } as const
  return {
    mechanism: {
      name: `${labels[id]}-${target}`,
      stack: '',
      type: '能力',
      desc: transformationDescription(id, target),
      format: format(id === 'assimilation' ? '#000080' : '#7d1e20', id === 'assimilation'),
      emoji: icons[id],
    },
    position: 'last',
  }
})

function apply(): void {
  const mechanism = generated.value.mechanism
  if (!name.value.trim()) {
    error.value = `请填写${definition.value.variable}`
    return
  }
  if (props.existingNames.some((item) => item.trim() === mechanism.name)) {
    error.value = '当前形态已存在同名机制'
    return
  }
  emit('apply', generated.value)
}
</script>

<template>
  <Modal title="从模板添加特殊机制" @close="emit('close')">
    <div class="template-form">
      <label>模板</label>
      <select v-model="selected">
        <option v-for="item in definitions" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
      <label>{{ definition.variable }}</label>
      <input v-model="name" :placeholder="definition.variable" @keydown.enter.prevent="apply" />
      <template v-if="selected === 'distortion'">
        <label>前置效果</label>
        <textarea v-model="prefix" rows="4" placeholder="可选；固定结尾会自动接在后面" />
      </template>
    </div>
    <div class="template-preview">
      <strong :style="formatToCss(generated.mechanism.format, false)">
        {{ generated.mechanism.emoji }} {{ generated.mechanism.name }}
      </strong>
      <div class="template-preview__desc">{{ generated.mechanism.desc || '（无额外正文）' }}</div>
    </div>
    <p v-if="error" class="template-error">{{ error }}</p>
    <template #footer>
      <button type="button" class="btn" @click="emit('close')">取消</button>
      <button type="button" class="btn btn--primary" @click="apply">添加机制</button>
    </template>
  </Modal>
</template>

<style scoped>
.template-form {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 12px 16px;
  align-items: start;
}
.template-form label {
  padding-top: 9px;
  color: var(--color-ink-dim);
  font-size: 13px;
}
.template-form input,
.template-form select,
.template-form textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 8px 10px;
  color: var(--color-ink);
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  font: inherit;
  outline: none;
}
.template-form input:focus,
.template-form select:focus,
.template-form textarea:focus {
  border-color: var(--accent);
}
.template-form textarea {
  resize: vertical;
  line-height: 1.6;
}
.template-preview {
  margin-top: 16px;
  padding: 12px;
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
}
.template-preview__desc {
  margin-top: 8px;
  color: var(--color-ink-dim);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
}
.template-error {
  margin: 10px 0 0;
  color: #e07a6b;
  font-size: 13px;
}
.btn {
  padding: 8px 16px;
  color: var(--color-ink);
  background: transparent;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  cursor: pointer;
}
.btn--primary {
  color: #1b1408;
  background: var(--accent);
  border-color: var(--accent);
  font-weight: 600;
}
</style>
