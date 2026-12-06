<script setup lang="ts">
/**
 * 字段字典（忏悔主题 · 词典页「字段字典」标签）。
 * 15 个公共字段按 FUN / SORT / CCTV / CT / KV 五组分卡列出：印章 + 主色 + 图标 + 简介 + 规律。
 * 资料来自 field_entries 表（读不到就用内置 FIELD_SEED）；简介与规律可在卡片上直接编辑保存。
 */
import { computed, reactive, ref } from 'vue'
import { useFieldRegistry, FIELD_GROUP_LABEL, type FieldInfo } from '@/features/turris/fields/registry'
import { api } from '@/app/services/api'
import { showToast } from '@/app/stores/toast'
import FieldStamp from '@/features/turris/fields/FieldStamp.vue'
import FieldIcon from '@/features/turris/fields/FieldIcon.vue'
import RenderedText from '../terms/RenderedText.vue'
import { downloadBoth, fieldGroupFilename, renderFieldDictionary, renderFieldHtml, stampText, type ExportFormat } from '@/features/turris/export'
import ExportMenu from '@/features/turris/export/ExportMenu.vue'

const props = defineProps<{ onLight?: boolean }>()

const { fields, loading, ensureFields } = useFieldRegistry()
void ensureFields()

// 卡片内编辑态：editingKey 记录正在编辑的字段 key，draft 装简介/规律草稿。
const editingKey = ref<string | null>(null)
const saving = ref(false)
const draft = reactive({ summary: '', rule: '' })

function startEdit(f: FieldInfo): void {
  if (f.id == null) {
    showToast('字段资料尚未加载完成，暂时无法编辑', 2500)
    return
  }
  editingKey.value = f.key
  draft.summary = f.summary ?? ''
  draft.rule = f.rule ?? ''
}

function cancelEdit(): void {
  if (saving.value) return
  editingKey.value = null
}

async function saveEdit(f: FieldInfo): Promise<void> {
  if (f.id == null || saving.value) return
  saving.value = true
  const summary = draft.summary.trim()
  const rule = draft.rule.trim()
  try {
    await api.update('field_entries', f.id, { summary, rule })
    // 写回 registry 中的响应式行，卡片即时刷新；下次 ensureFields 也会拿到同样的值。
    f.summary = summary
    f.rule = rule
    editingKey.value = null
    showToast(`已保存「${f.name}」`)
  } catch (e) {
    showToast(`保存失败：${e instanceof Error ? e.message : String(e)}`, 3000)
  } finally {
    saving.value = false
  }
}

const GROUP_ORDER = ['FUN', 'SORT', 'CCTV', 'CT', 'KV']
const GROUP_NOTE: Record<string, string> = {
  FUN: '决定司书是谁、带着什么来',
  SORT: '给核心书页与技能组定性分类',
  CCTV: '棋局可能性：同一步棋的不同走向与升变',
  CT: '核心书页系统：EGO / 扭曲 / 心',
  KV: '神明对司书的诠释',
}

const query = defineModel<string>('query', { default: '' })

const groups = computed(() => {
  const q = query.value.trim().toLocaleLowerCase()
  const byGrp = new Map<string, FieldInfo[]>()
  for (const f of fields.value) {
    if (q && ![f.name, f.summary, f.rule, f.grp].join('\n').toLocaleLowerCase().includes(q)) continue
    const list = byGrp.get(f.grp) ?? []
    list.push(f)
    byGrp.set(f.grp, list)
  }
  return GROUP_ORDER.filter((g) => byGrp.has(g)).map((g, i) => ({
    key: g,
    index: i + 1,
    label: FIELD_GROUP_LABEL[g] ?? g,
    note: GROUP_NOTE[g] ?? '',
    items: byGrp.get(g)!,
  }))
})
const total = computed(() => fields.value.length)
const shown = computed(() => groups.value.reduce((n, g) => n + g.items.length, 0))

/** 导出（2026-12）：点一下选格式。字段数据取 registry 实时值，改完简介/规律立刻反映。 */
function exportFields(group?: string, format: ExportFormat = 'both'): void {
  if (!fields.value.length) {
    showToast('字段表尚未加载完成，稍后再试', 2500)
    return
  }
  const stamp = stampText(new Date())
  const label = group ? fieldGroupFilename(group) : '字段词典-全部'
  const opts = group ? { group, stamp } : { stamp }
  downloadBoth(
    label,
    {
      md: renderFieldDictionary(fields.value, opts),
      html: renderFieldHtml(fields.value, opts),
    },
    format,
  )
  const name = group ? (FIELD_GROUP_LABEL[group] ?? group) : '全部字段'
  showToast(`已导出「${name}」`)
}
</script>

