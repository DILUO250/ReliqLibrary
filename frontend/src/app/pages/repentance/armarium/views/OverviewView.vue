<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SigilGateway from '../components/SigilGateway.vue'
import { useAnomaliesStore } from '@/features/armarium/store/anomalies'
import { useSpacesStore } from '@/features/armarium/store/spaces'
import { api } from '@/app/services/api'
import type { ArmariumProject, AnomalyLevel } from '@rtl/shared'

const router = useRouter()

/* ---------- 真实计数一律来自 DB（store 复用，不重复请求） ---------- */
const anomaliesStore = useAnomaliesStore()
const spacesStore = useSpacesStore()

void anomaliesStore.load()
void spacesStore.load()

const entityCount = computed(() => anomaliesStore.list.length)
const spaceCount = computed(() => spacesStore.list.length)

/* ---------- 实体等级分布（真实计数，条形宽度相对最大值） ---------- */
const LEVELS: Array<{ key: AnomalyLevel; label: string }> = [
  { key: 'safe', label: 'Safe' },
  { key: 'euclid', label: 'Euclid' },
  { key: 'keter', label: 'Keter' },
]

const levelCounts = computed(() => {
  const counts: Record<AnomalyLevel, number> = { safe: 0, euclid: 0, keter: 0 }
  for (const a of anomaliesStore.list) if (a.level in counts) counts[a.level]! += 1
  return counts
})

const maxLevelCount = computed(() => Math.max(1, ...LEVELS.map((l) => levelCounts.value[l.key])))

function levelPct(key: AnomalyLevel): string {
  return `${Math.round((levelCounts.value[key] / maxLevelCount.value) * 100)}%`
}

/* ---------- 研究项目（armarium_projects 表，DB 权威） ---------- */
const projects = ref<ArmariumProject[]>([])
const loadingProjects = ref(false)

onMounted(async () => {
  loadingProjects.value = true
  try {
    projects.value = await api.list<ArmariumProject>('armarium_projects')
  } finally {
    loadingProjects.value = false
  }
})

/* 三块统计条形宽度：相对三者中的最大值（纯展示层，0 值自然为 0）。 */
const maxStat = computed(() => Math.max(1, entityCount.value, spaceCount.value, projects.value.length))

function statPct(n: number): string {
  return `${Math.round((n / maxStat.value) * 100)}%`
}

function openProject(project: ArmariumProject): void {
  const url = router.resolve(project.path).href
  if (project.openMode === 'tab') {
    window.open(url, '_blank', 'noopener,noreferrer')
    return
  }
  void router.push(project.path)
}
</script>

