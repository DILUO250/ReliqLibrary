<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Librarian, LibrarianSheet, Mechanism, BattleCard } from '@rtl/shared'
import {
  parseSheet,
  BATTLE_SYSTEMS,
  professionLabel,
  elementAttributeDisplay,
  elementIconUrl,
  passiveForForm,
  formMechanisms,
  formAttributes,
  isSecondaryUnit,
  isInheritingForm,
  normalizeCardFinish,
} from '@rtl/shared'
import { cardComponent } from '@/app/theme/resolve'
import StatGlyph from '../floor/components/StatGlyph.vue'
import RenderedText from '../terms/RenderedText.vue'
import TermMarkIcon from '@/app/pages/utility/turris/terms/TermMarkIcon.vue'
import FieldText from '@/features/turris/fields/FieldText.vue'
import { TAG_STYLES } from '@/features/turris/terms/tagStyles'
import type { TermFormat } from '@rtl/shared'
import { formatToCss } from '@/features/turris/terms/core/format'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { collectPrivateTerms } from '@/features/turris/terms/privateTerms'
import LibrarianStars from '@/app/pages/utility/turris/librarian/LibrarianStars.vue'
import { api } from '@/app/services/api'
import { downloadBoth, renderLibrarian, renderLibrarianHtml, stampText, type ExportFormat } from '@/features/turris/export'
import ExportMenu from '@/features/turris/export/ExportMenu.vue'
import { showToast } from '@/app/stores/toast'

function tagStyle(type: string): Record<string, string> {
  const f: TermFormat =
    TAG_STYLES[type] ?? { color: '#eee2cb', bold: false, italic: false, underline: 'none' }
  return formatToCss(f)
}

function mechNameStyle(m: Mechanism): Record<string, string> {
  return m.format ? formatToCss(m.format) : {}
}
function mindNameStyle(mind: { name: string; format?: TermFormat }): Record<string, string> {
  return mind.format ? formatToCss(mind.format) : {}
}

const props = defineProps<{
  librarian: Librarian
  roman: string
  /** 宿主核心书页：附加单位继承宿主的私人词库（渲染与悬浮面板用） */
  hostSheet?: LibrarianSheet | null
  /** 全量馆员（个人导出时解析宿主名用；可选） */
  allLibrarians?: Librarian[]
}>()
const emit = defineEmits<{ (e: 'close', portraitAdapt?: number, showHiddenAttrs?: number): void }>()

/** 个人导出：点一下选格式（HTML / Markdown / 两份都要）。 */
const exporting = ref(false)
async function exportLibrarian(format: ExportFormat = 'both'): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  try {
    let all = props.allLibrarians
    if (!all) {
      all = (await api.list<Librarian>('librarians')).filter((l) => l.department === 'turris')
    }
    const stamp = stampText(new Date())
    downloadBoth(
      props.librarian.name || '未命名馆员',
      {
        md: renderLibrarian(props.librarian, { index: 1, allLibrarians: all }),
        html: renderLibrarianHtml(props.librarian, { index: 1, allLibrarians: all, meta: `导出 ${stamp}` }),
      },
      format,
    )
    showToast(format === 'both' ? '已导出 HTML + Markdown' : format === 'md' ? '已导出 Markdown' : '已导出 HTML')
  } finally {
    exporting.value = false
  }
}

const sheet = computed(() => parseSheet(props.librarian.sheet))
const system = computed(() => (sheet.value ? BATTLE_SYSTEMS[sheet.value.battleSystem] : undefined))
const activeFormIndex = ref(0)
const activeForm = computed(() => sheet.value?.forms?.[activeFormIndex.value] ?? sheet.value?.forms?.[0])
const isMultiForm = computed(() => (sheet.value?.forms?.length ?? 1) >= 2)
const FORM_ROMAN = ['I', 'II', 'III', 'IV']
const resist = computed(() => activeForm.value?.resist)

/** 当前形态的特殊机制（多形态 QOL #7：机制按形态独立存储）。 */
const activeMechanisms = computed<Mechanism[]>(() => {
  const s = sheet.value
  if (!s) return []
  return formMechanisms(s, activeFormIndex.value)
})

/** 切换形态时的整体过渡（不重建 DOM，只做淡入 + 位移）。 */
const swapping = ref(false)
let swapTimer: ReturnType<typeof setTimeout> | null = null
watch(activeFormIndex, () => {
  swapping.value = true
  if (swapTimer) clearTimeout(swapTimer)
  swapTimer = setTimeout(() => {
    swapping.value = false
  }, 230)
})

/** 草稿口径：抗性以 ×倍率 显示。 */
function resistValue(v: number | undefined): string {
  return `×${(v ?? 1).toFixed(1)}`
}

/* ---------- 被动 / 机制（左下能力区，新版渲染器：词条带小点） ---------- */
const passiveItems = computed(() => {
  const list = sheet.value?.passives ?? []
  const idx = activeFormIndex.value
  return list.map((p, i) => {
    const v = passiveForForm(p, idx)
    return { num: i + 1, name: v.name, effect: v.effect }
  })
})

/** 词条详情大窗：null = 关闭。`emoji` = 私人机制选定的分类图标（标题行用）。 */
const detail = ref<null | { kicker: string; name: string; emoji?: string; sub: string; style: Record<string, string>; text: string }>(null)
function openPassive(p: { num: number; name: string; effect: string }) {
  detail.value = {
    kicker: `PASSIVE ${String(p.num).padStart(2, '0')} / 被动能力`,
    name: p.name,
    sub: '',
    style: {},
    text: p.effect,
  }
}
function openMech(m: Mechanism, i: number) {
  const parts: string[] = []
  if (m.stack) parts.push(`${m.stack}层`)
  if (m.type) parts.push(m.type)
  detail.value = {
    kicker: `MECHANISM ${String(i + 1).padStart(2, '0')} / 特殊机制`,
    name: m.name,
    emoji: m.emoji,
    sub: parts.join(' · '),
    style: mechNameStyle(m),
    text: m.desc ?? '',
  }
}
function closeDetail() {
  detail.value = null
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (detail.value) closeDetail()
    else close()
  }
}
/* 全屏覆盖期间锁定底层页面滚动。 */
watch(
  () => props.librarian,
  () => {
    document.body.style.overflow = 'hidden'
  },
  { immediate: true },
)
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
  if (swapTimer) clearTimeout(swapTimer)
})

/* ---------- 系统机制区（沿用现有逻辑：理智/EGO/心、RHD、PKM） ---------- */
const sd = computed(() => sheet.value?.systemData ?? null)
const sdHasSanity = computed(() => {
  const d = sd.value
  return !!d && (d.hasSanity ?? (d.sanityMax != null || d.sanityMin != null || !!d.sanityGainCond || !!d.sanityLossCond || !!d.panicType || !!d.panicLow || !!d.panicPanic))
})
const sdHasEgo = computed(() => {
  const d = sd.value
  return !!d && (d.hasEgo ?? (!!d.egoManifest || !!d.distortionName))
})
const sdHasMind = computed(() => {
  const d = sd.value
  return !!d && (d.hasMind ?? (!!d.mind?.name || !!d.mind?.effect))
})

const rhdElement = computed(() => (system.value?.id === 'rhd' ? sd.value?.elementDamage ?? null : null))
const rhdProfession = computed(() => {
  const name = sd.value?.profession ?? ''
  return name && system.value?.id === 'rhd' ? professionLabel(name) : ''
})
/** RHD 法术抗性：与体力/失衡抗性同一面板；未填写显示「—」。 */
const rhdMagicResist = computed(() => {
  if (system.value?.id !== 'rhd') return null
  const v = sd.value?.magicResist
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '—'
})

/** 显示/关闭隐藏属性的开关（默认关闭；从单位持久化值 showHiddenAttrs 读取）。 */
const showHidden = ref(props.librarian.showHiddenAttrs === 1)

/* ---------- 二级单位（QOL #15） ---------- */
/** 二级单位：衍生物/附加单位（不占楼层编号），只有它们才带召唤物容量。 */
const isSecondary = computed(() => isSecondaryUnit(props.librarian))
/** 同化 / 侵蚀 / 超频：体力、失衡抗性、速度区间三项全 0 → 数值继承宿主。 */
const inheritingForm = computed(() => isInheritingForm(activeForm.value))
/** 容量圆里的数字（随形态切换；一级单位 / 未填写 = null → 不渲染）。 */
const formCapacity = computed<number | null>(() => {
  if (!isSecondary.value) return null
  const v = activeForm.value?.summonCapacity
  return typeof v === 'number' && Number.isFinite(v) ? v : null
})