<template>
  <div class="fields-view">
    <div v-if="loading && !total" class="fields-loading">正在读取字段表…</div>
    <div v-else-if="!groups.length" class="fields-empty"><strong>没有匹配的字段</strong><p>换一个关键词，或清空检索。</p></div>
    <div v-if="total" class="fields-actions">
      <span>FIELD EXPORT · 共 {{ total }} 个字段 / {{ groups.length }} 组</span>
      <ExportMenu label="导出字段词典" @pick="(f) => exportFields(undefined, f)" />
    </div>
    <template v-for="g in groups" :key="g.key">
      <h2 class="section-title"><span>{{ String(g.index).padStart(2, '0') }}</span>{{ g.label }}<small>{{ g.key }} · {{ g.note }}</small><ExportMenu class="section-export" label="导出本组" @pick="(f) => exportFields(g.key, f)" /></h2>
      <section class="field-grid">
        <article
          v-for="f in g.items"
          :key="f.key"
          class="field-card"
          :class="{ 'field-card--editing': editingKey === f.key }"
          :style="{ '--c': f.color }"
        >
          <header>
            <span class="field-card__swatch" />
            <FieldStamp :text="f.name" size="lg" no-tip />
            <span class="field-card__icon"><FieldIcon :icon="f.icon" /></span>
          </header>

          <div v-if="editingKey === f.key" class="field-edit">
            <label class="field-edit__label" :for="`edit-summary-${f.key}`">简介</label>
            <textarea
              :id="`edit-summary-${f.key}`"
              v-model="draft.summary"
              rows="3"
              :disabled="saving"
              placeholder="填写字段简介…"
            />
            <label class="field-edit__label" :for="`edit-rule-${f.key}`">规律</label>
            <textarea
              :id="`edit-rule-${f.key}`"
              v-model="draft.rule"
              rows="2"
              :disabled="saving"
              placeholder="填写字段规律，可留空…"
            />
            <div class="field-edit__actions">
              <button type="button" class="btn-save" :disabled="saving" @click="saveEdit(f)">
                {{ saving ? '保存中…' : '保存' }}
              </button>
              <button type="button" class="btn-cancel" :disabled="saving" @click="cancelEdit">取消</button>
            </div>
          </div>

          <template v-else>
            <p class="field-card__summary"><RenderedText :text="f.summary" :on-light="props.onLight" term-marker unknown-plain /></p>
            <p v-if="f.rule" class="field-card__rule"><b>规律</b><RenderedText :text="f.rule" :on-light="props.onLight" term-marker unknown-plain /></p>
          </template>

          <footer>
            <span>{{ f.grp }} · {{ f.icon }}</span>
            <code>{{ f.name }} :: 实例名</code>
            <button
              v-if="editingKey !== f.key"
              type="button"
              class="field-card__edit"
              @click="startEdit(f)"
            >编辑</button>
          </footer>
        </article>
      </section>
    </template>
    <p class="fields-note">
      私人字段（编写时自己起、不在上表里的，例如「超级英雄」「泉涌之意」）照样能画印章，只是用中性色 + 通用菱形图标，不进这张表。
      写法不变：<code>字段 :: 实例名</code>，最多两个字段：<code>追忆 :: 恐怖 :: 罗西南多</code>。
    </p>
  </div>
</template>

