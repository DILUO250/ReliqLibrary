import type { SpaceReport, SupernaturalSpace } from '@rtl/shared'
import {
  ANOMALY_RICH_REPORT_VERSION,
  escapeReportText,
  plainTextToAnomalyHtml,
  sanitizeAnomalyHtml,
  SPACE_ENTITY_DP_RE,
} from '../entities/richText'

export type SpaceDataPointKey = '空间编号' | '空间名称' | '危险等级'
const SPACE_DATA_POINTS = new Set<string>(['空间编号', '空间名称', '危险等级'])

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
}

export function isSpaceDataPoint(value: string): boolean {
  return SPACE_DATA_POINTS.has(value) || SPACE_ENTITY_DP_RE.test(value)
}

/** 异常实体分布中每个带编号的实体各自展开为「编号 / 名称」两个数据点键（保持实体文档序）。 */
export function spaceEntityDataPoints(report: Pick<SpaceReport, 'entityDistribution'>): string[] {
  return report.entityDistribution
    .filter((item) => !!item.code)
    .flatMap((item) => [`编号 · ${item.code}`, `名称 · ${item.code}`])
}

export function spaceDataPointValue(
  key: string,
  space: Pick<SupernaturalSpace, 'code' | 'name'>,
  report: SpaceReport,
  levelText: string,
): string {
  if (key === '空间编号') return `SCL-${space.code || 'XXXX'}`
  if (key === '空间名称') return space.name
  if (key === '危险等级') return levelText
  const m = SPACE_ENTITY_DP_RE.exec(key)
  if (m) {
    const entity = report.entityDistribution.find((item) => item.code === m[2])
    if (!entity) return ''
    return m[1] === '编号' ? entity.code : entity.name
  }
  return ''
}

function replaceRefs(
  doc: Document,
  space: Pick<SupernaturalSpace, 'code' | 'name'>,
  report: SpaceReport,
  levelText: string,
  replacement: (value: string, key: string) => Node,
): void {
  doc.querySelectorAll<HTMLElement>('[data-anomaly-ref]').forEach((el) => {
    const key = el.dataset.anomalyRef ?? ''
    if (!isSpaceDataPoint(key)) return
    el.replaceWith(replacement(spaceDataPointValue(key, space, report, levelText), key))
  })
}

export function renderSpaceParagraph(
  text: string,
  report: SpaceReport,
  space: Pick<SupernaturalSpace, 'code' | 'name'>,
  levelText: string,
): string {
  if (report.version !== ANOMALY_RICH_REPORT_VERSION) return plainTextToAnomalyHtml(text)
  const doc = parseHtml(sanitizeAnomalyHtml(text))
  replaceRefs(doc, space, report, levelText, (value) => doc.createTextNode(` ${value} `))
  return doc.body.innerHTML
}

export function spaceHtmlForEditor(
  html: string,
  report: SpaceReport,
  space: Pick<SupernaturalSpace, 'code' | 'name'>,
  levelText: string,
): string {
  const doc = parseHtml(sanitizeAnomalyHtml(html))
  replaceRefs(doc, space, report, levelText, (value, key) => {
    const holder = doc.createElement('template')
    holder.innerHTML = `<span class="ed-tag" contenteditable="false" data-tagdp="${escapeReportText(key)}" title="选中后按 Backspace 或 Delete 移除"><b>#${escapeReportText(key)}</b><span class="ed-tag__v">${escapeReportText(value)}</span></span>`
    return holder.content.firstElementChild as HTMLElement
  })
  return doc.body.innerHTML
}

export function spaceParagraphPlainText(
  text: string,
  report: SpaceReport,
  space: Pick<SupernaturalSpace, 'code' | 'name'>,
  levelText: string,
): string {
  if (report.version !== ANOMALY_RICH_REPORT_VERSION) return text
  const doc = parseHtml(sanitizeAnomalyHtml(text))
  replaceRefs(doc, space, report, levelText, (value) => doc.createTextNode(` ${value} `))
  return doc.body.textContent ?? ''
}

function mapReportParagraphs(report: SpaceReport, map: (text: string) => string): SpaceReport {
  return {
    ...report,
    description: report.description.map(map),
    entry: report.entry.map(map),
    exit: report.exit.map(map),
    phenomena: report.phenomena.map((item) => ({ ...item, desc: map(item.desc) })),
    entityDistribution: report.entityDistribution.map((item) => ({ ...item, desc: map(item.desc) })),
    containment: report.containment.map(map),
    appendices: report.appendices.map((item) => ({ ...item, body: item.body.map(map) })),
    files: report.files.map((item) => ({ ...item, body: item.body.map(map) })),
    attachments: report.attachments.map((item) => ({ ...item, body: item.body.map(map) })),
  }
}

export function upgradeSpaceReport(report: SpaceReport): SpaceReport {
  const rich = report.version === ANOMALY_RICH_REPORT_VERSION
  return {
    ...mapReportParagraphs(report, (text) => rich ? sanitizeAnomalyHtml(text) : plainTextToAnomalyHtml(text)),
    version: ANOMALY_RICH_REPORT_VERSION,
  }
}

export function sanitizeSpaceReport(report: SpaceReport): SpaceReport {
  return {
    ...mapReportParagraphs(report, sanitizeAnomalyHtml),
    version: ANOMALY_RICH_REPORT_VERSION,
  }
}
