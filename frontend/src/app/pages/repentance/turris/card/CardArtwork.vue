<script setup lang="ts">
import CardIcon from '@/app/pages/utility/turris/card/CardIcon.vue'
import type { CardBadge, CardBuff } from '@/app/pages/utility/turris/card/cardPresentation'

const props = withDefaults(defineProps<{
  artwork: string
  buffs?: CardBuff[]
  badges?: CardBadge[]
  badgePosition?: 'left' | 'right'
}>(), { buffs: () => [], badges: () => [], badgePosition: 'right' })

// 角标布局：默认锚定卡图右上角；精装卡使用左上角，给右侧骰子轨让位。
// 单个 40×40、间距 6；按 tags 顺序依次排列。
const BADGE_SIZE = 40
const BADGE_GAP = 6
const BADGE_RIGHT = 12
const BADGE_TOP = 10

function badgeOffset(index: number, count: number): string {
  const total = count * BADGE_SIZE + (count - 1) * BADGE_GAP
  const startX = props.badgePosition === 'left' ? BADGE_RIGHT : 320 - BADGE_RIGHT - total
  const x = startX + index * (BADGE_SIZE + BADGE_GAP)
  return `translate(${x} ${BADGE_TOP})`
}

/** 五角星 path（10 点星形，外半径 r、内半径 0.42r），自正上方顺时针。 */
function starPath(cx: number, cy: number, r: number): string {
  let d = ''
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.42
    const x = (cx + rr * Math.cos(a)).toFixed(1)
    const y = (cy + rr * Math.sin(a)).toFixed(1)
    d += (i === 0 ? 'M' : 'L') + x + ' ' + y
  }
  return d + 'Z'
}

/** 八角放射线的 path d 数组（围绕纹章中心 160,86，从内半径向外半径）。 */
function spokes(outer: number, inner: number): string[] {
  const paths: string[] = []
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 + Math.PI / 8
    const x1 = (160 + Math.cos(a) * inner).toFixed(1)
    const y1 = (86 + Math.sin(a) * inner).toFixed(1)
    const x2 = (160 + Math.cos(a) * outer).toFixed(1)
    const y2 = (86 + Math.sin(a) * outer).toFixed(1)
    paths.push(`M${x1} ${y1}L${x2} ${y2}`)
  }
  return paths
}
</script>