<style scoped>
.fields-view { display: flex; flex-direction:column; gap: .25rem; min-width: 0; }
.fields-loading, .fields-empty { padding: 4rem 1rem; color: var(--color-ink-faint); text-align: center; }
.section-title { display: flex; align-items: center; gap: .8rem; margin: 1.75rem 0 .75rem; font: 600 1.25rem var(--font-serif); }
.section-title:first-of-type { margin-top: 0; }
.section-title > span { color: var(--molten-red-bright); font: .65rem var(--font-display); }
.section-title small { margin-left: auto; color: var(--color-ink-faint); font: .55rem var(--font-display); letter-spacing: .08em; }
.field-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: .9rem; }
.field-card { position: relative; display: flex; flex-direction: column; gap: .55rem; padding: .95rem .95rem .8rem 1.1rem; border: 1px solid var(--molten-line); background: var(--color-surface); overflow: hidden; }
.field-card::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: .3rem; background: var(--c); }
.field-card__swatch { width: 1.1rem; height: 1.1rem; flex: none; border-radius: 50%; background: var(--c); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--c) 40%, #000); }
.field-card header { display: flex; align-items: center; gap: .65rem; }
.field-card__icon { margin-left: auto; color: color-mix(in srgb, var(--c) 80%, var(--color-ink)); font-size: 1.5rem; line-height: 1; }
.field-card__summary { margin: 0; color: var(--color-ink); font-size: .8rem; line-height: 1.8; }
.field-card__rule { margin: 0; color: var(--color-ink-dim); font-size: .74rem; line-height: 1.8; padding-left: .6rem; border-left: 2px solid color-mix(in srgb, var(--c) 55%, transparent); }
.field-card__rule b { color: var(--molten-red-bright); font-weight: 400; margin-right: .4rem; font-size: .62rem; }
.field-card footer { display: flex; justify-content: space-between; gap: .5rem; margin-top: .2rem; padding-top: .55rem; border-top: 1px solid var(--color-line); color: var(--color-ink-faint); font: .5rem var(--font-display); letter-spacing: .08em; }
.field-card footer code, .fields-note code { color: var(--color-ink-dim); font: .62rem var(--font-mono, ui-monospace, monospace); letter-spacing: 0; }
.fields-note { margin: 1.5rem 0 0; color: var(--color-ink-faint); font-size: .7rem; line-height: 1.9; }

/* 导出条（2026-12） */
.fields-actions {
  display: flex; align-items: center; gap: .75rem;
  margin: .25rem 0 .5rem; padding: .5rem .8rem;
  border: 1px solid var(--molten-line); background: var(--color-surface);
  color: var(--color-ink-faint); font: .55rem var(--font-display); letter-spacing: .1em;
}
.fields-actions button, .section-export {
  margin-left: auto; padding: .3rem .85rem;
  font: .6rem var(--font-display); letter-spacing: .12em;
  border: 1px solid var(--color-line); background: transparent;
  color: var(--color-ink-dim); border-radius: 3px; cursor: pointer;
}
.fields-actions button:hover, .section-export:hover {
  border-color: var(--molten-red-bright);
  color: var(--molten-red-bright);
}
.section-export { margin-left: 0; padding: .15rem .5rem; font-size: .5rem; }

/* 卡片内编辑态 */
.field-card--editing { border-color: color-mix(in srgb, var(--c) 55%, var(--molten-line)); }
.field-edit { display: flex; flex-direction: column; gap: .35rem; }
.field-edit__label { font: .6rem var(--font-display); letter-spacing: .18em; color: var(--color-ink-faint); }
.field-edit textarea {
  width: 100%; resize: vertical; min-height: 3.2rem;
  padding: .5rem .6rem; color: var(--color-ink); font: .78rem/1.7 var(--font-sans, var(--font-serif));
  background: rgba(0, 0, 0, .25); border: 1px solid var(--color-line); border-radius: 3px; outline: none;
}
.field-edit textarea:focus { border-color: color-mix(in srgb, var(--c) 65%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--c) 35%, transparent); }
.field-edit textarea:disabled { opacity: .6; cursor: wait; }
.field-edit__actions { display: flex; gap: .55rem; margin-top: .25rem; }
.field-edit__actions button {
  padding: .35rem .95rem; font: .68rem var(--font-display); letter-spacing: .12em;
  border-radius: 3px; cursor: pointer; border: 1px solid var(--color-line); background: transparent; color: var(--color-ink-dim);
}
.field-edit__actions .btn-save {
  border-color: color-mix(in srgb, var(--c) 60%, transparent); color: color-mix(in srgb, var(--c) 75%, #fff);
}
.field-edit__actions button:hover:not(:disabled) { border-color: var(--c); color: var(--color-ink); }
.field-edit__actions button:disabled { opacity: .6; cursor: wait; }

/* footer 里的编辑按钮 */
.field-card__edit {
  padding: .15rem .55rem; font: .55rem var(--font-display); letter-spacing: .12em;
  border: 1px solid var(--color-line); background: transparent; color: var(--color-ink-faint);
  border-radius: 3px; cursor: pointer;
}
.field-card__edit:hover { color: var(--molten-red-bright); border-color: color-mix(in srgb, var(--molten-red-bright) 55%, transparent); }
</style>
