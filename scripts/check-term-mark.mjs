#!/usr/bin/env node
/**
 * 词条标记（emoji vs 自制图标）的**回归检查**——把「图标上下错位」变成可复现的数字。
 *
 * 背景：icon 标记是 1em 见方的空盒子（背景图），没有内容基线；emoji 是字形，有文本基线。
 * 两者的垂直对齐靠 `--rt-term-mark-icon-drop` 这一个 token 桥接，而它只跟字体度量有关。
 * 一旦有人改了字号、scale、主题 token、或把某处 `display` 换掉，图标就会整体偏移——
 * 这类问题肉眼不一定第一时间发现，改完也不确定是否「修好了」。
 *
 * 本脚本读**真实组件样式**（不是复制一份常量），在无头 Chrome 里渲染三个落点，
 * 用像素墨迹中心比较 emoji 与 icon，差值超过阈值即失败：
 *   ① 正文 TermSegs（inline-block + vertical-align）
 *   ② 悬浮面板 TermTipCard（flex + baseline）
 *   ③ 名字类 TermMarkIcon（详情大窗 20px / 机制行 12px）
 *
 * 用法：node scripts/check-term-mark.mjs [--verbose]
 * 退出码：0 = 通过；1 = 有场景超差（打印需要的 drop 值）；2 = 环境缺依赖
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const FE = path.join(ROOT, 'frontend/src')
const TOLERANCE = 1 // px（1x）。1x 渲染只有整数像素，亚像素位置靠抗锯齿表现，
// 因此 1px 就是这套体系的量化极限（2x/3x 屏上误差减半）。超过 1px 才是真的错位。

const verbose = process.argv.includes('--verbose')

function load(p) {
  return readFileSync(p, 'utf8')
}

/** 取 <style> 段（scoped 源文件里没有 data-v 属性，可直接注入） */
function styleOf(vuePath) {
  const src = load(vuePath)
  const out = []
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g
  let m
  while ((m = re.exec(src))) out.push(m[1])
  return out.join('\n')
}

const tokensCss = load(path.join(FE, 'app/styles/tokens.css'))
const segsCss = styleOf(path.join(FE, 'app/pages/utility/turris/terms/TermSegs.vue'))
const tipCss = styleOf(path.join(FE, 'app/pages/utility/turris/terms/TermTipCard.vue'))
const iconCss = styleOf(path.join(FE, 'app/pages/utility/turris/terms/TermMarkIcon.vue'))

/** 极简 PNG 解码（Chrome 截图是 RGBA） */
function decodePng(buf) {
  buf = Buffer.from(buf)
  let off = 8
  const idat = []
  let w = 0, h = 0, ct = 0, bd = 0, inter = 0
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; inter = data[12] }
    if (type === 'IDAT') idat.push(data)
    off += 12 + len
    if (type === 'IEND') break
  }
  if (bd !== 8 || inter !== 0) throw new Error('unsupported png')
  const ch = ct === 6 ? 4 : ct === 4 ? 2 : ct === 2 ? 3 : 1
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = w * ch
  const out = Buffer.alloc(h * stride)
  let pos = 0
  for (let y = 0; y < h; y++) {
    const f = raw[pos++]
    const line = raw.subarray(pos, pos + stride)
    pos += stride
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride)
    const cur = out.subarray(y * stride, (y + 1) * stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0
      const b = prev[x]
      const c = x >= ch ? prev[x - ch] : 0
      let v = line[x]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[x] = v & 255
    }
  }
  return { w, h, ch, data: out }
}

