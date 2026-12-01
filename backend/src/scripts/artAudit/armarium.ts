/**
 * 藏书阁（armarium）素材审计模块。
 *
 * 管 `art/armarium/` 这一棵树：异常实体报告插图、超自然空间报告插图、
 * 报告单纸面皮肤，以及各研究项目（当前只有 PVZ）的素材目录。
 *
 * 与迎书楼严格分家：立绘/楼层那一套不进这个文件。
 *
 * ## 旧版在这里错在哪（2026-12 修）
 * 1. 只收 `anomalies.report` 的 figures，漏掉 `supernatural_spaces.report`
 *    → 10 张空间报告插图被判孤儿（这就是"和藏书阁纠缠"的直接后果）；
 * 2. 报告单皮肤 `bg.png` / `bg2.png` 是 CSS 常量引用，没有豁免位 → 被判孤儿；
 * 3. PVZ 的代号结构约定写死在通用审计里 → 挪进本文件的项目级规则。
 *    现在 DB 引用收集走全表文本列扫描（core.ts），空间报告单自然被认账，不再靠逐表硬编。
 */

import { getDb } from '../../db/index.js'
import type { ArtModule, CodeRefRule, Suggestion, Verdict } from './core.js'

const PVZ_ROOT = 'armarium/projects/pvz/'

/**
 * 报告单纸面皮肤：`.scl-paper` / `.spc-paper` 的 background 由 CSS 常量写死。
 * `bg1-backup.png` 是历史备份，**故意不列**——它确实没人引用，该被清掉。
 */
const PAPER_SKINS = new Set(['armarium/report/bg.png', 'armarium/report/bg2.png'])

/** PVZ 详情页「属性条目」小图标（PlantDetailPage 的 icon()）。 */
const PVZ_STAT_ICONS = new Set([
  'All.webp',
  'Damage2I.webp',
  'Family2I.webp',
  'Range2I.webp',
  'Recharge2I.webp',
  'Sun_Cost2I.webp',
  'Toughness2I.webp',
])

const ARMARIUM_CODE_REFS: CodeRefRule[] = [
  {
    match: (rel) => PAPER_SKINS.has(rel),
    reason: '报告单纸面皮肤（异常实体 scl-paper / 超自然空间 spc-paper 的 background）',
    source: 'features/armarium/entities/paper.css、spaces/paper.css、entities/editor-v2-custom.css',
  },
  {
    match: (rel) => {
      const parts = rel.split('/')
      // armarium/projects/pvz/backgrounds/<file>：内置背景库，由代码常量映射世界→背景
      return parts.length === 5 && rel.startsWith(`${PVZ_ROOT}backgrounds/`)
    },
    reason: 'PVZ 内置背景库（世界名 → 背景文件名映射）',
    source: 'features/armarium/projects/pvzwiki/types/plant.ts → WORLD_BG_MAP',
  },
  {
    match: (rel) =>
      rel.startsWith(`${PVZ_ROOT}plants/icon/`) && PVZ_STAT_ICONS.has(rel.split('/').pop() ?? ''),
    reason: 'PVZ 详情页属性条目小图标',
    source: 'features/armarium/projects/pvzwiki/views/PlantDetailPage.vue → icon()',
  },
]

// ---------------------------------------------------------------------------
// PVZ 项目结构约定：素材地址由植物代号推算，**有意不入库**（防双写）
// ---------------------------------------------------------------------------

let codenameCache: Set<string> | null = null

function pvzCodenames(): Set<string> {
  if (codenameCache) return codenameCache
  const rows = getDb().prepare('SELECT codename FROM pvz_plants').all() as Array<{ codename: string }>
  codenameCache = new Set(rows.map((r) => String(r.codename).toLowerCase()))
  return codenameCache
}

/**
 * 判定 PVZ 素材是否属于"按代号推算"的结构引用。
 * 命中返回说明文字，未命中返回 null。
 */