/**
 * 基础数值面板副项（12.1 · 方案 F）：重量 / 失衡抗性 / [RHD 法术抗性] / 速度区间。
 * - 速度区间恒为整行（full），吸收列数余数，任何组合都不留空格；
 * - 法术抗性为系统专属（ghost → 虚线边框），缺失时不占位，面板自动落到两列；
 * - 副项 ≥4 时面板升三列（模板按 statChips.length 判定，新增属性只需往数组里加一项）。
 */
type StatChip = {
  key: string
  icon: string
  label: string
  value: string
  valueTail?: string
  full?: boolean
  ghost?: boolean
}
const statChips = computed<StatChip[]>(() => {
  const f = activeForm.value
  const inh = inheritingForm.value
  const list: StatChip[] = [
    { key: 'weight', icon: 'weight', label: '重量', value: String(f?.weight ?? '—') },
    // 同化/侵蚀/超频单位三项全 0：失衡抗性与速度不显示 0，显示「—」（体力另由主位接管）。
    { key: 'stagger', icon: 'stagger', label: '失衡抗性', value: inh ? '—' : String(f?.stagger ?? '—') },
  ]
  if (rhdMagicResist.value != null) {
    list.push({ key: 'ward', icon: 'ward', label: '法术抗性', value: rhdMagicResist.value, ghost: true })
  }
  list.push({
    key: 'speed',
    icon: 'speed',
    label: '速度区间',
    value: inh ? '—' : String(f?.speedMin ?? '—'),
    ...(inh ? {} : { valueTail: String(f?.speedMax ?? '—') }),
    full: true,
  })
  return list
})

/** 单位元素属性（过滤留空，返回真实属性 0~2 个）。 */
const unitAttrs = computed(() =>
  elementAttributeDisplay(sheet.value ? formAttributes(sheet.value, activeFormIndex.value) : []),
)

/** 非 BASE/PKM 单位的元素属性被归类为「隐藏属性」。 */
const attrsAreHidden = computed(() => {
  const id = sheet.value?.battleSystem
  return id !== 'base' && id !== 'pkm'
})

/** 元素属性是否显示：BASE/PKM 常态显示；非 BASE/PKM 依赖 showHidden 开关。 */
const showAttrs = computed(() => !attrsAreHidden.value || showHidden.value)

const privateTerms = computed<PrivateTerm[]>(() => {
  const s = sheet.value
  if (!s) return []
  // 多形态 QOL #7：私人字典随形态切换（心保持共享）。
  return collectPrivateTerms(s, props.hostSheet, activeFormIndex.value)
})

/* ---------- 卡组区：按系统 deckZones 分区，每行固定三张，尺寸随根元素自适应 ---------- */
const zones = computed(() => system.value?.deckZones ?? [])
const zoneCards = computed(() =>
  zones.value.map((z) => ({
    zone: z,
    cards: (activeForm.value?.cards?.[z.key] as BattleCard[] | undefined) ?? [],
  })),
)
const totalCards = computed(() => zoneCards.value.reduce((n, z) => n + z.cards.length, 0))

/* 大内容延迟渲染：先显示骨架占位，两帧后再挂载完整卡面，避免弹窗动画被阻塞。 */
const ready = ref(false)
let raf1 = 0
let raf2 = 0
onMounted(() => {
  raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(() => {
      ready.value = true
    })
  })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf1)
  cancelAnimationFrame(raf2)
})

/* 卡组固定三列：列宽随容器自适应（1fr），卡内元素由 VisualCard 按自身宽度等比缩放。
   观察对象为右栏滚动容器（G 版唯一滚动容器），卡宽锚定右栏宽度、不再锚定视口。 */
const DECK_GAP = 14
const SCROLLBAR_ALLOWANCE = 12
const scrollEl = ref<HTMLElement | null>(null)
const deckWidth = ref(0)
let deckResize: ResizeObserver | null = null
const deckCardWidth = computed(() =>
  Math.max(150, Math.floor((deckWidth.value - SCROLLBAR_ALLOWANCE - DECK_GAP * 2) / 3)),
)
const EXPRESSIONIST_TRACK_ALLOWANCE = 24
function cardWidthFor(card: BattleCard): number {
  const allowance = normalizeCardFinish(card.finish) === 'expressionist' ? EXPRESSIONIST_TRACK_ALLOWANCE : 0
  return Math.max(120, deckCardWidth.value - allowance)
}
onMounted(() => {
  deckResize = new ResizeObserver((entries) => {
    deckWidth.value = Math.floor(entries[0]?.contentRect.width ?? 0)
  })
})
watch(scrollEl, (el) => {
  if (el) deckResize?.observe(el)
})
onBeforeUnmount(() => {
  deckResize?.disconnect()
  deckResize = null
})

/* ---------- 右缘目录：scroll-spy + 平滑跳转（G 版长页） ----------
   注意：跳转只滚容器，绝不重建 DOM —— 重建会让 scrollTop 归零，
   观感就是「先弹回顶部再滑下去」。 */
const SEC_IDS = ['sec-deck', 'sec-passive', 'sec-mech'] as const
const activeSec = ref<string>('sec-deck')
let spyLock = 0

function sectionTop(el: HTMLElement, sec: HTMLElement): number {
  return sec.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
}

function onScroll(): void {
  const el = scrollEl.value
  if (!el) return
  // 跳转期间锁定高亮，避免平滑滚动途中的中间位置把标记甩回去
  if (Date.now() < spyLock) return
  const probe = el.scrollTop + 120
  let active: string = SEC_IDS[0]
  for (const id of SEC_IDS) {
    const sec = el.querySelector<HTMLElement>('#' + id)
    if (!sec) continue
    if (sectionTop(el, sec) - 120 <= probe) active = id
  }
  activeSec.value = active
}

/**
 * 跳到指定区段。
 * 卡面/字体是陆续渲染的，点击瞬间的 scrollHeight 往往比最终值小，
 * 目标位置会被底部 clamp 掉 —— 所以按 260/620/1100ms 多次校准落点。
 * 全程只滚容器、不重建 DOM（重建会让 scrollTop 归零，观感像被抽两下）。
 */
function scrollToSec(id: string): void {
  const el = scrollEl.value
  if (!el) return
  const sec = el.querySelector<HTMLElement>('#' + id)
  if (!sec) return
  const aim = () => {
    el.scrollTo({ top: Math.max(0, sectionTop(el, sec) - 8), behavior: 'smooth' })
  }
  spyLock = Date.now() + 1250
  activeSec.value = id
  aim()
  for (const t of [260, 620, 1100]) window.setTimeout(aim, t)
  window.setTimeout(onScroll, 1300)
}

/* ---------- 立绘取景（异形立绘响应式适配，通用规则） ----------
   只按「图片长宽比 + 是否衍生单位」分四类取景，不针对某个角色定制：
   1) 竖幅（比 ≤ 0.85）→ 默认 contain，脚底对齐基线；
   2) 正方形（0.85~1.15）→ 裁掉透明边后统一放大到 SQUARE_FILL 高度；
   3) 宽幅武器（比 > 1.15，常规馆员）→ 整图右侧贴框 + 高度 WIDE_FILL，武器向左越界；
   4) 宽幅衍生单位（比 > 1.15，hostLibrarianId 非空）→ 横向展示。

   总开关 PORTRAIT_FRAMING：改成 false 即整体关闭、回到以前所有立绘统一
   contain + center bottom 的效果（不裁边、不越界、不横向）。 */
const PORTRAIT_FRAMING = true
const WIDE_FILL = 0.53
const SQUARE_FILL = 0.72
const PORTRAIT_BASELINE = 47

const portraitImg = ref<HTMLImageElement | null>(null)
const portraitSrc = ref(props.librarian.portrait)
const portraitAdapt = ref(props.librarian.portraitAdapt ?? 1)
const useAdapt = computed(() => PORTRAIT_FRAMING && portraitAdapt.value === 1)
const portraitClass = ref('')
const portraitStyle = ref<Record<string, string>>({})
type PortraitKind = 'normal' | 'square' | 'wide' | 'beast'
const portraitKind = ref<PortraitKind>('normal')
let portraitTrimmed = false
const portraitReady = ref(false)

/** 裁掉图片四周的透明像素，返回紧凑图 dataURL；无透明/裁不动则返回 null。 */
function trimTransparent(img: HTMLImageElement): string | null {
  const w = img.naturalWidth
  const h = img.naturalHeight
  if (!w || !h) return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)
  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(0, 0, w, h).data
  } catch {
    return null
  }
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > 8) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return null
  const tw = maxX - minX + 1
  const th = maxY - minY + 1
  if (tw >= w && th >= h) return null
  const out = document.createElement('canvas')
  out.width = tw
  out.height = th
  out.getContext('2d')!.drawImage(canvas, minX, minY, tw, th, 0, 0, tw, th)
  return out.toDataURL('image/png')
}

