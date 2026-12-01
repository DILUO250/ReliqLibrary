<script setup lang="ts">
/**
 * 字段字典（忏悔主题 · 词典页「字段字典」标签）。
 * 13 个公共字段按 FUN / SORT / CT / KV 四组分卡列出：印章 + 主色 + 图标 + 简介 + 规律。
 * 资料来自 field_entries 表（读不到就用内置 FIELD_SEED）。
 */
import { computed } from 'vue'
import { useFieldRegistry, FIELD_GROUP_LABEL, type FieldInfo } from '@/features/turris/fields/registry'
import FieldStamp from '@/features/turris/fields/FieldStamp.vue'
import FieldIcon from '@/features/turris/fields/FieldIcon.vue'
import RenderedText from '../terms/RenderedText.vue'

const props = defineProps<{ onLight?: boolean }>()

const { fields, loading, ensureFields } = useFieldRegistry()
void ensureFields()

const GROUP_ORDER = ['FUN', 'SORT', 'CT', 'KV']
const GROUP_NOTE: Record<string, string> = {
  FUN: '决定司书是谁、带着什么来',
  SORT: '给核心书页与技能组定性分类',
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
</script>

<template>
  <div class="fields-view">
    <div v-if="loading && !total" class="fields-loading">正在读取字段表…</div>
    <div v-else-if="!groups.length" class="fields-empty"><strong>没有匹配的字段</strong><p>换一个关键词，或清空检索。</p></div>
    <template v-for="g in groups" :key="g.key">
      <h2 class="section-title"><span>{{ String(g.index).padStart(2, '0') }}</span>{{ g.label }}<small>{{ g.key }} · {{ g.note }}</small></h2>
      <section class="field-grid">
        <article v-for="f in g.items" :key="f.key" class="field-card" :style="{ '--c': f.color }">
          <header>
            <span class="field-card__swatch" />
            <FieldStamp :text="f.name" size="lg" no-tip />
            <span class="field-card__icon"><FieldIcon :icon="f.icon" /></span>
          </header>
          <p class="field-card__summary"><RenderedText :text="f.summary" :on-light="props.onLight" term-marker unknown-plain /></p>
          <p v-if="f.rule" class="field-card__rule"><b>规律</b><RenderedText :text="f.rule" :on-light="props.onLight" term-marker unknown-plain /></p>
          <footer><span>{{ f.grp }} · {{ f.icon }}</span><code>{{ f.name }} :: 实例名</code></footer>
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
</style>
