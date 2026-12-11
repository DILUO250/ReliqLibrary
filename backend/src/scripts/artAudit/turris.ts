/**
 * 迎书楼（turris）素材审计模块。
 *
 * 管 `art/turris/` 这一棵树：馆员立绘、缩略图、楼层背景、战斗系统机制图，
 * 以及纯粹由前端常量引用的 UI 贴图（属性/星级/稀有度/卡组图标）。
 *
 * 与藏书阁（armarium）严格分家：PVZ 之类的项目资产约定一律不进这个文件。
 */

import type { ArtModule, CodeRefRule, Suggestion, Verdict } from './core.js'
import { fmtSize, fmtTime } from './core.js'

const PORTRAITS = 'turris/librarian-portraits/'
const PREVIEWS = 'turris/librarian-previews/'

/**
 * 前端代码常量引用的贴图目录。
 *
 * 这些文件**不在数据库里**，引用写在 TS/Vue 源码中；旧版审计没有豁免位，
 * 一次扫描就把 42 张在用贴图误判成孤儿（2026-12 修）。
 * 维护约定：新增"代码里拼路径"的贴图目录 → 必须在这里登记，否则必然误报。
 */
const TURRIS_CODE_REFS: CodeRefRule[] = [
  {
    match: (rel) => rel.startsWith('turris/systems/'),
    reason: '战斗系统页「机制说明」表格图',
    source: 'shared/src/battleMechanics.ts → MECHANICS_IMAGES',
  },
  {
    match: (rel) => rel.startsWith('turris/deck_icons/'),
    reason: '馆员卡组图标（deck1~deckN）',
    source: 'repentance/turris/floor/components/LibrarianGrid.vue → DECK_ICONS',
  },
  {
    match: (rel) => rel.startsWith('turris/element/'),
    reason: '元素属性图标（按属性名拼文件名）',
    source: 'shared/src/battleSystems.ts → elementIconUrl()',
  },
  {
    match: (rel) => rel.startsWith('turris/rarity/'),
    reason: '稀有度贴图（按稀有度键拼文件名）',
    source: 'utility/turris/librarian/LibrarianStars.vue',
  },
  {
    match: (rel) => rel.startsWith('turris/stars/'),
    reason: '星级贴图（star1~6 与 stars/trim/ 花边）',
    source: 'utility/turris/librarian/LibrarianStars.vue；shared/src/records.ts → LIBRARIAN_STAR_MAX',
  },
  {
    match: (rel) => rel.startsWith('turris/card-materials/'),
    reason: '卡牌材质与表现主义纹理（卡框、内层、规则区、骰片、费用、共享纸纹、排线与网屏）',
    source: 'repentance/turris/card/realistic/materials.ts → CARD_MATERIALS；repentance/turris/card/expressionist/materials.ts → EXPRESSIONIST_MATERIALS',
  },
  {
    match: (rel) => rel.startsWith('turris/icons/'),
    reason: '词条前缀自制图标（1em 方槽，按属性/词条名映射）',
    source: 'frontend/src/features/turris/terms/termMarks.ts → I() 规则表（含私人词条 emoji 字段里的路径）',
  },
]

/** 真孤儿处置建议。只出建议，绝不移动文件（CONVENTIONS §3.2）。 */
function suggestTurris(rel: string): Suggestion {
  if (rel.startsWith(PORTRAITS)) {
    return {
      action: '建议入回收站',
      reason: '未被任何馆员引用：上传后被替换、或选了图但没保存（延迟上传通道的残留）',
    }
  }
  if (rel.startsWith(PREVIEWS)) {
    return {
      action: '建议入回收站',
      reason: '缩略图未被引用：源立绘替换后旧缩略图留下，或裁剪后未保存',
    }
  }
  if (rel.startsWith('turris/floors/')) {
    return { action: '人工核对', reason: '楼层背景图：未被楼层引用即替换遗留' }
  }
  if (rel.startsWith('turris/icons/')) {
    return {
      action: '人工核对',
      reason:
        '词条自制图标：平时由 termMarks.ts 的 I() 规则表或词条 emoji 字段引用，已在代码引用白名单里；' +
        '若确认已无任何规则/词条使用，可入回收站（批量产物见 npm run icons:build）',
    }
  }
  return { action: '人工核对', reason: '无自动识别规则' }
}