/** 依据当前 portraitKind 计算内联定位样式（纯展示，不落库）。 */
function applyPortraitFrame(): void {
  const img = portraitImg.value
  const zone = img?.parentElement
  if (!img || !zone) return
  const natW = img.naturalWidth
  const natH = img.naturalHeight
  if (!natW || !natH) return
  const rect = zone.getBoundingClientRect()
  const zoneH = rect.height
  const availH = zoneH - PORTRAIT_BASELINE

  // 复位为默认竖幅（CSS 里 contain + center bottom）
  portraitClass.value = ''
  portraitStyle.value = {}

  if (portraitKind.value === 'square') {
    const scale = (availH * SQUARE_FILL) / natH
    const w = natW * scale
    const h = natH * scale
    // G 版：立绘整体朝右（scaleX(-1)），横向居中不越界
    portraitStyle.value = {
      top: 'auto',
      right: 'auto',
      bottom: `${PORTRAIT_BASELINE}px`,
      left: '50%',
      width: `${w}px`,
      height: `${h}px`,
      transform: 'translateX(-50%) scaleX(-1)',
    }
  } else if (portraitKind.value === 'wide') {
    const scale = (availH * WIDE_FILL) / natH
    const w = natW * scale
    const h = natH * scale
    portraitStyle.value = {
      top: 'auto',
      right: 'auto',
      bottom: `${PORTRAIT_BASELINE}px`,
      left: '50%',
      width: `${w}px`,
      height: `${h}px`,
      transform: 'translateX(-50%) scaleX(-1)',
      pointerEvents: 'none',
    }
  } else if (portraitKind.value === 'beast') {
    portraitStyle.value = {
      position: 'static',
      width: '100%',
      height: 'auto',
      maxHeight: '70%',
    }
    portraitClass.value = 'is-beast'
  }
  // 取景完成，淡入显示，避免首帧出现「缩放跳变」。
  portraitReady.value = true
}

function onPortraitLoad(): void {
  if (!useAdapt.value) {
    portraitReady.value = true
    return
  }
  const img = portraitImg.value
  if (!img) return
  const natW = img.naturalWidth
  const natH = img.naturalHeight
  if (!natW || !natH) return

  if (portraitTrimmed) {
    // 已裁边的正方形：按「sprite 放大」取景
    portraitKind.value = 'square'
    requestAnimationFrame(applyPortraitFrame)
    return
  }

  const ratio = natW / natH
  const isDerived = props.librarian.hostLibrarianId != null

  if (ratio > 1.15) {
    portraitKind.value = isDerived ? 'beast' : 'wide'
    requestAnimationFrame(applyPortraitFrame)
    return
  }
  if (ratio >= 0.85) {
    const dataUrl = trimTransparent(img)
    if (dataUrl) {
      portraitTrimmed = true
      portraitKind.value = 'square'
      portraitSrc.value = dataUrl
      return
    }
    // 无透明通道裁不动：退回竖幅
    portraitKind.value = 'normal'
    requestAnimationFrame(applyPortraitFrame)
    return
  }
  portraitKind.value = 'normal'
  requestAnimationFrame(applyPortraitFrame)
}

function onPortraitResize(): void {
  if (portraitKind.value !== 'normal') requestAnimationFrame(applyPortraitFrame)
}

/** 重置取景状态并还原原图（撤销可能的裁边）。 */
function resetPortrait(): void {
  portraitTrimmed = false
  portraitKind.value = 'normal'
  portraitClass.value = ''
  portraitStyle.value = {}
  portraitSrc.value = props.librarian.portrait
  portraitReady.value = false
}

/** 切换异形适配开关（仅改本地视觉，不立即落库）。 */
function toggleAdapt(): void {
  portraitAdapt.value = portraitAdapt.value === 1 ? 0 : 1
  resetPortrait()
}

/** 关闭预览：设置若有改动，退出时落库；随后把最终值随 close 事件带出去。 */
function close(): void {
  const initialAdapt = props.librarian.portraitAdapt ?? 1
  const initialHidden = props.librarian.showHiddenAttrs ?? 0
  const patch: Record<string, number> = {}
  if (portraitAdapt.value !== initialAdapt) patch.portraitAdapt = portraitAdapt.value
  const hiddenVal = showHidden.value ? 1 : 0
  if (hiddenVal !== initialHidden) patch.showHiddenAttrs = hiddenVal
  if (Object.keys(patch).length) {
    api.update('librarians', props.librarian.id, patch).catch((e) => {
      console.error('保存预览设置失败：', e)
    })
  }
  emit('close', portraitAdapt.value, showHidden.value ? 1 : 0)
}

watch(
  () => props.librarian.id,
  () => {
    portraitAdapt.value = props.librarian.portraitAdapt ?? 1
    showHidden.value = props.librarian.showHiddenAttrs === 1
    resetPortrait()
  },
)

onMounted(() => window.addEventListener('resize', onPortraitResize))
onBeforeUnmount(() => window.removeEventListener('resize', onPortraitResize))
</script>

