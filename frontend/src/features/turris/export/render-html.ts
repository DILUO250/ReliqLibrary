/**
 * 文档模型 → HTML 渲染（**当前未启用，保留备用**）。
 *
 * 2026-12 决议：导出只出 Markdown（传阅时双击就能读，也能当纯文本看）。
 * 这个富文本渲染器不做默认产物的原因：HTML 单文件虽然带颜色和字号，
 * 但每份都内嵌 CSS，全量包体积从 1.9MB 涨到 ~7MB，且纯文本阅读场景完全用不上。
 * 需要时把它接回 `index.ts` 的 `build*Entries`（`pageHtml` / `renderCollectionHtml` 可直接用）。
 *
 * 版式：浅色档案纸（打印零损耗）+ 深红/金点缀（沿用迎书楼的视觉语言）。
 * 所有文本一律 `esc()` 转义，杜绝内容里的 `<` 破坏结构。
 */
import type { DocCard, DocEntry, DocPage, DocSection, DocTable, LibDoc } from './model'

export function esc(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 把 `**粗**` / `` `代码` `` 这类行内标记转成 HTML（模型里只用到这两种）。 */
function inline(text: string): string {
  const safe = esc(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
  return safe
}

/** 全文档共用的样式表（单文件自包含，不外链字体）。 */
export const DOC_CSS = `
:root {
  --paper: #fbf8f3;
  --paper-2: #f4ede1;
  --ink: #2b2118;
  --ink-dim: #6b5b48;
  --ink-faint: #948570;
  --line: #ddd0ba;
  --line-soft: #eae0cf;
  --red: #8f2f24;
  --red-bright: #b4402f;
  --gold: #a8843f;
  --serif: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", Georgia, serif;
  --sans: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  --mono: "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0; padding: 3rem 1.25rem 6rem;
  background: var(--paper);
  background-image: radial-gradient(circle at 12% 0%, rgba(168,132,63,.06), transparent 42%),
                    radial-gradient(circle at 88% 100%, rgba(143,47,36,.05), transparent 46%);
  color: var(--ink); font-family: var(--serif); font-size: 15.5px; line-height: 1.95;
}
.doc { max-width: 60rem; margin: 0 auto; }
.doc-title {
  margin: 0 0 .35rem; font: 600 2.1rem/1.35 var(--serif); letter-spacing: .04em; color: var(--ink);
}
.doc-sub { margin: 0 0 .6rem; color: var(--red); font: .72rem var(--sans); letter-spacing: .22em; text-transform: uppercase; }
.doc-meta { margin: 0 0 2.5rem; padding-bottom: 1.1rem; border-bottom: 2px solid var(--red);
  color: var(--ink-faint); font: .74rem var(--sans); letter-spacing: .04em; }
.doc-index { margin: 0 0 3rem; padding: 1rem 1.25rem; border: 1px solid var(--line); background: var(--paper-2); }
.doc-index h2 { margin: 0 0 .6rem; font: 600 .8rem var(--sans); letter-spacing: .18em; color: var(--ink-dim); text-transform: uppercase; }
.doc-index ol { margin: 0; padding-left: 1.4rem; columns: 2; column-gap: 2.5rem; }
.doc-index li { font-size: .84rem; line-height: 1.9; break-inside: avoid; }
.doc-index a { color: var(--ink-dim); text-decoration: none; border-bottom: 1px dotted var(--line); }
.doc-index a:hover { color: var(--red); border-bottom-color: var(--red); }

/* ── 书页（一个单位 / 一个形态） ── */
.page { margin: 0 0 3.5rem; padding: 0 0 2.5rem; border-bottom: 1px solid var(--line); }
.page:last-child { border-bottom: none; }
.page-head { display: flex; align-items: baseline; gap: 1rem; margin: 0 0 1.4rem; }
.page-index {
  flex: none; padding: .1rem .55rem; border: 1px solid var(--red); color: var(--red);
  font: 600 .85rem var(--sans); letter-spacing: .16em;
}
.page-title { margin: 0; font: 600 1.5rem/1.4 var(--serif); letter-spacing: .03em; }
.page-form { margin: .3rem 0 0; color: var(--ink-faint); font: .74rem var(--sans); letter-spacing: .1em; }

/* ── 表格（数值 / 抗性） ── */
.tables { display: flex; flex-wrap: wrap; gap: 1rem 2rem; margin: 0 0 1.1rem; }
.kv { border-collapse: collapse; font-family: var(--sans); }
.kv th, .kv td { padding: .42rem .85rem; text-align: center; border: 1px solid var(--line); font-size: .8rem; }
.kv thead th { background: var(--paper-2); color: var(--ink-dim); font-weight: 600; letter-spacing: .08em; }
.kv tbody th { background: var(--paper-2); color: var(--ink-dim); font-weight: 500; text-align: left; }
.kv tbody td { font-family: var(--mono); font-size: .82rem; color: var(--ink); }
.kv tbody tr:nth-child(even) td { background: rgba(168,132,63,.045); }

/* ── 元信息 ── */
.chips { display: flex; flex-wrap: wrap; gap: .45rem .5rem; margin: 0 0 1rem; }
.chip {
  display: inline-flex; align-items: center; gap: .4rem; padding: .22rem .62rem;
  border: 1px solid var(--line); background: var(--paper-2); font: .74rem var(--sans);
}
.chip b { color: var(--red); font-weight: 600; letter-spacing: .04em; }
.chip span { color: var(--ink-dim); }

.intro {
  margin: 0 0 1.6rem; padding: .7rem 1rem; border-left: 3px solid var(--gold);
  background: rgba(168,132,63,.05); color: var(--ink-dim); font-size: .88rem; line-height: 1.9;
}

/* ── 分区 ── */
.sec { margin: 2.2rem 0 0; }
.sec-title {
  display: flex; align-items: baseline; gap: .8rem; margin: 0 0 1.1rem; padding-left: .8rem;
  border-left: 4px solid var(--red); font: 600 1.05rem var(--serif); letter-spacing: .06em;
}
.sec-latin { color: var(--ink-faint); font: .62rem var(--sans); letter-spacing: .2em; text-transform: uppercase; }

/* ── 条目（被动 / 机制） ── */
.entry { margin: 0 0 1.5rem; padding: 0 0 0 .1rem; break-inside: avoid; }
.entry-head { display: flex; align-items: baseline; gap: .6rem; margin: 0 0 .45rem; }
.badge {
  flex: none; width: 1.55rem; height: 1.55rem; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--gold); border-radius: 50%; color: var(--gold);
  font: .78rem var(--sans); transform: translateY(.15rem);
}
.entry-name { font: 600 .98rem var(--serif); color: var(--ink); letter-spacing: .02em; }
.entry-meta { color: var(--ink-faint); font: .7rem var(--sans); letter-spacing: .06em; }
.entry-note {
  padding: .05rem .4rem; border: 1px solid var(--line); color: var(--ink-faint);
  font: .62rem var(--sans); letter-spacing: .1em;
}
.entry-lead { margin: 0 0 .4rem; padding-left: 2.15rem; color: var(--ink); font-size: .88rem; }
.entry-subs { margin: 0 0 .4rem; padding-left: 3.4rem; }
.entry-subs li { margin: .15rem 0; font-size: .86rem; color: var(--ink-dim); }
.entry-subs li::marker { color: var(--gold); }

/* ── 卡牌 ── */
.card {
  margin: 0 0 1.25rem; padding: .85rem 1rem .9rem 1.1rem;
  border: 1px solid var(--line); border-left: 3px solid var(--red);
  background: #fffdf9; break-inside: avoid;
}
.card-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: .55rem; margin: 0 0 .5rem; }
.card-name { font: 600 .96rem var(--serif); letter-spacing: .02em; }
.card-cost {
  padding: .05rem .45rem; border: 1px solid var(--gold); color: var(--gold);
  font: .72rem var(--mono); border-radius: 2px;
}
.card-type { color: var(--ink-faint); font: .74rem var(--sans); letter-spacing: .06em; }
.card-tags { display: flex; flex-wrap: wrap; gap: .3rem; margin: 0 0 .5rem; }
.card-tag { padding: .03rem .4rem; border: 1px solid var(--line); color: var(--ink-dim); font: .68rem var(--sans); }
.card-eff { margin: 0 0 .45rem; padding-left: 1.1rem; }
.card-eff li { margin: .12rem 0; font-size: .86rem; }
.card-dice { margin: 0; padding: 0; list-style: none; }
.card-dice li {
  display: flex; gap: .6rem; align-items: baseline; margin: .2rem 0; padding: .18rem .5rem;
  background: var(--paper-2); font-size: .82rem;
}
.card-dice b { flex: none; min-width: 6.2rem; color: var(--red); font: 600 .78rem var(--mono); letter-spacing: .02em; }
.card-dice span { color: var(--ink-dim); }

/* ── 风味 ── */
.flavor {
  margin: .55rem 0 0; padding: .1rem 0 .1rem .85rem; border-left: 2px solid var(--line);
  color: var(--ink-faint); font-size: .84rem; font-style: italic; line-height: 1.85;
}
.flavor::before { content: "🗨️ "; font-style: normal; }

/* ── 词典（术语 / 字段） ── */
.dict-sec { margin: 0 0 2.4rem; }
.dict-sec h2 {
  margin: 0 0 .9rem; padding-left: .8rem; border-left: 4px solid var(--red);
  font: 600 1.12rem var(--serif); letter-spacing: .06em;
}
.dict-sec .count { margin-left: .6rem; color: var(--ink-faint); font: .68rem var(--sans); letter-spacing: .1em; }
.term-row { display: flex; gap: .8rem; padding: .42rem 0; border-bottom: 1px dashed var(--line-soft); break-inside: avoid; }
.term-row:last-child { border-bottom: none; }
.term-name { flex: none; min-width: 10rem; max-width: 15rem; font-weight: 600; font-size: .88rem; color: var(--ink); }
.term-tags { flex: none; color: var(--ink-faint); font: .7rem var(--sans); letter-spacing: .04em; }
.term-desc { flex: 1; min-width: 12rem; color: var(--ink-dim); font-size: .85rem; }
.dict-group { margin: 1.4rem 0 0; color: var(--ink-dim); font: 600 .8rem var(--sans); letter-spacing: .14em; }
.field-row { margin: 0 0 1.4rem; padding: 0 0 0 .9rem; border-left: 3px solid var(--gold); break-inside: avoid; }
.field-name { font: 600 1rem var(--serif); letter-spacing: .04em; }
.field-name small { margin-left: .5rem; color: var(--ink-faint); font: .66rem var(--sans); letter-spacing: .1em; }
.field-note { margin: .35rem 0 0; font-size: .86rem; color: var(--ink-dim); }
.field-note b { color: var(--red); font-weight: 600; margin-right: .35rem; font-size: .74rem; letter-spacing: .08em; }

/* ── 打印 ── */
@page { size: A4; margin: 16mm 14mm; }
@media print {
  body { padding: 0; background: #fff; font-size: 10.5pt; }
  .doc { max-width: none; }
  .doc-index { display: none; }
  .page { break-before: page; border-bottom: none; }
  .page:first-of-type { break-before: auto; }
  .sec-title, .entry, .card, .term-row, .field-row, .kv { break-inside: avoid; }
  a { color: inherit; text-decoration: none; }
}
`

/** 完整 HTML 文档壳。 */
export function htmlDocument(opts: { title: string; subtitle?: string; meta?: string; index?: string; body: string }): string {
  const index = opts.index ? `<nav class="doc-index"><h2>目录</h2>${opts.index}</nav>` : ''
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
<style>${DOC_CSS}</style>
</head>
<body>
<main class="doc">
<h1 class="doc-title">${esc(opts.title)}</h1>
${opts.subtitle ? `<p class="doc-sub">${esc(opts.subtitle)}</p>` : ''}
${opts.meta ? `<p class="doc-meta">${esc(opts.meta)}</p>` : ''}
${index}
${opts.body}
</main>
</body>
</html>
`
}

function tableHtml(table: DocTable, withRowHead = false): string {
  if (!table.head.length || !table.rows.length) return ''
  const head = table.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')
  const rows = table.rows
    .map((row) => {
      const cells = row
        .map((cell, i) => (withRowHead && i === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`))
        .join('')
      return `<tr>${cells}</tr>`
    })
    .join('')
  return `<table class="kv"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`
}

