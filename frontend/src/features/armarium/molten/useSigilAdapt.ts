import { onBeforeUnmount, onMounted, ref, type CSSProperties } from 'vue'

/**
 * 双徽记自动配色（A 方案落地）。
 *
 * 老版徽记 SVG 是为纯深色底设计的，直接迁移到可换肤的新版会「水土不服」。
 * 这里不用浅色/深色两套固定名单，而是按 WCAG 相对亮度 + 对比度算法，从主题
 * 实际变量（--color-surface / --color-ink / --director / --armarium / --danger）
 * 动态推导一组徽记专用色，图案路径完全不动。切换主题会整页 reload，本组合式
 * 在挂载时算一次即可，另挂 MutationObserver 兜底 data-color/data-design 变化。
 */

type RGB = [number, number, number]

const BLACK: RGB = [0, 0, 0]
const WHITE: RGB = [255, 255, 255]

function parseColor(raw: string): RGB {
  const value = raw.trim()
  if (value.startsWith('#')) {
    const hex =
      value.length === 4
        ? value.slice(1).split('').map((c) => c + c).join('')
        : value.slice(1)
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ]
    }
  }
  const nums = value.match(/[\d.]+/g)?.map(Number) ?? []
  return nums.length >= 3 ? [nums[0]!, nums[1]!, nums[2]!] : [...BLACK]
}

function channel(c: number): number {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

function luminance([r, g, b]: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: RGB, b: RGB): number {
  const high = Math.max(luminance(a), luminance(b))
  const low = Math.min(luminance(a), luminance(b))
  return (high + 0.05) / (low + 0.05)
}

function mix(a: RGB, b: RGB, amount: number): RGB {
  return a.map((c, i) => Math.round(c + (b[i]! - c) * amount)) as RGB
}

function rgb([r, g, b]: RGB): string {
  return `rgb(${r}, ${g}, ${b})`
}

function rgba(c: RGB, alpha: number): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`
}

function ensureContrast(color: RGB, background: RGB, minimum = 3): RGB {
  let result: RGB = [...color]
  const target: RGB = contrast(BLACK, background) >= contrast(WHITE, background) ? BLACK : WHITE
  for (let step = 0; step < 24 && contrast(result, background) < minimum; step += 1) {
    result = mix(result, target, 0.1)
  }
  return result
}

function readVar(name: string, fallback: RGB): RGB {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return raw ? parseColor(raw) : fallback
}

export function useSigilAdapt() {
  const sigilVars = ref<Record<string, string>>({})
  const isLight = ref(false)

  function update(): void {
    const source = readVar('--color-surface', BLACK)
    const ink = readVar('--color-ink', WHITE)
    const muted = readVar('--color-ink-dim', WHITE)
    const gold = readVar('--director', [224, 181, 100])
    const blue = readVar('--armarium', [74, 127, 196])
    const danger = readVar('--danger', [192, 80, 58])

    const surface = mix(source, blue, 0.035)
    const light = contrast(surface, BLACK) >= contrast(surface, WHITE)
    const surfaceEnd = mix(surface, light ? WHITE : BLACK, light ? 0.04 : 0.12)
    const core = mix(surface, light ? WHITE : BLACK, light ? 0.58 : 0.2)
    const text = ensureContrast(ink, surface, 4.5)
    const secondary = ensureContrast(muted, surface, 4.5)
    const sealInk = ensureContrast(ink, core, 4.5)
    const sealGold = ensureContrast(ensureContrast(gold, surface), core)
    const sealBlue = ensureContrast(ensureContrast(blue, surface), core)
    const sealDanger = ensureContrast(ensureContrast(danger, surface), core)

    isLight.value = light
    sigilVars.value = {
      '--sigil-surface': rgb(surface),
      '--sigil-surface-end': rgb(surfaceEnd),
      '--sigil-text': rgb(text),
      '--sigil-muted': rgb(secondary),
      '--sigil-line': rgb(mix(surface, text, light ? 0.2 : 0.28)),
      '--sigil-grid': rgba(text, 0.05),
      '--sigil-hover': rgba(sealBlue, 0.06),
      '--seal-gold': rgb(sealGold),
      '--seal-blue': rgb(sealBlue),
      '--seal-ink': rgb(sealInk),
      '--seal-danger': rgb(sealDanger),
      '--seal-core': rgb(core),
      '--seal-shadow': rgba(BLACK, light ? 0.14 : 0.28),
    }
  }

  let observer: MutationObserver | null = null

  onMounted(() => {
    update()
    observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-color', 'data-design'],
    })
  })

  onBeforeUnmount(() => observer?.disconnect())

  return { sigilVars: sigilVars as unknown as CSSProperties, isLight }
}
