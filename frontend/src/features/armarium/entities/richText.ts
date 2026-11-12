import type { Anomaly, AnomalyReport } from '@rtl/shared'

export const ANOMALY_RICH_REPORT_VERSION = 2 as const

export type AnomalyDataPointKey =
  | '实体编号'
  | '实体名称'
  | '危险等级'
  | '薰陆香 · 等级词'
  | '薰陆香 · 数值范围'
  | 'EGO 卡牌'
  | '分配地'
  | '异常实体书页'

const DATA_POINTS = new Set<AnomalyDataPointKey>([
  '实体编号', '实体名称', '危险等级', '薰陆香 · 等级词', '薰陆香 · 数值范围',
  'EGO 卡牌', '分配地', '异常实体书页',
])
const REPORT_DATA_POINTS = new Set([...DATA_POINTS, '空间编号', '空间名称'])
/** 空间异常实体数据点引用键格式：`编号 · <实体编号>` / `名称 · <实体编号>`（清洗时需保留）。 */
export const SPACE_ENTITY_DP_RE = /^(编号|名称) · (.+)$/
const BLOCKED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META'])

export function escapeReportText(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char)
}

export function isAnomalyDataPoint(value: string): value is AnomalyDataPointKey {
  return DATA_POINTS.has(value as AnomalyDataPointKey)
}

export function anomalyDataPointValue(
  key: AnomalyDataPointKey,
  entity: Pick<Anomaly, 'code' | 'name' | 'level' | 'subLevel'>,
  report: AnomalyReport,
  levelText: string,
): string {
  if (key === '实体编号') return `SCL-${entity.code || 'XXXX'}`
  if (key === '实体名称') return entity.name
  if (key === '危险等级') return levelText
  const output = report.output
  if (key === '薰陆香 · 等级词') return output.incenseGrade || 'N/A'
  if (key === '薰陆香 · 数值范围') return output.incenseRate || 'N/A'
  if (key === 'EGO 卡牌') return output.egoCard || 'N/A'
  if (key === '分配地') return output.floorLabel || 'N/A'
  const pages = output.pages.filter((page) => page && page !== 'N/A')
  return pages.length ? pages.join(' / ') : 'N/A'
}

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
}

function sanitizeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeReportText(node.nodeValue)
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  if (BLOCKED.has(el.tagName)) return ''
  const ref = el.getAttribute('data-anomaly-ref') ?? el.getAttribute('data-tagdp') ?? ''
  if (ref && (REPORT_DATA_POINTS.has(ref) || SPACE_ENTITY_DP_RE.test(ref))) return `<span data-anomaly-ref="${escapeReportText(ref)}"></span>`
  const children = Array.from(el.childNodes).map(sanitizeNode).join('')
  const align = el.style.textAlign || el.getAttribute('align') || ''
  const safeAlign = ['left', 'center', 'right', 'justify'].includes(align) ? align : ''
  const aligned = (tag: string): string => `<${tag}${safeAlign ? ` style="text-align:${safeAlign}"` : ''}>${children}</${tag}>`
  switch (el.tagName) {
    case 'P': return aligned('p')
    case 'DIV': return safeAlign ? aligned('div') : children
    case 'H3': return aligned('h3')
    case 'BLOCKQUOTE': return aligned('blockquote')
    case 'UL': return `<ul>${children}</ul>`
    case 'OL': return `<ol>${children}</ol>`
    case 'LI': return `<li>${children}</li>`
    case 'BR': return '<br>'
    case 'STRONG':
    case 'B': return `<strong>${children}</strong>`
    case 'EM':
    case 'I': return `<em>${children}</em>`
    case 'U': return `<u>${children}</u>`
    case 'S':
    case 'STRIKE': return `<s>${children}</s>`
    case 'A': {
      const href = el.getAttribute('href') ?? ''
      if (!/^https?:\/\//i.test(href)) return children
      return `<a href="${escapeReportText(href)}" target="_blank" rel="noopener noreferrer">${children}</a>`
    }
    default: return children
  }
}

/** 只允许编辑器实际能产生的格式；数据点引用不保存显示值或删除按钮。 */
export function sanitizeAnomalyHtml(html: string): string {
  const doc = parseHtml(html)
  return Array.from(doc.body.childNodes).map(sanitizeNode).join('')
}

