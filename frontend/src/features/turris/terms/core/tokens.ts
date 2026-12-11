import {
  FLAVOR_BLOCK_MARK,
  FLAVOR_BLOCK_SPAN_MAX,
  FLAVOR_MARK,
  FLAVOR_SPAN_MAX,
  parseFlavorColor,
  ZONE_REF_MARKS,
  type ZoneRefKind,
} from '@rtl/shared'

/**
 * 引注切分器（纯函数，**不依赖 Pinia / 词典索引**）。
 *
 * 只回答「这段文本里哪些是引注、边界在哪」，不做任何查表、不决定样式。
 * 由 `renderer.ts` 消费成 `Seg[]`（查词条格式 + 悬浮面板数据）。
 *
 * 风味文本有两套**互不相同**的语法，靠记号分流，不靠字数或换行去猜：
 * - 短文本 `'''…'''`：必须**本行内**闭合，一行一句；
 * - 长文本 `/* … *\/`：块记号，可跨任意多行。
 */

export type Token =
  | { kind: 'text'; text: string }
  | { kind: 'ref'; refKind: ZoneRefKind; text: string; title?: string; short?: string }
  /** 短风味：`'''…'''`（本行闭合）；color = 开记号后 `{#hex}` 染色参数（可选，见 marks.ts） */
  | { kind: 'flavor'; text: string; color?: string }
  /** 长风味：`/* … *\/`（可跨行）；color 同上 */
  | { kind: 'flavorBlock'; text: string; color?: string }
  /** 引号包裹的候选词条（“…” / ”…“ / "…"），是否命中词典由调用方决定。 */
  | { kind: 'quote'; text: string; start: number; end: number }

/** 引号定界符：全角开/闭引号与半角双引号。方向**只用于选择配对策略**，不参与「是否算词条」判定：
 *  标准写法（“词条”）走常规配对；反向写法（”词条“，Word 转档 / 输入法把闭合键按在前面）
 *  走反向配对。旧实现 /[“"](...)[”"]/ 只认「先开后闭」，反向引号整段匹配不到，
 *  表现就是「渲染器完全没生效」——卡片、被动、机制描述全部退化成纯文本。 */
const OPENERS = new Set(['\u201C', '"'])
const CLOSERS = new Set(['\u201D', '"'])
const ANY_QUOTE = new Set(['\u201C', '\u201D', '"'])

/** 引号内容上限：超长或跨行视为普通标点，避免一个孤立引号吞掉整段正文。 */
export const QUOTE_SPAN_MAX = 60

/** 反向写法的内容必须是「像词条的一小段」：不含空白与分句标点。
 *  否则 `总数” ，使…获得2点“屏障”` 这种「闭合引号 + 后续正常引号」会被误配成一对，
 *  把后面真正的 “屏障” 吞掉。 */
