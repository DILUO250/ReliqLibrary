import type { TermFormat } from '@rtl/shared'

// 状态标签 → 字体格式（展示层配色，非词条数据；渲染器/词典页共用）
export const TAG_STYLES: Record<string, TermFormat> = {
  正面状态: { color: '#00B0F0', bold: false, italic: false, underline: 'none' },
  负面状态: { color: '#EE0000', bold: false, italic: false, underline: 'none' },
  中立状态: { color: '#002060', bold: false, italic: false, underline: 'none' },
  能力: { color: '#FFC000', bold: false, italic: false, underline: 'none' },
  标记: { color: '#FFC000', bold: false, italic: false, underline: 'none' },
  撤退: { color: '#A02B93', bold: false, italic: false, underline: 'none' },
  召唤物: { color: '#4EA72E', bold: false, italic: false, underline: 'none' },
  天气: { color: '#002060', bold: false, italic: false, underline: 'none' },
  场地: { color: '#002060', bold: false, italic: false, underline: 'none' },
  气场: { color: '#002060', bold: false, italic: false, underline: 'none' },
  空间: { color: '#002060', bold: false, italic: false, underline: 'none' },
  反应: { color: '#0F9ED5', bold: false, italic: false, underline: 'none' },
  唯一生效: { color: '#0F9ED5', bold: false, italic: false, underline: 'none' },
  一般: { color: '#9FA19F', bold: false, italic: false, underline: 'none' },
  格斗: { color: '#FF8000', bold: false, italic: false, underline: 'none' },
  飞行: { color: '#81B9EF', bold: false, italic: false, underline: 'none' },
  毒: { color: '#9141CB', bold: false, italic: false, underline: 'none' },
  地面: { color: '#915121', bold: false, italic: false, underline: 'none' },
  岩石: { color: '#AFA981', bold: false, italic: false, underline: 'none' },
  虫: { color: '#91A119', bold: false, italic: false, underline: 'none' },
  幽灵: { color: '#704170', bold: false, italic: false, underline: 'none' },
  钢: { color: '#60A1B8', bold: false, italic: false, underline: 'none' },
  火: { color: '#E62829', bold: false, italic: false, underline: 'none' },
  水: { color: '#2980EF', bold: false, italic: false, underline: 'none' },
  草: { color: '#3FA129', bold: false, italic: false, underline: 'none' },
  电: { color: '#FAC000', bold: false, italic: false, underline: 'none' },
  超能: { color: '#EF4179', bold: false, italic: false, underline: 'none' },
  冰: { color: '#3FD8FF', bold: false, italic: false, underline: 'none' },
  龙: { color: '#5060E1', bold: false, italic: false, underline: 'none' },
  恶: { color: '#50413F', bold: false, italic: false, underline: 'none' },
  妖精: { color: '#EF70EF', bold: false, italic: false, underline: 'none' },
}

export const DEFAULT_TAG_COLOR = '#8a8a8a'

/**
 * 预设属性标签（编辑器一键套用）。
 *
 * 与 TAG_STYLES 的关系：TAG_STYLES 是「标签名 → 字体格式」的展示层兜底色表（词典页/预览共用），
 * 本表在同一套色值上再补两项编辑器需要的信息：分组（面板里成组展示）与出场优先级。
 * 顺序 = 现网实测使用频率（2026-11 统计：负面状态 116 / 正面状态 65 / 中立状态 24 / 反应 24 /
 * 场地 18 / 单向 12 / 能力 10 / 叠加 10 / 天气 9 / 气场 6 / 常驻 5 / 空间 4 / 标记 2）。
 *
 * 这是展示层常量，不是词条数据：词条本体仍只落 SQLite（CONVENTIONS §4.3）。
 */
export type TagPresetGroup = '状态' | '机制'

export interface TagPreset {
  name: string
  group: TagPresetGroup
  format: TermFormat
}

function preset(name: string, group: TagPresetGroup, fallbackColor = DEFAULT_TAG_COLOR): TagPreset {
  const base = TAG_STYLES[name]
  return {
    name,
    group,
    format: {
      color: base?.color ?? fallbackColor,
      bold: base?.bold ?? false,
      italic: base?.italic ?? false,
      underline: base?.underline ?? 'none',
    },
  }
}

/** 常用标签预设（按实测频率降序；同频按语义分组）。 */
export const TAG_PRESETS: TagPreset[] = [
  preset('负面状态', '状态'),
  preset('正面状态', '状态'),
  preset('中立状态', '状态'),
  preset('能力', '状态'),
  preset('标记', '状态'),
  preset('反应', '机制'),
  preset('唯一生效', '机制'),
  preset('场地', '机制'),
  preset('天气', '机制'),
  preset('气场', '机制'),
  preset('空间', '机制'),
  preset('召唤物', '机制'),
  preset('撤退', '机制'),
  preset('单向', '机制'),
  preset('叠加', '机制'),
  preset('常驻', '机制'),
]

/** 预设名 → 格式（编辑器补齐历史词条时用）。 */
export function tagPresetFormat(name: string): TermFormat | undefined {
  const hit = TAG_PRESETS.find((p) => p.name === name.trim())
  return hit ? { ...hit.format } : undefined
}