<template>
  <div class="pv-overlay" role="dialog" aria-label="馆员预览">
    <div class="app">
      <!-- 顶栏 -->
      <header class="topbar">
        <div class="brand">
          <span class="tri"></span>
          <div>
            <b>迎书楼 · 馆员预览</b>
            <small>CURATOR COMBAT ARCHIVE</small>
          </div>
        </div>
        <div class="op-actions">
          <label v-if="PORTRAIT_FRAMING" class="op-toggle" :title="portraitAdapt === 1 ? '异形适配：开（点击关闭，恢复原版强行适配）' : '异形适配：关（点击开启）'">
            <span>异形适配</span>
            <button type="button" class="adapt-switch" :class="{ 'adapt-switch--on': portraitAdapt === 1 }" role="switch" :aria-checked="portraitAdapt === 1" @click="toggleAdapt">
              <span class="adapt-switch__knob"></span>
            </button>
          </label>
          <label class="op-toggle" title="显示/关闭隐藏属性（如元素属性）">
            <span>隐藏属性</span>
            <button type="button" class="adapt-switch" :class="{ 'adapt-switch--on': showHidden }" role="switch" :aria-checked="showHidden" @click="showHidden = !showHidden">
              <span class="adapt-switch__knob"></span>
            </button>
          </label>
        </div>
        <span class="crumb">馆员预览 / {{ roman || '——' }} / {{ system?.zh ?? '—' }}</span>
        <div class="top-actions">
          <!-- 多形态切换（QOL #7）：横排挤在退出按钮左侧，有几个形态就几个按钮 -->
          <span v-if="isMultiForm" class="form-tabs" role="tablist" aria-label="形态切换">
            <button
              v-for="(f, fi) in sheet!.forms"
              :key="fi"
              type="button"
              class="form-tab"
              :class="{ on: fi === activeFormIndex }"
              role="tab"
              :aria-selected="fi === activeFormIndex"
              :title="f.name || `形态 ${fi + 1}`"
              @click="activeFormIndex = fi"
            >
              <b class="form-tab__roman">{{ FORM_ROMAN[fi] }}</b>
              <span class="form-tab__name">{{ f.name || `形态 ${fi + 1}` }}</span>
            </button>
          </span>
          <button class="exit-btn" type="button" @click="close()">退出</button>
        </div>
      </header>

      <template v-if="sheet && ready">
        <div class="workspace g-wrap">
          <!-- 左栏：基础信息（内嵌滚动）+ 立绘（固定占比） -->
          <aside class="g-left">
            <div class="g-left__info">
              <div class="identity">
                <div class="identity-head">
                  <div class="identity-copy">
                    <div class="eyebrow">ACTIVE CURATOR / {{ roman || '——' }}</div>
                    <h1 class="name">{{ sheet.name }}</h1>
                    <div class="title">{{ librarian.title }}</div>
                  </div>
                  <div v-if="unitAttrs.length" class="element-badges" :class="{ 'is-hidden': !showAttrs }" aria-label="元素属性">
                    <img v-for="t in unitAttrs" :key="t" class="element-badge" :src="elementIconUrl(t)" :alt="t" :title="t" />
                  </div>
                </div>
                <LibrarianStars :stars="librarian.stars" :rarity="librarian.rarity" :capacity="formCapacity" size="preview" />
                <div class="identity-chips">
                  <span class="chip chip--red">迎书楼</span>
                  <span class="chip">{{ system?.zh ?? '—' }}</span>
                </div>
                <div v-if="librarian.affiliation" class="affiliation">{{ librarian.affiliation }}</div>
              </div>

              <!-- 基础数值面板（12.1 · 方案 F：体力主位 + 带图标副项，速度区间恒占整行） -->
              <div class="stat-block" :class="{ 'is-swapping': swapping }">
                <div class="stat-panel">
                  <div class="stat-hero">
                    <div class="stat-hero-head">
                      <StatGlyph name="hp" />
                      <small>体力 / HP</small>
                    </div>
                    <b v-if="inheritingForm" class="stat-hero-inherit" title="同化 / 侵蚀 / 超频单位，数值继承宿主">INHERIT</b>
                    <b v-else>{{ activeForm?.hp ?? '—' }}</b>
                    <span class="stat-hero-unit">VITALITY</span>
                  </div>
                  <div class="stat-chips" :class="{ 'stat-chips--even': statChips.length % 2 === 0 }">
                    <div
                      v-for="c in statChips"
                      :key="c.key"
                      class="stat-chip"
                      :class="{ 'stat-chip--full': c.full, 'stat-chip--ghost': c.ghost }"
                    >
                      <span class="stat-chip-label">
                        <StatGlyph :name="c.icon" />
                        <small>{{ c.label }}</small>
                      </span>
                      <b>
                        {{ c.value
                        }}<template v-if="c.valueTail"><i class="stat-chip-dash">–</i>{{ c.valueTail }}</template>
                      </b>
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="resist" class="resists" :class="{ 'is-swapping': swapping }" aria-label="伤害抗性">
                <div class="resist-row">
                  <div class="resist-label">物理抗性</div>
                  <div class="r-cell"><small>斩击</small><b>{{ resistValue(resist.physic.slash) }}</b></div>
                  <div class="r-cell"><small>突刺</small><b>{{ resistValue(resist.physic.pierce) }}</b></div>
                  <div class="r-cell"><small>打击</small><b>{{ resistValue(resist.physic.strike) }}</b></div>
                </div>
                <div class="resist-row">
                  <div class="resist-label">失衡抗性</div>
                  <div class="r-cell"><small>斩击</small><b>{{ resistValue(resist.chaos.slash) }}</b></div>
                  <div class="r-cell"><small>突刺</small><b>{{ resistValue(resist.chaos.pierce) }}</b></div>
                  <div class="r-cell"><small>打击</small><b>{{ resistValue(resist.chaos.strike) }}</b></div>
                </div>
              </div>

              <!-- 系统机制 · 情感等级（理智 / EGO / 心） -->
              <section v-if="sd && (sdHasSanity || sdHasEgo || sdHasMind)" class="sysblock">
                <div class="sysblock-head">系统机制 · 情感等级</div>
                <div v-if="sdHasSanity" class="sysrow">
                  <div class="sysrow-title sanity-light">理智值机制</div>
                  <div class="sysmeta"><span class="sanity-deep">上限</span> <b>{{ sd!.sanityMax ?? '—' }}</b> · <span class="sanity-deep">下限</span> <b>{{ sd!.sanityMin ?? '—' }}</b></div>
                  <div v-if="sd!.sanityGainCond" class="systext">
                    <b class="sanity-light">理智值增加条件</b>：<RenderedText :text="sd!.sanityGainCond ?? ''" :private-terms="privateTerms" term-marker />
                  </div>
                  <div v-if="sd!.sanityLossCond" class="systext">
                    <b class="sanity-light">理智值减少条件</b>：<RenderedText :text="sd!.sanityLossCond ?? ''" :private-terms="privateTerms" term-marker />
                  </div>
                  <div v-if="sd!.panicType || sd!.panicLow || sd!.panicPanic" class="systext">
                    <div class="syssub"><span class="sanity-deep">恐慌类型</span> 〔<span class="panic-red">{{ sd!.panicType || '未命名' }}</span>〕</div>
                    <div v-if="sd!.panicLow"><b class="panic-red">士气低落</b>：<RenderedText :text="sd!.panicLow ?? ''" :private-terms="privateTerms" term-marker /></div>
                    <div v-if="sd!.panicPanic"><b class="panic-red">陷入恐慌</b>：<RenderedText :text="sd!.panicPanic ?? ''" :private-terms="privateTerms" term-marker /></div>
                  </div>
                </div>
                <div v-if="sdHasEgo" class="sysrow">
                  <div class="sysrow-title">扭曲的自我 &amp; 绽放EGO</div>
                  <div v-if="sd!.distortionName" class="systext"><b>扭曲的自我</b>：{{ sd!.distortionName }}</div>
                  <div v-if="sd!.egoManifest" class="systext"><b>绽放EGO</b>：{{ sd!.egoManifest }}</div>
                </div>
                <div v-if="sdHasMind" class="sysrow">
                  <div class="sysrow-title">心 &amp; 望</div>
                  <div v-if="sd!.mind" class="systext systext--mind">
                    <b class="mind-name" :style="mindNameStyle(sd!.mind!)"><TermMarkIcon :emoji="sd!.mind!.emoji" :dot="false" /><FieldText mode="name" :text="sd!.mind!.name" /></b>
                    <span v-if="sd!.mind!.effect" class="mind-effect"><RenderedText :text="sd!.mind!.effect ?? ''" :private-terms="privateTerms" term-marker /></span>
                  </div>
                </div>
              </section>

              <!-- RHD 系统机制 -->
              <section v-if="system?.id === 'rhd' && sd && (rhdElement != null || rhdProfession)" class="sysblock">
                <div class="sysblock-head">系统机制 · 部署点数</div>
                <div v-if="rhdElement != null" class="systext"><b>元素损伤上限</b>：{{ rhdElement }} 点</div>
                <div v-if="rhdProfession" class="systext"><b>职业</b>：<RenderedText :text="rhdProfession" :private-terms="privateTerms" /></div>
              </section>

              <!-- PKM 系统机制 -->
              <section v-if="system?.id === 'pkm' && sd" class="sysblock">
                <div class="sysblock-head">系统机制 · 奇迹能量</div>
                <div v-if="sd!.megaForm" class="systext"><b>MEGA 形态</b>：{{ sd!.megaForm }}</div>
                <div v-if="sd!.zMove" class="systext"><b>专属 Z 招式</b>：{{ sd!.zMove }}</div>
                <div v-if="sd!.gmaxForm" class="systext"><b>超极巨形态</b>：{{ sd!.gmaxForm }}</div>
                <div v-if="sd!.teraType && sd!.teraType !== '无属性'" class="systext"><b>太晶属性</b>：{{ sd!.teraType }}</div>
              </section>
            </div>

            <!-- 立绘：固定在左栏底部，占比 49%，整体翻转为朝右 -->
            <section class="portrait-zone" :class="portraitClass" aria-label="馆员完整立绘">
              <img
                v-if="librarian.portrait"
                ref="portraitImg"
                :key="portraitAdapt"
                :src="portraitSrc"
                :alt="`${librarian.name} 完整立绘`"
                :style="portraitStyle"
                :class="{ 'is-framed': portraitReady }"
                @load="onPortraitLoad"
              />
              <span v-else class="portrait-ph">暂无立绘</span>
              <div class="portrait-note">
                <span>{{ librarian.name }}</span>
                <ExportMenu
                  class="portrait-export"
                  :label="exporting ? '导出中…' : '导出'"
                  :disabled="exporting"
                  @pick="exportLibrarian"
                />
              </div>
            </section>
          </aside>

          <!-- 右栏：唯一滚动容器（卡组 → 被动能力 → 特殊机制） -->
          <main ref="scrollEl" class="g-scroll" @scroll.passive="onScroll">
            <!-- 卡组 -->
            <section id="sec-deck" class="g-sec">
              <div class="g-sec-head">
                <b>出战卡组</b>
                <small>按卡区独立组织 / 每行固定三张</small>
                <span class="g-sec-en">
                  {{ totalCards }} 张
                </span>
              </div>
              <div class="g-sec-body" :class="{ 'is-swapping': swapping }">
                <p v-if="totalCards === 0" class="deck-empty">该馆员尚未配置卡牌。</p>
                <section v-for="zc in zoneCards" v-else :key="zc.zone.key" class="card-zone">
                  <div class="zone-head">
                    <b>▲ {{ zc.zone.label }}</b>
                    <span>{{ zc.cards.length }} 张<template v-if="zc.zone.hint"> / {{ zc.zone.hint }}</template></span>
                  </div>
                  <div class="card-grid">
                    <component
                      :is="cardComponent(c.finish)"
                      v-for="(c, i) in zc.cards"
                      v-memo="[c, privateTerms, deckCardWidth]"
                      :key="zc.zone.key + '-c' + i"
                      :card="c"
                      :width="cardWidthFor(c)"
                      :cost-label="system?.costLabel ?? '费用'"
                      render-terms
                      :private-terms="privateTerms"
                      class="card-grid__item"
                    />
                  </div>
                </section>
              </div>
            </section>

            <!-- 被动能力 -->
            <section id="sec-passive" class="g-sec g-sec--ability">
              <div class="g-sec-head">
                <b>被动能力</b>
                <small>{{ passiveItems.length }} 条</small>
                <span class="g-sec-en">PASSIVES</span>
              </div>
              <div class="g-sec-body" :class="{ 'is-swapping': swapping }">
                <button
                  v-for="p in passiveItems"
                  :key="'p' + p.num"
                  type="button"
                  class="ability-row"
                  @click="openPassive(p)"
                >
                  <b>{{ String(p.num).padStart(2, '0') }}　<FieldText mode="name" :text="p.name" :stamp-scale="0.76" /></b>
                  <span class="ability-body"><RenderedText :text="p.effect" :private-terms="privateTerms" term-marker /></span>
                </button>
                <p v-if="!passiveItems.length" class="deck-empty">该形态暂无被动能力。</p>
              </div>
            </section>

            <!-- 特殊机制 -->
            <section id="sec-mech" class="g-sec g-sec--ability">
              <div class="g-sec-head">
                <b>特殊机制</b>
                <small>{{ activeMechanisms.length }} 条</small>
                <span class="g-sec-en">MECHANISMS</span>
              </div>
              <div class="g-sec-body" :class="{ 'is-swapping': swapping }">
                <button
                  v-for="(m, i) in activeMechanisms"
                  :key="'m' + i"
                  type="button"
                  class="ability-row ability-row--mech"
                  @click="openMech(m, i)"
                >
                  <b><TermMarkIcon :emoji="m.emoji" :dot="false" :gap="0.75" /><span :style="mechNameStyle(m)"><FieldText mode="name" :text="m.name" :stamp-scale="0.76" /><template v-if="m.stack">　{{ m.stack }}层</template></span><template v-if="m.type">　/ <span :style="tagStyle(m.type)">{{ m.type }}</span></template></b>
                  <span v-if="m.desc" class="ability-body"><RenderedText :text="m.desc" :private-terms="privateTerms" term-marker /></span>
                </button>
                <p v-if="!activeMechanisms.length" class="deck-empty">该形态暂无特殊机制。</p>
              </div>
            </section>
          </main>

          <!-- 右缘目录：scroll-spy + 平滑跳转 -->
          <nav class="g-toc" aria-label="页面目录">
            <button
              class="toc-item"
              :class="{ on: activeSec === 'sec-deck' }"
              type="button"
              @click="scrollToSec('sec-deck')"
            >
              出战卡组 <small>{{ totalCards }}</small>
            </button>
            <button
              class="toc-item"
              :class="{ on: activeSec === 'sec-passive' }"
              type="button"
              @click="scrollToSec('sec-passive')"
            >
              被动能力 <small>{{ passiveItems.length }}</small>
            </button>
            <button
              class="toc-item"
              :class="{ on: activeSec === 'sec-mech' }"
              type="button"
              @click="scrollToSec('sec-mech')"
            >
              特殊机制 <small>{{ activeMechanisms.length }}</small>
            </button>
          </nav>
        </div>

        <!-- 页脚 -->
        <footer class="footer">
          <span>核心书页 / CORE PAGE · {{ system?.code ?? '—' }}　　数据原文来自馆藏数据库</span>
          <div class="legend">
            <span>被动与卡组视框独立滚动</span>
            <span>点击能力条目 · 大窗阅读</span>
          </div>
        </footer>
      </template>

      <template v-else-if="sheet">
        <div class="pv-skel" aria-hidden="true">
          <div class="skel-shimmer pv-skel__portrait"></div>
          <div class="pv-skel__mid">
            <div v-for="i in 3" :key="i" class="skel-shimmer pv-skel__block"></div>
          </div>
          <div class="skel-shimmer pv-skel__deck"></div>
        </div>
      </template>

      <p v-else class="pv-empty">该馆员尚未填写核心书页数据。</p>
    </div>

    <!-- 词条详情大窗 -->
    <div v-if="detail" class="ability-detail" @click.self="closeDetail">
      <div class="detail-card">
        <div class="detail-top">
          <span class="detail-kicker">{{ detail.kicker }}</span>
          <button class="detail-close" type="button" @click="closeDetail">× 返回列表</button>
        </div>
        <h2 :style="detail.style"><TermMarkIcon v-if="detail.emoji" :emoji="detail.emoji" :dot="false" :gap="0.7" /><FieldText mode="name" :text="detail.name" :stamp-scale="0.66" /></h2>
        <p v-if="detail.sub" class="detail-subtitle">{{ detail.sub }}</p>
        <div class="detail-full">
          <RenderedText :text="detail.text" :private-terms="privateTerms" term-marker />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ========== 主题跟随：全部消费 tokens/themes 变量，不再写死赤阵沙盘色板 ========== */
