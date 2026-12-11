<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { LibrarianSheet, LibrarianForm, Passive, Mechanism, ResistValue, BattleCard, TermFormat, DeckZoneId } from '@rtl/shared'
import {
  BATTLE_SYSTEMS,
  DEFAULT_CARD_FINISH,
  speedPassiveTemplates,
  defaultSpeedPassive,
  passiveForForm,
  cloneMechanism,
  RHD_CLASSES,
  PKM_TYPES,
  professionLabel,
  ELEMENT_EMPTY,
  isInheritingForm,
} from '@rtl/shared'
import { cardComponent, resolveTermsText } from '@/app/theme/resolve'
import CardEditor from '../card/CardEditor.vue'
import MarkInserter from '../controls/MarkInserter.vue'
import FormatEditor from '../controls/FormatEditor.vue'
import ElementPicker from '../controls/ElementPicker.vue'
import TermEmojiPicker from '../controls/TermEmojiPicker.vue'
import MechanismTemplateModal from './MechanismTemplateModal.vue'
import TermMarkIcon from '@/app/pages/utility/turris/terms/TermMarkIcon.vue'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { ensureTermIndex } from '@/features/turris/terms/core/renderer'
import { useTermsStore } from '@/features/turris/store/terms'
import { collectPrivateTerms } from '@/features/turris/terms/privateTerms'
import { formatToCss } from '@/features/turris/terms/core/format'
import FieldNameHint from '@/features/turris/fields/FieldNameHint.vue'

const props = defineProps<{
  sheet: LibrarianSheet
  readonly?: boolean
  unitName?: string
  /** 宿主核心书页：附加单位继承其私人词库 */
  hostSheet?: LibrarianSheet | null
  /** 二级单位（衍生物/附加单位，QOL #15）：只有它们带「召唤物容量」。由调用方按行数据判定后透传。 */
  isSecondary?: boolean
}>()

const RESIST_VALUES: Array<{ v: ResistValue; label: string }> = [
  { v: 0.5, label: '耐性' },
  { v: 1.0, label: '一般' },
  { v: 1.5, label: '脆弱' },
]

// 词条样式叶子由解析器按当前主题注入。
const RenderedText = defineAsyncComponent(resolveTermsText())

const system = computed(() => BATTLE_SYSTEMS[props.sheet.battleSystem])

// —— 多形态：当前编辑形态（单形态 = 0；切换器仅在 forms.length ≥ 2 时显示）——
const activeFormIndex = ref(0)
const activeForm = computed<LibrarianForm>(() => props.sheet.forms[activeFormIndex.value] ?? props.sheet.forms[0]!)
const isMultiForm = computed(() => props.sheet.forms.length >= 2)

/** 同化 / 侵蚀 / 超频：三项全 0 → 预览与导出显示 INHERIT（继承宿主）。 */
const inheritingForm = computed(() => isInheritingForm(activeForm.value))

/** 召唤物容量输入代理：空值 / 非法值一律「删除字段」回落到未填写（不写 0，避免与“占用 0”混淆）。 */
const capacityModel = computed<number | null>({
  get: () => activeForm.value?.summonCapacity ?? null,
  set: (v) => {
    const form = activeForm.value
    if (!form) return
    const raw = v as unknown
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw))) {
      delete form.summonCapacity
      return
    }
    form.summonCapacity = Math.trunc(Number(raw))
  },
})

// 形态被父组件（多形态开关）缩减时，钳住当前索引，避免切到不存在的形态。
watch(
  () => props.sheet.forms.length,
  (n) => {
    if (activeFormIndex.value >= n) activeFormIndex.value = Math.max(0, n - 1)
  },
)

/** 切换形态的轻量过渡：只让各分区块淡入位移，顶部形态条本身不动。 */
const swapping = ref(false)
let swapTimer: ReturnType<typeof setTimeout> | null = null
watch(activeFormIndex, () => {
  swapping.value = true
  if (swapTimer) clearTimeout(swapTimer)
  swapTimer = setTimeout(() => {
    swapping.value = false
  }, 210)
})

/** 把有序被动列表投影为「当前形态可编辑」的扁平行（共享/形态0 用本体，否则用 variants[formIdx-1]）。
 *  返回的是真实可变对象引用，v-model 直接落回源数据。 */
const activePassives = computed<Passive[]>(() => {
  const idx = activeFormIndex.value
  return props.sheet.passives.map((p) => {
    if (p.shared || idx === 0) return p
    if (!p.variants) p.variants = []
    if (!p.variants[idx - 1]) p.variants[idx - 1] = { name: p.name, effect: p.effect }
    return p.variants[idx - 1]!
  })
})

/** 切换某被动的共享标记（启用时把当前形态内容提升为唯一值）。 */
function toggleShared(i: number): void {
  const p = props.sheet.passives[i]
  if (!p) return
  if (!p.shared) {
    const cur = passiveForForm(p, activeFormIndex.value)
    p.name = cur.name
    p.effect = cur.effect
    p.variants = undefined
    p.shared = true
  } else {
    p.shared = false
    p.variants = undefined
  }
}

/** 恢复系统固定被动「速战速决」模板默认（写入当前形态的投影对象）。 */
function resetSpeedDefault(): void {
  const t = activePassives.value[0]
  const d = defaultSpeedPassive(props.sheet.battleSystem)
  if (t) {
    t.name = d.name
    t.effect = d.effect
  }
}
// 机制分类下拉 = 术语词典的「状态标签」分区（SQLite 经 store 缓存，单一术语源）。
const termsStore = useTermsStore()
onMounted(() => {
  void ensureTermIndex()
})
const mechTypes = computed(
  () =>
    termsStore.sections
      .find((s) => s.id === '状态标签' && s.visible)
      ?.groups.flatMap((g) => g.entries.map((e) => e.name)) ?? [],
)

/** 卡组区配置：按系统渲染（combat+special 通用，ego/modules/energy 系统专属）。 */
const zones = computed(() => system.value?.deckZones ?? [])
/** 卡牌属性编辑（仅 BASE/PKM 模板开放）。 */
const showCardAttr = computed(() => system.value?.id === 'base' || system.value?.id === 'pkm')
/** 卡牌前缀白名单（传给 CardEditor 过滤下拉）。 */
const cardPrefixOptions = computed(() => system.value?.cardPrefixes ?? [])
/** 被动名称可用前缀（如 RHD 的 ELIT1. ELIT2.）。 */
const passivePrefixes = computed(() => system.value?.passivePrefixes ?? [])

