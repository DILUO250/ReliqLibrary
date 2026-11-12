import { anomalyLevelText, spaceLevelText } from '@rtl/shared'
import {
  anomalyDataPointValue,
  anomalyHtmlForEditor,
  anomalyParagraphPlainText,
  renderAnomalyParagraph,
  sanitizeAnomalyHtml,
} from './richText'
import {
  spaceDataPointValue,
  spaceEntityDataPoints,
  spaceHtmlForEditor,
  spaceParagraphPlainText,
  renderSpaceParagraph,
} from '../spaces/richText'

const ANOMALY_STATUS_OPTIONS = [
  ['discovered', '已发现'], ['assessing', '评估中'], ['contained', '已收容'],
  ['researching', '研究中'], ['extracted', '已提取'], ['neutralized', '已无效化'], ['escaped', '突破收容'],
]
const SPACE_STATUS_OPTIONS = [
  ['discovered', '已发现'], ['assessing', '评估中'], ['controlled', '已控制'],
  ['harvesting', '采集中'], ['breached', '已突破'],
]
const ANOMALY_SUBLEVELS = {
  'safe-stable': 'Safe · 稳定', 'safe-neutralized': 'Safe · 无效化', 'safe-explained': 'Safe · 已解释',
  'euclid-mystery': 'Euclid · 神秘', 'euclid-thaumiel': 'Euclid · 塔米',
  'keter-zayin': 'Keter · Zayin', 'keter-teth': 'Keter · Teth', 'keter-he': 'Keter · He',
  'keter-waw': 'Keter · Waw', 'keter-aleph': 'Keter · Aleph',
}
const SPACE_SUBLEVELS = {
  'safe-logos': 'Safe · Logos', 'safe-neutralized': 'Safe · 无效化', 'safe-soma': 'Safe · Soma',
  'euclid-nexus': 'Euclid · Nexus', 'euclid-thaumiel': 'Euclid · 塔米',
  'keter-naama': 'Keter · Naama', 'keter-tg': 'Keter · TG', 'keter-golach': 'Keter · Golach',
  'keter-exe': 'Keter · Exe', 'keter-samael': 'Keter · Samael',
}
const LEVELS = [
  { value: 'safe', label: 'Safe · 稳定' },
  { value: 'euclid', label: 'Euclid · 神秘' },
  { value: 'keter', label: 'Keter · 高危' },
]
const SETTINGS_KEY = 'rtl-armarium-editor-v4-settings'
const clone = (value) => JSON.parse(JSON.stringify(value))
const uid = () => `p-${Math.random().toString(36).slice(2, 9)}`
const pad = (value) => String(value).padStart(2, '0')
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])
const fileLabel = (index) => {
  const letters = 'abcdefghijklmnopqrstuvwxyz'
  let label = ''
  let n = index
  do { label = letters[n % 26] + label; n = Math.floor(n / 26) - 1 } while (n >= 0)
  return label
}
// 数据点快捷键：前 10 个数据点依次映射 Ctrl+1..9、Ctrl+0。
const shortcutKey = (index) => (index < 10 ? (index === 9 ? '0' : String(index + 1)) : '')
export function mountEntityEditor(root, options) {
  const isSpace = options.kind === 'space'
  const STATUS_OPTIONS = isSpace ? SPACE_STATUS_OPTIONS : ANOMALY_STATUS_OPTIONS
  const SUBLEVELS = isSpace ? SPACE_SUBLEVELS : ANOMALY_SUBLEVELS
  const CODE_KEY = isSpace ? '空间编号' : '实体编号'
  const NAME_KEY = isSpace ? '空间名称' : '实体名称'
  const statusLabel = (value) => STATUS_OPTIONS.find(([id]) => id === value)?.[1] ?? value
  const $ = (selector, scope = root) => scope.matches?.(selector) ? scope : scope.querySelector(selector)
  const $$ = (selector, scope = root) => Array.from(scope.querySelectorAll(selector))
  const abort = new AbortController()
  const listen = (target, type, handler, config = {}) => target.addEventListener(type, handler, { ...config, signal: abort.signal })
  const paper = $('#paper')
  const flow = $('#flow')
  const canvas = $('#canvas')
  let storageKey = `${isSpace ? 'rtl-armarium-space' : 'rtl-armarium-entity'}-${options.storageKey}`
  let versionsKey = `${storageKey}-versions`
  let mode = 'edit'
  let dirty = false
  let saving = false
  let lastFocus = null
  let lastRange = null
  let repagTimer = null
  let autosaveTimer = null
  let activeModal = null
  let modalTrigger = null
  let settings = { autosave: true, grid: true, alwaysOps: false }
  try { settings = { ...settings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') } } catch { /* use defaults */ }

  function ensureDocument(value) {
    const next = clone(value)
    const withIds = (list) => list.forEach((paragraph) => { if (!paragraph._id) paragraph._id = uid() })
    withIds(next.report.description)
    withIds(next.report.containment)
    for (const key of ['appendices', 'files', 'attachments']) next.report[key].forEach((item) => withIds(item.body))
    next._removedUrls = Array.isArray(next._removedUrls) ? next._removedUrls : []
    return next
  }

  let restoredLocal = false
  let doc
  try {
    const local = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (local?.dirty && local.doc) {
      doc = ensureDocument(local.doc)
      restoredLocal = true
      dirty = true
    }
  } catch { /* broken local drafts fall back to the server document */ }
  if (!doc) doc = ensureDocument(options.initialDocument)

  const entity = () => ({ id: doc.id, ...doc.meta })
  const levelText = () => isSpace ? spaceLevelText(doc.meta.level, doc.meta.subLevel) : anomalyLevelText(doc.meta.level, doc.meta.subLevel)
  const notifyDirty = () => options.onDirty?.(dirty)
  const toast = (message) => options.onToast?.(message)

  const basePoints = isSpace ? [
    { key: CODE_KEY, raw: () => doc.meta.code, set: (value) => { const digits = String(value).replace(/\D/g, ''); if (digits) doc.meta.code = digits } },
    { key: NAME_KEY, raw: () => doc.meta.name, set: (value) => { if (String(value).trim()) doc.meta.name = String(value).trim() } },
    { key: '危险等级', popover: true },
  ] : [
    { key: CODE_KEY, raw: () => doc.meta.code, set: (value) => { const digits = String(value).replace(/\D/g, ''); if (digits) doc.meta.code = digits } },
    { key: NAME_KEY, raw: () => doc.meta.name, set: (value) => { if (String(value).trim()) doc.meta.name = String(value).trim() } },
    { key: '危险等级', popover: true },
    { key: '薰陆香 · 等级词', raw: () => doc.report.output.incenseGrade, set: (value) => { doc.report.output.incenseGrade = value } },
    { key: '薰陆香 · 数值范围', raw: () => doc.report.output.incenseRate, set: (value) => { doc.report.output.incenseRate = value } },
    { key: 'EGO 卡牌', raw: () => doc.report.output.egoCard, set: (value) => { doc.report.output.egoCard = value } },
    { key: '分配地', raw: () => doc.report.output.floorLabel, set: (value) => { setFloor(value) } },
    { key: '异常实体书页', readonly: true },
  ]
  const spaceEntityPoints = () => isSpace
    ? spaceEntityDataPoints(doc.report).map((key) => ({ key, readonly: true }))
    : []
  const dps = () => [...basePoints, ...spaceEntityPoints()].map((point) => ({
    ...point,
    get: () => isSpace
      ? spaceDataPointValue(point.key, entity(), doc.report, levelText())
      : anomalyDataPointValue(point.key, entity(), doc.report, levelText()),
  }))
  const dpDef = (key) => dps().find((point) => point.key === key)
  const OUT_DP = { incenseGrade: '薰陆香 · 等级词', incenseRate: '薰陆香 · 数值范围', egoCard: 'EGO 卡牌' }

  function setFloor(label) {
    const floor = options.floors.find((item) => item.label === label)
    doc.report.output.floorId = floor?.id ?? null
    doc.report.output.floorLabel = floor?.label ?? (label === 'N/A' ? '' : label)
  }

  function availableAnchors() {
    const report = doc.report
    const list = [
      { v: 'block:head', label: '报告最前（标题之前）' }, { v: 'block:desc', label: '描述区之前' },
    ]
    if (isSpace) {
      list.push(
        { v: 'block:entry-exit', label: '入口与出口之前' },
        { v: 'block:phenomena', label: '超自然现象分布之前' },
        { v: 'block:entity-dist', label: '异常实体分布之前' },
        { v: 'block:contain', label: '特殊控制措施之前' },
      )
    } else {
      list.push({ v: 'block:contain', label: '特殊收容措施之前' }, { v: 'block:output', label: '产出区之前' })
    }
    report.appendices.forEach((_, index) => list.push({ v: `entry:appendix:${index + 1}`, label: `附录 #${index + 1} 之前` }))
    report.files.forEach((_, index) => list.push({ v: `entry:files:${index + 1}`, label: `文件 #${fileLabel(index)} 之前` }))
    list.push({ v: 'block:figure-main', label: '实体影像资料区之前' })
    report.figures.forEach((_, index) => { if (index > 0) list.push({ v: `entry:figure:${index + 1}`, label: `图片 #${index + 1} 之前` }) })
    report.attachments.forEach((_, index) => list.push({ v: `entry:attachment:${index + 1}`, label: `附件 #${index + 1} 之前` }))
    return list
  }

  function anchorRank(anchor) {
    const entry = /^entry:(\w+):(\d+)$/.exec(anchor)
    if (!entry) {
      if (isSpace) return { 'block:head': 0, 'block:desc': 100, 'block:entry-exit': 150, 'block:phenomena': 160, 'block:entity-dist': 170, 'block:contain': 200 }[anchor] ?? 2000
      return { 'block:head': 0, 'block:desc': 100, 'block:contain': 200, 'block:output': 300 }[anchor] ?? 2000
    }
    const n = Number(entry[2])
    if (entry[1] === 'appendix') return 300 + n
    if (entry[1] === 'files') return 1000 + n
    if (entry[1] === 'figure') return 1999 + n
    if (entry[1] === 'attachment') return 3000 + n
    return 9999
  }

  function resolveAnchor(anchor) {
    const anchors = availableAnchors()
    if (anchors.some((item) => item.v === anchor)) return anchor
    const target = anchorRank(anchor)
    let best = null
    for (const item of anchors) {
      const rank = anchorRank(item.v)
      if (rank <= target && (!best || rank > best.rank)) best = { v: item.v, rank }
    }
    return best?.v ?? 'block:head'
  }

  function itemHeight(el) {
    const style = getComputedStyle(el)
    return el.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
  }

  function saveCaret() {
    const el = document.activeElement
    if (!el || !paper.contains(el)) return null
    const caret = { el, off: -1, ss: null, se: null }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      try { caret.ss = el.selectionStart; caret.se = el.selectionEnd } catch { /* unsupported input */ }
    } else {
      const selection = window.getSelection()
      if (selection.rangeCount && el.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0)
        const pre = range.cloneRange()
        pre.selectNodeContents(el); pre.setEnd(range.startContainer, range.startOffset)
        caret.off = pre.toString().length
      }
    }
    return caret
  }

  function restoreCaret(caret) {
    if (!caret || !paper.contains(caret.el)) return
    try {
      caret.el.focus({ preventScroll: true })
      if (caret.ss != null && caret.el.setSelectionRange) caret.el.setSelectionRange(caret.ss, caret.se)
      else if (caret.off >= 0) {
        const walker = document.createTreeWalker(caret.el, NodeFilter.SHOW_TEXT)
        let left = caret.off
        let node = null
        let current
        while ((current = walker.nextNode())) {
          if (left <= current.nodeValue.length) { node = current; break }
          left -= current.nodeValue.length
        }
        const range = document.createRange()
        if (node) range.setStart(node, left)
        else { range.selectNodeContents(caret.el); range.collapse(false) }
        range.collapse(true)
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range)
      }
    } catch { /* a moved selection is not worth interrupting editing */ }
  }

  function paginate() {
    const items = $$('.fi', flow).concat($$('.fi', paper))
    for (const item of items) {
      item.classList.remove('rz'); item.removeAttribute('data-rzsl')
      $('.seal', item)?.remove(); flow.appendChild(item)
    }
    paper.innerHTML = ''
    let page = null
    let available = 0
    let used = 0
    const newPage = () => {
      page = document.createElement('div'); page.className = 'ed-page'; paper.appendChild(page)
      const style = getComputedStyle(page)
      available = page.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      used = 0
    }
    let activeSl = null
    const slOf = items.map((item) => {
      if (item.getAttribute('data-sl')) { activeSl = Number(item.getAttribute('data-sl')) || 1; return null }
      return activeSl
    })
    items.forEach((item, index) => {
      const height = itemHeight(item)
      const keep = item.getAttribute('data-keepnext') === '1'
      const nextHeight = keep && items[index + 1] ? itemHeight(items[index + 1]) : 0
      if (!page) newPage()
      else if (used > 0 && (used + height > available || (keep && used + height + nextHeight > available))) newPage()
      page.appendChild(item); used += height
      if (slOf[index]) { item.classList.add('rz'); item.setAttribute('data-rzsl', String(slOf[index])) }
    })
    $$('.ed-page', paper).forEach((pageElement) => {
      const first = $('.fi.rz', pageElement)
      if (!first) return
      const seal = document.createElement('span'); seal.className = 'seal'
      seal.textContent = `以下内容需 SL-${pad(first.getAttribute('data-rzsl'))} 权限查阅`
      first.appendChild(seal)
    })
  }

  function repaginate(keepCaret) {
    if (repagTimer) { clearTimeout(repagTimer); repagTimer = null }
    const caret = keepCaret ? saveCaret() : null
    const canvasTop = canvas.scrollTop
    const canvasLeft = canvas.scrollLeft
    paginate(); if (caret) restoreCaret(caret); updateStats()
    canvas.scrollTop = canvasTop; canvas.scrollLeft = canvasLeft
  }
  function queueRepaginate() {
    if (repagTimer) clearTimeout(repagTimer)
    repagTimer = setTimeout(() => { repagTimer = null; repaginate(true) }, 350)
  }

  function renderMeta() {
    $('#docTitle').textContent = doc.meta.name || '未命名实体'
    $('#metaLevel').textContent = levelText()
    $('#metaStatus').textContent = statusLabel(doc.meta.status)
    $('#metaCode').textContent = `SCL-${doc.meta.code || 'XXXX'}`
    $('#metaWarn').textContent = doc.report.warnings.length
    $('#metaFields').textContent = dps().length
    $('#factWarn').textContent = doc.report.warnings.length
    $('#factStatus').textContent = statusLabel(doc.meta.status)
    $('#metaVersion').textContent = dirty ? '未入档' : '已入档'
  }

  function plain(html) {
    return isSpace
      ? spaceParagraphPlainText(html, doc.report, entity(), levelText())
      : anomalyParagraphPlainText(html, doc.report, entity(), levelText())
  }
  function updateStats() {
    let count = 0
    for (const key of ['description', 'containment']) doc.report[key].forEach((p) => { count += plain(p.html).length })
    if (isSpace) {
      for (const key of ['entry', 'exit']) doc.report[key].forEach((p) => { count += plain(p.html).length })
      for (const key of ['phenomena', 'entityDistribution']) doc.report[key].forEach((item) => { count += (item.code?.length ?? 0) + item.name.length + plain(item.desc).length })
    }
    for (const key of ['appendices', 'files', 'attachments']) doc.report[key].forEach((item) => item.body.forEach((p) => { count += plain(p.html).length }))
    const pages = $$('.ed-page', paper).length || 1
    $('#factChars').textContent = count.toLocaleString()
    $('#factPages').textContent = pages
    $('#paperStat').textContent = `${count.toLocaleString()} 字 · ${pages} 页`
  }

  function blockHTML(paragraph, label = '') {
    const html = mode === 'preview'
      ? isSpace ? renderSpaceParagraph(paragraph.html, doc.report, entity(), levelText()) : renderAnomalyParagraph(paragraph.html, doc.report, entity(), levelText())
      : isSpace ? spaceHtmlForEditor(paragraph.html, doc.report, entity(), levelText()) : anomalyHtmlForEditor(paragraph.html, doc.report, entity(), levelText())
    const prefix = label ? `<strong class="blk__label">${esc(label)}：</strong>` : ''
    if (mode === 'preview') return `<div class="blk" data-id="${paragraph._id}">${prefix}<div class="blk__body">${html}</div></div>`
    return `<div class="blk" data-id="${paragraph._id}"><div class="blk__ops"><button type="button" class="mini" data-op="up" title="上移">↑</button><button type="button" class="mini" data-op="down" title="下移">↓</button><button type="button" class="mini mini--danger" data-op="del" title="删除">✕</button></div>${prefix}<div class="blk__body" contenteditable="true" spellcheck="false">${html}</div></div>`
  }
  function emptyBlockHTML(attr) {
    if (mode === 'preview') return '<div class="blk"><div class="blk__body"><span class="na">N/A</span></div></div>'
    return `<div class="blk"><div class="blk__ops"></div><div class="blk__body" contenteditable="true" spellcheck="false" data-para="${attr}"></div></div>`
  }
  const secHeadHTML = (zh, en) => `<h2 class="sec-h">${esc(zh)}<span class="anno">${esc(en)}</span></h2>`
  function headHTML() {
    return `<div class="sheet-head"><h1 class="sheet-head__title"><span class="dp" data-dp="${CODE_KEY}">${esc(`SCL-${doc.meta.code || 'XXXX'}`)}</span>　<span class="dp" data-dp="${NAME_KEY}">${esc(doc.meta.name)}</span></h1><div class="sheet-head__meta"><p>项目编号：<strong class="dp" data-dp="${CODE_KEY}">${esc(`SCL-${doc.meta.code || 'XXXX'}`)}</strong></p><p>项目等级：<strong class="dp dp--level" data-dp="危险等级">${esc(levelText())}</strong></p></div></div>`
  }
  const warnHTML = (warning) => `<p class="warnline">-[警告，进一步访问需SL-${pad(warning.sl)}或更高等级的安全权限]-</p>`

  function floorOptions(selected) {
    const optionsHtml = options.floors.map((floor) => `<option value="${esc(floor.label)}" ${floor.label === selected ? 'selected' : ''}>${esc(floor.label)}</option>`).join('')
    const snapshot = selected && !options.floors.some((floor) => floor.label === selected) ? `<option value="${esc(selected)}" selected>${esc(selected)}（快照）</option>` : ''
    return `${snapshot}${optionsHtml}<option value="N/A" ${!selected ? 'selected' : ''}>N/A</option>`
  }

  function outHTML() {
    const output = doc.report.output
    if (mode === 'preview') {
      const pages = output.pages.length ? output.pages.map((page) => page && page !== 'N/A' ? `<i>${esc(page)}</i>` : '<span class="na">N/A</span>').join(' / ') : '<span class="na">N/A</span>'
      return `<section class="sec">${secHeadHTML('产出：', 'OUTPUT')}<ol class="out-list"><li>1. 薰陆香产能效率：${esc(output.incenseGrade || 'N/A')} ${esc(output.incenseRate || 'X单位/太阳日')}</li><li>2. 异常实体书页：${pages}</li><li>3. EGO卡牌：【<strong>${esc(output.egoCard || 'N/A')}</strong>】</li><li>4. 分配地：${esc(output.floorLabel || 'N/A')}</li></ol></section>`
    }
    const chips = output.pages.map((page, index) => `<span class="pagechip"><i>${index + 1}</i><input type="text" class="pg-name" data-page="${index}" value="${esc(page)}" /><button type="button" class="mini mini--danger" data-del-page="${index}">✕</button></span>`).join('')
    return `<section class="sec">${secHeadHTML('产出：', 'OUTPUT')}<ol class="out-list"><li>1. 薰陆香产能效率：<input type="text" data-out="incenseGrade" value="${esc(output.incenseGrade)}" placeholder="等级词" /> <input type="text" data-out="incenseRate" value="${esc(output.incenseRate)}" placeholder="数值范围" /></li><li>2. 异常实体书页：${chips ? `<span class="pages">${chips}</span>` : '<span class="na">N/A</span>'}${output.pages.length < 9 ? '<button type="button" class="add-blk add-blk--sm" data-add-page>＋ 槽位</button>' : ''}</li><li>3. EGO卡牌：【<input type="text" data-out="egoCard" value="${esc(output.egoCard)}" placeholder="N/A" />】</li><li>4. 分配地：<select class="floor-select" data-floor>${floorOptions(output.floorLabel)}</select></li></ol></section>`
  }

  function subHeadHTML(badge, config) {
    if (mode === 'preview') return `<div class="subdoc__head"><span class="subdoc__badge">${esc(badge)}</span>${config.srcAttr && config.src ? `<span class="subdoc__src">&lt;${esc(config.src)}&gt;</span>` : ''}</div>`
    return `<div class="subdoc__head"><span class="subdoc__badge">${esc(badge)}</span>${config.srcAttr ? `<input type="text" class="subdoc__src" value="${esc(config.src)}" placeholder="${esc(config.ph)}" data-${config.srcAttr}="${config.idx}" />` : ''}${config.extra || ''}<button type="button" class="mini mini--danger" data-${config.delAttr}="${config.idx}" title="删除">✕</button></div>`
  }

  function figHTML(figure, index) {
    const image = figure.url ? `<img src="${esc(figure.url)}" alt="" />` : `<div class="fig__empty">IMG_${pad(index + 1)}${index === 0 ? ' · 实体影像资料' : ' · 插图'}</div>`
    if (mode === 'preview') return `<figure class="fig">${image}<figcaption><span class="fig__caption">图片${index + 1}　${esc(figure.caption || 'N/A')}</span></figcaption></figure>`
    return `<figure class="fig">${image}<figcaption><input type="text" value="${esc(figure.caption)}" placeholder="图注" data-fig-cap="${index}" /><label class="mini" title="替换图片">↻<input type="file" accept="image/*" hidden data-replace-fig="${index}" /></label><button type="button" class="mini" data-fig-up="${index}" title="上移" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="mini" data-fig-down="${index}" title="下移" ${index === doc.report.figures.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="mini mini--danger" data-del-fig="${index}" title="删除">✕</button></figcaption></figure>`
  }

  function namedHTML(item, index, kind) {
    const html = mode === 'preview'
      ? renderSpaceParagraph(item.desc, doc.report, entity(), levelText())
      : spaceHtmlForEditor(item.desc, doc.report, entity(), levelText())
    const title = kind === 'entityDistribution'
      ? [item.code, item.name].filter(Boolean).join(' ')
      : item.name
    if (mode === 'preview') return `<div class="named-item"><strong>${index + 1}. ${title ? `${esc(title)}：` : ''}</strong>${html}</div>`
    const codeInput = kind === 'entityDistribution' ? `<input type="text" value="${esc(item.code ?? '')}" placeholder="编号" data-named-code="${kind}" />` : ''
    return `<div class="named-item" data-named-index="${index}"><div class="named-item__head"><span>${index + 1}.</span>${codeInput}<input type="text" value="${esc(item.name)}" placeholder="名称" data-named-name="${kind}" /><button type="button" class="mini" data-named-up="${kind}" title="上移">↑</button><button type="button" class="mini" data-named-down="${kind}" title="下移">↓</button><button type="button" class="mini mini--danger" data-named-del="${kind}" title="删除">✕</button></div><div class="named-item__desc" contenteditable="true" spellcheck="false" data-named-desc="${kind}">${html}</div></div>`
  }

  function renderPaper(focusTarget) {
    const canvasTop = canvas.scrollTop
    const canvasLeft = canvas.scrollLeft
    flow.innerHTML = ''; paper.innerHTML = ''
    function addItem(html, cls, keepNext, sectionId) {
      const item = document.createElement('div'); item.className = `fi${cls ? ` ${cls}` : ''}`
      if (keepNext) item.dataset.keepnext = '1'
      if (sectionId) item.dataset.section = sectionId
      item.innerHTML = html; flow.appendChild(item); return item
    }
    const warnings = {}
    doc.report.warnings.map((warning, index) => ({ ...warning, anchor: resolveAnchor(warning.anchor), index }))
      .sort((a, b) => anchorRank(a.anchor) - anchorRank(b.anchor) || a.sl - b.sl || a.index - b.index)
      .forEach((warning) => { (warnings[warning.anchor] ||= []).push(warning) })
    const warnAt = (anchor) => (warnings[anchor] || []).forEach((warning) => addItem(warnHTML(warning), 'fi-warn', true).setAttribute('data-sl', String(warning.sl)))
    function paras(list, attr, label = '') {
      ;(list.length ? list : [null]).forEach((paragraph) => addItem(paragraph ? blockHTML(paragraph, label) : emptyBlockHTML(attr), 'fi-blk'))
      if (mode === 'edit') addItem(`<button type="button" class="add-blk" data-add="${attr}">＋ 添加段落</button>`, 'fi-add')
    }
    function subdoc(headCls, head, body, addAttr, sectionId) {
      addItem(head, `fi-subh fi-sub${headCls}`, true, sectionId)
      if (!body.length && mode === 'preview') addItem(emptyBlockHTML(''), `fi-blk fi-sub${headCls}`)
      body.forEach((paragraph) => addItem(blockHTML(paragraph), `fi-blk fi-sub${headCls}`))
      if (mode === 'edit') addItem(`<button type="button" class="add-blk" data-${addAttr}>＋ 添加段落</button>`, `fi-add fi-sub${headCls}`)
    }
    warnAt('block:head'); addItem(headHTML(), 'fi-head', false, 'head')
    warnAt('block:desc'); addItem(secHeadHTML('描述：', 'DESCRIPTION'), 'fi-sech', true, 'description'); paras(doc.report.description, 'description')
    if (isSpace) {
      warnAt('block:entry-exit'); addItem(secHeadHTML('入口与出口：', 'ENTRANCE & EXIT'), 'fi-sech', true, 'entry-exit')
      paras(doc.report.entry, 'entry', '入口'); paras(doc.report.exit, 'exit', '出口')
      warnAt('block:phenomena'); addItem(secHeadHTML('超自然现象分布：', 'PHENOMENA'), 'fi-sech', true, 'phenomena')
      if (!doc.report.phenomena.length && mode === 'preview') addItem(emptyBlockHTML(''), 'fi-blk')
      doc.report.phenomena.forEach((item, index) => addItem(namedHTML(item, index, 'phenomena'), 'fi-named'))
      if (mode === 'edit') addItem('<button type="button" class="add-blk" data-add-named="phenomena">＋ 添加现象</button>', 'fi-add')
      warnAt('block:entity-dist'); addItem(secHeadHTML('异常实体分布：', 'ENTITY DISTRIBUTION'), 'fi-sech', true, 'entity-dist')
      if (!doc.report.entityDistribution.length && mode === 'preview') addItem(emptyBlockHTML(''), 'fi-blk')
      doc.report.entityDistribution.forEach((item, index) => addItem(namedHTML(item, index, 'entityDistribution'), 'fi-named'))
      if (mode === 'edit') addItem('<button type="button" class="add-blk" data-add-named="entityDistribution">＋ 添加实体</button>', 'fi-add')
      warnAt('block:contain'); addItem(secHeadHTML('特殊控制措施：', 'SPECIAL CONTROL'), 'fi-sech', true, 'containment'); paras(doc.report.containment, 'containment')
    } else {
      warnAt('block:contain'); addItem(secHeadHTML('特殊收容措施：', 'SPECIAL CONTAINMENT'), 'fi-sech', true, 'containment'); paras(doc.report.containment, 'containment')
      warnAt('block:output'); addItem(outHTML(), 'fi-out', false, 'output')
    }
    doc.report.appendices.forEach((item, index) => {
      warnAt(`entry:appendix:${index + 1}`)
      subdoc('', subHeadHTML(`附录#${doc.meta.code || 'XXXX'}-${index + 1}`, { srcAttr: 'apx-src', src: item.source, ph: '附录来源（选填）', idx: index, delAttr: 'del-apx' }), item.body, 'add-apx', `appendix-${index}`)
    })
    if (mode === 'edit') addItem('<button type="button" class="add-blk" data-add-sub="appendix">＋ 添加附录</button>', 'fi-add')
    doc.report.files.forEach((item, index) => {
      warnAt(`entry:files:${index + 1}`)
      subdoc(' fi-sub--quote', subHeadHTML(`文件#${doc.meta.code || 'XXXX'}-${fileLabel(index)}`, { srcAttr: 'file-src', src: item.source, ph: '文件来源（选填）', idx: index, delAttr: 'del-file', extra: `<label class="quote-toggle"><input type="checkbox" data-file-quoted="${index}" ${item.quoted ? 'checked' : ''} /> 引用框</label>` }), item.body, 'add-file', `file-${index}`)
    })
    if (mode === 'edit') addItem('<button type="button" class="add-blk" data-add-sub="file">＋ 添加文件</button>', 'fi-add')
    warnAt('block:figure-main')
    if (mode === 'edit' || doc.report.figures.length) {
      addItem(secHeadHTML('实体影像资料：', 'IMAGE'), 'fi-sech', true, 'figures')
      doc.report.figures.forEach((figure, index) => { if (index > 0) warnAt(`entry:figure:${index + 1}`); addItem(figHTML(figure, index), 'fi-fig') })
      if (mode === 'edit') addItem('<label class="add-blk add-fig">＋ 添加图片<input type="file" accept="image/*" hidden data-add-fig /></label>', 'fi-add')
    }
    doc.report.attachments.forEach((item, index) => {
      warnAt(`entry:attachment:${index + 1}`)
      subdoc('', subHeadHTML(`附件#${doc.meta.code || 'XXXX'}-${index + 1}`, { idx: index, delAttr: 'del-att' }), item.body, 'add-att', `attachment-${index}`)
    })
    if (mode === 'edit') addItem('<button type="button" class="add-blk" data-add-sub="attachment">＋ 添加附件</button>', 'fi-add')
    $$('.ed-tag[data-tagdp]', flow).forEach((tag) => {
      const def = dpDef(tag.dataset.tagdp)
      const value = $('.ed-tag__v', tag)
      if (def && value) value.textContent = def.get()
    })
    paginate(); updateStats(); renderAttachments()
    lastFocus = mode === 'edit' ? $('.blk__body', paper) : null
    lastRange = null
    canvas.scrollTop = canvasTop; canvas.scrollLeft = canvasLeft
    if (focusTarget && mode === 'edit') {
      let focusEl = null
      if (focusTarget.block) focusEl = $(`.blk[data-id="${focusTarget.block}"] .blk__body`, paper)
      else if (focusTarget.page !== undefined) focusEl = $(`[data-page="${focusTarget.page}"]`, paper)
      else if (focusTarget.figure !== undefined) focusEl = $(`[data-fig-cap="${focusTarget.figure}"]`, paper)
      else if (focusTarget.named) focusEl = $(`.named-item[data-named-index="${focusTarget.named.index}"] [data-named-desc="${focusTarget.named.kind}"]`, paper)
      if (focusEl) {
        focusEl.focus({ preventScroll: true })
        if (focusTarget.block || focusTarget.named) {
          const range = document.createRange(); range.selectNodeContents(focusEl); range.collapse(false)
          const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range)
          lastFocus = focusEl; rememberSelection()
        }
      }
    }
    canvas.scrollTop = canvasTop; canvas.scrollLeft = canvasLeft
  }

  function renderPanel() {
    $('#pointList').innerHTML = dps().map((point, index) => {
      const key = shortcutKey(index)
      const keyBadge = key ? `<span class="dp-key" title="Ctrl+${key} 插入该数据点">${key}</span>` : ''
      return `<div class="dp-row">${keyBadge}<label>${esc(point.key)}</label>${point.popover || point.readonly ? `<span class="dp-val" data-dpval="${esc(point.key)}">${esc(point.get())}</span>` : `<input type="text" data-dpinput="${esc(point.key)}" value="${esc(point.raw())}" />`}${point.popover ? `<button type="button" class="mini" data-dpedit="${esc(point.key)}" title="修改">✎</button>` : ''}<button type="button" class="mini" data-dpinsert="${esc(point.key)}" title="插入引用标签${key ? `（Ctrl+${key}）` : ''}">⤓</button></div>`
    }).join('')
    $('#pointCount').textContent = `(${dps().length})`
    $('#warnList').innerHTML = doc.report.warnings.map((warning, index) => {
      const anchors = availableAnchors().map((item) => `<option value="${item.v}" ${item.v === warning.anchor ? 'selected' : ''}>${esc(item.label)}</option>`).join('')
      return `<div class="warn-editor"><span class="warn-editor__sl">SL-<input type="number" min="1" max="99" value="${warning.sl}" data-warn-sl="${index}" /></span><select data-warn-anchor="${index}">${anchors}</select><button type="button" class="mini mini--danger" data-warn-del="${index}" title="删除">✕</button></div>`
    }).join('') || '<p class="ed-sec__note" style="margin:0">暂无警告线。</p>'
    $('#warnCount').textContent = `${doc.report.warnings.length} / 6`
  }

  function syncDP(key, opts = {}) {
    const def = dpDef(key); if (!def) return
    const value = def.get()
    $$(`#paper .dp[data-dp="${key}"]`).forEach((span) => { if (!span.querySelector('input')) span.textContent = value })
    $$(`#paper .ed-tag[data-tagdp="${key}"] .ed-tag__v`).forEach((span) => { span.textContent = value })
    $$(`#pointList [data-dpinput="${key}"]`).forEach((input) => { if (!(opts.fromPanel && input === document.activeElement)) input.value = def.raw ? def.raw() : value })
    $$(`#pointList [data-dpval="${key}"]`).forEach((span) => { span.textContent = value })
    renderMeta(); markDirty(); queueRepaginate()
  }

  function inlineEditDP(span) {
    const key = span.dataset.dp
    const def = dpDef(key)
    if (!def || def.popover || def.readonly || span.querySelector('input')) return
    const input = document.createElement('input'); input.className = 'dp-input'; input.value = def.raw ? def.raw() : def.get()
    span.textContent = ''; span.appendChild(input); input.focus(); input.select()
    let done = false
    const finish = () => { if (done) return; done = true; span.textContent = '' }
    input.addEventListener('blur', () => { if (done) return; finish(); def.set(input.value); syncDP(key) })
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') input.blur()
      if (event.key === 'Escape') { finish(); syncDP(key) }
    })
  }

  const pop = document.createElement('div'); pop.className = 'dp-pop'; pop.hidden = true; root.appendChild(pop)
  function openLevelPopover(anchor) {
    const subOptions = Object.keys(SUBLEVELS).filter((key) => key.startsWith(`${doc.meta.level}-`)).map((key) => `<option value="${key}" ${key === doc.meta.subLevel ? 'selected' : ''}>${esc(SUBLEVELS[key])}</option>`).join('')
    pop.innerHTML = `<label>主等级<select id="popLevel">${LEVELS.map((level) => `<option value="${level.value}" ${level.value === doc.meta.level ? 'selected' : ''}>${esc(level.label)}</option>`).join('')}</select></label><label>子等级<select id="popSub">${subOptions}</select></label><div class="dp-pop__row"><button type="button" class="ed-btn ed-btn--sm ed-btn--ghost" id="popCancel">取消</button><button type="button" class="ed-btn ed-btn--sm ed-btn--action" id="popOk">确定</button></div>`
    pop.hidden = false
    const rect = anchor.getBoundingClientRect()
    pop.style.left = `${Math.min(window.innerWidth - 250, Math.max(8, rect.left))}px`
    pop.style.top = `${Math.min(window.innerHeight - 190, rect.bottom + 6)}px`
    $('#popLevel', pop).addEventListener('change', function () {
      $('#popSub', pop).innerHTML = Object.keys(SUBLEVELS).filter((key) => key.startsWith(`${this.value}-`)).map((key) => `<option value="${key}">${esc(SUBLEVELS[key])}</option>`).join('')
    })
    $('#popCancel', pop).addEventListener('click', () => { pop.hidden = true })
    $('#popOk', pop).addEventListener('click', () => {
      doc.meta.level = $('#popLevel', pop).value; doc.meta.subLevel = $('#popSub', pop).value
      pop.hidden = true; syncDP('危险等级')
    })
  }

  function openStatusPopover(anchor) {
    pop.innerHTML = `<label>收容状态<select id="popStatus">${STATUS_OPTIONS.map(([value, label]) => `<option value="${value}" ${value === doc.meta.status ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></label><div class="dp-pop__row"><button type="button" class="ed-btn ed-btn--sm ed-btn--ghost" id="popCancel">取消</button><button type="button" class="ed-btn ed-btn--sm ed-btn--action" id="popOk">确定</button></div>`
    pop.hidden = false
    const rect = anchor.getBoundingClientRect()
    pop.style.left = `${Math.min(window.innerWidth - 250, Math.max(8, rect.left))}px`
    pop.style.top = `${Math.min(window.innerHeight - 190, rect.bottom + 6)}px`
    $('#popCancel', pop).addEventListener('click', () => { pop.hidden = true })
    $('#popOk', pop).addEventListener('click', () => {
      doc.meta.status = $('#popStatus', pop).value
      pop.hidden = true; markDirty(); renderMeta()
    })
  }

  function rememberSelection() {
    const selection = window.getSelection()
    if (lastFocus && selection.rangeCount && selection.anchorNode && lastFocus.contains(selection.anchorNode)) lastRange = selection.getRangeAt(0).cloneRange()
  }
  function restoreSelection(body) {
    body.focus({ preventScroll: true }); const selection = window.getSelection(); selection.removeAllRanges()
    if (lastRange && body.contains(lastRange.commonAncestorContainer)) selection.addRange(lastRange)
    else { const range = document.createRange(); range.selectNodeContents(body); range.collapse(false); selection.addRange(range) }
  }
  function insertDP(key) {
    const def = dpDef(key); if (!def || mode !== 'edit') return
    const body = lastFocus && paper.contains(lastFocus) ? lastFocus : $('.blk__body', paper)
    if (!body) return
    lastFocus = body; restoreSelection(body)
    const template = document.createElement('template')
    template.innerHTML = `<span class="ed-tag" contenteditable="false" data-tagdp="${esc(key)}" title="选中后按 Backspace 或 Delete 移除"><b>#${esc(key)}</b><span class="ed-tag__v">${esc(def.get())}</span></span>`
    const tag = template.content.querySelector('.ed-tag')
    const selection = window.getSelection()
    const range = selection.rangeCount ? selection.getRangeAt(0) : document.createRange()
    if (!selection.rangeCount) { range.selectNodeContents(body); range.collapse(false) }
    range.deleteContents()
    range.insertNode(template.content)
    const after = document.createRange(); after.setStartAfter(tag); after.collapse(true)
    selection.removeAllRanges(); selection.addRange(after)
    syncBodyState(body); markDirty(); updateStats(); rememberSelection(); queueRepaginate()
  }

  function persist(localDirty = dirty) {
    localStorage.setItem(storageKey, JSON.stringify({ doc, dirty: localDirty, at: new Date().toISOString() }))
  }
  function readVersions() {
    try { const list = JSON.parse(localStorage.getItem(versionsKey) || '[]'); return Array.isArray(list) ? list : [] } catch { return [] }
  }
  function snapshot() {
    const list = readVersions(); list.unshift({ id: uid(), at: new Date().toISOString(), doc: clone(doc) })
    localStorage.setItem(versionsKey, JSON.stringify(list.slice(0, 8))); renderVersions()
  }
  function renderVersions() {
    const list = readVersions()
    $('#versionList').innerHTML = list.map((version, index) => `<div class="ed-record"><div class="ed-record__main"><span class="ed-record__title">v${list.length - index} · ${esc(version.doc.meta.name)}</span><span class="ed-record__meta">${esc(new Date(version.at).toLocaleString())} · SCL-${esc(version.doc.meta.code || 'XXXX')} · 警告线 ×${version.doc.report.warnings.length}</span></div><button type="button" class="ed-btn ed-btn--sm" data-restore-ver="${version.id}">恢复此版本</button></div>`).join('') || '<div class="ed-empty">尚无版本记录。写入档案后会生成可恢复的完整快照。</div>'
  }

  function renderAttachments() {
    const items = []
    const excerpt = (body) => body.map((p) => plain(p.html)).join(' ').trim() || '暂无正文'
    doc.report.appendices.forEach((item, index) => items.push({ kind: '附录', title: `附录#${doc.meta.code || 'XXXX'}-${index + 1}`, meta: item.source || excerpt(item.body), target: `appendix-${index}` }))
    doc.report.files.forEach((item, index) => items.push({ kind: '文件', title: `文件#${doc.meta.code || 'XXXX'}-${fileLabel(index)}`, meta: item.source || excerpt(item.body), target: `file-${index}` }))
    doc.report.figures.forEach((item, index) => items.push({ kind: '图片', title: `图片${index + 1}`, meta: item.caption || '无图注', target: 'figures' }))
    doc.report.attachments.forEach((item, index) => items.push({ kind: '附件', title: `附件#${doc.meta.code || 'XXXX'}-${index + 1}`, meta: excerpt(item.body), target: `attachment-${index}` }))
    $('#attachList').innerHTML = items.map((item) => `<div class="ed-record"><span class="ed-record__kind">${esc(item.kind)}</span><button type="button" class="ed-record__main" data-locate="${item.target}"><span class="ed-record__title">${esc(item.title)}</span><span class="ed-record__meta">${esc(item.meta)}</span></button></div>`).join('') || '<div class="ed-empty">当前报告没有附录、文件、图片或附件。</div>'
  }

  function outlineEntries() {
    const list = [
      { id: 'head', title: '报告标题', meta: `SCL-${doc.meta.code || 'XXXX'} ${doc.meta.name}` },
      { id: 'description', title: '描述', meta: `${doc.report.description.length} 段` },
    ]
    if (isSpace) {
      list.push(
        { id: 'entry-exit', title: '入口与出口', meta: `${doc.report.entry.length + doc.report.exit.length} 段` },
        { id: 'phenomena', title: '超自然现象分布', meta: `${doc.report.phenomena.length} 项` },
        { id: 'entity-dist', title: '异常实体分布', meta: `${doc.report.entityDistribution.length} 项` },
        { id: 'containment', title: '特殊控制措施', meta: `${doc.report.containment.length} 段` },
      )
    } else {
      list.push(
        { id: 'containment', title: '特殊收容措施', meta: `${doc.report.containment.length} 段` },
        { id: 'output', title: '产出', meta: `${doc.report.output.pages.length} 个书页槽位` },
      )
    }
    doc.report.appendices.forEach((_, index) => list.push({ id: `appendix-${index}`, title: `附录 ${index + 1}`, meta: `附录#${doc.meta.code || 'XXXX'}-${index + 1}` }))
    doc.report.files.forEach((_, index) => list.push({ id: `file-${index}`, title: `文件 ${fileLabel(index)}`, meta: `文件#${doc.meta.code || 'XXXX'}-${fileLabel(index)}` }))
    if (doc.report.figures.length) list.push({ id: 'figures', title: '实体影像资料', meta: `${doc.report.figures.length} 张图片` })
    doc.report.attachments.forEach((_, index) => list.push({ id: `attachment-${index}`, title: `附件 ${index + 1}`, meta: `附件#${doc.meta.code || 'XXXX'}-${index + 1}` }))
    return list
  }
  function renderStructure() {
    $('#structureList').innerHTML = outlineEntries().map((item) => `<div class="ed-record"><button type="button" class="ed-record__main" data-locate="${item.id}"><span class="ed-record__title">${esc(item.title)}</span><span class="ed-record__meta">${esc(item.meta)}</span></button></div>`).join('')
  }
  function renderTagList() {
    const query = $('#tagSearch').value.trim().toLowerCase()
    const list = dps().map((point, index) => ({ point, index }))
      .filter(({ point }) => !query || `${point.key} ${point.get()}`.toLowerCase().includes(query))
    $('#tagList').innerHTML = list.map(({ point, index }) => {
      const key = shortcutKey(index)
      return `<div class="ed-record"><div class="ed-record__main"><span class="ed-record__title">${key ? `<span class="dp-key">${key}</span>` : ''}#${esc(point.key)}</span><span class="ed-record__meta">当前值：${esc(point.get())}</span></div><button type="button" class="ed-btn ed-btn--sm" data-insert-tag="${esc(point.key)}">插入${key ? ` Ctrl+${key}` : ''}</button></div>`
    }).join('') || '<div class="ed-empty">没有匹配的数据点。</div>'
  }
  function selectTab(id) {
    $$('.ed-tab').forEach((tab) => {
      const on = tab.id === `tab-${id}`
      tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1
      const pane = $(`#${tab.getAttribute('aria-controls')}`); if (pane) pane.hidden = !on
    })
    $('#app').dataset.tab = id; $('.ed-toolbar').hidden = id !== 'editor'
    if (id === 'attach') renderAttachments()
    if (id === 'version') renderVersions()
  }
  function setMode(next) {
    if (mode === next) return
    if (document.activeElement && paper.contains(document.activeElement)) document.activeElement.blur()
    mode = next; $('#app').dataset.mode = next
    $('#previewLabel').textContent = next === 'preview' ? '返回编辑' : '预览'
    $('#previewBtn').setAttribute('aria-pressed', String(next === 'preview'))
    setPanel(false); renderPaper(); renderPanel(); selectTab('editor')
  }
  function locateSection(id) {
    closeModal(); selectTab('editor')
    setTimeout(() => {
      const target = $(`[data-section="${id}"]`, paper); if (!target) return
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
      target.classList.add('is-focused'); setTimeout(() => target.classList.remove('is-focused'), 1400)
    }, 0)
  }
  function setPanel(open) {
    $('#app').dataset.panel = open ? 'open' : 'closed'
    $('#panelToggle').setAttribute('aria-expanded', String(open)); $('#scrim').setAttribute('aria-hidden', String(!open))
  }
  function openModal(id, trigger) {
    if (activeModal) closeModal(false)
    activeModal = $(`#${id}`); modalTrigger = trigger || document.activeElement; activeModal.hidden = false
    $('input, button, select, [tabindex="0"]', activeModal)?.focus()
  }
  function closeModal(returnFocus = true) {
    if (!activeModal) return
    activeModal.hidden = true; activeModal = null
    if (returnFocus && modalTrigger && document.contains(modalTrigger)) modalTrigger.focus()
    modalTrigger = null
  }
  function applySettings() {
    $('#app').dataset.grid = settings.grid ? 'on' : 'off'; $('#app').dataset.ops = settings.alwaysOps ? 'always' : 'auto'
    $('#settingAutosave').checked = settings.autosave; $('#settingGrid').checked = settings.grid; $('#settingOps').checked = settings.alwaysOps
    $('#tabNote').textContent = settings.autosave ? 'LOCAL DRAFT · AUTOSAVE ON' : 'LOCAL DRAFT · MANUAL SAVE'
  }
  function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); applySettings() }

  const findBlock = (id) => {
    for (const key of isSpace ? ['description', 'entry', 'exit', 'containment'] : ['description', 'containment']) {
      const found = doc.report[key].find((p) => p._id === id); if (found) return found
    }
    for (const key of ['appendices', 'files', 'attachments']) {
      for (const item of doc.report[key]) { const found = item.body.find((p) => p._id === id); if (found) return found }
    }
    return null
  }
  function syncBodyState(body) {
    if (!body) return
    if (body.classList.contains('named-item__desc')) {
      const index = Number(body.closest('.named-item').dataset.namedIndex)
      doc.report[body.dataset.namedDesc][index].desc = sanitizeAnomalyHtml(body.innerHTML)
      return
    }
    const holder = body.closest('.blk')
    const id = holder?.dataset.id
    if (id) { const paragraph = findBlock(id); if (paragraph) paragraph.html = sanitizeAnomalyHtml(body.innerHTML); return }
    if (body.dataset.para && (plain(body.innerHTML).trim() || body.querySelector('.ed-tag'))) {
      const paragraph = { _id: uid(), html: sanitizeAnomalyHtml(body.innerHTML) }
      doc.report[body.dataset.para].push(paragraph)
      body.removeAttribute('data-para'); holder.dataset.id = paragraph._id
    }
  }
  function syncActive() {
    if (document.activeElement?.classList?.contains('blk__body') || document.activeElement?.classList?.contains('named-item__desc')) syncBodyState(document.activeElement)
  }
  function markDirty() {
    dirty = true; notifyDirty(); $('#statusDot').classList.add('is-dirty')
    if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null }
    if (!settings.autosave) { $('#statusText').textContent = '有未写入档案的修改'; return }
    $('#statusText').textContent = '等待保存到本地…'
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null
      try { persist(true); $('#statusText').textContent = '已保存到本地 · 尚未写入档案' }
      catch (error) { $('#statusText').textContent = `本地保存失败：${error.message}` }
    }, 1000)
  }

  function rememberOldImage(url) { if (url?.startsWith('/art/') && !doc._removedUrls.includes(url)) doc._removedUrls.push(url) }
  function moveItem(list, from, to) {
    if (to < 0 || to >= list.length) return
    const [item] = list.splice(from, 1); list.splice(to, 0, item)
  }

  function bindEditing() {
    listen(paper, 'focusin', (event) => { const body = event.target.closest?.('.blk__body, .named-item__desc'); if (body && mode === 'edit') { lastFocus = body; rememberSelection() } })
    listen(paper, 'mouseup', () => { if (mode === 'edit') rememberSelection() })
    listen(paper, 'keyup', () => { if (mode === 'edit') rememberSelection() })
    listen(paper, 'input', (event) => {
      const target = event.target
      const body = target.closest?.('.blk__body')
      if (body) { syncBodyState(body); markDirty(); updateStats(); queueRepaginate(); return }
      if (target.dataset.namedName) {
        const index = Number(target.closest('.named-item').dataset.namedIndex)
        const kind = target.dataset.namedName
        doc.report[kind][index].name = target.value
        if (kind === 'entityDistribution' && doc.report[kind][index].code) syncDP(`名称 · ${doc.report[kind][index].code}`)
        else { markDirty(); queueRepaginate() }
        return
      }
      if (target.dataset.namedCode) {
        const index = Number(target.closest('.named-item').dataset.namedIndex)
        doc.report[target.dataset.namedCode][index].code = target.value
        markDirty(); queueRepaginate(); renderPanel(); renderMeta(); return
      }
      const namedDesc = target.closest?.('[data-named-desc]')
      if (namedDesc) {
        const index = Number(namedDesc.closest('.named-item').dataset.namedIndex)
        doc.report[namedDesc.dataset.namedDesc][index].desc = sanitizeAnomalyHtml(namedDesc.innerHTML)
        markDirty(); updateStats(); queueRepaginate(); return
      }
      if (target.dataset.figCap !== undefined) { doc.report.figures[Number(target.dataset.figCap)].caption = target.value; markDirty() }
      else if (target.dataset.out) { doc.report.output[target.dataset.out] = target.value; syncDP(OUT_DP[target.dataset.out], { fromPanel: true }) }
      else if (target.dataset.page !== undefined) { doc.report.output.pages[Number(target.dataset.page)] = target.value; syncDP('异常实体书页', { fromPanel: true }) }
      else if (target.dataset.apxSrc !== undefined) { doc.report.appendices[Number(target.dataset.apxSrc)].source = target.value; markDirty() }
      else if (target.dataset.fileSrc !== undefined) { doc.report.files[Number(target.dataset.fileSrc)].source = target.value; markDirty() }
    })
    listen(paper, 'load', (event) => { if (event.target?.tagName === 'IMG') repaginate(false) }, true)
  }

  function bindStructure() {
    listen(paper, 'click', (event) => {
      if (mode !== 'edit') return
      const dp = event.target.closest('.dp')
      if (dp) { event.preventDefault(); if (dp.classList.contains('dp--level')) openLevelPopover(dp); else inlineEditDP(dp); return }
      const tag = event.target.closest('.ed-tag')
      if (tag) {
        event.preventDefault()
        $$('.ed-tag.is-selected', paper).forEach((item) => item.classList.remove('is-selected'))
        tag.classList.add('is-selected')
        const range = document.createRange(); range.selectNode(tag)
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range)
        return
      }
      $$('.ed-tag.is-selected', paper).forEach((item) => item.classList.remove('is-selected'))
      const button = event.target.closest('button'); if (!button) return
      const data = button.dataset
      if (data.addNamed) {
        doc.report[data.addNamed].push(data.addNamed === 'entityDistribution' ? { code: '', name: '', desc: '' } : { name: '', desc: '' })
        markDirty(); renderPaper({ named: { kind: data.addNamed, index: doc.report[data.addNamed].length - 1 } })
        if (data.addNamed === 'entityDistribution') renderPanel()
        return
      }
      if (data.namedUp || data.namedDown || data.namedDel) {
        const kind = data.namedUp || data.namedDown || data.namedDel
        const index = Number(button.closest('.named-item').dataset.namedIndex)
        if (data.namedDel) doc.report[kind].splice(index, 1)
        else moveItem(doc.report[kind], index, index + (data.namedUp ? -1 : 1))
        markDirty(); renderPaper()
        if (kind === 'entityDistribution') renderPanel()
        return
      }
      if (data.figUp !== undefined || data.figDown !== undefined) {
        const from = Number(data.figUp ?? data.figDown); moveItem(doc.report.figures, from, from + (data.figUp !== undefined ? -1 : 1)); markDirty(); renderPaper(); renderPanel(); return
      }
      if (data.delFig !== undefined) { const [removed] = doc.report.figures.splice(Number(data.delFig), 1); rememberOldImage(removed?.url); markDirty(); renderPaper(); renderPanel(); return }
      if (data.delPage !== undefined) { doc.report.output.pages.splice(Number(data.delPage), 1); markDirty(); renderPaper(); syncDP('异常实体书页'); return }
      if (data.addPage !== undefined) { if (doc.report.output.pages.length < 9) { const index = doc.report.output.pages.length; doc.report.output.pages.push(''); markDirty(); renderPaper({ page: index }) } return }
      if (data.delApx !== undefined) { doc.report.appendices.splice(Number(data.delApx), 1); markDirty(); renderPaper(); renderPanel(); return }
      if (data.delFile !== undefined) { doc.report.files.splice(Number(data.delFile), 1); markDirty(); renderPaper(); renderPanel(); return }
      if (data.delAtt !== undefined) { doc.report.attachments.splice(Number(data.delAtt), 1); markDirty(); renderPaper(); renderPanel(); return }
      if (data.addSub) {
        const id = uid()
        if (data.addSub === 'appendix') doc.report.appendices.push({ source: '', body: [{ _id: id, html: '' }] })
        else if (data.addSub === 'file') doc.report.files.push({ source: '', quoted: false, body: [{ _id: id, html: '' }] })
        else doc.report.attachments.push({ body: [{ _id: id, html: '' }] })
        markDirty(); renderPaper({ block: id }); renderPanel(); return
      }
      if (data.add) { const id = uid(); doc.report[data.add].push({ _id: id, html: '' }); markDirty(); renderPaper({ block: id }); return }
      if (data.addApx !== undefined || data.addFile !== undefined || data.addAtt !== undefined) {
        const id = uid()
        const key = data.addApx !== undefined ? 'appendices' : data.addFile !== undefined ? 'files' : 'attachments'
        const index = Number(data.addApx ?? data.addFile ?? data.addAtt)
        doc.report[key][index].body.push({ _id: id, html: '' }); markDirty(); renderPaper({ block: id }); return
      }
      if (data.op) {
        const id = button.closest('.blk')?.dataset.id
        for (const key of ['description', 'containment']) {
          const index = doc.report[key].findIndex((p) => p._id === id)
          if (index >= 0) {
            if (data.op === 'del') doc.report[key].splice(index, 1)
            else moveItem(doc.report[key], index, index + (data.op === 'up' ? -1 : 1))
            markDirty(); renderPaper(); return
          }
        }
        for (const key of ['appendices', 'files', 'attachments']) {
          for (const item of doc.report[key]) {
            const index = item.body.findIndex((p) => p._id === id)
            if (index >= 0) {
              if (data.op === 'del') item.body.splice(index, 1)
              else moveItem(item.body, index, index + (data.op === 'up' ? -1 : 1))
              markDirty(); renderPaper(); return
            }
          }
        }
      }
    })
    listen(paper, 'keydown', (event) => {
      if (event.key !== 'Backspace' && event.key !== 'Delete') return
      let target = $('.ed-tag.is-selected', paper)
      const selection = window.getSelection()
      if (!target && selection.rangeCount) {
        const range = selection.getRangeAt(0)
        if (range.collapsed) {
          const container = range.startContainer
          const offset = range.startOffset
          const skipSpace = (node, backwards) => {
            while (node?.nodeType === Node.TEXT_NODE && !node.nodeValue.trim()) node = backwards ? node.previousSibling : node.nextSibling
            return node
          }
          target = event.key === 'Backspace'
            ? skipSpace(container.nodeType === Node.TEXT_NODE ? (offset === 0 ? container.previousSibling : null) : container.childNodes[offset - 1], true)
            : skipSpace(container.nodeType === Node.TEXT_NODE ? (offset === container.nodeValue.length ? container.nextSibling : null) : container.childNodes[offset], false)
          if (!target?.classList?.contains('ed-tag')) target = null
        }
      }
      if (!target) return
      event.preventDefault()
      const body = target.closest('.blk__body, .named-item__desc')
      target.remove()
      $$('.ed-tag.is-selected', paper).forEach((item) => item.classList.remove('is-selected'))
      if (body) { syncBodyState(body); markDirty(); updateStats(); queueRepaginate() }
    })
    listen(paper, 'change', (event) => {
      const target = event.target
      if (target.dataset.floor !== undefined) { setFloor(target.value); syncDP('分配地'); renderPaper(); return }
      if (target.dataset.fileQuoted !== undefined) { doc.report.files[Number(target.dataset.fileQuoted)].quoted = target.checked; markDirty(); renderPaper() }
      if (target.dataset.replaceFig !== undefined || target.dataset.addFig !== undefined) {
        const file = target.files?.[0]; if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          if (target.dataset.replaceFig !== undefined) {
            const figure = doc.report.figures[Number(target.dataset.replaceFig)]; rememberOldImage(figure.url); figure.url = reader.result
            markDirty(); renderPaper(); renderPanel()
          } else {
            doc.report.figures.push({ caption: '', url: reader.result }); markDirty(); renderPaper({ figure: doc.report.figures.length - 1 }); renderPanel()
          }
        }
        reader.readAsDataURL(file)
      }
    })
  }

  function bindToolbar() {
    $$('.ed-toolbar button').forEach((button) => listen(button, 'mousedown', (event) => event.preventDefault()))
    $$('[data-cmd]').forEach((button) => listen(button, 'click', () => {
      if (!lastFocus || mode !== 'edit') return
      restoreSelection(lastFocus); document.execCommand(button.dataset.cmd, false, null)
      syncBodyState(lastFocus); rememberSelection(); markDirty(); updateStats(); queueRepaginate()
    }))
    listen($('#styleSel'), 'change', () => {
      if (!lastFocus || mode !== 'edit') return
      restoreSelection(lastFocus)
      const value = $('#styleSel').value
      document.execCommand('formatBlock', false, value === 'H3' ? 'H3' : value === 'blockquote' ? 'BLOCKQUOTE' : 'P')
      syncBodyState(lastFocus); rememberSelection(); markDirty(); queueRepaginate()
    })
    listen($('#linkBtn'), 'click', () => {
      if (!lastFocus || mode !== 'edit') return
      restoreSelection(lastFocus); const url = prompt('输入链接地址（http/https）：', 'https://')
      if (url) { document.execCommand('createLink', false, url); syncBodyState(lastFocus); rememberSelection(); markDirty(); queueRepaginate() }
    })
    listen($('#imgBtn'), 'click', () => $('[data-add-fig]')?.click())
    listen($('#tagBtn'), 'click', function () { if (mode !== 'edit') return; $('#tagSearch').value = ''; renderTagList(); openModal('tagModal', this); $('#tagSearch').focus() })
    listen($('#condBtn'), 'click', () => $('#addWarn').click())
    listen($('#previewBtn'), 'click', () => setMode(mode === 'edit' ? 'preview' : 'edit'))
    listen($('#printBtn'), 'click', () => { syncActive(); options.onPrint?.(clone(doc)) })
  }

  function bindPanel() {
    listen($('#pointList'), 'mousedown', (event) => { if (event.target.closest('[data-dpinsert],[data-dpedit]')) event.preventDefault() })
    listen($('#pointList'), 'click', (event) => {
      const insert = event.target.closest('[data-dpinsert]'); if (insert) { insertDP(insert.dataset.dpinsert); return }
      const edit = event.target.closest('[data-dpedit]'); if (edit) openLevelPopover(edit)
    })
    listen($('#pointList'), 'input', (event) => {
      const key = event.target.dataset.dpinput; const def = dpDef(key)
      if (def?.set) { def.set(event.target.value); syncDP(key, { fromPanel: true }) }
    })
    listen($('#warnList'), 'input', (event) => {
      if (event.target.dataset.warnSl !== undefined) { doc.report.warnings[Number(event.target.dataset.warnSl)].sl = Math.min(99, Math.max(1, Number(event.target.value) || 1)); markDirty(); renderPaper() }
    })
    listen($('#warnList'), 'change', (event) => {
      if (event.target.dataset.warnAnchor !== undefined) { doc.report.warnings[Number(event.target.dataset.warnAnchor)].anchor = event.target.value; markDirty(); renderPanel(); renderPaper() }
    })
    listen($('#warnList'), 'click', (event) => {
      const button = event.target.closest('[data-warn-del]'); if (!button) return
      doc.report.warnings.splice(Number(button.dataset.warnDel), 1); markDirty(); renderPanel(); renderPaper()
    })
    listen($('#addWarn'), 'click', () => {
      if (doc.report.warnings.length >= 6) return
      doc.report.warnings.push({ sl: 1, anchor: 'block:figure-main' }); markDirty(); renderPanel(); renderPaper()
    })
  }

  function applySaveResult(result) {
    doc.id = result.id
    if (result.document) doc = ensureDocument(result.document)
    if (result.storageKey && result.storageKey !== options.storageKey) {
      localStorage.removeItem(storageKey); localStorage.removeItem(versionsKey)
      storageKey = `${isSpace ? 'rtl-armarium-space' : 'rtl-armarium-entity'}-${result.storageKey}`
      versionsKey = `${storageKey}-versions`
      options.storageKey = result.storageKey
    }
    options.initialDocument = clone(doc)
    dirty = false; notifyDirty(); persist(false); snapshot(); renderAll()
    $('#statusDot').classList.remove('is-dirty'); $('#statusText').textContent = '已写入档案并生成版本'
  }

  function bindSave() {
    listen($('#saveBtn'), 'click', async () => {
      if (saving) return
      syncActive(); saving = true; $('#saveBtn').disabled = true; $('#saveBtn .ed-btn__label').textContent = '保存中…'
      try { applySaveResult(await options.onSave(clone(doc))) }
      catch (error) { $('#statusText').textContent = `保存失败：${error.message}`; toast(`保存失败：${error.message}`) }
      finally { saving = false; $('#saveBtn').disabled = false; $('#saveBtn .ed-btn__label').textContent = '保存' }
    })
    listen($('#exportBtn'), 'click', async () => {
      if (saving) return
      syncActive(); saving = true; $('#exportBtn').disabled = true
      try { applySaveResult(await options.onExport(clone(doc))) }
      catch (error) { $('#statusText').textContent = `导出失败：${error.message}`; toast(`导出失败：${error.message}`) }
      finally { saving = false; $('#exportBtn').disabled = false }
    })
    listen($('#resetBtn'), 'click', () => {
      if (!confirm('放弃本地未写入档案的草稿，恢复为服务器中的版本？')) return
      if (autosaveTimer) clearTimeout(autosaveTimer)
      localStorage.removeItem(storageKey); doc = ensureDocument(options.initialDocument); dirty = false; notifyDirty(); renderAll(); selectTab('editor')
      $('#statusDot').classList.remove('is-dirty'); $('#statusText').textContent = '已恢复服务器版本'
    })
    listen($('#deleteBtn'), 'click', async () => {
      if (!confirm(doc.id ? `删除这份${isSpace ? '超自然空间' : '异常实体'}档案及其报告？此操作不可撤销。` : '删除这份尚未入档的草稿？')) return
      try { await options.onDelete?.(doc.id); localStorage.removeItem(storageKey); localStorage.removeItem(versionsKey) }
      catch (error) { toast(`删除失败：${error.message}`) }
    })
    listen($('#versionList'), 'click', (event) => {
      const button = event.target.closest('[data-restore-ver]'); if (!button) return
      const version = readVersions().find((item) => item.id === button.dataset.restoreVer)
      if (!version || !confirm('恢复这份完整快照？当前内容会被覆盖，并需要重新写入档案。')) return
      if (mode === 'preview') setMode('edit')
      doc = ensureDocument(version.doc); renderAll(); markDirty(); selectTab('editor')
    })
  }

  function bindTabs() {
    const tabs = $$('.ed-tab')
    tabs.forEach((tab) => {
      listen(tab, 'click', () => selectTab(tab.id.replace('tab-', '')))
      listen(tab, 'keydown', (event) => {
        const index = tabs.indexOf(tab)
        const target = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index - 1 + tabs.length) % tabs.length] : null
        if (target) { event.preventDefault(); target.focus(); selectTab(target.id.replace('tab-', '')) }
      })
    })
  }

  function bindChrome() {
    const moreBtn = $('#moreBtn')
    const moreMenu = $('#moreMenu')
    listen(moreBtn, 'click', () => { moreMenu.hidden = !moreMenu.hidden; moreBtn.setAttribute('aria-expanded', String(!moreMenu.hidden)) })
    listen(document, 'click', (event) => { if (!event.target.closest('.ed-menuwrap')) { moreMenu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false') } })
    listen($('#navEdit'), 'click', () => { if (mode === 'preview') setMode('edit'); selectTab('editor') })
    listen($('#navStructure'), 'click', function () { renderStructure(); openModal('structureModal', this) })
    listen($('#navTags'), 'click', function () { if (mode === 'preview') setMode('edit'); $('#tagSearch').value = ''; renderTagList(); openModal('tagModal', this); $('#tagSearch').focus() })
    listen($('#navSettings'), 'click', function () { openModal('settingsModal', this) })
    listen($('#panelToggle'), 'click', () => { setPanel(true); $('#panelClose').focus() })
    listen($('#panelClose'), 'click', () => { setPanel(false); $('#panelToggle').focus() })
    listen($('#scrim'), 'click', () => { setPanel(false); $('#panelToggle').focus() })
    $$('.ed-sec__head').forEach((head) => listen(head, 'click', () => {
      const expanded = head.getAttribute('aria-expanded') === 'true'; head.setAttribute('aria-expanded', String(!expanded))
      const body = $(`#${head.getAttribute('aria-controls')}`); if (body) body.hidden = expanded
    }))
    listen(document, 'click', (event) => {
      const locate = event.target.closest('[data-locate]'); if (locate) { locateSection(locate.dataset.locate); return }
      const insert = event.target.closest('[data-insert-tag]'); if (insert) { closeModal(false); insertDP(insert.dataset.insertTag); return }
      if (event.target.closest('[data-close-modal]')) { closeModal(); return }
      if (event.target.classList?.contains('export-modal')) closeModal()
    })
    listen(document, 'mousedown', (event) => {
      if (!pop.hidden && !pop.contains(event.target) && !event.target.closest?.('.dp--level') && event.target.id !== 'metaLevel') pop.hidden = true
    })
    listen($('#tagSearch'), 'input', renderTagList)
    listen($('#settingAutosave'), 'change', function () { settings.autosave = this.checked; saveSettings(); if (dirty) markDirty() })
    listen($('#settingGrid'), 'change', function () { settings.grid = this.checked; saveSettings() })
    listen($('#settingOps'), 'change', function () { settings.alwaysOps = this.checked; saveSettings() })
    listen($('#docTitle'), 'dblclick', () => {
      if (mode !== 'edit') return
      const title = $('#docTitle'); const input = document.createElement('input'); input.value = doc.meta.name; input.className = 'title-edit'
      input.addEventListener('blur', () => { const value = input.value.trim(); if (value) { doc.meta.name = value; syncDP(NAME_KEY) } else renderMeta() })
      input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); if (event.key === 'Escape') { input.value = doc.meta.name; input.blur() } })
      title.textContent = ''; title.appendChild(input); input.focus(); input.select()
    })
    listen($('#metaLevel'), 'click', function () { if (mode === 'edit') openLevelPopover(this) })
    listen($('#metaCode'), 'click', function () { if (mode === 'edit') inlineEditDP(this) })
    listen($('#metaStatus'), 'click', function () { if (mode === 'edit') openStatusPopover(this) })
    listen(document, 'keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); $('#saveBtn').click(); return }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && /^[0-9]$/.test(event.key)) {
        if (mode === 'edit' && !activeModal) {
          const index = event.key === '0' ? 9 : Number(event.key) - 1
          const point = dps()[index]
          if (point) { event.preventDefault(); insertDP(point.key) }
        }
        return
      }
      if (activeModal) {
        if (event.key === 'Escape') { event.preventDefault(); closeModal(); return }
        if (event.key === 'Tab') {
          const focusable = $$('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]', activeModal).filter((el) => el.offsetParent !== null)
          if (!focusable.length) return
          const first = focusable[0]; const last = focusable[focusable.length - 1]
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
        }
        return
      }
      if (event.key === 'Escape') {
        pop.hidden = true; moreMenu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false')
        if ($('#app').dataset.panel === 'open') { setPanel(false); $('#panelToggle').focus() }
      }
    })
    listen(window, 'resize', () => { if (window.innerWidth > 1080) setPanel(false); queueRepaginate() })
  }

  function renderAll() { renderMeta(); renderPanel(); renderPaper(); renderVersions() }
  applySettings(); renderAll(); bindEditing(); bindStructure(); bindToolbar(); bindPanel(); bindSave(); bindTabs(); bindChrome(); selectTab('editor')
  if (restoredLocal) { $('#statusText').textContent = '已恢复本地未入档草稿'; notifyDirty() }
  if (document.fonts?.ready) document.fonts.ready.then(() => repaginate(false))
  listen(window, 'beforeunload', (event) => { if (!dirty || saving) return; event.preventDefault(); event.returnValue = '' })

  return {
    getDocument() { syncActive(); return clone(doc) },
    replaceDocument(next) { doc = ensureDocument(next); renderAll() },
    destroy() { if (repagTimer) clearTimeout(repagTimer); if (autosaveTimer) clearTimeout(autosaveTimer); abort.abort(); pop.remove() },
  }
}
