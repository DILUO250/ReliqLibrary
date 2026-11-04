<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import './armariumModern.css'

const route = useRoute()

const tabs = [
  { to: '/armarium', label: '总览', index: '00' },
  { to: '/armarium/entities', label: '异常实体库', index: '01' },
  { to: '/armarium/spaces', label: '超自然空间', index: '02' },
  { to: '/armarium/projects', label: '研究项目', index: '03' },
  { to: '/armarium/librarians', label: '书库管理员', index: '04' },
]

const activePath = computed(() => route.path)
function isActive(to: string): boolean {
  return to === '/armarium' ? activePath.value === to : activePath.value.startsWith(to)
}
</script>

<template>
  <div class="am-shell" data-theme="armarium">
    <div class="am-shell__inner">
      <aside class="am-side">
        <div class="am-side__label">Directory / 部门目录</div>
        <nav class="am-nav" aria-label="藏书阁功能">
          <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" :class="{ 'is-active': isActive(tab.to) }">
            <span class="am-nav__no">{{ tab.index }}</span>
            <span class="am-nav__label">{{ tab.label }}</span>
          </RouterLink>
        </nav>
        <div class="am-side__note">
          <b>SCL Protocol</b>
          <p>不是静止的图鉴，而是一套从发现、研究到提取产物的档案工作流。</p>
        </div>
      </aside>
      <main class="am-main">
        <RouterView />
      </main>
    </div>
  </div>
</template>