interface SpeedOption extends Passive {
  custom?: boolean
  label?: string
}
const SPEED_CUSTOM = '__custom__'
/** 系统固定被动「速战速决」的可选变体；末尾追加「自定义」供手动输入。 */
const speedOptions = computed<SpeedOption[]>(() => {
  const tpl = speedPassiveTemplates(props.sheet.battleSystem).map((t) => ({ ...t, custom: false }))
  const opts: SpeedOption[] = [...tpl, { name: SPEED_CUSTOM, effect: '', label: '自定义…（手动输入）', custom: true }]
  const p0 = props.sheet.passives?.[0]
  const cur = p0 ? passiveForForm(p0, activeFormIndex.value).name : ''
  if (cur && cur !== SPEED_CUSTOM && !tpl.some((o) => o.name === cur)) {
    opts.unshift({ name: cur, effect: passiveForForm(p0!, activeFormIndex.value).effect, custom: true, label: `${cur}（自定义）` })
  }
  return opts
})
const speedChoice = computed<string>({
  get() {
    const p0 = props.sheet.passives?.[0]
    if (!p0) return SPEED_CUSTOM
    const cur = passiveForForm(p0, activeFormIndex.value).name
    return speedPassiveTemplates(props.sheet.battleSystem).some((o) => o.name === cur) ? cur : SPEED_CUSTOM
  },
  set(v: string) {
    const t = activePassives.value[0]
    if (!t) return
    if (v === SPEED_CUSTOM) {
      if (speedPassiveTemplates(props.sheet.battleSystem).some((o) => o.name === t.name)) {
        t.name = ''
        t.effect = ''
      }
    } else {
      const opt = speedPassiveTemplates(props.sheet.battleSystem).find((o) => o.name === v)
      if (opt) {
        t.name = opt.name
        t.effect = opt.effect
      }
    }
  },
})

function addPassive(): void {
  props.sheet.passives.push({ name: '', effect: '' })
}
function removePassive(i: number): void {
  if (i === 0) return
  props.sheet.passives.splice(i, 1)
}
/** 被动排序：第 1 条是系统固定被动「速战速决」（与 sheet.passives[0] 绑定，编辑/预览都读它），
 *  因此固定在第 1 位不参与移动，其余被动可在 1..n 区间内上下调序。 */
function canMovePassive(i: number, dir: -1 | 1): boolean {
  const j = i + dir
  return i > 0 && j > 0 && j < props.sheet.passives.length
}
function movePassive(i: number, dir: -1 | 1): void {
  if (!canMovePassive(i, dir)) return
  const list = props.sheet.passives
  const j = i + dir
  const tmp = list[i]!
  list[i] = list[j]!
  list[j] = tmp
}
function insertAtPassive(i: number, text: string): void {
  const p = activePassives.value[i]
  if (p) p.effect += text
}

/** 当前形态的特殊机制（多形态 QOL #7：机制按形态独立存储）。 */
const activeMechanisms = computed<Mechanism[]>(() => activeForm.value.mechanisms ?? [])

/** 取（必要时创建）当前形态的机制数组——写入路径专用，避免在 computed getter 里改状态。 */
function mechList(): Mechanism[] {
  const f = activeForm.value
  if (!Array.isArray(f.mechanisms)) f.mechanisms = []
  return f.mechanisms
}

const FORM_ROMAN = ['I', 'II', 'III', 'IV']

function addMechanism(): void {
  mechList().push({ name: '', stack: '', type: '', desc: '' })
}
const mechanismTemplateOpen = ref(false)
const activeMechanismNames = computed(() => activeMechanisms.value.map((mechanism) => mechanism.name))
function applyMechanismTemplate(value: { mechanism: Mechanism; position: 'first' | 'last' }): void {
  const list = mechList()
  if (value.position === 'first') list.unshift(value.mechanism)
  else list.push(value.mechanism)
  mechanismTemplateOpen.value = false
}
function removeMechanism(i: number): void {
  mechList().splice(i, 1)
}
/** 特殊机制排序：整表顺序即预览/导出顺序，首尾禁用对应箭头。 */
function canMoveMechanism(i: number, dir: -1 | 1): boolean {
  const j = i + dir
  return j >= 0 && j < activeMechanisms.value.length
}
function moveMechanism(i: number, dir: -1 | 1): void {
  if (!canMoveMechanism(i, dir)) return
  const list = mechList()
  const j = i + dir
  const tmp = list[i]!
  list[i] = list[j]!
  list[j] = tmp
}
function insertAtMechanism(i: number, text: string): void {
  const m = mechList()[i]
  if (m) m.desc += text
}

/** 目标形态是否已有同名机制（复制按钮据此置灰，避免重复堆叠）。 */
function hasMechanismNamed(targetForm: number, name: string): boolean {
  const key = name.trim()
  if (!key) return false
  return (props.sheet.forms[targetForm]?.mechanisms ?? []).some((m) => m.name.trim() === key)
}

/**
 * 把当前形态的第 i 条机制**深拷贝**到目标形态（QOL #7 反馈 6）。
 * 这是复制不是共享：副本与原机制此后互不影响；要同步只能删掉旧的再复制一次。
 */
function copyMechanismTo(i: number, targetForm: number): void {
  const src = activeMechanisms.value[i]
  const form = props.sheet.forms[targetForm]
  if (!src || !form) return
  if (!Array.isArray(form.mechanisms)) form.mechanisms = []
  form.mechanisms.push(cloneMechanism(src))
}

function cardsFor(key: DeckZoneId): BattleCard[] {
  const deck = activeForm.value.cards
  const cur = deck[key]
  if (!Array.isArray(cur)) deck[key] = []
  return deck[key] as BattleCard[]
}