const REVERSED_INNER = /^[^\s，。；、：！？,.;:!?“”"]{1,24}$/

/**
 * 从 i（指向一个引号）开始找配对引号，返回闭合引号下标；无法配对返回 -1。
 * - 开引号（“ / "）：内容中不允许出现其他引号（与旧的非贪婪正则同义），
 *   这样 `“共用消耗“血宴”总数”` 这类嵌套写法仍会正确命中内层 “血宴”。
 * - 闭引号（”）：视为反向写法，向后找开引号（“），且内容须像词条，避免吞掉后续正常引号对。
 */
export function findQuotePair(text: string, i: number): number {
  const ch = text[i]!
  const limit = Math.min(text.length, i + 1 + QUOTE_SPAN_MAX)
  const reversed = !OPENERS.has(ch)
  for (let j = i + 1; j < limit; j++) {
    const c = text[j]!
    if (c === '\n' || c === '\r') return -1
    if (!ANY_QUOTE.has(c)) continue
    if (reversed) {
      if (c !== '\u201C') return -1
      return REVERSED_INNER.test(text.slice(i + 1, j)) ? j : -1
    }
    return CLOSERS.has(c) ? j : -1
  }
  return -1
}

/** 三重引注：只认字形，不做任何索引/命名库校验。 */
export function matchRefAt(
  text: string,
  i: number,
): { kind: ZoneRefKind; open: string; close: string; end: number } | null {
  for (const mark of ZONE_REF_MARKS) {
    if (!text.startsWith(mark.open, i)) continue
    const end = text.indexOf(mark.close, i + mark.open.length)
    if (end < 0) return null
    return { kind: mark.kind, open: mark.open, close: mark.close, end }
  }
  return null
}

/**
 * 短风味：`'''…'''`，返回闭合记号下标；不成立返回 -1。
 * **必须在本行内闭合**——跨行说明作者想写长文本，应改用 `/* … *\/`；
 * 这里判为无效并退回普通文本，宁可露出记号让人发现，也不猜。
 */
export function matchFlavorAt(text: string, i: number): number {
  if (!text.startsWith(FLAVOR_MARK.open, i)) return -1
  const from = i + FLAVOR_MARK.open.length
  const end = text.indexOf(FLAVOR_MARK.close, from)
  if (end < 0) return -1
  if (end - from > FLAVOR_SPAN_MAX) return -1
  if (/[\n\r]/.test(text.slice(from, end))) return -1
  return end
}

/**
 * 长风味：`/* … *\/`，返回闭合记号下标；不成立返回 -1。
 * 允许跨行；超过上限或找不到闭合都判为普通文本（记号原样可见，不会被静默吞掉）。
 */
export function matchFlavorBlockAt(text: string, i: number): number {
  if (!text.startsWith(FLAVOR_BLOCK_MARK.open, i)) return -1
  const from = i + FLAVOR_BLOCK_MARK.open.length
  const end = text.indexOf(FLAVOR_BLOCK_MARK.close, from)
  if (end < 0) return -1
  if (end - from > FLAVOR_BLOCK_SPAN_MAX) return -1
  return end
}

/**
 * 把一段正文切成 token 流。
 * @param opts.allowFlavor 是否识别短风味记号（风味内部递归时传 false）
 * @param opts.allowFlavorBlock 是否识别长风味记号（风味内部递归时传 false，禁止嵌套）
 */
export function tokenize(
  text: string,
  opts: { allowFlavor?: boolean; allowFlavorBlock?: boolean } = {},
): Token[] {
  const allowFlavor = opts.allowFlavor !== false
  const allowFlavorBlock = opts.allowFlavorBlock !== false
  const tokens: Token[] = []
  let buf = ''
  const flush = (): void => {
    if (buf) {
      tokens.push({ kind: 'text', text: buf })
      buf = ''
    }
  }

  let i = 0
  while (i < text.length) {
    const ref = matchRefAt(text, i)
    if (ref) {
      flush()
      const name = text.slice(i + ref.open.length, ref.end).trim()
      if (ref.kind === 'unit') {
        const parts = name.split(/\s+/).filter(Boolean)
        if (parts.length > 1) {
          tokens.push({
            kind: 'ref',
            refKind: 'unit',
            text: name,
            title: parts.slice(0, -1).join(' '),
            short: parts[parts.length - 1]!,
          })
        } else {
          tokens.push({ kind: 'ref', refKind: 'unit', text: name, short: name })
        }
      } else {
        tokens.push({ kind: 'ref', refKind: ref.kind, text: name })
      }
      i = ref.end + ref.close.length
      continue
    }

    if (allowFlavorBlock) {
      const blockEnd = matchFlavorBlockAt(text, i)
      if (blockEnd >= 0) {
        flush()
        const afterOpen = text.slice(i + FLAVOR_BLOCK_MARK.open.length, blockEnd)
        const colorHit = parseFlavorColor(afterOpen)
        tokens.push({ kind: 'flavorBlock', text: (colorHit ? colorHit.rest : afterOpen).trim(), ...(colorHit ? { color: colorHit.color } : {}) })
        i = blockEnd + FLAVOR_BLOCK_MARK.close.length
        continue
      }
    }

    if (allowFlavor) {
      const flavorEnd = matchFlavorAt(text, i)
      if (flavorEnd >= 0) {
        flush()
        const afterOpen = text.slice(i + FLAVOR_MARK.open.length, flavorEnd)
        const colorHit = parseFlavorColor(afterOpen)
        tokens.push({ kind: 'flavor', text: colorHit ? colorHit.rest : afterOpen, ...(colorHit ? { color: colorHit.color } : {}) })
        i = flavorEnd + FLAVOR_MARK.close.length
        continue
      }
    }

    if (!ANY_QUOTE.has(text[i]!)) {
      buf += text[i]!
      i++
      continue
    }
    const close = findQuotePair(text, i)
    if (close < 0) {
      // 孤立/无法配对的引号：当普通文本，继续往后扫描
      buf += text[i]!
      i++
      continue
    }
    flush()
    tokens.push({ kind: 'quote', text: text.slice(i + 1, close), start: i, end: close })
    i = close + 1
  }
  flush()
  return tokens
}
