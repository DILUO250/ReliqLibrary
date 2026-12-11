export interface EmotionCost {
  kind: 'positive' | 'negative' | 'neutral' | 'dual'
  level: string
  label: string
  caption: string
}

const ROMAN: Record<string, string> = { Ⅰ: 'I', Ⅱ: 'II', Ⅲ: 'III', Ⅳ: 'IV', Ⅴ: 'V', Ⅵ: 'VI' }

export function parseEmotionCost(raw: string): EmotionCost {
  const normalized = String(raw || '').replace(/[ⅠⅡⅢⅣⅤⅥ]/g, (roman) => ROMAN[roman] ?? roman).replace(/\s+/g, '')
  const dual = normalized.match(/正面([IVX]+)\/负面([IVX]+)/)
  if (dual) return { kind: 'dual', level: dual[1] === dual[2] ? dual[1]! : `${dual[1]}/${dual[2]}`, label: `正面${dual[1]} / 负面${dual[2]}`, caption: '双版本兑换' }
  const neutral = normalized.match(/([IVX]+)级/)
  if (neutral) return { kind: 'neutral', level: neutral[1]!, label: `${neutral[1]}级`, caption: '通用情感' }
  const positive = normalized.match(/正面([IVX]+)/)
  if (positive) return { kind: 'positive', level: positive[1]!, label: `正面${positive[1]}`, caption: '正面情感' }
  const negative = normalized.match(/负面([IVX]+)/)
  if (negative) return { kind: 'negative', level: negative[1]!, label: `负面${negative[1]}`, caption: '负面情感' }
  return { kind: 'neutral', level: '—', label: normalized || '未标注', caption: '通用情感' }
}

export function entityColor(text: string): string {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return `hsl(${hash % 360} 42% 38%)`
}