function addCard(key: DeckZoneId): void {
  const list = cardsFor(key)
  const card: BattleCard = {
    finish: DEFAULT_CARD_FINISH,
    name: '',
    cost: 0,
    type: '',
    tags: [],
    effects: [''],
    dice: [],
  }
  // PKM 模板：每张卡自动预置「消耗:1」标签，使用者直接改数字即可。
  if (system.value?.id === 'pkm') card.tags = ['消耗:1']
  list.push(card)
}
function removeCard(key: DeckZoneId, i: number): void {
  cardsFor(key).splice(i, 1)
}
function duplicateCard(key: DeckZoneId, i: number): void {
  const list = cardsFor(key)
  const clone = JSON.parse(JSON.stringify(list[i])) as BattleCard
  list.splice(i + 1, 0, clone)
}
function moveCard(key: DeckZoneId, i: number, dir: -1 | 1): void {
  const list = cardsFor(key)
  const j = i + dir
  if (j < 0 || j >= list.length) return
  const tmp = list[i]!
  list[i] = list[j]!
  list[j] = tmp
}

function applyPassivePrefix(p: Passive, prefix: string): void {
  if (!p.name.trim().startsWith(prefix)) p.name = `${prefix} ${p.name.trim()}`.trim()
}

function autoGrow(e: Event): void {
  const el = e.target as HTMLTextAreaElement
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

function sysData(): NonNullable<LibrarianSheet['systemData']> {
  if (!props.sheet.systemData) props.sheet.systemData = {}
  return props.sheet.systemData
}

function hasSanity(): boolean {
  const d = sysData()
  return (
    d.hasSanity ??
    (d.sanityMax != null ||
      d.sanityMin != null ||
      !!d.sanityGainCond ||
      !!d.sanityLossCond ||
      !!d.panicType ||
      !!d.panicLow ||
      !!d.panicPanic)
  )
}
function hasEgo(): boolean {
  const d = sysData()
  return d.hasEgo ?? (!!d.egoManifest || !!d.distortionName)
}
function hasMind(): boolean {
  const d = sysData()
  return d.hasMind ?? (!!d.mind?.name || !!d.mind?.effect)
}
function setToggle(flag: 'hasSanity' | 'hasEgo' | 'hasMind', on: boolean, clear: () => void): void {
  const d = sysData()
  d[flag] = on
  if (!on) clear()
}
function toggleSanity(e: Event): void {
  const on = (e.target as HTMLInputElement).checked
  setToggle('hasSanity', on, () => {
    const d = sysData()
    d.sanityMax = undefined
    d.sanityMin = undefined
    d.sanityGainCond = undefined
    d.sanityLossCond = undefined
    d.panicType = undefined
    d.panicLow = undefined
    d.panicPanic = undefined
  })
}
const INHERIT_SANITY_RULES = {
  erosion: '“侵蚀”状态下，“理智值”固定于-45；“超频”状态下，“理智值”固定于使用者之前的“理智值”',
  assimilation: '同化状态没有"理智值"，若使用者持有"理智槽"则同化期间暂时移除"理智槽"，同化解除后"理智值"-30',
} as const
function fillInheritingUnit(kind: keyof typeof INHERIT_SANITY_RULES): void {
  const form = activeForm.value
  const data = sysData()
  const rule = INHERIT_SANITY_RULES[kind]
  const hasExisting = form.hp !== 0 || form.stagger !== 0 || form.speedMin !== 0 || form.speedMax !== 0
    || (data.sanityMin ?? 0) !== 0 || (data.sanityMax ?? 0) !== 0
    || (!!data.sanityGainCond && data.sanityGainCond !== rule)
    || (kind === 'erosion' && (form.summonCapacity ?? 0) !== 0)
  if (hasExisting && !window.confirm('将覆盖当前形态的基础数值与理智区已有内容，是否继续？')) return
  form.hp = 0
  form.stagger = 0
  form.speedMin = 0
  form.speedMax = 0
  if (kind === 'erosion') form.summonCapacity = 0
  data.hasSanity = true
  data.sanityMin = 0
  data.sanityMax = 0
  data.sanityGainCond = rule
}
function toggleEgo(e: Event): void {
  const on = (e.target as HTMLInputElement).checked
  setToggle('hasEgo', on, () => {
    const d = sysData()
    d.egoManifest = undefined
    d.distortionName = undefined
  })
}
function toggleMind(e: Event): void {
  const on = (e.target as HTMLInputElement).checked
  setToggle('hasMind', on, () => {
    sysData().mind = undefined
  })
}

const egoMode = ref<'distortion' | 'ego'>('distortion')
function setEgoMode(mode: 'distortion' | 'ego'): void {
  egoMode.value = mode
}

/** 切换系统时归一化 systemData 默认值：RHD 元素损伤默认 100；单位元素属性槽默认留空。 */
watch(
  () => props.sheet.battleSystem,
  (sys) => {
    const d = sysData()
    if (sys === 'rhd' && d.elementDamage == null) d.elementDamage = 100
    if (sys === 'rhd' && d.profession == null) d.profession = ''
    if (sys === 'pkm') {
      const a = d.attributes
      if (!Array.isArray(a)) d.attributes = [ELEMENT_EMPTY, ELEMENT_EMPTY]
      if (a && a[0] == null) a[0] = ELEMENT_EMPTY
      if (a && a[1] == null) a[1] = ELEMENT_EMPTY
      if (d.teraType == null) d.teraType = '无属性'
    }
  },
  { immediate: true },
)

/** RHD 职业预览行（如「🗡近卫：近战输出单位，能够叠加物理异常与法术异常」）。 */
const professionLine = computed(() => {
  const name = props.sheet.systemData?.profession ?? ''
  return name ? professionLabel(name) : ''
})

/** 单位元素属性槽（第一/第二属性，依次推进：第一为空则第二禁用）。 */
const attr1 = computed<string>({
  get: () => activeForm.value.attributes?.[0] ?? ELEMENT_EMPTY,
  set: (v) => {
    activeForm.value.attributes = [v, activeForm.value.attributes?.[1] ?? ELEMENT_EMPTY]
  },
})
const attr2 = computed<string>({
  get: () => activeForm.value.attributes?.[1] ?? ELEMENT_EMPTY,
  set: (v) => {
    activeForm.value.attributes = [activeForm.value.attributes?.[0] ?? ELEMENT_EMPTY, v]
  },
})

watch(
  () => hasMind(),
  (on) => {
    if (on) {
      const d = sysData()
      if (!d.mind || typeof d.mind === 'string') {
        d.mind = {
          name: '心 ::',
          effect: typeof d.mind === 'string' ? d.mind : '',
          format: { color: '#e6c15a', bold: false, italic: false, underline: 'none' },
        }
      }
    }
  },
  { immediate: true },
)

function mindFormat(): TermFormat {
  const d = sysData()
  if (!d.mind) {
    d.mind = {
      name: '心 ::',
      effect: '',
      format: { color: '#e6c15a', bold: false, italic: false, underline: 'none' },
    }
  }
  if (!d.mind.format) {
    d.mind.format = { color: '#e6c15a', bold: false, italic: false, underline: 'none' }
  }
  return d.mind.format
}

function mechFormat(m: Mechanism): TermFormat {
  if (!m.format) {
    m.format = { color: '#e6c15a', bold: false, italic: false, underline: 'none' }
  }
  return m.format
}

const privateTerms = computed<PrivateTerm[]>(() =>
  collectPrivateTerms(props.sheet, props.hostSheet, activeFormIndex.value),
)

onBeforeUnmount(() => {
  if (swapTimer) clearTimeout(swapTimer)
})
</script>

<template>
  <div class="sheet-editor" :class="{ 'is-swapping': swapping }">
    <!-- 形态切换条（多形态 QOL #7）：全局唯一、吸顶可见，不随各分区重复出现 -->
    <div v-if="isMultiForm" class="form-bar" role="tablist" aria-label="形态切换">
      <span class="form-bar__label">形态</span>
      <button
        v-for="(f, fi) in sheet.forms"
        :key="fi"
        type="button"
        class="form-bar__tab"
        :class="{ on: fi === activeFormIndex }"
        role="tab"
        :aria-selected="fi === activeFormIndex"
        :title="f.name || `形态 ${fi + 1}`"
        @click="activeFormIndex = fi"
      >
        <b>{{ FORM_ROMAN[fi] }}</b>
        <span class="form-bar__name">{{ f.name || `形态 ${fi + 1}` }}</span>
      </button>
    </div>

    <!-- 基础数值 -->
    <section class="sec">
      <h3>
        核心书页 · 基础数值
        <span v-if="isMultiForm" class="form-hint">· 形态 {{ FORM_ROMAN[activeFormIndex] }}</span>
      </h3>
      <div class="grid">
        <label>体力</label>
        <input v-model.number="activeForm.hp" type="number" />
        <label>重量</label>
        <input v-model.number="activeForm.weight" type="number" min="1" max="10" step="1" />
        <label>失衡抗性</label>
        <input v-model.number="activeForm.stagger" type="number" />
        <label>速度</label>
        <div class="pair">
          <input v-model.number="activeForm.speedMin" type="number" min="1" />
          <span>~</span>
          <input v-model.number="activeForm.speedMax" type="number" min="1" />
        </div>
        <!-- 召唤物容量（QOL #15）：二级单位专属，语义 = 自身占用的容量 -->
        <template v-if="isSecondary">
          <label>召唤物容量</label>
          <input v-model.number="capacityModel" type="number" step="1" placeholder="占用值，可填负数" />
        </template>
        <label>第一属性</label>
        <ElementPicker v-model="attr1" />
        <label>第二属性</label>
        <ElementPicker v-model="attr2" :disabled="!attr1" />
        <!-- RHD 专属：法术抗性（与体力/失衡抗性同面板；缺省 = 未填写） -->
        <template v-if="system.id === 'rhd'">
          <label>法术抗性</label>
          <input v-model.number="sheet.systemData!.magicResist" type="number" min="0" placeholder="未填写" />
        </template>
      </div>
      <div v-if="isSecondary && system.id === 'lob'" class="inherit-fill">
        <span>继承单位快速填充</span>
        <button type="button" class="mini" @click="fillInheritingUnit('erosion')">侵蚀 / 超频</button>
        <button type="button" class="mini" @click="fillInheritingUnit('assimilation')">同化</button>
      </div>
      <p v-if="isSecondary && inheritingForm" class="hint hint--inherit">
        已识别为同化 / 侵蚀 / 超频单位：体力、失衡抗性、速度区间全为 0，预览与导出将显示 INHERIT（数值继承宿主）。
      </p>
    </section>

    <!-- 抗性 -->
    <section class="sec">
      <h3>
        抗性
      </h3>
      <div class="resist-block">
        <div class="resist-col">
          <span class="r-title">物理伤害 → 体力条</span>
          <div class="resist-row">
            <span>斩</span>
            <select v-model="activeForm.resist.physic.slash">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
            <span>突</span>
            <select v-model="activeForm.resist.physic.pierce">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
            <span>打</span>
            <select v-model="activeForm.resist.physic.strike">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
          </div>
        </div>
        <div class="resist-col">
          <span class="r-title">失衡伤害 → 失衡条</span>
          <div class="resist-row">
            <span>斩</span>
            <select v-model="activeForm.resist.chaos.slash">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
            <span>突</span>
            <select v-model="activeForm.resist.chaos.pierce">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
            <span>打</span>
            <select v-model="activeForm.resist.chaos.strike">
              <option v-for="o in RESIST_VALUES" :key="o.v" :value="o.v">{{ o.label }}</option>
            </select>
          </div>
        </div>
      </div>
    </section>

    <!-- 被动能力 -->
    <section class="sec">
      <h3>
        被动能力
      </h3>
      <p class="hint">第 1 条为系统固定被动「速战速决」，从模板下拉中选取（效果由模板决定，不可编辑）；也可选「自定义」手动输入名称与效果。其余被动可自由增删。<template v-if="isMultiForm">多形态下，点某条被动的「共享」后该条在所有形态间保持同位置同内容；不共享的被动切换形态后各自独立编辑。</template></p>
      <div v-for="(p, i) in activePassives" :key="i" class="passive-item">
        <span class="idx">{{ i + 1 }}.</span>
        <div class="passive-fields">
          <template v-if="i === 0">
            <div class="p-name-row">
              <select v-model="speedChoice" class="p-name">
                <option v-for="o in speedOptions" :key="o.name" :value="o.name">{{ o.label ?? o.name }}</option>
              </select>
              <button v-if="isMultiForm" type="button" class="mini" :class="{ 'shared-on': sheet.passives[i]!.shared }" @click="toggleShared(i)">{{ sheet.passives[i]!.shared ? '已共享' : '共享' }}</button>
            </div>
            <template v-if="speedChoice === SPEED_CUSTOM">
              <input v-model="p.name" placeholder="自定义被动名称" class="p-name" />
              <div class="p-effect">
                <textarea
                  v-model="p.effect"
                  rows="2"
                  :style="{ minHeight: '44px' }"
                  class="auto-grow"
                  placeholder="自定义效果（自动换行，可用「插入术语」，如 “情感等级”…）"
                  @input="autoGrow"
                ></textarea>
                <MarkInserter @insert="(t) => insertAtPassive(0, t)" />
              </div>
            </template>
            <div v-else class="p-effect p-effect--readonly">
              <RenderedText :text="p.effect" />
            </div>
          </template>
          <template v-else>
            <div class="p-name-row">
              <input v-model="p.name" placeholder="被动名称" class="p-name" />
              <FieldNameHint :name="p.name" />
              <button v-if="isMultiForm" type="button" class="mini" :class="{ 'shared-on': sheet.passives[i]!.shared }" @click="toggleShared(i)">{{ sheet.passives[i]!.shared ? '已共享' : '共享' }}</button>
              <div v-if="passivePrefixes.length" class="p-prefixes">
                <button
                  v-for="pp in passivePrefixes"
                  :key="pp"
                  type="button"
                  class="mini"
                  :title="`被动名称添加 ${pp} 前缀（精英化解禁标记）`"
                  @click="applyPassivePrefix(p, pp)"
                >
                  {{ pp }}
                </button>
              </div>
            </div>
            <div class="p-effect">
              <textarea
                v-model="p.effect"
                rows="2"
                :style="{ minHeight: '44px' }"
                class="auto-grow"
                placeholder="被动效果（自动换行，可用「插入术语」）"
                @input="autoGrow"
              ></textarea>
              <MarkInserter @insert="(t) => insertAtPassive(i, t)" />
            </div>
          </template>
        </div>
        <div class="p-ops">
          <!-- 被动排序：第 1 条为系统固定被动，不提供箭头。 -->
          <span v-if="i > 0" class="move-pair">
            <button
              type="button"
              class="move-btn"
              :disabled="!canMovePassive(i, -1)"
              title="上移此被动"
              aria-label="上移此被动"
              @click="movePassive(i, -1)"
            >
              ▲
            </button>
            <button
              type="button"
              class="move-btn"
              :disabled="!canMovePassive(i, 1)"
              title="下移此被动"
              aria-label="下移此被动"
              @click="movePassive(i, 1)"
            >
              ▼
            </button>
          </span>
          <button
            v-if="i === 0"
            type="button"
            class="mini"
            @click="resetSpeedDefault"
          >
            恢复模板默认
          </button>
          <button v-else type="button" class="x" @click="removePassive(i)">×</button>
        </div>
      </div>
      <button type="button" class="mini" @click="addPassive">+ 添加被动</button>
    </section>

    <!-- 特殊机制（多形态 QOL #7：每形态独立一套机制；右侧按钮可把当前机制复制到其它形态） -->
    <section class="sec">
      <h3>
        特殊机制
        <span v-if="isMultiForm" class="form-hint">· 形态 {{ FORM_ROMAN[activeFormIndex] }}「{{ activeForm.name || '未命名' }}」{{ activeMechanisms.length }} 条</span>
      </h3>
      <p v-if="isMultiForm" class="hint">
        机制按形态独立存储，切到哪个形态就只显示/生效那套。右侧「→ II」「→ III」会把本条**复制一份**到目标形态：复制是独立的，之后改本体不会影响副本。
      </p>
      <div v-for="(m, i) in activeMechanisms" :key="activeFormIndex + '-m' + i" class="mech">
        <div class="mech-head">
          <span class="idx">{{ i + 1 }}.</span>
          <input v-model="m.name" placeholder="机制名称" />
          <FieldNameHint :name="m.name" />
          <input v-model="m.stack" placeholder="层数" class="mw-sm" />
          <select v-model="m.type" class="mw-lg">
            <option value="">分类</option>
            <option v-for="t in mechTypes" :key="t" :value="t">{{ t }}</option>
          </select>
          <!-- 私人词条图标：渲染时以「图标 + 机制名」出现；不选则回退小圆点 -->
          <TermEmojiPicker v-model="m.emoji" />
          <!-- 复制到其它形态（独立副本，不是共享） -->
          <span v-if="isMultiForm" class="mech-copy">
            <button
              v-for="(f2, ti) in sheet.forms"
              :key="'cp' + ti"
              v-show="ti !== activeFormIndex"
              type="button"
              class="mini mech-copy__btn"
              :disabled="hasMechanismNamed(ti, m.name)"
              :title="hasMechanismNamed(ti, m.name) ? `形态 ${ti + 1} 已有同名机制` : `复制一份到形态 ${ti + 1}（独立副本，之后互不影响）`"
              @click="copyMechanismTo(i, ti)"
            >
              → {{ FORM_ROMAN[ti] }}
            </button>
          </span>
          <!-- 机制排序：整表顺序即预览顺序，首尾禁用对应箭头。 -->
          <span class="move-pair">
            <button
              type="button"
              class="move-btn"
              :disabled="!canMoveMechanism(i, -1)"
              title="上移此机制"
              aria-label="上移此机制"
              @click="moveMechanism(i, -1)"
            >
              ▲
            </button>
            <button
              type="button"
              class="move-btn"
              :disabled="!canMoveMechanism(i, 1)"
              title="下移此机制"
              aria-label="下移此机制"
              @click="moveMechanism(i, 1)"
            >
              ▼
            </button>
          </span>
          <button type="button" class="x" @click="removeMechanism(i)">×</button>
        </div>
        <div class="mech-desc">
          <textarea
            v-model="m.desc"
            rows="2"
            :style="{ minHeight: '44px' }"
            class="auto-grow"
            placeholder="机制描述"
            @input="autoGrow"
          ></textarea>
          <MarkInserter @insert="(t) => insertAtMechanism(i, t)" />
        </div>
        <div class="mech-format">
          <span class="mech-preview" :style="formatToCss(mechFormat(m))"><TermMarkIcon :emoji="m.emoji" :dot="false" />{{ m.name || '机制名' }}</span>
          <FormatEditor :format="mechFormat(m)" />
        </div>
      </div>
      <div class="mech-actions">
        <button type="button" class="mini" @click="addMechanism">+ 添加机制</button>
        <button type="button" class="mini" @click="mechanismTemplateOpen = true">从模板添加</button>
      </div>
    </section>

    <!-- 系统专属信息（按系统差异化模板） -->
    <section v-if="system && system.id !== 'base'" class="sec">
      <h3>系统信息 · {{ system.zh }}（{{ system.code }}）</h3>
      <p class="hint">{{ system.desc }}</p>

      <!-- LOB系统 - 理智值 | 绽放EGO&扭曲的自我 | 心&望 -->
      <div v-if="system.id === 'lob'" class="lob">
        <div class="sys-toggle">
          <label class="toggle-label">
            <input type="checkbox" :checked="hasSanity()" @change="toggleSanity" /> 理智值机制
          </label>
          <p class="hint">理智值介乎 -45 ~ +45，影响骰子数值分布；数值过低时会触发恐慌状态。</p>
          <div v-if="hasSanity()" class="grid lob-grid">
            <label>理智值上限</label>
            <input v-model.number="sheet.systemData!.sanityMax" type="number" placeholder="45" />
            <label>理智值下限</label>
            <input v-model.number="sheet.systemData!.sanityMin" type="number" placeholder="-45" />
          </div>
          <div v-if="hasSanity()" class="lob-block">
            <div class="lob-label">理智值增加条件</div>
            <textarea
              v-model="sheet.systemData!.sanityGainCond"
              rows="2"
              class="auto-grow"
              placeholder="理智值增加的条件描述（可用「插入术语」，如 “理智值”…）"
              @input="autoGrow"
            ></textarea>
            <MarkInserter @insert="(t) => (sheet.systemData!.sanityGainCond = (sheet.systemData!.sanityGainCond ?? '') + t)" />
            <div class="lob-label" style="margin-top: 6px">理智值减少</div>
            <textarea
              v-model="sheet.systemData!.sanityLossCond"
              rows="2"
              class="auto-grow"
              placeholder="理智值减少的条件描述（可用「插入术语」，如 “理智值”…）"
              @input="autoGrow"
            ></textarea>
            <MarkInserter @insert="(t) => (sheet.systemData!.sanityLossCond = (sheet.systemData!.sanityLossCond ?? '') + t)" />
          </div>
          <div v-if="hasSanity()" class="lob-block">
            <div class="lob-label">恐慌类型</div>
            <input v-model="sheet.systemData!.panicType" placeholder="如：威慑 / 狂乱" />
            <div class="panic-stage">
              <label>士气低落 - [{{ sheet.systemData!.panicType || '恐慌类型' }}]</label>
              <textarea
                v-model="sheet.systemData!.panicLow"
                rows="2"
                class="auto-grow"
                placeholder="士气低落阶段的负面效果描述"
                @input="autoGrow"
              ></textarea>
              <MarkInserter @insert="(t) => (sheet.systemData!.panicLow = (sheet.systemData!.panicLow ?? '') + t)" />
            </div>
            <div class="panic-stage">
              <label>陷入恐慌 - [{{ sheet.systemData!.panicType || '恐慌类型' }}]</label>
              <textarea
                v-model="sheet.systemData!.panicPanic"
                rows="2"
                class="auto-grow"
                placeholder="陷入恐慌阶段的负面效果描述"
                @input="autoGrow"
              ></textarea>
              <MarkInserter @insert="(t) => (sheet.systemData!.panicPanic = (sheet.systemData!.panicPanic ?? '') + t)" />
            </div>
          </div>
        </div>

        <div class="sys-toggle">
          <label class="toggle-label">
            <input type="checkbox" :checked="hasEgo()" @change="toggleEgo" /> 扭曲的自我 &amp; 绽放EGO机制
          </label>
          <p class="hint">情感等级到达上限后触发；绽放EGO与扭曲的自我是对立状态。</p>
          <div v-if="hasEgo()" class="lob-block">
            <div class="seg">
              <button
                type="button"
                class="seg-btn"
                :class="{ 'is-on': egoMode === 'distortion' }"
                @click="setEgoMode('distortion')"
              >
                扭曲的自我
              </button>
              <button
                type="button"
                class="seg-btn"
                :class="{ 'is-on': egoMode === 'ego' }"
                @click="setEgoMode('ego')"
              >
                绽放EGO
              </button>
            </div>
            <div v-if="egoMode === 'distortion'" class="grid lob-grid">
              <label>扭曲的自我</label>
              <input v-model="sheet.systemData!.distortionName" placeholder="扭曲形态名" />
            </div>
            <div v-else class="grid lob-grid">
              <label>绽放EGO</label>
              <input v-model="sheet.systemData!.egoManifest" placeholder="觉醒形态名" />
            </div>
          </div>
        </div>

        <div class="sys-toggle">
          <label class="toggle-label">
            <input type="checkbox" :checked="hasMind()" @change="toggleMind" /> 心 &amp; 望机制
          </label>
          <p class="hint">满足条件后获得的特殊正面状态；必定带有一个分类为「心」的专属 buff。</p>
          <div v-if="hasMind()" class="lob-block">
            <div class="grid lob-grid">
              <label>分类</label>
              <input :value="'心'" disabled />
              <label>Buff 名称</label>
              <input v-model="sheet.systemData!.mind!.name" placeholder="心 :: xxx" />
            </div>
            <FieldNameHint :name="sheet.systemData!.mind!.name" />
            <div class="panic-stage">
              <label>效果</label>
              <textarea
                v-model="sheet.systemData!.mind!.effect"
                rows="2"
                class="auto-grow"
                placeholder="Buff 效果描述"
                @input="autoGrow"
              ></textarea>
              <MarkInserter @insert="(t) => (sheet.systemData!.mind!.effect = (sheet.systemData!.mind!.effect ?? '') + t)" />
            </div>
            <div class="panic-stage">
              <label>字体格式</label>
              <div class="mech-format">
                <span class="mech-preview" :style="formatToCss(mindFormat())"><TermMarkIcon :emoji="sheet.systemData!.mind!.emoji" :dot="false" />{{ sheet.systemData!.mind!.name || '心 :: xxx' }}</span>
                <FormatEditor :format="mindFormat()" />
              </div>
            </div>
            <!-- 「心」同样是私人词条（引擎里走 privateTermFromMind），图标同样可选 -->
            <div class="panic-stage">
              <label>词条图标</label>
              <div class="mind-mark">
                <TermEmojiPicker v-model="sheet.systemData!.mind!.emoji" />
                <span class="hint">渲染为「图标 + 心 :: xxx」；不选则回退小圆点。</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- RHD系统 - 元素损伤 | 职业 -->
      <div v-if="system.id === 'rhd'" class="rhd">
          <div class="sys-toggle">
            <div class="grid lob-grid">
              <label>元素损伤上限</label>
              <input v-model.number="sheet.systemData!.elementDamage" type="number" min="0" placeholder="100" />
              <label>职业</label>
              <select v-model="sheet.systemData!.profession">
                <option value="">未选择</option>
                <option v-for="c in RHD_CLASSES" :key="c.name" :value="c.name">{{ c.emoji }} {{ c.name }}</option>
              </select>
            </div>
            <p class="hint">元素损伤条归零后触发元素爆发；我方默认 100 点（敌方默认 200 点）。每场战斗必须带 1 名信标，其余单位职业各不相同。</p>
            <div v-if="professionLine" class="rhd-class-preview"><RenderedText :text="professionLine" :private-terms="privateTerms" /></div>
          </div>
        </div>

      <!-- PKM系统 - MEGA形态 | 专属Z招式 | 超极巨化形态 | 太晶属性（单位元素属性已移至基础数值区） -->
      <div v-if="system.id === 'pkm'" class="pkm">
        <div class="sys-toggle">
          <div class="grid lob-grid">
            <label>MEGA 形态</label>
            <input v-model="sheet.systemData!.megaForm" placeholder="如：超级喷火龙X（留空 = 无 MEGA 形态）" />
            <label>专属 Z 招式</label>
            <input v-model="sheet.systemData!.zMove" placeholder="如：超绝灭焰光浪（留空 = 无 Z 招式）" />
            <label>超极巨形态</label>
            <input v-model="sheet.systemData!.gmaxForm" placeholder="如：超极巨化喷火龙（留空 = 仅普通极巨化）" />
            <label>太晶属性</label>
            <select v-model="sheet.systemData!.teraType">
              <option v-for="t in PKM_TYPES" :key="t" :value="t">{{ t }}</option>
            </select>
          </div>
          <p class="hint">对战形态：MEGA 进化消耗1点【超级能量】，永久增强；Z 招式消耗1点【Z能量】，令装备的战斗书页变为强化的【Z招式书页】；极巨化消耗1点【极巨能量】，超极巨形态是特定单位的极巨化强化版；太晶化消耗1张【太晶能量】，属性变更为太晶属性。</p>
        </div>
      </div>

        <!-- 预留其他系统的信息面板位置 -->
        <div v-else-if="system.id !== 'lob' && system.id !== 'rhd' && system.id !== 'pkm'" class="sys-reserve">
        <span class="tag">预留</span>
        <p class="hint">该系统的专属信息面板将在后续版本补充（已为此处预留位置）。</p>
      </div>
    </section>

    <!-- 战斗卡组（按系统卡组区配置渲染：combat/special 通用，ego=LOB、modules=RHD、energy=PKM） -->
    <section v-for="z in zones" :key="z.key" class="sec">
      <h3>
        {{ z.label }}（{{ cardsFor(z.key).length }}）
      </h3>
      <p v-if="z.hint" class="hint">{{ z.hint }}</p>
      <CardEditor
        v-for="(c, i) in cardsFor(z.key)"
        :key="z.key + '-c' + i"
        :card="c"
        render-terms
        :private-terms="privateTerms"
        :prefixes="cardPrefixOptions"
        :show-attr="showCardAttr"
        :cost-label="system?.costLabel ?? '费用'"
        :can-move-up="i > 0"
        :can-move-down="i < cardsFor(z.key).length - 1"
        @duplicate="duplicateCard(z.key, i)"
        @remove="removeCard(z.key, i)"
        @move-up="moveCard(z.key, i, -1)"
        @move-down="moveCard(z.key, i, 1)"
      />
      <button type="button" class="mini" @click="addCard(z.key)">+ 添加{{ z.label.replace('卡牌', '卡') }}</button>
    </section>

    <!-- 卡组总览 -->
    <section class="sec">
      <h3>卡组总览</h3>
      <div v-if="zones.every((z) => cardsFor(z.key).length === 0)" class="hint">
        尚无卡牌，在上方添加。
      </div>
      <div class="deck-grid">
        <template v-for="z in zones" :key="z.key + '-zone'">
          <component
            :is="cardComponent(c.finish)"
            v-for="(c, i) in cardsFor(z.key)"
            :key="z.key + '-d' + i"
            :card="c"
            :cost-label="system?.costLabel ?? '费用'"
            render-terms
            :private-terms="privateTerms"
          />
        </template>
      </div>
    </section>

    <MechanismTemplateModal
      v-if="mechanismTemplateOpen"
      :unit-name="unitName"
      :distortion-name="sheet.systemData?.distortionName"
      :ego-manifest="sheet.systemData?.egoManifest"
      :existing-names="activeMechanismNames"
      @close="mechanismTemplateOpen = false"
      @apply="applyMechanismTemplate"
    />
  </div>
</template>

<style scoped>
.sheet-editor {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.sec {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  padding: 16px;
  background: var(--color-surface-2);
}
.sec h3 {
  margin: 0 0 12px;
  font-size: 15px;
  color: var(--accent);
  font-weight: 700;
}
.grid {
  display: grid;
  grid-template-columns: 110px 1fr 110px 1fr;
  gap: 12px 16px;
  align-items: center;
}
.grid label {
  font-size: 12px;
  color: var(--color-ink-dim);
  white-space: nowrap;
}
input,
select,
textarea {
  width: 100%;
  background: var(--color-bg);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  color: var(--color-ink);
  padding: 9px 11px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
}
input:focus,
select:focus,
textarea:focus {
  border-color: var(--accent);
}
.pair {
  display: flex;
  align-items: center;
  gap: 6px;
}
.resist-block {
  display: flex;
  gap: 22px;
  flex-wrap: wrap;
}
.resist-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.r-title {
  font-size: 12px;
  color: var(--color-ink-dim);
}
.resist-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.resist-row select {
  width: 76px;
}
.idx {
  min-width: 22px;
  color: var(--accent);
  font-weight: 700;
  text-align: right;
  line-height: 1.6;
  padding-top: 0;
}
.passive-item {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-bottom: 12px;
}
.passive-fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.p-name {
  width: 240px;
}
.p-effect {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.p-effect--readonly {
  display: block;
  line-height: 1.8;
  font-size: 14px;
  color: var(--color-ink-dim);
  white-space: pre-wrap;
  padding: 2px 0;
}
.auto-grow {
  flex: 1;
  resize: none;
  overflow-y: hidden;
  line-height: 1.6;
}
.p-ops {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}
/* 排序箭头：与卡牌编辑器 CardEditor 的 .move-pair/.move-btn 同款；
   那两个类的样式在 CardEditor 里是 scoped，此处重复一份供被动/机制复用。 */
.move-pair {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.move-btn {
  width: 26px;
  height: 26px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  color: var(--color-ink-dim);
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
}
.move-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}
.move-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.mech-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.mech-head,
.mech-desc {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}
.mech {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  padding: 10px;
  margin-bottom: 10px;
}
.mech-head input {
  flex: 2;
  min-width: 150px;
}
.mw-sm {
  width: 70px !important;
}
.mw-lg {
  width: 130px !important;
}
.mech-desc .auto-grow {
  min-width: 0;
}
.mech-format {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: var(--bd-w) dashed var(--bd-color);
}
.mech-preview {
  font-size: 15px;
  font-weight: 700;
}
/* 「心」的图标行：触发按钮与说明文字同排 */
.mind-mark {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sys-reserve {
  padding: 14px;
  border: var(--bd-w) dashed var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  display: flex;
  align-items: center;
  gap: 10px;
}
.tag {
  font-size: 12px;
  color: var(--accent);
  border: var(--bd-w) var(--bd-style) var(--accent);
  border-radius: 999px;
  padding: 1px 8px;
  flex-shrink: 0;
}
.lob {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.rhd,
.pkm {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.rhd-class-preview {
  font-size: 14px;
  line-height: 1.7;
  color: var(--color-ink);
  border-left: 3px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 6%, transparent);
  border-radius: var(--radius);
  padding: 8px 12px;
}
.p-name-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.p-prefixes {
  display: flex;
  gap: 4px;
}
/* 多形态（QOL #7）：顶部吸顶形态条 + 分区标题提示 + 机制复制按钮 */
.form-bar {
  position: sticky;
  top: 0;
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0 0 10px;
  padding: 8px 10px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--color-bg) 92%, var(--accent) 8%);
  backdrop-filter: blur(6px);
}
.form-bar__label {
  font-size: 11px;
  letter-spacing: 2px;
  color: var(--color-ink-dim);
  margin-right: 2px;
}
.form-bar__tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  font-size: 12px;
  line-height: 1;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  color: var(--color-ink-dim);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}
.form-bar__tab b {
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}
.form-bar__name {
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.form-bar__tab:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.form-bar__tab.on {
  background: var(--accent);
  color: #1b1408;
  border-color: var(--accent);
  font-weight: 600;
}
.form-hint {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0;
  color: var(--color-ink-dim);
}
.mech-copy {
  display: inline-flex;
  gap: 4px;
}
.mech-copy__btn {
  font-variant-numeric: tabular-nums;
}
.mech-copy__btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
/* 切换形态的轻量过渡：只动各分区块，形态条保持稳定 */
.sheet-editor.is-swapping .sec {
  animation: formSwap 0.21s ease;
}
@keyframes formSwap {
  from {
    opacity: 0.4;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sheet-editor.is-swapping .sec {
    animation: none;
  }
}
.shared-on {
  border-color: var(--accent);
  color: var(--accent);
  font-weight: 600;
}
.sys-toggle {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  padding: 12px 14px;
  background: var(--color-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--color-ink);
  cursor: pointer;
  font-weight: 600;
}
.toggle-label input {
  width: auto;
  margin: 0;
  flex-shrink: 0;
}
.lob-grid {
  margin-top: 4px;
}
.lob-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding-top: 10px;
  border-top: var(--bd-w) dashed var(--bd-color);
}
.lob-label {
  font-size: 12px;
  color: var(--color-ink-dim);
  font-weight: 600;
}
.panic-stage {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.panic-stage label {
  font-size: 12px;
  color: var(--accent);
}
.panic-stage .auto-grow {
  resize: none;
  overflow-y: hidden;
  line-height: 1.6;
}
.seg {
  display: inline-flex;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: 999px;
  overflow: hidden;
  align-self: flex-start;
}
.seg-btn {
  background: transparent;
  border: none;
  color: var(--color-ink-dim);
  font-size: 13px;
  padding: 6px 16px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.seg-btn.is-on {
  background: var(--accent);
  color: #1b1408;
  font-weight: 600;
}
.mini {
  background: transparent;
  border: var(--bd-w) dashed var(--bd-color);
  color: var(--color-ink-dim);
  border-radius: var(--radius);
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
}
.mini:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.x {
  background: none;
  border: none;
  color: var(--color-ink-faint);
  cursor: pointer;
  font-size: 15px;
  font-weight: 700;
}
.hint {
  font-size: 12px;
  color: var(--color-ink-faint);
  margin: 2px 0 8px;
}
.inherit-fill {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 12px;
}
.inherit-fill > span {
  margin-right: 4px;
  color: var(--color-ink-dim);
  font-size: 12px;
}
/* 同化 / 侵蚀 / 超频提示：绿色侧条说明，不进校验、不阻塞保存 */
.hint--inherit {
  border-left: 2px solid var(--color-capacity, #3f8a4d);
  padding-left: 8px;
  color: var(--color-ink-dim);
  line-height: 1.5;
}
.deck-grid > .expressionist-card { margin-right: 24px; }
.deck-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}
</style>
