/**
 * 字段资料库（前端）。
 *
 * 一开始就用 FIELD_SEED（13 个公共字段）顶着，保证任何页面不等接口就能画出印章；
 * 进忏悔主题时调一次 ensureFields()，从 field_entries 表拉下来覆盖（颜色、图标、简介可改）。
 * 私人字段（库里没有的）不走这里，FieldStamp 自己用默认样式。
 */
import { computed, ref } from 'vue'
import { FIELD_SEED, type FieldSeed } from '@rtl/shared'
import { api } from '@/app/services/api'

export interface FieldInfo extends FieldSeed {
  id?: number
}

/** 库里没有的字段（超级英雄、泉涌之意……）用的中性色。 */
export const PRIVATE_FIELD_COLOR = '#a99e8a'
export const PRIVATE_FIELD_ICON = 'generic'

/** 分组的中文标题（字段字典页用）。 */
export const FIELD_GROUP_LABEL: Record<string, string> = {
  FUN: '功能性字段',
  SORT: '分类字段',
  CCTV: '棋局可能性字段',
  CT: '核心书页字段',
  KV: '神明诠释字段',
}

const fields = ref<FieldInfo[]>([...FIELD_SEED])
const loaded = ref(false)
const loading = ref(false)

const byName = computed(() => new Map(fields.value.map((f) => [f.name, f])))
/** 库里所有字段名，传给 splitFieldName / splitInlineFields 的 knownFieldNames。 */
const fieldNames = computed(() => fields.value.map((f) => f.name))

function lookup(name: string | null | undefined): FieldInfo | undefined {
  return name ? byName.value.get(name) : undefined
}

let pending: Promise<void> | null = null
async function ensureFields(): Promise<void> {
  if (loaded.value) return
  if (pending) return pending
  pending = (async () => {
    loading.value = true
    try {
      const rows = await api.list<FieldInfo>('field_entries')
      if (Array.isArray(rows) && rows.length) {
        rows.sort((a, b) => a.sortOrder - b.sortOrder || (a.id ?? 0) - (b.id ?? 0))
        fields.value = rows
      }
      loaded.value = true
    } catch {
      // 读不到表就用内置资料，不弹错
    } finally {
      loading.value = false
      pending = null
    }
  })()
  return pending
}

export function useFieldRegistry() {
  return { fields, fieldNames, loaded, loading, lookup, ensureFields }
}