export function entryHtml(entry: DocEntry): string {
  const meta = entry.meta ? `<span class="entry-meta">${esc(entry.meta)}</span>` : ''
  const note = entry.note ? `<span class="entry-note">${esc(entry.note)}</span>` : ''
  const lead = entry.lead ? `<p class="entry-lead">${inline(entry.lead)}</p>` : ''
  const subs = entry.subs.length
    ? `<ul class="entry-subs">${entry.subs.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`
    : ''
  const flavors = entry.flavors
    .map((f) => `<blockquote class="flavor">${f.split('\n').map((ln) => esc(ln.trim())).filter(Boolean).join('<br>')}</blockquote>`)
    .join('')
  return `<div class="entry">
<div class="entry-head"><span class="badge">${esc(entry.badge)}</span><span class="entry-name">${esc(entry.name || '—')}</span>${meta}${note}</div>
${lead}${subs}${flavors}
</div>`
}

export function cardHtml(card: DocCard): string {
  const tags = card.tags.length
    ? `<div class="card-tags">${card.tags.map((t) => `<span class="card-tag">${esc(t)}</span>`).join('')}</div>`
    : ''
  const hopeHtml = card.hope
    ? `<p class="field-note"><b>望</b>上限 ${esc(card.hope.count)} ｜ 消耗 ${esc(card.hope.cost)} ｜ 效果 ${esc(card.hope.effect)}</p>`
    : ''
  const eff = card.effects.length
    ? `<ul class="card-eff">${card.effects.map((e) => `<li>${inline(e).replace(/\n/g, '<br>')}</li>`).join('')}</ul>`
    : ''
  const dice = card.dice.length
    ? `<ul class="card-dice">${card.dice
        .map((die) => {
          // 结构化读取（QOL #17）：label / range / effects 直接来自模型字段，不再正则反解。
          const typeStr = [die.base, ...die.specials].filter(Boolean).join(' ')
          const label = esc(typeStr || '骰子')
          const range = esc(die.range)
          return `<li><b>${label}${range ? ` ${range}` : ''}</b><span>${esc(die.effects)}</span></li>`
        })
        .join('')}</ul>`
    : ''
  const flavors = card.flavors
    .map((f) => `<blockquote class="flavor">${f.split('\n').map((ln) => esc(ln.trim())).filter(Boolean).join('<br>')}</blockquote>`)
    .join('')
  return `<div class="card">
<div class="card-head">${card.badge ? `<span class="badge">${esc(card.badge)}</span>` : ''}<span class="card-name">${esc(card.name)}</span><span class="card-cost">${esc(card.cost)}</span>${card.type ? `<span class="card-type">${esc(card.type)}</span>` : ''}</div>
${tags}${hopeHtml}${eff}${dice}${flavors}
</div>`
}