.pv-overlay {
  --pv-bg: var(--color-bg);
  --pv-panel: var(--color-surface);
  --pv-panel2: var(--color-surface-2);
  --pv-topbar: var(--color-surface);
  --pv-cream: var(--color-ink);
  --pv-muted: var(--color-ink-dim);
  --pv-faint: var(--color-ink-faint);
  --pv-red: var(--danger);
  --pv-red2: var(--turris);
  --pv-chipbg: var(--color-surface-2);
  --pv-chipbd: var(--color-line);
  --pv-chipink: var(--color-ink-dim);
  --pv-redchip-bg: var(--turris);
  --pv-redchip-bd: color-mix(in srgb, var(--turris) 65%, #fff 35%);
  --pv-redchip-ink: #fff4ea;
  --pv-line: var(--color-line);
  --pv-gold: var(--color-gold);

  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(8, 6, 4, 0.6);
  color: var(--pv-cream);
  font-family: 'Microsoft YaHei', 'PingFang SC', system-ui, sans-serif;
}

.app {
  height: 100%;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--pv-bg);
  position: relative;
  overflow: hidden;
}
.app::after {
  content: '';
  position: absolute;
  inset: 6px;
  border: 1px solid var(--color-line);
  pointer-events: none;
  z-index: 20;
}

/* ---------- 顶栏 ---------- */
.topbar {
  flex: 0 0 auto;
  min-height: 62px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 clamp(16px, 2vw, 24px);
  background: var(--pv-topbar);
  border-bottom: 1px solid var(--pv-line);
}
.brand {
  display: flex;
  gap: 12px;
  align-items: center;
}
.tri {
  width: 0;
  height: 0;
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-bottom: 15px solid var(--pv-red2);
}
.brand b {
  font: 600 16px var(--font-serif);
  letter-spacing: 3px;
  color: var(--pv-cream);
}
.brand small {
  display: block;
  color: var(--color-ink-faint);
  font-size: 8px;
  letter-spacing: 2px;
  margin-top: 3px;
}
.crumb {
  font-size: 10px;
  color: var(--color-ink-dim);
  letter-spacing: 1px;
  flex: 1;
  text-align: center;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.op-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
}
.op-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  font-size: 11px;
  color: var(--color-ink-dim);
  letter-spacing: 1px;
  user-select: none;
}
.op-toggle .adapt-switch {
  width: 40px;
  height: 22px;
  border-radius: 11px;
}
.op-toggle .adapt-switch__knob {
  width: 18px;
  height: 18px;
}
.op-toggle .adapt-switch--on .adapt-switch__knob {
  transform: translateX(18px);
}
/* —— 多形态切换（QOL #7）：页头内横排，紧贴「退出」左侧，有几个形态就几个按钮 —— */
.top-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.form-tabs {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px;
  margin: 0;
}
.form-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  font-size: 11px;
  line-height: 1;
  letter-spacing: 0;
  color: var(--pv-redchip-ink);
  border: 1px solid var(--pv-redchip-bd);
  border-radius: 2px;
  background: var(--pv-redchip-bg);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}