<template>
  <div class="artwork" :class="buffs.map((buff) => `fx-${buff}`)" aria-hidden="true">
    <svg v-if="artwork === 'relic'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vc-relic-bg" x2="1" y2="1"><stop stop-color="#251b35"/><stop offset="1" stop-color="#633343"/></linearGradient>
        <radialGradient id="vc-relic-aura"><stop stop-color="#d58c71" stop-opacity=".55"/><stop offset="1" stop-color="#45243e" stop-opacity="0"/></radialGradient>
        <filter id="vc-relic-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="url(#vc-relic-bg)"/>
      <ellipse cx="175" cy="88" rx="110" ry="95" fill="url(#vc-relic-aura)"/>
      <g class="base-art">
        <g fill="none" stroke="#b7976c" opacity=".35"><circle cx="165" cy="92" r="66"/><circle cx="165" cy="92" r="52"/><path d="M38 154Q166 15 292 153M55 164Q164 43 275 164"/></g>
        <path d="M90 184q8-63 39-88l19-5 23 15 24 78" fill="#161522"/><circle cx="148" cy="72" r="19" fill="#1b1827"/>
        <path d="M177 0l-15 41 14 13-24 34 13 18-21 42 11 36" fill="none" stroke="#ffb17c" stroke-width="4" filter="url(#vc-relic-glow)"/>
        <path d="M177 0l-15 41 14 13-24 34 13 18-21 42 11 36" fill="none" stroke="#fff0c7" stroke-width="1.2"/>
        <g fill="#e8bd91"><circle cx="71" cy="42" r="2"/><circle cx="246" cy="61" r="2"/><circle cx="232" cy="26" r="1.5"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'ego'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vc-ego-bg" x2="1" y2="0"><stop stop-color="#33343e"/><stop offset=".5" stop-color="#181d25"/><stop offset="1" stop-color="#352c40"/></linearGradient>
        <linearGradient id="vc-ego-gold" x2="1" y2="0"><stop stop-color="#ddd5bf"/><stop offset=".5" stop-color="#8f8572"/><stop offset="1" stop-color="#aa96bb"/></linearGradient>
        <filter id="vc-ego-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="url(#vc-ego-bg)"/>
      <path d="M160 0v184" stroke="#c6bba3" opacity=".25"/>
      <g class="base-art">
        <g fill="none" stroke="url(#vc-ego-gold)"><ellipse cx="160" cy="91" rx="67" ry="76"/><ellipse cx="160" cy="91" rx="51" ry="62" opacity=".65"/><path d="M49 91h48M223 91h48M77 54l35 16M208 114l35 16M77 128l35-16M208 68l35-16" opacity=".45"/></g>
        <path d="M160 37c-27 14-39 35-39 55s12 41 39 55z" fill="#d8d2c2" opacity=".9"/><path d="M160 37c27 14 39 35 39 55s-12 41-39 55z" fill="#796b8c" opacity=".95"/>
        <ellipse cx="160" cy="91" rx="19" ry="29" fill="#20232c" stroke="url(#vc-ego-gold)" stroke-width="2"/><path d="M160 62v58" stroke="#ede5d2" stroke-width="2" filter="url(#vc-ego-glow)"/><circle cx="160" cy="91" r="6" fill="#ede5d2" filter="url(#vc-ego-glow)"/>
        <path d="M105 160h110" stroke="url(#vc-ego-gold)" opacity=".55"/>
      </g>
    </svg>

    <svg v-else-if="artwork === 'dst'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vc-dst-bg" x2="1" y2="1"><stop stop-color="#171b26"/><stop offset="1" stop-color="#451923"/></linearGradient>
        <filter id="vc-dst-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="url(#vc-dst-bg)"/>
      <g class="base-art">
        <g fill="none" stroke="#aa98a3" opacity=".22"><path d="M0 35h105l18 12h83l16-9h98M0 72h76l25-14h105l22 18h92M0 111h94l20 15h91l24-19h91M0 149h117l17-11h76l21 14h89M54 0v54l13 19v52l-9 17v42M119 0v40l-15 23v66l17 18v37M205 0v61l14 17v48l-12 20v38M270 0v48l-12 22v65l14 16v33"/></g>
        <path d="M160 22l70 49-21 76-68 19-57-53 19-72z" fill="none" stroke="#b95460" stroke-width="2" opacity=".7"/>
        <path d="M160 39l45 38-17 52-47 18-39-38 14-52z" fill="#241921" stroke="#ef6470" stroke-width="2"/>
        <path d="M160 39l-14 52 42 38-47 18 19-56-58-24 14 42-14-68 44 38z" fill="#ef4f5e" opacity=".72" filter="url(#vc-dst-glow)"/>
        <path d="M160 22v17M230 71l-25 6M209 147l-21-18M141 166l19-56M84 113l32-22M103 41l13 52" stroke="#f2a0a5" stroke-width="2"/>
        <circle cx="160" cy="92" r="9" fill="#f0d5d4" filter="url(#vc-dst-glow)"/>
      </g>
    </svg>

    <svg v-else-if="artwork === 'shm'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="vc-shm-bg"><stop stop-color="#fff1a8"/><stop offset=".48" stop-color="#d99b37"/><stop offset="1" stop-color="#66462a"/></radialGradient>
        <filter id="vc-shm-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="url(#vc-shm-bg)"/>
      <g class="base-art">
        <g fill="none" stroke="#fff0ad" opacity=".55"><circle cx="183" cy="81" r="61"/><circle cx="183" cy="81" r="46"/><circle cx="183" cy="81" r="28"/><path d="M183 3v26M183 134v35M102 81H70M295 81h-32M125 23l18 20M240 137l18 20M241 24l-18 20M125 139l18-20"/></g>
        <path d="M25 184l48-93 31-13 22 22 21 84" fill="#3d3329"/><circle cx="98" cy="58" r="17" fill="#3d3329"/>
        <path d="M102 120L262 21l19 4-12 15-156 99z" fill="#fff8d0" filter="url(#vc-shm-glow)"/>
        <path d="M110 121L262 29" stroke="#d27c22" stroke-width="3"/>
        <path d="M86 118l34 25M95 107l34 25" stroke="#473729" stroke-width="6"/>
        <g fill="#fff7c7"><circle cx="49" cy="42" r="3"/><circle cx="282" cy="100" r="3"/><circle cx="227" cy="154" r="2"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'def'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vc-def-bg" x2="0" y2="1"><stop stop-color="#7393a0"/><stop offset="1" stop-color="#203b4b"/></linearGradient>
        <linearGradient id="vc-def-steel" x2="1" y2="1"><stop stop-color="#d9e7e7"/><stop offset="1" stop-color="#6e94a2"/></linearGradient>
      </defs>
      <rect width="320" height="184" fill="url(#vc-def-bg)"/>
      <g class="base-art">
        <g stroke="#c0d1d3" opacity=".18"><path d="M0 36h320M0 72h320M0 108h320M0 144h320M45 0v184M90 0v184M135 0v184M180 0v184M225 0v184M270 0v184"/></g>
        <path d="M160 24l61 23v41c0 41-24 66-61 87-37-21-61-46-61-87V47z" fill="url(#vc-def-steel)" stroke="#d5e5e5" stroke-width="2"/>
        <path d="M160 42l43 16v30c0 31-16 51-43 68-27-17-43-37-43-68V58z" fill="#3c6578"/>
        <path d="M160 61v75M135 84h50" stroke="#bdd5d7" stroke-width="5"/>
        <g fill="none" stroke="#d1e1e1" stroke-width="2" opacity=".55"><path d="M76 47a83 83 0 0 0 0 91M244 47a83 83 0 0 1 0 91"/><path d="M57 30a112 112 0 0 0 0 125M263 30a112 112 0 0 1 0 125" opacity=".5"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'gx'" class="base-svg" viewBox="0 0 320 184">
      <defs>
        <radialGradient id="vc-gx-aura"><stop stop-color="#7fb4dc" stop-opacity=".3"/><stop offset=".62" stop-color="#376b96" stop-opacity=".1"/><stop offset="1" stop-color="#172433" stop-opacity="0"/></radialGradient>
        <filter id="vc-gx-glow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="#172433"/>
      <ellipse cx="160" cy="92" rx="124" ry="94" fill="url(#vc-gx-aura)"/>
      <g stroke="#7994aa" opacity=".2"><path d="M0 36h320M0 72h320M0 108h320M0 144h320M55 0v184M265 0v184"/></g>
      <g class="base-art">
        <path d="M110 33a70 70 0 0 1 112 9M235 66a70 70 0 0 1-8 70M199 154a70 70 0 0 1-106-12M84 112a70 70 0 0 1 4-58" fill="none" stroke="#9cb8ce" stroke-width="6" filter="url(#vc-gx-glow)"/>
        <path d="M160 44c-34 17-49 35-49 48s15 31 49 48c34-17 49-35 49-48s-15-31-49-48z" fill="#d9ded8" stroke="#788ea7" stroke-width="3"/>
        <ellipse cx="160" cy="92" rx="22" ry="30" fill="#26374a" stroke="#e0b79e" stroke-width="3"/>
        <circle cx="160" cy="92" r="8" fill="#e28a6f" filter="url(#vc-gx-glow)"/>
        <path d="M237 92h55M276 77v30M291 82v20" stroke="#e28a6f" stroke-width="5"/>
        <path d="M91 26l-12-14M225 30l13-15M86 146l-15 14" stroke="#e28a6f" stroke-width="3"/>
        <g fill="#cfe6f4"><circle cx="79" cy="45" r="1.5"/><circle cx="242" cy="147" r="1.2"/></g>
        <circle cx="298" cy="92" r="1.7" fill="#f0b495"/>
      </g>
    </svg>

    <svg v-else-if="artwork === 'ex'" class="base-svg" viewBox="0 0 320 184">
      <defs>
        <radialGradient id="vc-ex-aura"><stop stop-color="#fff9e6" stop-opacity=".9"/><stop offset=".55" stop-color="#f3e3bd" stop-opacity=".3"/><stop offset="1" stop-color="#d9e2dc" stop-opacity="0"/></radialGradient>
        <filter id="vc-ex-glow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="#d9e2dc"/>
      <ellipse cx="169" cy="83" rx="126" ry="98" fill="url(#vc-ex-aura)"/>
      <g class="base-art">
        <path d="M79 32h137l22 22v105H79z" fill="#b8cbc5" stroke="#52737a" stroke-width="3"/>
        <path d="M109 19h130v125H109z" fill="#f3eee0" stroke="#376a72" stroke-width="3"/>
        <path d="M213 19v30h26" fill="#c77350" opacity=".75"/>
        <circle cx="169" cy="83" r="37" fill="none" stroke="#779795" stroke-width="2"/>
        <path d="M169 54v58M140 83h58" stroke="#376a72" stroke-width="7" filter="url(#vc-ex-glow)"/>
        <path d="M169 68l15 15-15 15-15-15z" fill="#f3eee0" stroke="#c77350" stroke-width="3" filter="url(#vc-ex-glow)"/>
        <path d="M130 132h78" stroke="#8ba3a0" stroke-width="3" stroke-dasharray="4 5"/>
        <g fill="#c77350" opacity=".55"><circle cx="236" cy="51" r="1.7"/><circle cx="121" cy="126" r="1.3"/><circle cx="210" cy="152" r="1"/></g>
      </g>
      <g fill="none" filter="url(#vc-ex-glow)">
        <circle cx="169" cy="83" r="48" stroke="#8fb8b4" stroke-width="1.3" opacity=".5"/>
        <circle cx="169" cy="83" r="58" stroke="#c77350" stroke-width="1" opacity=".22" stroke-dasharray="3 6"/>
      </g>
    </svg>

    <svg v-else-if="artwork === 'elit1'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="vc-elit1-aura"><stop stop-color="#d8c26f" stop-opacity=".4"/><stop offset=".6" stop-color="#d8c26f" stop-opacity=".12"/><stop offset="1" stop-color="#1d2a19" stop-opacity="0"/></radialGradient>
        <filter id="vc-elit1-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="#1d2a19"/>
      <ellipse cx="160" cy="88" rx="128" ry="96" fill="url(#vc-elit1-aura)"/>
      <g opacity=".2" fill="none" stroke="#d8c26f" stroke-width="2"><path d="M0 34h69l16 13M320 34h-69l-16 13M0 151h74l14-14M320 151h-74l-14-14"/></g>
      <g class="base-art">
        <g fill="none" stroke="#d8c26f"><circle cx="160" cy="86" r="54" stroke-width="4" opacity=".9" filter="url(#vc-elit1-glow)"/><circle cx="160" cy="86" r="38" stroke-width="2" stroke-dasharray="4 6" opacity=".55"/></g>
        <path v-for="d in spokes(70, 62)" :key="d" :d="d" fill="none" stroke="#d8c26f" stroke-width="3" opacity=".8"/>
        <g filter="url(#vc-elit1-glow)"><path :d="starPath(160, 86, 26)" fill="#f0d68a" stroke="#44573a" stroke-width="2"/></g>
        <g fill="#44573a" stroke="#d8c26f" stroke-width="2"><path d="M138 122l-16 34 20-8 10 14zM182 122l16 34-20-8-10 14z"/></g>
        <g stroke="#d8c26f" stroke-width="3" opacity=".85"><path d="M110 168h100"/></g>
        <g fill="#f7ecc8"><circle cx="52" cy="42" r="2"/><circle cx="272" cy="58" r="2"/><circle cx="246" cy="140" r="1.5"/><circle cx="66" cy="126" r="1.5"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'elit2'" class="base-svg" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="vc-elit2-aura"><stop stop-color="#e6c46a" stop-opacity=".4"/><stop offset=".6" stop-color="#e6c46a" stop-opacity=".12"/><stop offset="1" stop-color="#2b1f10" stop-opacity="0"/></radialGradient>
        <filter id="vc-elit2-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="320" height="184" fill="#2b1f10"/>
      <ellipse cx="160" cy="88" rx="128" ry="96" fill="url(#vc-elit2-aura)"/>
      <g opacity=".2" fill="none" stroke="#e6c46a" stroke-width="2"><path d="M0 34h69l16 13M320 34h-69l-16 13M0 151h74l14-14M320 151h-74l-14-14"/></g>
      <g class="base-art">
        <g fill="none" stroke="#e6c46a"><circle cx="160" cy="86" r="62" stroke-width="5" opacity=".9" filter="url(#vc-elit2-glow)"/><circle cx="160" cy="86" r="48" stroke-width="3" opacity=".75"/><circle cx="160" cy="86" r="38" stroke-width="2" stroke-dasharray="4 6" opacity=".55"/></g>
        <path v-for="d in spokes(78, 70)" :key="d" :d="d" fill="none" stroke="#e6c46a" stroke-width="3" opacity=".8"/>
        <g filter="url(#vc-elit2-glow)"><path :d="starPath(160, 66, 22)" fill="#f6dc8e" stroke="#6b4d26" stroke-width="2"/><path :d="starPath(160, 104, 13)" fill="#f9e7b0" stroke="#6b4d26" stroke-width="2"/></g>
        <g fill="#6b4d26" stroke="#e6c46a" stroke-width="2"><path d="M138 128l-16 34 20-8 10 14zM182 128l16 34-20-8-10 14z"/></g>
        <g stroke="#e6c46a" stroke-width="4" opacity=".85"><path d="M110 168h100"/><path d="M120 176h80"/></g>
        <g fill="#f7ecc8"><circle cx="52" cy="42" r="2"/><circle cx="272" cy="58" r="2"/><circle cx="246" cy="140" r="1.5"/><circle cx="66" cy="126" r="1.5"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'clash'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="var(--art-bg)"/>
      <g class="base-art">
        <g fill="var(--art-bg)" stroke="var(--accent)" stroke-width="3"><circle cx="82" cy="58" r="18"/><circle cx="238" cy="58" r="18"/><circle cx="160" cy="40" r="16"/><circle cx="160" cy="119" r="20"/></g>
        <g fill="none" stroke="var(--accent)" stroke-width="2" opacity=".55"><path d="M98 68l39 33M222 68l-39 33M160 56v42M82 77l-24 55M238 77l24 55"/></g>
        <g v-for="[x, y] in [[82, 58], [238, 58], [160, 119]]" :key="`${x}-${y}`" :transform="`translate(${x} ${y})`" fill="none" stroke="var(--accent)" stroke-width="3"><circle r="25"/><circle r="33" stroke-dasharray="5 6"/><path d="M0-43v10M0 33v10M-43 0h10M33 0h10M-30-30l7 7M23 23l7 7M30-30l-7 7M-23 23l-7 7"/></g>
        <g fill="none" stroke="var(--accent2)" stroke-width="3" opacity=".85"><path d="M129 71l19-13M135 81l24-16M174 74l20-13M169 84l25-16"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'settle'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="var(--art-bg)"/>
      <g class="base-art"><g fill="var(--art-bg)" stroke="var(--accent)" stroke-width="3"><circle cx="82" cy="58" r="18"/><circle cx="238" cy="58" r="18"/><circle cx="160" cy="40" r="16"/><circle cx="160" cy="119" r="20"/></g><g fill="none" stroke="var(--accent)" stroke-width="2" opacity=".55"><path d="M98 68l39 33M222 68l-39 33M160 56v42M82 77l-24 55M238 77l24 55"/></g><ellipse cx="160" cy="88" rx="124" ry="73" fill="none" stroke="var(--accent)" stroke-width="5"/><path d="M160 58l24 31-24 34-24-34z" fill="var(--accent)"/><path d="M44 139q116-44 232 0M66 153q94-32 188 0" fill="none" stroke="var(--accent2)" stroke-width="4"/></g>
    </svg>

    <svg v-else-if="artwork === 'charge'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="#d6e1d5"/>
      <g class="base-art" fill="none" stroke="#4f7c62"><path d="M160 21a72 72 0 1 1-51 21" stroke-width="5" stroke-dasharray="62 15"/><path d="M112 45h96M112 139h96M130 45c0 27 12 31 30 47-18 16-30 20-30 47M190 45c0 27-12 31-30 47 18 16 30 20 30 47" stroke-width="4"/><path d="M139 57h42l-21 25zM139 127h42l-21-25z" fill="#8aad8c"/><path d="M160 6v12M102 25l9 9M218 25l-9 9" stroke="#b58a43" stroke-width="5"/></g>
    </svg>

    <svg v-else-if="artwork === 'link'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="#d6e1d5"/>
      <g class="base-art" fill="none" stroke="#4f7c62" stroke-width="7"><ellipse cx="125" cy="91" rx="55" ry="43"/><ellipse cx="195" cy="91" rx="55" ry="43" stroke="#8a6b52"/><path d="M36 91h34M250 91h34M144 91h32" stroke-width="4"/><path d="M160 75l16 16-16 16-16-16z" fill="#d6e1d5" stroke="#8a6b52" stroke-width="4"/></g>
    </svg>

    <svg v-else-if="artwork === 'circus'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="#493246"/><g opacity=".22" stroke="#e7bd79" fill="none"><path d="M0 40h320M0 144h320M55 0v184M265 0v184"/></g>
      <g class="base-art"><path d="M105 41q55-33 110 0l-8 82q-47 50-94 0z" fill="#f2dfc4" stroke="#c79275" stroke-width="3"/><path d="M124 70l20-16 16 21-21 15zM196 70l-20-16-16 21 21 15z" fill="#71445f"/><path d="M125 105q35 38 70 0-8 43-35 43t-35-43" fill="#b65460"/><path d="M137 113q23 12 46 0" fill="none" stroke="#f2dfc4" stroke-width="3"/><circle cx="160" cy="93" r="9" fill="#c56a62"/><path d="M113 135l-24 31 39-5 32 18 32-18 39 5-24-31-24 17h-46z" fill="#d9a071" stroke="#f0c58e" stroke-width="2"/><path d="M126 35l-12-20 31 13 15-23 15 23 31-13-12 20" fill="#7b506d" stroke="#d9a071" stroke-width="3"/></g>
    </svg>

    <svg v-else-if="artwork === 'pink'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="#f0d5d5"/><g fill="none" stroke="#c58f98" opacity=".28"><circle cx="160" cy="91" r="68"/><circle cx="160" cy="91" r="55" stroke-dasharray="4 7"/></g>
      <g class="base-art"><path d="M160 145S78 105 89 59c9-37 54-38 71-5 17-33 62-32 71 5 11 46-71 86-71 86z" fill="#d98298" stroke="#b8617c" stroke-width="3"/><path d="M160 128s-67-33-59-67c6-24 39-27 59 5 20-32 53-29 59-5 8 34-59 67-59 67z" fill="#edacba"/><path d="M112 54q18-22 38 1" fill="none" stroke="#f9e4e3" stroke-width="6" stroke-linecap="round"/><path d="M71 125q88 24 178-12M205 126l32 26M199 134l13 32" fill="none" stroke="#b96f83" stroke-width="5"/><path d="M72 35l4 9 10 3-10 4-4 10-4-10-10-4 10-3zM249 45l3 7 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff0df"/></g>
    </svg>

    <svg v-else-if="artwork === 'talisman'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="#27343a"/>
      <g class="base-art">
        <g fill="none" stroke="#b79a62" stroke-width="3" opacity=".55"><circle cx="160" cy="92" r="79" stroke-dasharray="19 10"/><circle cx="160" cy="92" r="67" stroke-dasharray="4 8"/><path d="M151 6h18M151 178h18M74 83v18M246 83v18M98 29l12 12M210 143l12 12M98 155l12-12M210 41l12-12"/></g>
        <g transform="translate(160 92) scale(.82)">
          <path d="M-45-82H45V70L34 82H-34L-45 70Z" fill="#d9b96f" stroke="#f0d691" stroke-width="3"/>
          <path d="M-35-70H35V62L27 70H-27L-35 62Z" fill="none" stroke="#9c4034" stroke-width="2"/>
          <g fill="none" stroke="#a33e32" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M-23-54q11-13 23 0t23 0M-20-42q10-10 20 0t20 0M0-34v17L-15-7 15 5-9 22 12 34 2 48"/><path d="M-24-18h13M11-18h13M-23 13h12M12 13h12M-17 37h34" stroke-width="3"/></g>
          <g fill="none" stroke="#9c4034" stroke-width="3"><rect x="-15" y="48" width="30" height="22"/><path d="M-15 59h30M0 48v22M-8 51v6M8 62v5"/></g>
        </g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'barrage'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="var(--art-bg)"/>
      <g class="base-art">
        <g fill="none" stroke="#aa6235" stroke-width="3">
          <circle cx="160" cy="92" r="34"/>
          <circle cx="160" cy="92" r="46" stroke-dasharray="6 6" opacity=".6"/>
          <path d="M160 38v14M160 132v14M106 92h14M200 92h14"/>
          <circle cx="160" cy="92" r="7" fill="#aa6235"/>
        </g>
        <g fill="none" stroke="#94502c" stroke-width="2.5" stroke-dasharray="7 5">
          <path d="M160 92L58 34M160 92L262 40M160 92L46 118M160 92L274 128M160 92L104 162M160 92L224 160"/>
        </g>
        <g transform="translate(58 34)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(262 40)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(46 118)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(274 128)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(104 162)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(224 160)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
      </g>
    </svg>

    <svg v-else-if="artwork === 'cross'" class="base-svg" viewBox="0 0 320 184">
      <rect width="320" height="184" fill="var(--art-bg)"/>
      <g class="base-art">
        <g fill="none" stroke="#aa6235" stroke-width="4">
          <path d="M160 92V34M160 92v58M160 92H88M160 92h72"/>
          <path d="M160 34l-8 12h16zM160 150l-8-12h16zM88 92l12-8v16zM232 92l-12-8v16z" fill="#aa6235"/>
        </g>
        <g stroke="#d29b61" stroke-width="2.5" opacity=".8">
          <path d="M148 58h24M148 126h24M112 80v24M208 80v24"/>
        </g>
        <circle cx="160" cy="92" r="12" fill="#aa6235"/>
        <circle cx="160" cy="92" r="20" fill="none" stroke="#aa6235" stroke-width="2" stroke-dasharray="4 4"/>
        <g transform="translate(160 22)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(160 162)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(76 92)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
        <g transform="translate(244 92)" fill="none" stroke="#94502c" stroke-width="3"><circle r="11"/><circle r="3" fill="#94502c"/><path d="M0-16v6M0 10v6M-16 0h6M10 0h6"/></g>
      </g>
    </svg>

    <div v-else class="standard-base base-art">
      <div class="orbit orbit-a"></div><div class="orbit orbit-b"></div><div class="axis axis-x"></div><div class="axis axis-y"></div>
      <div class="type-glyph"><CardIcon :name="artwork" /></div>
    </div>

    <svg class="buff-layers" viewBox="0 0 320 184">
      <template v-for="buff in buffs" :key="buff">
        <g v-if="buff === 'ghost'" fill="none" stroke="#d6ecf0" stroke-width="4" opacity=".65"><path d="M88 142q-20-26 4-43t0-38M225 137q22-24 0-43t4-36"/><path d="M106 40l10-14M213 55l13-17" stroke-width="2"/></g>
        <g v-else-if="buff === 'discard'" fill="var(--accent)" opacity=".72"><path d="M105 143l18 6-9 17-17-8zM183 151l15-4 7 17-17 5zM222 135l12 7-8 12-12-6z"/><path d="M151 129v38m-9-10 9 10 9-10" fill="none" stroke="var(--accent)" stroke-width="4"/></g>
        <g v-else-if="buff === 'disabled'"><rect width="320" height="184" fill="#231d20" opacity=".17"/><path d="M92 26L228 158M228 26L92 158" stroke="#3b2025" stroke-width="19" opacity=".72"/><path d="M92 26L228 158M228 26L92 158" stroke="#c7433f" stroke-width="12"/></g>
        <g v-else-if="buff === 'innate'" fill="none" stroke="#c59a48" stroke-width="5"><path d="M18 48V18h30M272 18h30v30M18 136v30h30M272 166h30v-30"/><path d="M48 20l5 11 12 5-12 5-5 12-5-12-12-5 12-5z" fill="#f0cf7b" stroke-width="2"/></g>
        <g v-else-if="buff === 'overload'"><g fill="none" stroke="#e08a2e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 44l12-14-4 16 14-8-8 18M306 40l-12-14 4 16-14-8 8 18M14 140l12 14-4-16 14 8-8-18M306 144l-12 14 4-16-14 8 8-18"/><path d="M52 14l10 8-2-12M268 14l-10 8 2-12M52 170l10-8-2 12M268 170l-10-8 2 12" stroke-width="3"/></g><g fill="#f0b23e"><circle cx="30" cy="92" r="3"/><circle cx="290" cy="92" r="3"/><circle cx="160" cy="10" r="3"/><circle cx="160" cy="174" r="3"/><circle cx="96" cy="16" r="2"/><circle cx="224" cy="168" r="2"/></g><g fill="none" stroke="#e08a2e" stroke-width="4" stroke-linecap="round"><path d="M126 26a70 70 0 0 1 68 0" opacity=".9"/><path d="M194 26l10-8-1 12z" fill="#e08a2e" stroke="none"/></g></g>
      </template>
    </svg>

    <svg v-if="badges.length" class="badge-layers" viewBox="0 0 320 184" aria-hidden="true">
      <template v-for="(badge, index) in badges" :key="badge">
        <g v-if="badge === 'capacity'" class="capacity-badge" :transform="badgeOffset(index, badges.length)" fill="none" stroke="#327d86" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="M4 0H36L40 4V36L36 40H4L0 36V4Z" fill="#f0e7d5" fill-opacity=".9" stroke-width="2"/><path d="M8 12h24M8 20h26M8 28h24"/><path d="M24 8l5 4-5 4M29 16l5 4-5 4M24 24l5 4-5 4"/><circle cx="8" cy="12" r="2" fill="#327d86"/><circle cx="8" cy="20" r="2" fill="#327d86"/><circle cx="8" cy="28" r="2" fill="#327d86"/></g>
        <g v-else-if="badge === 'switch'" class="switch-badge" :transform="badgeOffset(index, badges.length)" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".92"><path d="M4 0H36L40 4V36L36 40H4L0 36V4Z" fill="#f0e7d5" fill-opacity=".92" stroke-width="2"/><path d="M20 10.4L28.8 20 20 29.6 11.2 20Z" stroke-width="2.1"/><path d="M20 10.4L11.2 20 20 29.6Z" fill="var(--accent)" stroke="none"/><path d="M7.2 11.2a16 16 0 0 1 9.6-5.6" stroke-width="2.1"/><path d="M17.6 4l-1.6 4 4.8 0.8z" fill="var(--accent)" stroke="none"/><path d="M32.8 28.8a16 16 0 0 1-9.6 5.6" stroke-width="2.1"/><path d="M22.4 36l1.6-4-4.8-0.8z" fill="var(--accent)" stroke="none"/></g>
      </template>
    </svg>
  </div>
</template>

<style scoped>
.artwork { position:relative; width:100%; height:100%; overflow:hidden; background:var(--art-bg,#ded6ca); }
.base-svg,.buff-layers,.badge-layers { display:block; width:100%; height:100%; }
.buff-layers { position:absolute; inset:0; z-index:2; pointer-events:none; }
.badge-layers { position:absolute; inset:0; z-index:3; pointer-events:none; }
.standard-base { position:absolute; inset:0; }
.orbit { position:absolute; left:50%; top:50%; border:1px solid var(--accent); border-radius:50%; opacity:.35; transform:translate(-50%,-50%); }
.orbit-a { width:9.67em; height:9.67em; }
.orbit-b { width:7.5em; height:7.5em; border-style:dashed; }
.axis { position:absolute; background:var(--accent); opacity:.25; }
.axis-x { left:10%; right:10%; top:50%; height:1px; }
.axis-y { top:8%; bottom:8%; left:50%; width:1px; }
.type-glyph { position:absolute; width:7.67em; height:7.67em; left:50%; top:50%; color:var(--accent); transform:translate(-50%,-50%); }
.fx-exhaust .base-art { stroke-dasharray:6 5; }
.fx-ghost .base-art { opacity:.48; filter:blur(.35px); }
.fx-discard .base-art { mask-image:linear-gradient(to bottom,#000 25%,rgba(0,0,0,.8) 55%,transparent 100%); -webkit-mask-image:linear-gradient(to bottom,#000 25%,rgba(0,0,0,.8) 55%,transparent 100%); }
</style>