function matchPvzStructural(rel: string): string | null {
  if (!rel.startsWith(PVZ_ROOT)) return null
  const parts = rel.slice(PVZ_ROOT.length).split('/')

  let stem: string | null = null
  let kind: string | null = null

  if (parts.length === 2 && parts[0] === 'plants') {
    stem = parts[1] ?? null
    kind = '用户上传立绘'
  } else if (parts.length === 3 && parts[0] === 'plants' && (parts[1] === 'full' || parts[1] === 'card')) {
    stem = parts[2] ?? null
    kind = parts[1] === 'full' ? '云端高清立绘' : '云端卡图'
  } else if (parts.length === 2 && parts[0] === 'cards') {
    stem = parts[1] ?? null
    kind = '卡面生成'
  } else if (parts.length === 3 && parts[0] === 'backgrounds' && parts[1] === 'custom') {
    stem = parts[2] ?? null
    kind = '自定义背景'
  }

  if (!stem) return null
  const code = stem.replace(/\.[^.]+$/, '').toLowerCase()
  if (!pvzCodenames().has(code)) return null
  return `${kind}：地址由植物代号推算（文件名 = codename），有意不入库`
}

function suggestArmarium(rel: string): Suggestion {
  if (rel.startsWith('armarium/entities/')) {
    return {
      action: '人工核对',
      reason: '异常实体报告插图：引用权威是 anomalies.report 的 figures（不含此文件即替换/导入遗留）',
    }
  }
  if (rel.startsWith('armarium/spaces/')) {
    return {
      action: '人工核对',
      reason: '超自然空间报告插图：引用权威是 supernatural_spaces.report 的 figures',
    }
  }
  if (rel.startsWith('armarium/report/')) {
    return { action: '建议入回收站', reason: '报告单皮肤的历史备份文件，CSS 只引用 bg.png / bg2.png' }
  }
  if (rel.startsWith(`${PVZ_ROOT}cards/`) || rel.startsWith(`${PVZ_ROOT}plants/card/`)) {
    return {
      action: '建议入回收站',
      reason: '云端同步遗留的变体/未入库实体卡图，前端与数据库均无引用',
    }
  }
  if (rel.startsWith(`${PVZ_ROOT}plants/full/`)) {
    return { action: '建议入回收站', reason: '云端高清立绘变体：代号不在 pvz_plants 里（植物已删/改名）' }
  }
  if (rel.startsWith(`${PVZ_ROOT}backgrounds/custom/`)) {
    return { action: '建议入回收站', reason: '自定义背景：代号不在 pvz_plants 里' }
  }
  if (rel.startsWith(PVZ_ROOT)) {
    return { action: '人工核对', reason: 'PVZ 项目素材：无自动识别规则' }
  }
  return { action: '人工核对', reason: '无自动识别规则' }
}

/** 研究项目素材小计（让"哪个项目的素材在膨胀"一眼看见）。 */
function projectsSection(verdicts: Verdict[]): string[] {
  const buckets = new Map<string, { files: number; bytes: number; orphan: number }>()
  for (const v of verdicts) {
    const m = /^armarium\/projects\/([^/]+)\//.exec(v.file.rel)
    if (!m?.[1]) continue
    const key = m[1]
    const cur = buckets.get(key) ?? { files: 0, bytes: 0, orphan: 0 }
    cur.files += 1
    cur.bytes += v.file.size
    if (v.status === 'orphan') cur.orphan += 1
    buckets.set(key, cur)
  }
  if (buckets.size === 0) return []

  const lines = ['## 研究项目素材小计', '', '| 项目 | 文件数 | 体积 | 未引用 |', '|---|---|---|---|']
  for (const [id, b] of [...buckets].sort((a, b2) => b2[1].files - a[1].files)) {
    lines.push(`| ${id} | ${b.files} | ${(b.bytes / 1024 / 1024).toFixed(2)}MB | ${b.orphan} |`)
  }
  lines.push('')
  return lines
}

export const armariumModule: ArtModule = {
  id: 'armarium',
  zh: '藏书阁',
  prefix: 'armarium/',
  codeRefs: ARMARIUM_CODE_REFS,
  structuralRules: [{ match: matchPvzStructural }],
  suggest: suggestArmarium,
  extraSection: projectsSection,
}