.form-tab:hover {
  border-color: var(--turris);
  color: var(--turris);
}
.form-tab__roman {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 10px;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}
.form-tab__name {
  max-width: 76px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.form-tab.on {
  background: var(--turris);
  border-color: var(--turris);
  color: #1b1408;
  font-weight: 700;
}
/* 窄屏只留罗马数字，保证页头不换行 */
@media (max-width: 1280px) {
  .form-tab__name {
    display: none;
  }
}

/* —— 形态切换的轻量过渡：不重建 DOM，只做淡入 + 位移 —— */
.is-swapping {
  animation: formSwap 0.23s ease;
}
@keyframes formSwap {
  from {
    opacity: 0.35;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-swapping {
    animation: none;
  }
}

.exit-btn {
  padding: 7px 18px;
  border: 1px solid var(--pv-redchip-bd);
  background: var(--pv-redchip-bg);
  color: var(--pv-redchip-ink);
  font-size: 12px;
  letter-spacing: 2px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.exit-btn:hover {
  background: color-mix(in srgb, var(--turris) 80%, #fff 20%);
}

/* ---------- G 版两栏工作区：左栏固定 / 右栏唯一滚动 / 右缘目录 ---------- */
.workspace {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(280px, 28%) minmax(0, 1fr) auto;
}

/* 左栏：基础信息（内嵌滚动）+ 立绘（固定 49%） */
.g-left {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: 1px solid var(--pv-line);
  background: var(--pv-panel);
}
.g-left__info {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: 13px 16px 18px;
}
.g-left__info::-webkit-scrollbar {
  width: 6px;
}
.g-left__info::-webkit-scrollbar-thumb {
  background: rgba(233, 221, 198, 0.16);
  border-radius: 3px;
}
.g-left .portrait-zone {
  flex: 0 0 49%;
  min-height: 120px;
  border-top: 1px solid var(--pv-line);
  border-left: 0;
}

/* 左栏（窄栏）尺寸重标：旧组件的 clamp 是按 320~400px 三栏栏宽调的，
   放进 280~430px 的左栏会顶边、挤压、比例失衡，这里统一收一档。 */
.g-left .identity-head {
  gap: 10px;
}
.g-left .element-badge {
  width: 68px;
  height: 68px;
}
.g-left .name {
  margin-top: 4px;
  font-size: clamp(25px, 2.05vw, 36px);
  line-height: 1.18;
}
.g-left .title {
  font-size: 13px;
}
.g-left .eyebrow {
  letter-spacing: 1.5px;
}
.g-left .identity {
  padding-bottom: 12px;
}
.g-left .stat-block {
  margin-top: 11px;
}
.g-left .stat-panel {
  gap: 8px;
}
.g-left .stat-hero {
  flex: 0 0 92px;
  padding: 8px 10px;
}
.g-left .stat-hero > b {
  font-size: clamp(20px, 1.5vw, 26px);
}
.g-left .stat-hero-head {
  gap: 5px;
}
.g-left .stat-chips {
  gap: 6px;
}
.g-left .stat-chip {
  padding: 6px 8px;
  gap: 2px;
}
.g-left .stat-chip > b {
  font-size: 13px;
}
.g-left .resists {
  margin-top: 10px;
}
.g-left .resist-row {
  grid-template-columns: 46px repeat(3, 1fr);
  gap: 4px;
  font-size: 10px;
}
.g-left .sysblock {
  padding-bottom: 2px;
}
/* 容器兜底：左栏再窄（<340px 可用宽）时，体力块与副项改竖排，避免挤压 */
@container (max-width: 340px) {
  .stat-panel {
    flex-direction: column;
  }
  .stat-hero {
    flex: 0 0 auto;
  }
}

/* 右栏：唯一滚动容器（卡组 → 被动 → 机制连续滚） */
.g-scroll {
  position: relative;
  scrollbar-width: thin;
  scrollbar-color: rgba(233, 221, 198, 0.2) transparent;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-behavior: smooth;
  scroll-padding-top: 8px;
  padding-bottom: 64px;
}

/* 两个滚动区统一细滚动条（WebKit）：8px、深色、圆角，滑轨透明 */
.g-scroll::-webkit-scrollbar,
.g-left__info::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.g-scroll::-webkit-scrollbar-track,
.g-left__info::-webkit-scrollbar-track {
  background: transparent;
}
.g-scroll::-webkit-scrollbar-thumb,
.g-left__info::-webkit-scrollbar-thumb {
  background: rgba(233, 221, 198, 0.16);
  border-radius: 4px;
}
.g-scroll::-webkit-scrollbar-thumb:hover,
.g-left__info::-webkit-scrollbar-thumb:hover {
  background: rgba(233, 221, 198, 0.3);
}

/* 区段与吸顶标题 */
.g-sec {
  position: relative;
}
.g-sec-head {
  position: sticky;
  top: 0;
  z-index: 12;
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 10px 20px;
  background: color-mix(in srgb, var(--pv-panel) 96%, transparent);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid var(--pv-line);
}
.g-sec-head b {
  font: 600 12px var(--font-serif);
  letter-spacing: 2.5px;
}
.g-sec-head small {
  font-size: 9.5px;
  color: var(--pv-faint);
  letter-spacing: 0.5px;
}
.g-sec-en {
  margin-left: auto;
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--pv-faint);
  opacity: 0.8;
}
.g-sec-body {
  padding: 12px 20px 26px;
}

/* 风味文本降级（G 版「低级文本」）：字号 -1~2px、更淡、灰框收住。
   类名来自共用渲染件 TermSegs.vue（.rt-flavor 短文本 / .rt-flavor-block 长文本）。 */
.g-sec-body :deep(.rt-flavor),
.g-sec-body :deep(.rt-flavor-block) {
  font-size: 0.98em;
  opacity: 0.84;
}
.g-sec-body :deep(.rt-flavor__pill),
.g-sec-body :deep(.rt-flavor-block) {
  --rt-flavor-cap-bg: color-mix(in srgb, var(--pv-faint) 9%, transparent);
}

/* 右缘目录（竖向，不占栏宽） */
.g-toc {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  /* 右侧让出 9px：.app::after 的装饰边框画在 inset 6px 处，
     目录直接贴边会被那条竖线从按钮中间切过去 */
  padding: 10px 9px 10px 3px;
  border-left: 1px solid var(--pv-line);
  background: var(--pv-panel);
}
.toc-item {
  writing-mode: vertical-rl;
  text-orientation: mixed;
  display: flex;
  align-items: center;
  gap: 6px;
  font: inherit;
  font-size: 10px;
  letter-spacing: 3px;
  color: var(--pv-faint);
  background: transparent;
  border: 0;
  border-radius: 3px;
  padding: 10px 4px;
  cursor: pointer;
  transition: 0.15s;
  border-left: 2px solid transparent;
}
.toc-item small {
  font-size: 8px;
  letter-spacing: 1px;
  opacity: 0.7;
}
.toc-item:hover {
  color: var(--pv-cream);
}
.toc-item.on {
  color: var(--pv-gold);
  background: rgba(224, 181, 100, 0.08);
}
.toc-item.on::before {
  content: '◆';
  font-size: 7px;
  writing-mode: horizontal-tb;
}

/* ---------- 立绘区 ---------- */
.portrait-zone {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 50% 70%, color-mix(in srgb, var(--turris) 22%, transparent), transparent 63%),
    linear-gradient(155deg, var(--color-surface), var(--color-bg));
  border-left: 1px solid var(--pv-line);
  min-width: 0;
}
.portrait-zone::before {
  content: '';
  position: absolute;
  width: 58%;
  aspect-ratio: 245 / 215;
  left: 10%;
  top: 22%;
  border: 1px solid color-mix(in srgb, var(--turris) 40%, transparent);
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
  background: color-mix(in srgb, var(--turris) 8%, transparent);
}
.portrait-zone::after {
  content: '';
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 46px;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--color-gold) 55%, transparent), transparent);
}
.portrait-zone img {
  position: absolute;
  z-index: 2;
  inset: 0 0 47px 0;
  width: 100%;
  height: calc(100% - 47px);
  object-fit: contain;
  object-position: center bottom;
  /* G 版：所有立绘统一翻转为朝右（原图画法朝左，右侧留白构图别扭） */
  transform: scaleX(-1);
  filter: drop-shadow(0 15px 20px rgba(0, 0, 0, 0.5));
  opacity: 0;
  transition: opacity 0.18s ease;
}
.portrait-zone img.is-framed {
  opacity: 1;
}
/* 宽幅武器 / 正方形放大：允许立绘越界（武器向左铺到卡牌区） */
.portrait-zone.is-overflow {
  overflow: visible;
}
/* 衍生单位横向展示：居中 */
.portrait-zone.is-beast {
  align-items: center;
}

