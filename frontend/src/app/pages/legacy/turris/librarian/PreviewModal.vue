<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Librarian, LibrarianSheet, Mechanism, BattleCard } from '@rtl/shared'
import {
  parseSheet,
  BATTLE_SYSTEMS,
  professionLabel,
  pkmAttributeDisplay,
  passiveForForm,
  formMechanisms,
  isInheritingForm,
} from '@rtl/shared'
import Modal from '@/app/pages/utility/shared/Modal.vue'
import StsCard from '../card/paperback/Card.vue'
import RenderedTextV1 from '../terms/RenderedText.vue'
import { TAG_STYLES } from '@/features/turris/terms/tagStyles'
import type { TermFormat } from '@rtl/shared'
import { formatToCss } from '@/features/turris/terms/core/format'
import type { PrivateTerm } from '@/features/turris/terms/core/renderer'
import { collectPrivateTerms } from '@/features/turris/terms/privateTerms'

/**
 * 馆员预览（旧版 V1）：双栏（信息 + 立绘）+ StsCard 卡组 + 无词条小点渲染。
 * 与新版 DeckPreviewModal.vue（全屏三栏 + VisualCard + 词条小点）并列保留，
 * 由界面版本开关在调用方二选一。
 */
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
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

const sheet = computed(() => parseSheet(props.librarian.sheet))
const system = computed(() => (sheet.value ? BATTLE_SYSTEMS[sheet.value.battleSystem] : undefined))
const activeFormIndex = ref(0)
const activeForm = computed(() => sheet.value?.forms?.[activeFormIndex.value] ?? sheet.value?.forms?.[0])
/** 同化 / 侵蚀 / 超频（QOL #15）：体力/失衡/速度三项全 0 → 不显示 0，改显示继承。 */
const inheritingForm = computed(() => isInheritingForm(activeForm.value))
const isMultiForm = computed(() => (sheet.value?.forms?.length ?? 1) >= 2)
const FORM_ROMAN = ['I', 'II', 'III', 'IV']
const resist = computed(() => activeForm.value?.resist)

function resistLabel(v: number | undefined): string {
  if (v === 0.5) return '耐性'
  if (v === 1.5) return '脆弱'
  return '一般'
}

const passiveItems = computed(() => {
  const list = sheet.value?.passives ?? []
  const idx = activeFormIndex.value
  return list.map((p, i) => {
    const v = passiveForForm(p, idx)
    return { num: i + 1, name: v.name, effect: v.effect }
  })
})

/** 卡组区：按系统 deckZones 配置渲染（combat/special 通用，ego=LOB、modules=RHD、energy=PKM）。 */
const zones = computed(() => system.value?.deckZones ?? [])
const zoneCards = computed(() =>
  zones.value.map((z) => ({
    zone: z,
    cards: (activeForm.value?.cards?.[z.key] as BattleCard[] | undefined) ?? [],
  })),
)
const totalCards = computed(() => zoneCards.value.reduce((n, z) => n + z.cards.length, 0))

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

/** RHD 元素损伤/职业预览。 */
const rhdElement = computed(() => (system.value?.id === 'rhd' ? sd.value?.elementDamage ?? null : null))
const rhdProfession = computed(() => {
  const name = sd.value?.profession ?? ''
  return name && system.value?.id === 'rhd' ? professionLabel(name) : ''
})

/** PKM 属性三档显示：全无=训练师（隐藏属性栏）；一有一无=单属性；两有=双属性。 */
const pkmRealAttrs = computed(() => (system.value?.id === 'pkm' ? pkmAttributeDisplay(sd.value?.attributes) : []))

const privateTerms = computed<PrivateTerm[]>(() => {
  const s = sheet.value
  if (!s) return []
  // 多形态 QOL #7：私人字典随形态切换（心保持共享）。
  return collectPrivateTerms(s, props.hostSheet, activeFormIndex.value)
})

/** 当前形态的特殊机制（机制按形态独立存储）。 */
const activeMechanisms = computed<Mechanism[]>(() => {
  const s = sheet.value
  if (!s) return []
  return formMechanisms(s, activeFormIndex.value)
})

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
</script>

