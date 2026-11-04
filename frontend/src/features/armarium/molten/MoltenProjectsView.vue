<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/app/services/api'
import type { ArmariumProject } from '@rtl/shared'

const router = useRouter()

const projects = ref<ArmariumProject[]>([])
const loading = ref(false)

onMounted(async () => {
  loading.value = true
  try {
    projects.value = await api.list<ArmariumProject>('armarium_projects')
  } finally {
    loading.value = false
  }
})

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
  <div class="am-page projects">
    <div class="am-page-heading">
      <div>
        <span class="am-page-heading__eyebrow latin">Research registry / 03</span>
        <h1>研究项目</h1>
        <p>项目是独立研究空间，不与 SCL 档案混成同一种卡片；封面、所属书库与条目规模先被看清。</p>
      </div>
      <span class="am-page-heading__index">{{ String(projects.length).padStart(2, '0') }}</span>
    </div>

    <p v-if="loading" class="projects__hint">读取项目档案中…</p>
    <div v-else-if="projects.length" class="projects__rail">
      <article v-for="project in projects" :key="project.id" class="project-hero">
        <div class="project-hero__cover" :class="{ 'project-hero__cover--empty': !project.cover }">
          <img v-if="project.cover" :src="project.cover" :alt="`${project.title}封面`" loading="lazy" />
          <span v-else class="latin">ARCHIVE</span>
        </div>
        <div class="project-hero__body">
          <span class="project-hero__eyebrow latin">{{ project.repository }}</span>
          <h2>{{ project.title }}</h2>
          <span class="project-hero__latin latin">{{ project.latinName }}</span>
          <p>{{ project.summary }}</p>
          <div class="project-hero__meta">
            <span>{{ project.status }}</span>
            <span>{{ project.openMode === 'tab' ? '独立标签页' : '站内页面' }}</span>
          </div>
          <button type="button" class="am-button am-button--primary" @click="openProject(project)">
            进入研究项目　↗
          </button>
        </div>
      </article>
    </div>
    <div v-else class="am-empty">
      <div class="am-empty__mark">研</div>
      <h2>暂无研究项目档案</h2>
      <p>项目是独立研究空间，从第一份立项登记开始。</p>
    </div>
  </div>
</template>

<style scoped>
.projects__hint {
  color: var(--color-ink-faint);
  font-size: 0.78rem;
}
.projects__rail {
  display: grid;
  gap: 1.25rem;
}
.project-hero {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) minmax(0, 1.2fr);
  min-height: 360px;
  border: 1px solid var(--am-line);
  background: var(--color-surface);
  overflow: hidden;
}
.project-hero__cover {
  min-height: 330px;
  background: var(--color-surface-2);
}
.project-hero__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.project-hero__cover--empty {
  display: grid;
  place-items: center;
  color: var(--am-blue-bright);
  font-size: 0.7rem;
}
.project-hero__body {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(1.5rem, 3.5vw, 3.5rem);
}
.project-hero__eyebrow {
  color: var(--am-blue-bright);
  font-size: 0.6rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.project-hero__body h2 {
  margin: 0.7rem 0 0.35rem;
  font: 800 clamp(1.5rem, 2.6vw, 2.4rem) var(--font-serif);
  letter-spacing: 0.03em;
}
.project-hero__latin {
  color: var(--am-blue-bright);
  font-size: 0.68rem;
}
.project-hero__body p {
  margin: 1.4rem 0 1rem;
  color: var(--color-ink-dim);
  font: 0.82rem var(--font-kai);
  line-height: 1.9;
}
.project-hero__meta {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.4rem;
  color: var(--color-ink-faint);
  font-size: 0.7rem;
}
.project-hero__body .am-button {
  align-self: flex-start;
}
@media (max-width: 47rem) {
  .project-hero {
    grid-template-columns: 1fr;
  }
  .project-hero__cover {
    min-height: 200px;
  }
}
</style>
