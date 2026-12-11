/**
 * 私人词典（馆员/异常实体自带的机制名）→ 渲染器可用的 PrivateTerm。
 *
 * 私人词条与通用词条的区别：它们不落 `term_entries`，只存在于 sheet JSON
 * （`librarians.sheet.mechanisms` / `anomaly_entities.sheet.pages[].mechanisms` / `systemData.mind`）。
 * 悬浮面板需要「描述」与「类型色」，这两项以前没有被 PrivateTerm 携带——本模块负责补齐：
 * - 描述：机制 `desc`、心 `effect`；
 * - 类型色：机制的「状态标签」`type`（正面状态/负面状态/能力…）→ `TAG_STYLES` 色值，
 *   没有 type 时回退该机制自己的 `format.color`（心没有标签，就是它本身的金色）。
 */
import type { TermFormat } from '@rtl/shared'
import { TAG_STYLES } from './tagStyles'
import { normalizeMark } from './termMarks'
import type { PrivateTerm } from './core/renderer'

/** 机制条目的最小形态（`Mechanism` 结构子集，避免和 shared 类型强耦合）。 */
export interface PrivateMechanismLike {
  name?: string
  desc?: string
  type?: string
  format?: TermFormat
  /** 编辑器手选的前缀 emoji（<2 grapheme）。 */
  emoji?: string
}

/** `systemData.mind`（LOB「心」）的最小形态。 */
export interface PrivateMindLike {
  name?: string
  effect?: string
  format?: TermFormat
  emoji?: string
}

/** 单个机制 → 私人词条；无名或无格式时返回 null（与旧行为一致：只收 name+format 齐全的）。 */
export function toPrivateTerm(m: PrivateMechanismLike): PrivateTerm | null {
  const name = (m.name ?? '').trim()
  if (!name || !m.format) return null
  const typeColor = m.type ? TAG_STYLES[m.type]?.color : undefined
  return {
    name,
    format: m.format,
    desc: (m.desc ?? '').trim(),
    accent: typeColor || m.format.color || '',
    emoji: normalizeMark(m.emoji),
  }
}

/** 一批机制 → 私人词条列表。 */
export function privateTermsFromMechanisms(list: readonly PrivateMechanismLike[] | null | undefined): PrivateTerm[] {
  const out: PrivateTerm[] = []
  for (const m of list ?? []) {
    const term = toPrivateTerm(m)
    if (term) out.push(term)
  }
  return out
}

/** 「心」→ 私人词条（描述取 effect；没有状态标签，类型色用它自己的字色）。 */
export function privateTermFromMind(mind: PrivateMindLike | null | undefined): PrivateTerm | null {
  const name = (mind?.name ?? '').trim()
  if (!name || !mind?.format) return null
  return {
    name,
    format: mind.format,
    desc: (mind.effect ?? '').trim(),
    accent: mind.format.color || '',
    emoji: normalizeMark(mind.emoji),
  }
}

/** 私人词库来源（馆员/实体 sheet）。 */
export interface PrivateTermSource {
  /** 形态列表（多形态 QOL #7：机制已下沉到形态）。 */
  forms?: ReadonlyArray<{ mechanisms?: readonly PrivateMechanismLike[] | null }> | null
  mechanisms?: readonly PrivateMechanismLike[] | null
  systemData?: { mind?: PrivateMindLike | null } | null
}

/** 取某形态的机制（旧数据未下沉时回退 sheet.mechanisms）。 */
function mechanismsOf(source: PrivateTermSource | null | undefined, formIndex: number): readonly PrivateMechanismLike[] | null | undefined {
  const form = source?.forms?.[formIndex] ?? source?.forms?.[0]
  return form?.mechanisms ?? source?.mechanisms
}

/**
 * 取**所有形态**的机制（宿主继承专用）。
 * 衍生单位本身不区分形态，它引用的可能是宿主任一形态的机制名，
 * 所以宿主字典必须按「全形态并集」给，不能只给宿主当前形态。
 */
function allMechanismsOf(source: PrivateTermSource | null | undefined): readonly PrivateMechanismLike[] {
  const forms = source?.forms
  if (forms?.length) {
    const out: PrivateMechanismLike[] = []
    for (const f of forms) for (const m of f.mechanisms ?? []) out.push(m)
    if (out.length) return out
  }
  return source?.mechanisms ?? []
}

/**
 * 收集私人词条：先本体，再宿主单位的私人词库（附加单位继承宿主，省去重复录入）。
 * 同名以本体为准；宿主独有的才追加，后追加的顺序不影响本体优先级。
 *
 * 多形态 QOL #7：本体字典**按形态**取（`formIndex`），切到哪个形态就用哪个形态的机制；
 * 宿主字典取**全部形态的并集**（衍生单位可能引用宿主任一形态的机制名）；
 * 「心」(systemData.mind) 保持全形态共享，只收一次。
 */
export function collectPrivateTerms(
  sheet: PrivateTermSource | null | undefined,
  hostSheet?: PrivateTermSource | null,
  formIndex = 0,
): PrivateTerm[] {
  const merged: PrivateTerm[] = []
  const seen = new Set<string>()
  const add = (term: PrivateTerm | null) => {
    if (!term) return
    const key = term.name.trim()
    if (seen.has(key)) return
    seen.add(key)
    merged.push(term)
  }
  const addSource = (source: PrivateTermSource | null | undefined, idx: number, allForms: boolean) => {
    if (!source) return
    const list = allForms ? allMechanismsOf(source) : mechanismsOf(source, idx)
    for (const term of privateTermsFromMechanisms(list)) add(term)
    add(privateTermFromMind(source.systemData?.mind))
  }
  addSource(sheet, formIndex, false)
  addSource(hostSheet, 0, true)
  return merged
}
