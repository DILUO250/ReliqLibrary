<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { themeLoader } from '@/app/theme/resolve'
import Toast from '@/app/pages/utility/shared/Toast.vue'
import BackupToast from '@/app/pages/utility/shared/BackupToast.vue'
import { RouterView } from 'vue-router'
import { battleNavHidden } from '@/features/turris/battle/navState'

const SiteNav = defineAsyncComponent(themeLoader('shared/SiteNav.vue'))

// chromeless 路由（window.open 的编辑器窗口等）：不渲染全站顶栏、解除 site-main
// 的 1080px 容器约束——草稿式全窗口布局自带顶栏，不受通用壳层限制。
const route = useRoute()
const chromeless = computed(() => route.meta.chromeless === true)
const isHome = computed(() => route.name === 'home')
</script>

<template>
  <SiteNav v-if="!chromeless && !battleNavHidden" />
  <main class="site-main" :class="{ 'site-main--bleed': chromeless, 'site-main--home': isHome && !chromeless }">
    <RouterView />
  </main>
  <Toast />
  <BackupToast />
</template>