/** 在矩形内取 alpha>8 的墨迹中心（y 方向） */
function inkCenterY(png, x0, x1, y0, y1) {
  let minY = 1e9, maxY = -1
  for (let y = Math.max(0, y0); y < Math.min(png.h, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(png.w, x1); x++) {
      if (png.data[(y * png.w + x) * 4 + 3] > 8) {
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return maxY < 0 ? null : { center: (minY + maxY) / 2, top: minY, bottom: maxY, h: maxY - minY + 1 }
}

const ICON_ABS = path.join(ROOT, 'frontend/public/art/turris/icons/rock.webp')
const ICON_URL = existsSync(ICON_ABS)
  ? `data:image/webp;base64,${readFileSync(ICON_ABS).toString('base64')}`
  : null

function buildHtml() {
  // 每个场景拆成「emoji 行」和「icon 行」，但每行都带同一个汉字参照——
  // 比较的是「mark 相对本行汉字的偏移」，两行之间才有可比性（绝对坐标不同行没意义）。
  const row = (cls, wrap, markHtml, textId) =>
    `<div class="case ${cls}">${wrap}${markHtml}<span id="${textId}">岩</span>${wrap ? '</div>' : ''}</div>`

  return `<!doctype html><html><head><meta charset=utf-8><style>
${tokensCss}
${segsCss}
${tipCss}
${iconCss}
/* —— 检查用外壳：只提供真实站点的外层字体环境，不覆盖组件规则 —— */
body{font:16px/1.8 "Microsoft YaHei",sans-serif;margin:0;padding:16px;background:#fff;color:#111}
.case{padding:6px 0}
.case--body{font-size:16px;line-height:1.8}
.case--tip{font:16px/1.8 "Microsoft YaHei",sans-serif}
.case--name{font-size:20px;font-weight:700;line-height:1.3}
.case--name-sm{font-size:12px;font-weight:700;line-height:1.4}
</style></head><body>
<!-- ① 正文：TermSegs -->
${row('case--body', '', '<span id="b-emoji" class="rt-term__mark">🪨</span>', 'b-text-e')}
${row('case--body', '', `<span id="b-icon" class="rt-term__mark rt-term__mark--icon" style="background-image:url(${ICON_URL})"></span>`, 'b-text-i')}
<!-- ② 悬浮面板：TermTipCard -->
${row('case--tip', '<div class="term-tip__head">', '<span id="t-emoji" class="term-tip__mark term-tip__mark--emoji">🪨</span>', 't-text-e')}
${row('case--tip', '<div class="term-tip__head">', `<span id="t-icon" class="term-tip__mark term-tip__mark--icon" style="background-image:url(${ICON_URL})"></span>`, 't-text-i')}
<!-- ③ 名字类：TermMarkIcon（大窗 20px / 机制行 12px） -->
${row('case--name', '', '<span id="n-emoji" class="term-mark-ico">🪨</span>', 'n-text-e')}
${row('case--name', '', `<span id="n-icon" class="term-mark-ico term-mark-ico--icon" style="background-image:url(${ICON_URL})"></span>`, 'n-text-i')}
${row('case--name-sm', '', '<span id="s-emoji" class="term-mark-ico">🪨</span>', 's-text-e')}
${row('case--name-sm', '', `<span id="s-icon" class="term-mark-ico term-mark-ico--icon" style="background-image:url(${ICON_URL})"></span>`, 's-text-i')}
</body></html>`
}

async function main() {
  if (!ICON_URL) {
    console.error(`缺少图标成品：${path.relative(ROOT, ICON_ABS)}（先跑 npm run icons:build）`)
    process.exit(2)
  }
  let puppeteer
  try {
    puppeteer = (await import('puppeteer-core')).default
  } catch {
    console.error('缺少 puppeteer-core（npm i 后重试）')
    process.exit(2)
  }
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ]
  const executablePath = candidates.find((p) => existsSync(p))
  if (!executablePath) {
    console.error('未找到本机 Chrome/Edge，跳过检查。')
    process.exit(2)
  }

  const browser = await puppeteer.launch({ executablePath, headless: 'new', args: ['--no-sandbox', '--font-render-hinting=none'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 520, height: 620, deviceScaleFactor: 1 })
  await page.setContent(buildHtml(), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 350))

  const boxes = await page.evaluate(() => {
    const out = {}
    for (const el of document.querySelectorAll('[id]')) {
      const r = el.getBoundingClientRect()
      out[el.id] = { x: r.left, y: r.top, w: r.width, h: r.height }
    }
    return out
  })

  const shot = decodePng(await page.screenshot({ omitBackground: false }))
  await browser.close()

  const ink = (id) => {
    const b = boxes[id]
    if (!b) return null
    // 墨迹可能溢出盒（emoji 字形比盒高），左右各放宽 6px、上下放宽 8px
    return inkCenterY(shot, Math.round(b.x - 6), Math.round(b.x + b.w + 6), Math.round(b.y - 8), Math.round(b.y + b.h + 8))
  }

  const pairs = [
    ['正文 TermSegs', 'b-emoji', 'b-text-e', 'b-icon', 'b-text-i'],
    ['悬浮面板 TermTipCard', 't-emoji', 't-text-e', 't-icon', 't-text-i'],
    ['名字类 TermMarkIcon 20px', 'n-emoji', 'n-text-e', 'n-icon', 'n-text-i'],
    ['名字类 TermMarkIcon 12px', 's-emoji', 's-text-e', 's-icon', 's-text-i'],
  ]

  console.log('词条标记对齐检查（1x 像素，mark 相对同行汉字的偏移）\n')
  let failed = 0
  for (const [label, eId, eTextId, iId, iTextId] of pairs) {
    const em = ink(eId), et = ink(eTextId)
    const im = ink(iId), it = ink(iTextId)
    if (!em || !et || !im || !it) {
      console.log(`  ? ${label}：取不到墨迹（元素未渲染）`)
      failed++
      continue
    }
    const emojiOffset = em.center - et.center
    const iconOffset = im.center - it.center
    const diff = +(iconOffset - emojiOffset).toFixed(2)
    const ok = Math.abs(diff) <= TOLERANCE
    console.log(
      `  ${ok ? '✓' : '✗'} ${label.padEnd(24)} emoji 偏移 ${emojiOffset.toFixed(2)} / icon 偏移 ${iconOffset.toFixed(2)} → 差 ${diff}px（容差 ±${TOLERANCE}）`,
    )
    if (verbose) console.log(`      emoji 墨迹 ${em.top}..${em.bottom} | icon 墨迹 ${im.top}..${im.bottom}`)
    if (!ok) {
      // diff 为负 = 图标偏高 → 增大 drop；为正 = 偏低 → 减小 drop
      console.log(
        `      → 需要把 --rt-term-mark-icon-drop ${diff < 0 ? '调大' : '调小'}约 ${(Math.abs(diff) / (label.includes('20px') ? 20 : label.includes('12px') ? 12 : 14)).toFixed(3)}em`,
      )
      failed++
    }
  }

  console.log('')
  if (failed) {
    console.error(`${failed} 个场景超差。`)
    process.exit(1)
  }
  console.log('全部通过：图标与 emoji 的垂直位置一致。')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