<template>
  <Modal :title="`馆员预览 · ${librarian.name}`" wide @close="emit('close')">
    <template v-if="sheet && !ready">
      <div class="pv-skel" aria-hidden="true">
        <div class="pv-skel__col">
          <div v-for="i in 4" :key="i" class="skel-shimmer pv-skel__block"></div>
        </div>
        <div class="pv-skel__side skel-shimmer"></div>
      </div>
    </template>
    <template v-else-if="sheet">
      <div class="detail-layout">
        <aside class="detail-info">
          <section class="block banner">
            <div class="banner__roman">
              {{ roman }} · {{ system?.code ?? '' }}
              <span v-if="isMultiForm" class="form-switch">
                <button v-for="(f, fi) in sheet!.forms" :key="fi" type="button" class="fs-btn" :class="{ on: fi === activeFormIndex }" :title="f.name || `形态 ${fi + 1}`" @click="activeFormIndex = fi">{{ FORM_ROMAN[fi] }}</button>
              </span>
            </div>
            <h3>{{ sheet.name }}<template v-if="isMultiForm && activeForm?.name"> · {{ activeForm.name }}</template></h3>
            <p class="title">{{ librarian.title }}</p>
            <p v-if="librarian.affiliation" class="affil">{{ librarian.affiliation }}</p>
            <div class="stats">
              <div><span class="k">体力</span><b v-if="inheritingForm" class="inherit">INHERIT</b><b v-else>{{ activeForm?.hp }}</b></div>
              <div><span class="k">重量</span><b>{{ activeForm?.weight }}</b></div>
              <div><span class="k">失衡抗性</span><b>{{ inheritingForm ? '—' : activeForm?.stagger }}</b></div>
              <div>
                <span class="k">速度</span>
                <b>{{ inheritingForm ? '—' : activeForm?.speedMin + '~' + activeForm?.speedMax }}</b>
              </div>
              <div v-if="system"><span class="k">系统</span><b>{{ system.zh }}</b></div>
            </div>
          </section>

          <section v-if="resist" class="block">
            <h4>抗性</h4>
            <div class="resists">
              <div class="r-group">
                <span class="r-title">物理</span>
                <span>斩 {{ resistLabel(resist.physic.slash) }}</span>
                <span>突 {{ resistLabel(resist.physic.pierce) }}</span>
                <span>打 {{ resistLabel(resist.physic.strike) }}</span>
              </div>
              <div class="r-group">
                <span class="r-title">失衡</span>
                <span>斩 {{ resistLabel(resist.chaos.slash) }}</span>
                <span>突 {{ resistLabel(resist.chaos.pierce) }}</span>
                <span>打 {{ resistLabel(resist.chaos.strike) }}</span>
              </div>
            </div>
          </section>

          <section v-if="system?.id === 'rhd' && sd && (rhdElement != null || rhdProfession)" class="block">
            <h4>系统机制 · 部署点数</h4>
            <div v-if="rhdElement != null" class="lobtext">
              <b>元素损伤上限</b>：{{ rhdElement }} 点
            </div>
            <div v-if="rhdProfession" class="lobtext">
              <b>职业</b>：<RenderedTextV1 :text="rhdProfession" :private-terms="privateTerms" />
            </div>
          </section>

          <section v-if="system?.id === 'pkm' && sd" class="block">
            <h4>系统机制 · 奇迹能量</h4>
            <div v-if="pkmRealAttrs.length" class="lobtext">
              <b>属性</b>：<span v-for="t in pkmRealAttrs" :key="t" class="pkmtag">{{ t }}</span>
            </div>
            <div v-else class="lobtext">训练师（无属性）</div>
            <div v-if="sd!.megaForm" class="lobtext">
              <b>MEGA 形态</b>：{{ sd!.megaForm }}
            </div>
            <div v-if="sd!.zMove" class="lobtext">
              <b>专属 Z 招式</b>：{{ sd!.zMove }}
            </div>
            <div v-if="sd!.gmaxForm" class="lobtext">
              <b>超极巨形态</b>：{{ sd!.gmaxForm }}
            </div>
            <div v-if="sd!.teraType && sd!.teraType !== '无属性'" class="lobtext">
              <b>太晶属性</b>：{{ sd!.teraType }}
            </div>
          </section>

          <section class="block">
            <h4>被动能力</h4>
            <div v-if="passiveItems.length" class="plist">
              <div v-for="p in passiveItems" :key="p.num" class="p-line">
                <span class="p-num">{{ p.num }}.</span>
                <span class="p-text p-text--indent">
                  <b>{{ p.name }}</b>：<RenderedTextV1 :text="p.effect" :private-terms="privateTerms" />
                </span>
              </div>
            </div>
            <p v-else class="empty">无被动能力</p>
          </section>

          <section v-if="activeMechanisms.length" class="block">
            <h4>特殊机制</h4>
            <div class="plist">
              <div v-for="(m, i) in activeMechanisms" :key="i" class="p-line">
                <span class="p-num">{{ i + 1 }}.</span>
                <span class="p-text">
                  <b :style="mechNameStyle(m)">{{ m.name }}</b><span v-if="m.stack">&nbsp;{{ m.stack }}层</span><span v-if="m.type"> · <span :style="tagStyle(m.type)">{{ m.type }}</span></span>
                  <span v-if="m.desc" class="mech-desc">
                    <RenderedTextV1 :text="m.desc" :private-terms="privateTerms" />
                  </span>
                </span>
              </div>
            </div>
          </section>

          <section v-if="sd && (sdHasSanity || sdHasEgo || sdHasMind)" class="block">
            <h4>系统机制 · 情感等级</h4>
            <div v-if="sdHasSanity" class="lobrow">
              <div class="lob-title sanityInfo">理智值机制</div>
              <div class="lobmeta">
                上限 <b class="stat-blue">{{ sd!.sanityMax ?? '—' }}</b> · 下限 <b class="stat-blue">{{ sd!.sanityMin ?? '—' }}</b>
              </div>
              <div v-if="sd!.sanityGainCond || sd!.sanityLossCond" class="lobtext">
                <div v-if="sd!.sanityGainCond">
                  <b class="sanityInfo">理智值增加条件</b>：<RenderedTextV1 :text="sd!.sanityGainCond ?? ''" :private-terms="privateTerms" />
                </div>
                <div v-if="sd!.sanityLossCond">
                  <b class="sanityInfo">理智值减少条件</b>：<RenderedTextV1 :text="sd!.sanityLossCond ?? ''" :private-terms="privateTerms" />
                </div>
              </div>
              <div v-if="sd!.panicType || sd!.panicLow || sd!.panicPanic" class="lobtext">
                <div class="lob-sub">恐慌类型 〔{{ sd!.panicType || '未命名' }}〕</div>
                <div>
                  <b class="lob-panic">士气低落</b> - [{{ sd!.panicType || '恐慌类型' }}]：
                  <RenderedTextV1 :text="sd!.panicLow ?? ''" :private-terms="privateTerms" />
                </div>
                <div>
                  <b class="lob-panic">陷入恐慌</b> - [{{ sd!.panicType || '恐慌类型' }}]：
                  <RenderedTextV1 :text="sd!.panicPanic ?? ''" :private-terms="privateTerms" />
                </div>
              </div>
            </div>
            <div v-if="sdHasEgo" class="lobrow">
              <div class="lob-title">扭曲的自我 &amp; 绽放EGO</div>
              <div v-if="sd!.distortionName" class="lobtext">
                <b>扭曲的自我</b>：{{ sd!.distortionName }}
              </div>
              <div v-if="sd!.egoManifest" class="lobtext">
                <b>绽放EGO</b>：{{ sd!.egoManifest }}
              </div>
            </div>
            <div v-if="sdHasMind" class="lobrow">
              <div class="lob-title">心 &amp; 望</div>
              <div v-if="sd!.mind" class="lobtext">
                <b :style="mindNameStyle(sd!.mind!)">{{ sd!.mind!.name }}</b>
                <span v-if="sd!.mind!.effect" class="mech-desc">
                  <RenderedTextV1 :text="sd!.mind!.effect ?? ''" :private-terms="privateTerms" />
                </span>
              </div>
            </div>
          </section>

          <section class="block">
            <h4>卡组（{{ totalCards }} 张，{{ system?.code === 'LOB' ? '3×3' : '每行 3 张' }}）</h4>
            <p v-if="totalCards === 0" class="empty">无卡牌</p>
            <div v-else class="deck">
              <template v-for="zc in zoneCards" :key="zc.zone.key">
                <StsCard
                  v-for="(c, i) in zc.cards"
                  :key="zc.zone.key + '-c' + i"
                  :card="c"
                  :height="280"
                  render-terms
                  :private-terms="privateTerms"
                  class="deck__item"
                />
              </template>
            </div>
          </section>
        </aside>

        <div class="detail-portrait">
          <img v-if="librarian.portrait" :src="librarian.portrait" :alt="librarian.name" />
          <span v-else class="ph">暂无立绘</span>
        </div>
      </div>
    </template>
    <p v-else class="empty">该馆员尚未填写核心书页数据。</p>
  </Modal>