export function plainTextToAnomalyHtml(text: string): string {
  return escapeReportText(text).replace(/\r?\n/g, '<br>')
}

function replaceRefs(
  doc: Document,
  entity: Pick<Anomaly, 'code' | 'name' | 'level' | 'subLevel'>,
  report: AnomalyReport,
  levelText: string,
  replacement: (value: string, key: AnomalyDataPointKey) => Node,
): void {
  doc.querySelectorAll<HTMLElement>('[data-anomaly-ref]').forEach((el) => {
    const key = el.dataset.anomalyRef ?? ''
    if (!isAnomalyDataPoint(key)) return
    const value = anomalyDataPointValue(key, entity, report, levelText)
    el.replaceWith(replacement(value, key))
  })
}

/** 正式预览与 PDF 使用：v1 按纯文本转义，v2 渲染受限 HTML 和当前数据点值。 */
export function renderAnomalyParagraph(
  text: string,
  report: AnomalyReport,
  entity: Pick<Anomaly, 'code' | 'name' | 'level' | 'subLevel'>,
  levelText: string,
): string {
  if (report.version !== ANOMALY_RICH_REPORT_VERSION) return plainTextToAnomalyHtml(text)
  const doc = parseHtml(sanitizeAnomalyHtml(text))
  replaceRefs(doc, entity, report, levelText, (value) => doc.createTextNode(` ${value} `))
  return doc.body.innerHTML
}

/** 编辑器使用：把存储引用展开成可识别、可删除的编辑标签。 */
export function anomalyHtmlForEditor(
  html: string,
  report: AnomalyReport,
  entity: Pick<Anomaly, 'code' | 'name' | 'level' | 'subLevel'>,
  levelText: string,
): string {
  const doc = parseHtml(sanitizeAnomalyHtml(html))
  replaceRefs(doc, entity, report, levelText, (value, key) => {
    const holder = doc.createElement('template')
    holder.innerHTML = `<span class="ed-tag" contenteditable="false" data-tagdp="${escapeReportText(key)}" title="选中后按 Backspace 或 Delete 移除"><b>#${escapeReportText(key)}</b><span class="ed-tag__v">${escapeReportText(value)}</span></span>`
    return holder.content.firstElementChild as HTMLElement
  })
  return doc.body.innerHTML
}

/** 列表摘要与字数统计使用当前数据点值，不暴露 HTML 或编辑按钮。 */
export function anomalyParagraphPlainText(
  text: string,
  report: AnomalyReport,
  entity: Pick<Anomaly, 'code' | 'name' | 'level' | 'subLevel'>,
  levelText: string,
): string {
  if (report.version !== ANOMALY_RICH_REPORT_VERSION) return text
  const doc = parseHtml(sanitizeAnomalyHtml(text))
  replaceRefs(doc, entity, report, levelText, (value) => doc.createTextNode(` ${value} `))
  return doc.body.textContent ?? ''
}

function mapReportParagraphs(report: AnomalyReport, map: (text: string) => string): AnomalyReport {
  return {
    ...report,
    description: report.description.map(map),
    containment: report.containment.map(map),
    appendices: report.appendices.map((item) => ({ ...item, body: item.body.map(map) })),
    files: report.files.map((item) => ({ ...item, body: item.body.map(map) })),
    attachments: report.attachments.map((item) => ({ ...item, body: item.body.map(map) })),
  }
}

/** 旧报告只在编辑器内升级，保存时才写回 v2；正式预览仍能读取 v1。 */
export function upgradeAnomalyReport(report: AnomalyReport): AnomalyReport {
  const rich = report.version === ANOMALY_RICH_REPORT_VERSION
  return {
    ...mapReportParagraphs(report, (text) => rich ? sanitizeAnomalyHtml(text) : plainTextToAnomalyHtml(text)),
    version: ANOMALY_RICH_REPORT_VERSION,
  }
}

export function sanitizeAnomalyReport(report: AnomalyReport): AnomalyReport {
  return {
    ...mapReportParagraphs(report, sanitizeAnomalyHtml),
    version: ANOMALY_RICH_REPORT_VERSION,
  }
}
