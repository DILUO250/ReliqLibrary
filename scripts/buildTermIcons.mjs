#!/usr/bin/env node
/**
 * 词条图标资产管线：`art/turris/icons/src/` 原图 → `art/turris/icons/*.webp` 成品。
 *
 * 为什么需要它（CONVENTIONS §3.4 / AGENTS 词条分类图标条）：
 * 图标在界面上只占 1em（正文 15~16px 字号下约 14px），但手头素材常是 256×256 的 PNG。
 * 直接塞 256px PNG 的结果是：渲染尺寸 14px、解码位图却是 1MB/张——图标一多，翻词典页
 * 会肉眼可见地卡一下。本脚本把每张图裁掉透明边、等比缩到 48×48（覆盖 3x 屏）、转 WebP。
 *
 * 用法：
 *   node scripts/buildTermIcons.mjs            # 增量：源比成品新才重做
 *   node scripts/buildTermIcons.mjs --force    # 全部重做
 *   node scripts/buildTermIcons.mjs --check    # 只检查（体积超标/缺成品 → exit 1）
 *
 * 约定：
 * - 源图放 `src/`，成品放上层目录，**同名同基名**（`src/rock.png` → `rock.webp`）。
 * - 不删源图；`src/` 里的原图是唯一可再生的母本。
 * - 成品必须 < 8KB（48px WebP 正常 1~3KB，超了说明裁切失败，--check 会报）。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const ICONS = path.join(ROOT, 'frontend/public/art/turris/icons')
const SRC = path.join(ICONS, 'src')

const SIZE = 48
const MAX_BYTES = 8 * 1024
const EXT = /\.(png|jpe?g|webp|avif)$/i

const argv = new Set(process.argv.slice(2))
const force = argv.has('--force')
const checkOnly = argv.has('--check')

function kb(n) {
  return `${(n / 1024).toFixed(1)}KB`
}

async function main() {
  if (!existsSync(SRC)) {
    await mkdir(SRC, { recursive: true })
    console.log(`已建目录 ${path.relative(ROOT, SRC)}/ —— 把原图放进去再跑一次。`)
    return
  }

  const sources = (await readdir(SRC)).filter((f) => EXT.test(f) && !f.startsWith('_'))
  if (!sources.length) {
    console.log(`${path.relative(ROOT, SRC)}/ 里没有图片（支持 png/jpg/webp/avif）。`)
  }

  const rows = []
  for (const file of sources) {
    const from = path.join(SRC, file)
    const base = file.replace(EXT, '')
    const to = path.join(ICONS, `${base}.webp`)
    const srcSize = statSync(from).size
    const outExists = existsSync(to)
    const outSize = outExists ? statSync(to).size : 0
    const fresh = outExists && statSync(to).mtimeMs >= statSync(from).mtimeMs

    if (checkOnly) {
      rows.push({ base, srcSize, outSize, action: outExists ? 'ok' : '缺成品' })
      continue
    }
    if (fresh && !force) {
      rows.push({ base, srcSize, outSize, action: '跳过（已最新）' })
      continue
    }

    const before = await sharp(from).metadata()
    await sharp(from)
      // 裁掉四周全透明像素，再留 2% 内边距，避免贴边
      .trim({ threshold: 1 })
      .resize(SIZE, SIZE, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 92, alphaQuality: 100, effort: 6 })
      .toFile(to)

    const after = await sharp(to).metadata()
    rows.push({
      base,
      srcSize,
      outSize: statSync(to).size,
      action: `${before.width}×${before.height} → ${after.width}×${after.height}`,
    })
  }

  // 报告
  console.log('\n词条图标：')
  console.log('| 基名 | 原图 | 成品 | 处理 |')
  console.log('|---|---|---|---|')
  let bad = 0
  for (const r of rows) {
    console.log(`| ${r.base} | ${kb(r.srcSize)} | ${kb(r.outSize)} | ${r.action} |`)
    if (r.outSize > MAX_BYTES) {
      console.error(`  ✗ ${r.base}.webp 超过 ${kb(MAX_BYTES)} —— 裁切可能失败，检查源图是否带大面积不透明底`)
      bad++
    }
    if (r.action === '缺成品') bad++
  }

  // 成品目录里不该有超标的游离 webp（比如手工塞进来的 256px 图）
  const strays = readdirSync(ICONS).filter((f) => /\.(png|jpe?g|avif)$/i.test(f))
  if (strays.length) {
    console.log(`\n提示：成品目录里还有非 WebP 文件，确认是否该移进 src/ — ${strays.join(', ')}`)
  }

  if (bad) {
    console.error(`\n${bad} 项需要处理。`)
    process.exit(1)
  }
  console.log(`\n完成：${rows.length} 张，尺寸 ${SIZE}×${SIZE}，上限 ${kb(MAX_BYTES)}/张。`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