</template>

<style scoped>
/* ---------- 骨架占位 ---------- */
.pv-skel {
  display: flex;
  gap: 20px;
  align-items: stretch;
}
.pv-skel__col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pv-skel__block {
  height: 120px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
}
.pv-skel__block:nth-child(2) {
  height: 90px;
}
.pv-skel__block:nth-child(3) {
  height: 160px;
}
.pv-skel__side {
  flex: 0 0 34%;
  max-width: 360px;
  min-width: 240px;
  min-height: 380px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
}
.skel-shimmer {
  position: relative;
  background: var(--color-surface-2);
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
.detail-layout {
  display: flex;
  gap: 20px;
  align-items: flex-start;
}
.detail-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.detail-portrait {
  position: sticky;
  top: 0;
  flex: 0 0 34%;
  max-width: 360px;
  min-width: 240px;
  height: calc(100vh - 240px);
  min-height: 380px;
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--color-bg);
  display: flex;
  align-items: center;
  justify-content: center;
}
.detail-portrait img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.ph {
  color: var(--color-ink-faint);
  font-size: 13px;
}
.banner {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.banner__roman {
  font-family: var(--font-display);
  color: var(--accent);
  letter-spacing: 0.06em;
  font-size: 13px;
}
.banner__roman .form-switch {
  margin-left: 8px;
  display: inline-flex;
  gap: 4px;
  vertical-align: middle;
}
.fs-btn {
  min-width: 22px;
  padding: 1px 6px;
  font-size: 12px;
  line-height: 1.4;
  font-family: var(--font-display);
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  background: var(--color-bg);
  color: var(--color-ink-dim);
  cursor: pointer;
}
.fs-btn:hover {
  border-color: var(--accent);
}
.fs-btn.on {
  background: var(--accent);
  color: #1b1408;
  border-color: var(--accent);
  font-weight: 600;
}
.banner h3 {
  margin: 2px 0;
  font-size: 22px;
}
.title {
  margin: 0 0 2px;
  font-size: 14px;
  color: var(--color-ink-dim);
}
.affil {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--color-ink-faint);
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 6px;
}
.stats .k {
  font-size: 14px;
  color: var(--color-ink-dim);
  margin-right: 4px;
}
.stats b {
  color: var(--color-ink);
  font-size: 14px;
}
.stats b.inherit {
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: .06em;
  color: var(--color-gold);
}
.block {
  border: var(--bd-w) var(--bd-style) var(--bd-color);
  border-radius: var(--radius);
  padding: 14px;
}
.block h4 {
  margin: 0 0 10px;
  font-size: 14px;
  color: var(--accent);
}
.resists {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
}
.r-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 15px;
  color: var(--color-ink-dim);
}
.r-title {
  color: var(--color-accent, var(--accent));
  font-weight: 600;
}
.plist {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.p-line {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.p-num {
  min-width: 24px;
  text-align: right;
  color: var(--accent);
  font-weight: 700;
  flex-shrink: 0;
  line-height: 1.8;
}
.p-text {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  line-height: 1.8;
  font-size: 15px;
  color: var(--color-ink-dim);
}
.p-text--indent {
  padding-left: 2em;
  text-indent: -2em;
}
.mech-desc {
  display: block;
  color: var(--color-ink-dim);
  font-size: 14px;
  line-height: 1.7;
  margin-top: 2px;
}
.lobrow {
  padding: 8px 0;
  border-bottom: var(--bd-w) dashed var(--bd-color);
}
.lobrow:last-child {
  border-bottom: none;
}
.lob-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--accent);
  margin-bottom: 4px;
}
.sanityInfo {
  color: var(--color-sanity);
}
.lobmeta,
.lobtext {
  font-size: 15px;
  line-height: 1.7;
  color: var(--color-ink-dim);
  white-space: pre-wrap;
}
.lob-sub {
  color: #00B0F0;
  margin: 4px 0 2px;
  font-weight: 700;
}
.stat-blue {
  color: #00b0f0;
}
.lob-panic {
  color: #ff0000;
}
.pkmtag {
  display: inline-block;
  margin: 0 4px 2px 0;
  padding: 0 8px;
  border: var(--bd-w) var(--bd-style) var(--accent);
  border-radius: 999px;
  font-size: 13px;
  color: var(--color-ink);
}
.deck {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  justify-items: center;
}
.empty {
  color: var(--color-ink-faint);
  font-size: 13px;
}
@media (max-width: 960px) {
  .detail-layout {
    flex-direction: column;
  }
  .detail-portrait {
    position: static;
    width: 100%;
    flex: none;
    max-width: none;
    min-width: 0;
    height: auto;
    min-height: 360px;
  }
}
</style>
