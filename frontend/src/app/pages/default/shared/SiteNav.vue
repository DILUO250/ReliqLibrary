<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { MODULE_LABELS } from '@/app/labels'

const route = useRoute()

// 首页统一走 '/'，主题由解析层决定，不再有 /home-v1。
const homeTo = '/'

const links = computed(() => [
  { to: homeTo, label: '首页' },
  { to: '/armarium', label: MODULE_LABELS.armarium },
  { to: '/turris', label: MODULE_LABELS.turris },
  { to: '/collegium', label: MODULE_LABELS.collegium },
  { to: '/director', label: MODULE_LABELS.director },
  { to: '/factions', label: '相关势力' },
  { to: '/settings', label: '设置' },
])

function isActive(to: string): boolean {
  if (to === homeTo) return route.path === '/'
  return route.path.startsWith(to)
}
</script>

<template>
  <header class="site-nav">
    <div class="site-nav__brand">
      <span class="site-nav__brand-main latin">RELIQUIARUM</span>
      <span class="site-nav__brand-sub latin">TO LIBRARY</span>
    </div>
    <RouterLink
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      class="site-nav__link"
      :class="{ 'is-active': isActive(link.to) }"
    >
      {{ link.label }}
    </RouterLink>
  </header>
</template>