<template>
  <div class="am-page overview">
    <div class="am-page-heading">
      <div>
        <span class="am-page-heading__eyebrow latin">Archive briefing / 00</span>
        <h1>藏书阁</h1>
        <p>将异常实体、超自然空间与研究项目放在同一张工作台上。左侧保持稳定目录，右侧专注档案内容。</p>
      </div>
      <span class="am-page-heading__index">A</span>
    </div>

    <div class="overview__dashboard">
      <SigilGateway
        :entity-count="entityCount"
        :space-count="spaceCount"
        @enter-entities="router.push('/armarium/entities')"
        @enter-spaces="router.push('/armarium/spaces')"
      />

      <div class="overview__stats">
        <div class="ov-stat">
          <span class="ov-stat__label">异常实体</span>
          <strong class="ov-stat__value">{{ entityCount }}</strong>
          <span class="ov-stat__meta">Abnormalities</span>
          <div class="ov-stat__bar"><i :style="{ width: statPct(entityCount) }" /></div>
        </div>
        <div class="ov-stat">
          <span class="ov-stat__label">超自然空间</span>
          <strong class="ov-stat__value">{{ spaceCount }}</strong>
          <span class="ov-stat__meta">Controlled Spaces</span>
          <div class="ov-stat__bar"><i :style="{ width: statPct(spaceCount) }" /></div>
        </div>
        <div class="ov-stat">
          <span class="ov-stat__label">研究项目</span>
          <strong class="ov-stat__value">{{ projects.length }}</strong>
          <span class="ov-stat__meta">Research Registry</span>
          <div class="ov-stat__bar"><i :style="{ width: statPct(projects.length) }" /></div>
        </div>
      </div>
    </div>

    <div class="overview__lower">
      <section class="am-panel lower-panel">
        <div class="am-heading"><div><h2>实体等级分布</h2><p>Real DB Count</p></div><span>{{ entityCount }} Total</span></div>
        <div class="distribution">
          <div v-for="level in LEVELS" :key="level.key" class="distribution__row">
            <span>{{ level.label }}</span>
            <div class="distribution__track" :data-level="level.key"><i :style="{ width: levelPct(level.key) }" /></div>
            <b>{{ levelCounts[level.key] }}</b>
          </div>
        </div>
      </section>

      <section class="am-panel lower-panel">
        <div class="am-heading"><div><h2>研究项目</h2><p>Research Registry</p></div><span>{{ projects.length }} Projects</span></div>
        <p v-if="loadingProjects" class="lower-panel__hint">读取项目档案中…</p>
        <div v-else-if="projects.length" class="ov-projects">
          <button
            v-for="project in projects"
            :key="project.id"
            type="button"
            class="ov-project"
            @click="openProject(project)"
          >
            <img v-if="project.cover" :src="project.cover" :alt="`${project.title}封面`" loading="lazy" />
            <span v-else class="ov-project__placeholder latin">ARCHIVE</span>
            <span class="ov-project__body">
              <strong>{{ project.title }}</strong>
              <small>{{ project.repository }} · {{ project.status }}</small>
            </span>
            <b aria-hidden="true">↗</b>
          </button>
        </div>
        <p v-else class="lower-panel__hint">暂无研究项目档案。</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.overview__dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(240px, 0.75fr);
  gap: 1.25rem;
}
.overview__stats {
  display: grid;
  grid-template-rows: repeat(3, 1fr);
  border: 1px solid var(--am-line);
  background: var(--color-surface-2);
}
.ov-stat {
  display: grid;
  grid-template-columns: 1fr auto;
  align-content: center;
  gap: 0.25rem 0.75rem;
  padding: 1.15rem 1.35rem;
  border-bottom: 1px solid var(--am-line);
}
.ov-stat:last-child {
  border-bottom: 0;
}
.ov-stat__label {
  font-size: 0.8rem;
  font-weight: 650;
}
.ov-stat__value {
  grid-row: span 2;
  align-self: center;
  color: var(--am-blue-bright);
  font: 700 2.2rem var(--font-display);
  font-variant-numeric: tabular-nums;
}
.ov-stat__meta {
  color: var(--color-ink-faint);
  font: 0.56rem var(--font-display);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.ov-stat__bar {
  grid-column: 1 / -1;
  height: 3px;
  margin-top: 0.55rem;
  background: color-mix(in srgb, var(--armarium) 12%, transparent);
}
.ov-stat__bar i {
  display: block;
  height: 100%;
  background: var(--am-blue);
}
.overview__lower {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.25rem;
  margin-top: 1.25rem;
}
.lower-panel {
  padding: 1.25rem;
}
.lower-panel__hint {
  margin: 0;
  color: var(--color-ink-faint);
  font-size: 0.78rem;
}
.distribution {
  display: grid;
  gap: 0.85rem;
}
.distribution__row {
  display: grid;
  grid-template-columns: 64px 1fr 26px;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.7rem;
  color: var(--color-ink-dim);
}
.distribution__track {
  height: 8px;
  background: color-mix(in srgb, var(--armarium) 12%, transparent);
}
.distribution__track i {
  display: block;
  height: 100%;
  background: var(--am-blue);
}
.distribution__track[data-level='euclid'] i {
  background: color-mix(in srgb, var(--armarium) 60%, #80609c);
}
.distribution__track[data-level='keter'] i {
  background: var(--danger);
}
.distribution__row b {
  color: var(--color-ink);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ov-projects {
  display: grid;
  gap: 0.6rem;
}
.ov-project {
  display: grid;
  grid-template-columns: 58px 1fr auto;
  align-items: center;
  gap: 0.85rem;
  padding: 0.5rem;
  border: 1px solid var(--am-line-soft);
  background: transparent;
  color: var(--color-ink);
  text-align: left;
  cursor: pointer;
}
.ov-project:hover {
  border-color: var(--am-blue);
}
.ov-project img {
  width: 58px;
  height: 58px;
  object-fit: cover;
}
.ov-project__placeholder {
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  color: var(--am-blue-bright);
  font-size: 0.5rem;
  background: color-mix(in srgb, var(--armarium) 8%, transparent);
}
.ov-project__body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.2rem;
}
.ov-project__body strong {
  font: 600 0.85rem var(--font-serif);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ov-project__body small {
  color: var(--color-ink-faint);
  font-size: 0.68rem;
}
.ov-project b {
  color: var(--am-blue-bright);
  font-weight: 400;
}
@media (max-width: 64rem) {
  .overview__dashboard {
    grid-template-columns: 1fr;
  }
  .overview__stats {
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: none;
  }
  .ov-stat {
    border-right: 1px solid var(--am-line);
    border-bottom: 0;
  }
  .ov-stat:last-child {
    border-right: 0;
  }
  .overview__lower {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 47rem) {
  .overview__stats {
    grid-template-columns: 1fr;
  }
  .ov-stat {
    border-right: 0;
    border-bottom: 1px solid var(--am-line);
  }
  .ov-stat:last-child {
    border-bottom: 0;
  }
}
</style>