/* ---------- 异形适配开关（立绘区右上角，iOS 胶囊滑块） ---------- */
.portrait-adapt {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 8px;
}
.portrait-adapt__label {
  font-size: 11px;
  letter-spacing: 1px;
  color: var(--color-ink-faint);
}
.adapt-switch {
  position: relative;
  width: 46px;
  height: 26px;
  border-radius: 13px;
  border: 1px solid var(--pv-line);
  padding: 0;
  background: rgba(255, 255, 255, 0.16);
  cursor: pointer;
  transition: background 0.2s ease;
}
.adapt-switch--on {
  background: #34c759;
  border-color: transparent;
}
.adapt-switch__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
  transition: transform 0.2s ease;
}
.adapt-switch--on .adapt-switch__knob {
  transform: translateX(20px);
}
.portrait-ph {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--pv-faint);
  font-size: 13px;
  letter-spacing: 2px;
}
.portrait-note {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: 17px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--pv-faint);
  font-size: 8px;
  letter-spacing: 1px;
  z-index: 3;
}
.portrait-export {
  border: 1px solid color-mix(in srgb, var(--pv-faint) 45%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--molten-dark) 55%, transparent);
  color: var(--pv-faint);
  font-size: 8px;
  letter-spacing: 1px;
  padding: 1px 8px;
  cursor: pointer;
}
.portrait-export:hover {
  color: var(--molten-light);
  border-color: var(--molten-red-bright);
}
.portrait-export:disabled {
  opacity: 0.55;
  cursor: default;
}

/* ---------- 中央信息区 ---------- */
.center-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: 1px solid var(--pv-line);
  background: var(--pv-panel);
}
.center-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: clamp(14px, 1.6vh, 22px) clamp(14px, 1.4vw, 20px);
}
.identity {
  border-bottom: 1px solid var(--pv-line);
  padding-bottom: 15px;
}
.identity-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.identity-copy {
  min-width: 0;
}
.element-badges {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
  align-items: flex-start;
}
/* 隐藏属性时仅隐藏图标本身（保留占位），避免名字换行位置因开关而突变 */
.element-badges.is-hidden .element-badge {
  visibility: hidden;
}
.element-badge {
  width: 64px;
  height: 64px;
  display: block;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
}
.eyebrow {
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--color-ink-dim);
}
.name {
  margin: 6px 0 0;
  font: 600 clamp(24px, 2.2vw, 34px) var(--font-serif);
  color: var(--pv-cream);
  line-height: 1.15;
}
.title {
  margin-top: 4px;
  font-size: 12px;
  color: var(--pv-muted);
}
.identity-chips {
  margin-top: 10px;
  display: none;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  display: inline-block;
  padding: 5px 8px;
  border: 1px solid var(--pv-chipbd);
  background: var(--pv-chipbg);
  color: var(--pv-chipink);
  font-size: 9px;
}
.chip--red {
  background: var(--pv-redchip-bg);
  border-color: var(--pv-redchip-bd);
  color: var(--pv-redchip-ink);
}
.affiliation {
  margin-top: 10px;
  font-size: 11px;
  color: var(--pv-gold);
  letter-spacing: 1px;
}

/* ---------- 基础数值面板（12.1 · 方案 F：体力主位 + 带图标副项） ---------- */
/* 关键前提：本面板住在预览弹窗的 info 栏里，三栏布局下该栏只有 320~400px（1440 视窗实测 374，
   面板 333）。所有系统统一「主位块 120 + 副项两列两行、格内标签上行数值下行」，
   靠竖排格 + 两列把 4 项压成 2 行，与主位块高度相仿，不再出现左侧高条右侧碎块。
   .stat-block 是容器查询的基准：面板可用宽度与工作区列宽/单列塌陷都无关，只跟它自己有关。 */
.stat-block {
  margin-top: 14px;
  container-type: inline-size;
}
.stat-panel {
  display: flex;
  gap: 12px;
  align-items: stretch;
}
.stat-hero {
  flex: 0 0 120px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 12px 14px;
  /* 草稿的 rgba(192,74,50,…) 即 --turris，改用 color-mix 跟色板走 */
  background: linear-gradient(
    160deg,
    color-mix(in srgb, var(--turris) 28%, transparent),
    color-mix(in srgb, var(--turris) 8%, transparent) 65%
  );
  border: 1px solid color-mix(in srgb, var(--turris) 75%, #fff 25%);
}
.stat-hero-head {
  display: flex;
  align-items: center;
  gap: 7px;
  /* 图标走 currentColor 继承（子组件 SVG 不写死颜色） */
  color: var(--pv-gold);
}
.stat-hero-head small {
  font-size: 12px;
  letter-spacing: 1.5px;
  color: var(--pv-muted);
  white-space: nowrap;
}
.stat-hero > b {
  margin-top: 4px;
  /* 主位块宽度固定 120（内容 90），字号上限压到 34px：4 位体力仍有余量，不挤爆边框 */
  font: 600 clamp(26px, 2.1vw, 34px) var(--font-serif);
  color: var(--pv-cream);
  line-height: 1.05;
}
/* 同化 / 侵蚀 / 超频单位：体力位不显示 0，改显示 INHERIT。
   七个字母比四位数字宽，单独压一档字号 + 收紧字距，120px 主位块内不换行、不溢边。 */
.stat-hero > b.stat-hero-inherit {
  font-family: var(--font-sans);
  font-size: clamp(15px, 1.15vw, 18px);
  font-weight: 700;
  letter-spacing: .04em;
  white-space: nowrap;
  color: var(--pv-gold);
}
.stat-hero-unit {
  margin-top: 2px;
  font-size: 9px;
  letter-spacing: 1px;
  color: var(--pv-faint);
}
.stat-chips {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
/* 恒两列；副项数为奇数时最后一项（速度区间）整行兜底，偶数时它回填第二列 —— 任何组合都不留半格 */
.stat-chips--even .stat-chip--full {
  grid-column: auto;
}
.stat-chip {
  /* 竖排：图标 + 名称一行，数值另起一行；两列铺开，2 行副项条与 120px 主位块高度相仿 */
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 3px;
  min-width: 0;
  padding: 8px 10px;
  background: var(--pv-panel2);
  border: 1px solid var(--pv-line);
}
.stat-chip--full {
  grid-column: 1 / -1;
}
/* 系统专属（法术抗性）：虚线边框 + 金色图标，明示非全员持有 */
.stat-chip--ghost {
  border-style: dashed;
}
.stat-chip--ghost .stat-chip-label {
  color: var(--pv-gold);
}
.stat-chip-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  color: var(--pv-muted);
}
.stat-chip-label small {
  font-size: 10px;
  letter-spacing: 1px;
  color: inherit;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat-chip > b {
  max-width: 100%;
  font: 600 18px var(--font-serif);
  color: var(--pv-cream);
  line-height: 1.15;
}
.stat-chip-dash {
  margin: 0 1px;
  font-style: normal;
  font-size: 13px;
  color: var(--pv-faint);
}

.resists {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.resist-row {
  display: grid;
  grid-template-columns: minmax(64px, auto) repeat(3, 1fr);
  gap: 6px;
  align-items: center;
}
.resist-label {
  font-size: 10px;
  color: var(--pv-muted);
  letter-spacing: 1px;
}
.r-cell {
  border: 1px solid var(--pv-line);
  background: var(--pv-panel2);
  padding: 6px 8px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.r-cell small {
  font-size: 11px;
  color: var(--pv-faint);
}
.r-cell b {
  font-size: 12px;
  color: var(--pv-cream);
}

/* 系统机制块（理智 / EGO / 心 / RHD / PKM） */
.sysblock {
  margin-top: 14px;
  border: 1px solid var(--pv-line);
  background: var(--pv-panel2);
  padding: 12px 14px;
}
.sysblock-head {
  font-size: 11px;
  letter-spacing: 2px;
  color: var(--pv-gold);
  border-bottom: 1px solid var(--pv-line);
  padding-bottom: 8px;
  margin-bottom: 8px;
}
.sysrow + .sysrow {
  margin-top: 10px;
}
.sysrow-title {
  font-size: 10px;
  color: var(--color-ink-dim);
  letter-spacing: 1px;
  margin-bottom: 4px;
}
.sysmeta {
  font-size: 11px;
  color: var(--pv-muted);
}
.sysmeta b {
  color: var(--color-sanity);
}
/* 理智值相关硬编码配色（用户指定，不随主题；提高优先级以覆盖 .systext b 等规则） */
.sanity-light,
.systext b.sanity-light,
.sysrow-title.sanity-light {
  color: #00b0f0;
}
.sanity-deep,
.systext .sanity-deep {
  color: #0070c0;
}
.panic-red,
.systext b.panic-red {
  color: #ee0000;
}
.systext {
  font-size: 12px;
  line-height: 1.7;
  color: var(--pv-cream);
  margin-bottom: 10px;
}
/* 心：标题独占一行，描述独占一块并保留原文换行（- 起条目） */
.systext--mind { display: grid; gap: 3px; }
.systext--mind > .mind-name { display: block; }
.systext--mind .mind-effect { display: block; white-space: pre-wrap; }
.systext + .systext {
  margin-top: 4px;
}
.systext b {
  color: var(--pv-gold);
}
.syssub {
  color: var(--pv-muted);
  margin-bottom: 2px;
}
/* ---------- 左下能力面板 ---------- */
.ability-panel {
  flex: 0 0 42%;
  min-height: 30%;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--pv-line);
  background: var(--pv-panel2);
}
.panel-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px clamp(14px, 1.4vw, 20px);
  border-bottom: 1px solid var(--pv-line);
}
.panel-title b {
  font-size: 13px;
  letter-spacing: 2px;
  color: var(--pv-cream);
}
.panel-title span {
  margin-left: 10px;
  font-size: 9px;
  color: var(--pv-muted);
}
.ability-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px clamp(14px, 1.4vw, 20px) 14px;
}
.group-label {
  margin: 10px 0 6px;
  font-size: 10px;
  letter-spacing: 2px;
  color: var(--pv-gold);
  font-weight: 600;
}
.ability-row {
  display: block;
  width: 100%;
  text-align: left;
  border: none;
  border-left: 2px solid var(--pv-line);
  background: transparent;
  padding: 7px 10px;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease;
  font: inherit;
  color: inherit;
  /* QOL #10：能力行多为长文本，屏外跳过布局绘制；auto 记住真实高度防跳动 */
  content-visibility: auto;
  contain-intrinsic-size: auto 64px;
}
.ability-row:hover {
  background: color-mix(in srgb, var(--accent) 8%, transparent);
  border-left-color: var(--turris);
}
.ability-row + .ability-row {
  margin-top: 4px;
}
.ability-row b {
  display: block;
  font-size: 14px;
  color: var(--pv-cream);
  white-space: nowrap;
}
.ability-row--mech b {
  color: var(--color-ink);
}
.ability-body {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.75;
  color: var(--pv-muted);
  /* 保留效果原文中的换行符：缩略行也按草稿做多行排版渲染 */
  white-space: pre-line;
}

/* ---------- 卡组区 ---------- */
.deck-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--pv-bg);
}
.deck-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px clamp(14px, 1.4vw, 20px);
  border-bottom: 1px solid var(--pv-line);
  background: var(--pv-topbar);
}
.deck-head b {
  display: block;
  font-size: 14px;
  letter-spacing: 2px;
  color: var(--pv-cream);
}
.deck-head small {
  display: block;
  margin-top: 2px;
  font-size: 9px;
  color: var(--pv-muted);
}
.deck-total {
  font-size: 22px;
  color: var(--pv-red2);
}
.deck-total small {
  font-size: 9px;
  color: var(--pv-muted);
  margin-left: 4px;
}
.deck-total__form {
  display: block;
  text-align: right;
  font-size: 11px;
  color: var(--pv-muted);
  letter-spacing: 1px;
  margin-bottom: 2px;
}
.deck-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: auto;
  padding: 14px clamp(14px, 1.4vw, 20px) 20px;
}
.deck-empty {
  color: var(--pv-faint);
  font-size: 12px;
}
.card-zone + .card-zone {
  margin-top: 18px;
}
.zone-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}
.zone-head b {
  font-size: 12px;
  letter-spacing: 2px;
  color: var(--pv-gold);
}
.zone-head span {
  font-size: 9px;
  color: var(--pv-faint);
}
.card-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  overflow: visible;
}
body .card-grid__item.expressionist-card {
  content-visibility: visible;
}
.card-grid__item {
  position: relative;
  overflow: visible;
  min-width: 0;
  /* QOL #10：屏外卡面跳过布局/绘制（老师 20 张卡大多在可视区外）。
     auto 关键字让浏览器记住渲染过的真实尺寸，避免滚动条跳动。 */
  content-visibility: auto;
  contain-intrinsic-size: auto 240px 520px;
}