export function sectionHtml(section: DocSection): string {
  const body = [
    ...section.entries.map(entryHtml),
    ...section.cards.map(cardHtml),
  ].join('\n')
  if (!body.trim()) return ''
  return `<section class="sec">
<h3 class="sec-title">${esc(section.title)}<span class="sec-latin">${esc(section.latin)}</span></h3>
${body}
</section>`
}

export function pageHtml(page: DocPage, anchor?: string): string {
  const tables = [tableHtml(page.stats), tableHtml(page.resist, true)].filter(Boolean).join('')
  const chips = page.meta.length
    ? `<div class="chips">${page.meta
        .map((m) => `<span class="chip"><b>${esc(m.label)}</b><span>${esc(m.value)}</span></span>`)
        .join('')}</div>`
    : ''
  const intro = page.intro ? `<p class="intro">${esc(page.intro)}</p>` : ''
  const sections = page.sections.map(sectionHtml).filter(Boolean).join('\n')
  return `<article class="page"${anchor ? ` id="${esc(anchor)}"` : ''}>
<header class="page-head"><span class="page-index">${esc(page.index)}</span><h2 class="page-title">${esc(page.title)}</h2></header>
<div class="tables">${tables}</div>
${chips}${intro}${sections}
</article>`
}

/** 馆员 → 完整 HTML 文档。 */
export function renderLibDocHtml(doc: LibDoc, opts: { title?: string; subtitle?: string; meta?: string } = {}): string {
  const body = doc.pages.map((p, i) => pageHtml(p, `p${i + 1}`)).join('\n')
  const extras = doc.extras.length
    ? `<section class="sec"><h3 class="sec-title">扩展字段<span class="sec-latin">EXTRA</span></h3><ul class="entry-subs">${doc.extras
        .map((e) => `<li><code>${esc(e.key)}</code>：${esc(e.value)}</li>`)
        .join('')}</ul></section>`
    : ''
  const index = doc.pages.length > 1
    ? `<ol>${doc.pages.map((p, i) => `<li><a href="#p${i + 1}">${esc(p.index)} ${esc(p.title)}</a></li>`).join('')}</ol>`
    : ''
  return htmlDocument({
    title: opts.title ?? `${doc.name}之页`,
    subtitle: opts.subtitle ?? 'RELIOUARIUM · TURRIS',
    meta: opts.meta,
    index,
    body: body + extras,
  })
}

/** 通用：把多段 HTML 装配成一份带索引的文档（楼层 / 词典共用）。 */
export function renderCollectionHtml(opts: {
  title: string
  subtitle?: string
  meta?: string
  entries: Array<{ anchor: string; label: string; html: string }>
  /** 目录最多列多少条（0 = 不生成目录）。 */
  indexLimit?: number
}): string {
  const body = opts.entries.map((e) => e.html).join('\n')
  const limit = opts.indexLimit ?? 0
  const index = limit > 0 && opts.entries.length
    ? `<ol>${opts.entries.slice(0, limit).map((e) => `<li><a href="#${esc(e.anchor)}">${esc(e.label)}</a></li>`).join('')}</ol>`
    : ''
  return htmlDocument({ title: opts.title, subtitle: opts.subtitle, meta: opts.meta, index, body })
}
