<script setup lang="ts">
import { useSigilAdapt } from '../useSigilAdapt'

defineProps<{
  entityCount: number
  spaceCount: number
}>()

const emit = defineEmits<{
  (e: 'enter-entities'): void
  (e: 'enter-spaces'): void
}>()

const { sigilVars, isLight } = useSigilAdapt()
</script>

<template>
  <section class="sigil-gateway" :style="sigilVars" aria-labelledby="sigil-gateway-title">
    <div class="sigil-gateway__head">
      <h2 id="sigil-gateway-title">双类档案总入口</h2>
      <div class="sigil-gateway__tools">
        <span>SCL / Core Registries</span>
        <span class="sigil-gateway__mode" :title="'根据主题表面亮度与对比度自动配色'">
          Auto / {{ isLight ? 'Light' : 'Dark' }}
        </span>
      </div>
    </div>

    <div class="sigil-gateway__grid">
      <button
        class="sigil-entry"
        type="button"
        :aria-label="`进入异常实体库，共 ${entityCount} 份档案`"
        @click="emit('enter-entities')"
      >
        <span class="sigil-seal" aria-hidden="true">
          <svg viewBox="0 0 240 240">
            <defs>
              <path id="sigil-ringL" d="M120,120 m-92,0 a92,92 0 1,1 184,0 a92,92 0 1,1 -184,0" />
            </defs>
            <circle cx="120" cy="120" r="104" fill="none" stroke="var(--seal-gold)" stroke-opacity=".35" stroke-width="1.2" />
            <circle cx="120" cy="120" r="88" fill="none" stroke="var(--seal-gold)" stroke-opacity=".8" stroke-width="2" />
            <circle cx="120" cy="120" r="62" fill="none" stroke="var(--seal-gold)" stroke-opacity=".4" />
            <text>
              <textPath href="#sigil-ringL" startOffset="0">ABNORMALITATES · S·C·L · SECURE · CONTAIN · LEARN ·</textPath>
            </text>
            <circle cx="120" cy="30" r="2.2" fill="var(--seal-gold)" />
            <circle cx="120" cy="210" r="2.2" fill="var(--seal-gold)" />
            <circle cx="30" cy="120" r="2.2" fill="var(--seal-gold)" />
            <circle cx="210" cy="120" r="2.2" fill="var(--seal-gold)" />
            <circle cx="120" cy="120" r="51" fill="var(--seal-core)" stroke="var(--seal-ink)" stroke-width="3.2" />
            <path d="M89 123.1 L98.3 116.9 L107.6 126.2 L116.9 116.9 L126.2 126.2 L135.5 116.9 L144.8 126.2 L154.1 120" fill="none" stroke="var(--seal-danger)" stroke-width="2.8" />
            <circle cx="107.6" cy="95.2" r="6.2" fill="none" stroke="var(--seal-gold)" stroke-width="2.4" />
            <circle cx="107.6" cy="95.2" r="2.2" fill="var(--seal-gold)" />
            <circle cx="138.6" cy="95.2" r="6.2" fill="none" stroke="var(--seal-gold)" stroke-width="2.4" />
            <circle cx="138.6" cy="95.2" r="2.2" fill="var(--seal-gold)" />
          </svg>
        </span>
        <span class="sigil-entry__title">异常实体</span>
        <span class="sigil-entry__latin">Abnormalities</span>
        <span class="sigil-entry__meta"><b>{{ entityCount }}</b> 已收容档案</span>
        <span class="sigil-entry__action">进入实体库　↗</span>
      </button>

      <button
        class="sigil-entry"
        type="button"
        :aria-label="`进入超自然空间库，共 ${spaceCount} 份档案`"
        @click="emit('enter-spaces')"
      >
        <span class="sigil-seal" aria-hidden="true">
          <svg viewBox="0 0 240 240">
            <defs>
              <path id="sigil-ringR" d="M120,120 m-92,0 a92,92 0 1,1 184,0 a92,92 0 1,1 -184,0" />
            </defs>
            <circle cx="120" cy="120" r="104" fill="none" stroke="var(--seal-blue)" stroke-opacity=".35" stroke-width="1.2" />
            <circle cx="120" cy="120" r="88" fill="none" stroke="var(--seal-blue)" stroke-opacity=".85" stroke-width="2" />
            <circle cx="120" cy="120" r="62" fill="none" stroke="var(--seal-blue)" stroke-opacity=".4" />
            <text>
              <textPath href="#sigil-ringR" startOffset="0">SPATIA SUPERNATURALIA · S·C·L · SECURE · CONTAIN · LEARN ·</textPath>
            </text>
            <circle cx="120" cy="30" r="2.2" fill="var(--seal-blue)" />
            <circle cx="120" cy="210" r="2.2" fill="var(--seal-blue)" />
            <circle cx="30" cy="120" r="2.2" fill="var(--seal-blue)" />
            <circle cx="210" cy="120" r="2.2" fill="var(--seal-blue)" />
            <path d="M120 60.6 L172.8 87 L120 113.4 L67.2 87 Z" stroke="var(--seal-ink)" stroke-width="3.2" fill="var(--seal-blue)" fill-opacity=".1" />
            <path d="M67.2 87 L67.2 146.4 L120 176.1 L120 113.4 Z" stroke="var(--seal-ink)" stroke-width="3.2" fill="none" />
            <path d="M172.8 87 L172.8 146.4 L120 176.1" stroke="var(--seal-ink)" stroke-width="3.2" fill="none" />
            <path d="M120 87 L146.4 100.2 L120 113.4 L93.6 100.2 Z" stroke="var(--seal-gold)" stroke-width="2.4" fill="none" />
            <path d="M93.6 100.2 L93.6 133.2 L120 149.7 L120 113.4 Z" stroke="var(--seal-gold)" stroke-width="2.4" fill="none" />
            <path d="M146.4 100.2 L146.4 133.2 L120 149.7" stroke="var(--seal-gold)" stroke-width="2.4" fill="none" />
          </svg>
        </span>
        <span class="sigil-entry__title">超自然空间</span>
        <span class="sigil-entry__latin">Spatia Supernaturalia</span>
        <span class="sigil-entry__meta"><b>{{ spaceCount }}</b> 已控制档案</span>
        <span class="sigil-entry__action">进入空间库　↗</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.sigil-gateway {
  position: relative;
  min-height: 340px;
  overflow: hidden;
  padding: 1.25rem 1.4rem 1.1rem;
  border: 1px solid var(--sigil-line);
  color: var(--sigil-text);
  background: linear-gradient(135deg, var(--sigil-surface), var(--sigil-surface-end));
  clip-path: polygon(0 0, calc(100% - 28px) 0, 100% 28px, 100% 100%, 0 100%);
}
.sigil-gateway::before {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--sigil-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--sigil-grid) 1px, transparent 1px);
  background-size: 24px 24px;
  content: '';
  pointer-events: none;
}
.sigil-gateway__head {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--sigil-line);
}
.sigil-gateway__head h2 {
  margin: 0;
  font: 700 0.92rem var(--font-serif);
  letter-spacing: 0.08em;
}
.sigil-gateway__tools {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--sigil-muted);
  font: 0.56rem var(--font-display);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.sigil-gateway__mode {
  padding: 0.15rem 0.4rem;
  border: 1px solid var(--sigil-line);
  color: var(--sigil-muted);
}
.sigil-gateway__grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.sigil-entry {
  --seal-accent: var(--seal-gold);
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.6rem 0.75rem 0.25rem;
  border: 0;
  color: var(--sigil-text);
  background: transparent;
  text-align: center;
  cursor: pointer;
  transition: background 0.22s ease, color 0.22s ease;
}
.sigil-entry + .sigil-entry {
  --seal-accent: var(--seal-blue);
  border-left: 1px solid var(--sigil-line);
}
.sigil-entry:hover {
  background: var(--sigil-hover);
}
.sigil-seal {
  width: min(160px, 100%);
  aspect-ratio: 1;
  flex: none;
  filter: drop-shadow(0 10px 22px var(--seal-shadow));
  transition: transform 0.22s ease;
}
.sigil-entry:hover .sigil-seal {
  transform: translateY(-3px);
}
.sigil-seal svg {
  display: block;
  width: 100%;
  height: 100%;
}
.sigil-seal svg * {
  transition: fill 0.22s ease, stroke 0.22s ease;
}
.sigil-seal text {
  fill: var(--seal-accent);
  font-family: var(--font-serif);
  font-size: 13.5px;
  letter-spacing: 0.34em;
}
.sigil-entry__title {
  margin-top: -2px;
  font: 800 1.15rem var(--font-serif);
  letter-spacing: 0.08em;
}
.sigil-entry__latin {
  margin-top: 0.3rem;
  color: var(--seal-accent);
  font: 0.5rem var(--font-display);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.sigil-entry__meta {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  margin-top: 0.7rem;
  color: var(--sigil-muted);
  font-size: 0.62rem;
}
.sigil-entry__meta b {
  color: var(--sigil-text);
  font: 700 1.05rem var(--font-display);
  font-variant-numeric: tabular-nums;
}
.sigil-entry__action {
  margin-top: 0.45rem;
  color: var(--seal-blue);
  font-size: 0.62rem;
}
@media (max-width: 47rem) {
  .sigil-gateway {
    padding: 1rem 0.75rem 0.9rem;
  }
  .sigil-gateway__tools > span:first-child {
    display: none;
  }
  .sigil-seal {
    width: min(124px, 100%);
  }
  .sigil-entry__title {
    font-size: 1rem;
  }
}
</style>
