import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = path.resolve(ROOT, '../draft/16.5-一级卡牌材质母版/assets')
const TARGET = path.join(ROOT, 'frontend/public/art/turris/card-materials')
const SHARED_SVG = ['cotton-fiber.svg', 'twill-weave.svg', 'velvet-nap.svg', 'brushed-metal.svg', 'paper-grain.svg', 'bookcloth.svg']

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'surface-trials' || entry.name === 'backup') continue
      files.push(...await walk(full))
    } else if (entry.isFile() && entry.name.endsWith('.png')) files.push(full)
  }
  return files
}

const files = await walk(path.join(SOURCE, 'materials'))
let sourceBytes = 0
let outputBytes = 0
for (const file of files) {
  const relative = path.relative(path.join(SOURCE, 'materials'), file).replace(/\.png$/i, '.webp')
  const output = path.join(TARGET, relative)
  await mkdir(path.dirname(output), { recursive: true })
  const inputStat = await stat(file)
  const existing = await stat(output).catch(() => null)
  if (!existing || existing.mtimeMs < inputStat.mtimeMs) {
    await sharp(file).webp({ quality: 88, effort: 5 }).toFile(output)
  }
  sourceBytes += inputStat.size
  outputBytes += (await stat(output)).size
}
for (const name of SHARED_SVG) {
  const output = path.join(TARGET, 'shared', name)
  await mkdir(path.dirname(output), { recursive: true })
  await writeFile(output, await readFile(path.join(SOURCE, name)))
}
const mib = (bytes) => (bytes / 1024 / 1024).toFixed(2)
console.log(`[card-materials] ${files.length} PNG → WebP：${mib(sourceBytes)} MiB → ${mib(outputBytes)} MiB；${SHARED_SVG.length} 个共享 SVG 已复制。`)