/** 从 `1795952738801-portrait-preview-1795952123001.png` 里取源立绘时间戳。 */
function previewSourceStamp(rel: string): string | null {
  const name = rel.slice(PREVIEWS.length)
  const m = /-portrait-preview-(\d+)\.(\w+)$/.exec(name)
  return m?.[1] ?? null
}

/** 立绘专项区块：把「在用 / 未引用」摊开看，不再和别的模块混在一张表里。 */
function portraitsSection(verdicts: Verdict[]): string[] {
  const lines: string[] = []
  const collect = (prefix: string) => verdicts.filter((v) => v.file.rel.startsWith(prefix))
  const portraitV = collect(PORTRAITS)
  const previewV = collect(PREVIEWS)

  const portraitNames = new Set(portraitV.map((v) => v.file.rel.slice(PORTRAITS.length)))

  lines.push('## 立绘专项（turris/librarian-portraits · librarian-previews）')
  lines.push('')
  lines.push('| 目录 | 文件总数 | 被引用 | 未引用 | 未引用占比 |')
  lines.push('|---|---|---|---|---|')
  for (const [label, list] of [
    ['完整立绘', portraitV],
    ['缩略立绘', previewV],
  ] as const) {
    const used = list.filter((v) => v.status === 'db').length
    const orphan = list.filter((v) => v.status === 'orphan').length
    const pct = list.length ? ((orphan / list.length) * 100).toFixed(0) : '0'
    lines.push(`| ${label} | ${list.length} | ${used} | ${orphan} | ${pct}% |`)
  }
  lines.push('')

  const orphanPortraits = portraitV.filter((v) => v.status === 'orphan')
  if (orphanPortraits.length) {
    lines.push(`### 未被引用的完整立绘（${orphanPortraits.length}）`)
    lines.push('')
    lines.push('| 文件 | 大小 | 上传日 |')
    lines.push('|---|---|---|')
    for (const v of orphanPortraits.sort((a, b) => b.file.mtimeMs - a.file.mtimeMs)) {
      lines.push(
        `| \`${v.file.rel.slice(PORTRAITS.length)}\` | ${fmtSize(v.file.size)} | ${fmtTime(v.file.mtimeMs)} |`,
      )
    }
    lines.push('')
  }

  const orphanPreviews = previewV.filter((v) => v.status === 'orphan')
  if (orphanPreviews.length) {
    lines.push(`### 未被引用的缩略立绘（${orphanPreviews.length}）`)
    lines.push('')
    lines.push('> 「源立绘」列：缩略图文件名内嵌源立绘时间戳，用来判断是「源图还在、只多了张缩略图」还是「整组都废弃了」。')
    lines.push('')
    lines.push('| 文件 | 大小 | 上传日 | 源立绘 |')
    lines.push('|---|---|---|---|')
    for (const v of orphanPreviews.sort((a, b) => b.file.mtimeMs - a.file.mtimeMs)) {
      const stamp = previewSourceStamp(v.file.rel)
      const srcExists = stamp
        ? [...portraitNames].some((n) => n.startsWith(stamp))
        : false
      lines.push(
        `| \`${v.file.rel.slice(PREVIEWS.length)}\` | ${fmtSize(v.file.size)} | ${fmtTime(v.file.mtimeMs)} | ${
          srcExists ? `在（${stamp}）` : stamp ? `已不存在（${stamp}）` : '—'
        } |`,
      )
    }
    lines.push('')
  }

  if (!orphanPortraits.length && !orphanPreviews.length) {
    lines.push('立绘库无未引用文件。')
    lines.push('')
  }
  return lines
}

export const turrisModule: ArtModule = {
  id: 'turris',
  zh: '迎书楼',
  prefix: 'turris/',
  codeRefs: TURRIS_CODE_REFS,
  structuralRules: [],
  suggest: suggestTurris,
  extraSection: portraitsSection,
}