/* ---------- 页脚 ---------- */
.footer {
  flex: 0 0 auto;
  min-height: 34px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px clamp(16px, 2vw, 24px);
  border-top: 1px solid var(--pv-line);
  background: var(--pv-topbar);
  font-size: 9px;
  letter-spacing: 1px;
  color: var(--pv-faint);
}
.legend {
  display: flex;
  gap: 16px;
}

/* ---------- 骨架占位 ---------- */
.pv-skel {
  flex: 1;
  display: grid;
  grid-template-columns: clamp(240px, 22vw, 340px) clamp(320px, 26vw, 400px) 1fr;
  gap: 0;
  min-height: 0;
}
.pv-skel__portrait,
.pv-skel__deck {
  margin: 16px;
}
.pv-skel__mid {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 16px;
}
.pv-skel__block {
  flex: 1;
}
.skel-shimmer {
  position: relative;
  background: var(--pv-panel2);
  overflow: hidden;
}
.skel-shimmer::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, rgba(233, 221, 198, 0.08), transparent);
  animation: skel-sweep 1.4s ease-in-out infinite;
}
@keyframes skel-sweep {
  100% {
    transform: translateX(100%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .skel-shimmer::after {
    animation: none;
  }
}
.pv-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--pv-faint);
  font-size: 13px;
}

/* ---------- 词条详情大窗 ---------- */
.ability-detail {
  position: fixed;
  inset: 0;
  z-index: 300;
  background: rgba(10, 8, 9, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(20px, 5vw, 80px);
}
.detail-card {
  width: min(860px, 100%);
  max-height: 100%;
  overflow-y: auto;
  background: var(--pv-panel);
  border: 1px solid var(--pv-redchip-bd);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
  padding: clamp(20px, 3vw, 36px);
}
.detail-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.detail-kicker {
  font-size: 10px;
  letter-spacing: 2px;
  color: var(--pv-gold);
}
.detail-close {
  border: 1px solid var(--pv-chipbd);
  background: var(--pv-chipbg);
  color: var(--pv-chipink);
  font-size: 11px;
  padding: 5px 12px;
  cursor: pointer;
}
.detail-close:hover {
  background: color-mix(in srgb, var(--accent) 15%, var(--color-surface-2));
}
.detail-card h2 {
  margin: 0;
  font-family: 'Alibaba PuHuiTi 3.0', 'Alibaba PuHuiTi', 'Microsoft YaHei', 'PingFang SC', system-ui, sans-serif;
  font-size: clamp(20px, 2.4vw, 30px);
  font-weight: 600;
  color: var(--pv-cream);
}
.detail-subtitle {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--pv-muted);
  letter-spacing: 1px;
}
.detail-full {
  margin-top: 16px;
  border-top: 1px solid var(--pv-line);
  padding-top: 16px;
  font-size: 14px;
  line-height: 1.9;
  color: var(--pv-cream);
  white-space: pre-wrap;
}

/* 滚动条统一赤阵风格 */
.center-scroll::-webkit-scrollbar,
.ability-scroll::-webkit-scrollbar,
.deck-scroll::-webkit-scrollbar,
.detail-card::-webkit-scrollbar {
  width: 8px;
}
.center-scroll::-webkit-scrollbar-thumb,
.ability-scroll::-webkit-scrollbar-thumb,
.deck-scroll::-webkit-scrollbar-thumb,
.detail-card::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--color-ink-dim) 35%, transparent);
}
.center-scroll::-webkit-scrollbar-track,
.ability-scroll::-webkit-scrollbar-track,
.deck-scroll::-webkit-scrollbar-track,
.detail-card::-webkit-scrollbar-track {
  background: transparent;
}

/* 窄视窗降级：三栏改纵向堆叠 */
@media (max-width: 1100px) {
  .workspace {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(200px, 30vh) auto auto;
    overflow-y: auto;
  }
  .portrait-zone {
    min-height: 200px;
  }
  .portrait-zone img {
    position: static;
    height: 100%;
  }
  .center-pane,
  .deck-pane {
    border-right: none;
    border-top: 1px solid var(--pv-line);
  }
  .ability-panel {
    flex: 0 0 auto;
    max-height: 50vh;
  }
}

/* 基础数值面板宽度降级（基准 = .stat-block 自身宽度，不是视口）：
   列数恒定两列（所有系统一致，绝不为塞下而退列），主位块始终 120px。
   空间不足时先收紧内距，再让标签换行——宁可格子变高，也不截断名称。 */
@container (max-width: 400px) {
  .stat-chip {
    padding: 7px 8px;
    gap: 2px;
  }
  .stat-chip-label {
    gap: 4px;
  }
}
@container (max-width: 340px) {
  .stat-chip {
    padding: 6px 8px;
  }
  /* 格子窄到 4 字名称放不下一行时换行显示（失衡/抗性），不用省略号 */
  .stat-chip-label {
    align-items: flex-start;
  }
  .stat-chip-label small {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.25;
    text-overflow: clip;
  }
}
@container (max-width: 239px) {
  .stat-chips {
    grid-template-columns: minmax(0, 1fr);
  }
  .stat-chip--full {
    grid-column: 1 / -1;
  }
}
</style>
