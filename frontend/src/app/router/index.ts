import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { setupRecentPageTracking } from '@/app/services/recentPages'
import { themeLoader, resolveModuleLayout, resolveArmariumView } from '@/app/theme/resolve'

export type ModuleId = 'armarium' | 'turris' | 'collegium'

// 主题组件统一经 app/theme/resolve.ts 解析（按 loadUiVersion 选 legacy/repentance，缺失回退 default）。
// 页面组件一律走 themeLoader（统一 relPath）；外壳与藏书阁 Tab 有主题间结构差异，走专用解析函数。

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: themeLoader('HomeView.vue'),
  },
  // 异常实体报告单整页（预览/编辑/打印）：DEFERRED，暂留 features/armarium/entities/。
  // 报告纸面与双栏编辑器需完整视口，chromeless 隐藏全站顶栏。
  {
    path: '/armarium/entities/:id',
    name: 'armarium-entity-report',
    component: () => import('@/features/armarium/entities/EntityReportView.vue'),
  },
  {
    path: '/armarium/entities/:id/edit',
    name: 'armarium-entity-edit',
    component: () => import('@/features/armarium/entities/EntityEditViewV2.vue'),
    meta: { chromeless: true },
  },
  {
    path: '/print/armarium/anomaly/:id',
    name: 'print-armarium-anomaly',
    component: () => import('@/features/armarium/entities/EntityPrintView.vue'),
    meta: { chromeless: true },
  },
  // 超自然空间报告单整页（预览/编辑/打印）：DEFERRED，暂留 features/armarium/spaces/。
  {
    path: '/armarium/spaces/:id',
    name: 'armarium-space-report',
    component: () => import('@/features/armarium/spaces/SpaceReportView.vue'),
  },
  {
    path: '/armarium/spaces/:id/edit',
    name: 'armarium-space-edit',
    component: () => import('@/features/armarium/spaces/SpaceEditViewV2.vue'),
    meta: { chromeless: true },
  },
  {
    path: '/print/armarium/space/:id',
    name: 'print-armarium-space',
    component: () => import('@/features/armarium/spaces/SpacePrintView.vue'),
    meta: { chromeless: true },
  },
  {
    path: '/armarium',
    component: resolveModuleLayout('armarium'),
    meta: { module: 'armarium' },
    children: [
      {
        path: '',
        name: 'armarium',
        component: resolveArmariumView('Overview'),
      },
      {
        path: 'entities',
        name: 'armarium-entities',
        component: resolveArmariumView('Entities'),
      },
      {
        path: 'spaces',
        name: 'armarium-spaces',
        component: resolveArmariumView('Spaces'),
      },
      {
        path: 'projects',
        name: 'armarium-projects',
        component: resolveArmariumView('Projects'),
      },
      {
        path: 'librarians',
        name: 'armarium-librarians',
        component: resolveArmariumView('Librarians'),
      },
    ],
  },
  {
    path: '/turris/battle',
    name: 'turris-battle',
    component: themeLoader('turris/battle/BattleSimulatorView.vue'),
  },
  {
    path: '/turris',
    component: resolveModuleLayout('turris'),
    meta: { module: 'turris' },
    children: [
      {
        path: '',
        name: 'turris',
        component: themeLoader('turris/overview/TurrisOverviewView.vue'),
      },
      {
        path: 'floors',
        name: 'turris-floors',
        component: themeLoader('turris/floor/FloorsView.vue'),
      },
      {
        path: 'dictionary',
        name: 'turris-dictionary',
        component: themeLoader('turris/terms/TermsView.vue'),
      },
      {
        path: 'systems',
        name: 'turris-systems',
        component: themeLoader('turris/systems/SystemsView.vue'),
      },
      {
        path: 'invitations',
        name: 'turris-invitations',
        component: themeLoader('turris/invitations/InvitationsView.vue'),
      },
    ],
  },
  {
    path: '/armarium/project/pvz',
    component: () => import('@/features/armarium/projects/pvzwiki/PvzProjectView.vue'),
    children: [
      { path: '', redirect: '/armarium/project/pvz/plants' },
      {
        path: 'plants',
        name: 'armarium-project-pvz-plants',
        component: () => import('@/features/armarium/projects/pvzwiki/views/AlmanacPage.vue'),
      },
      {
        path: 'plants/:codename',
        name: 'armarium-project-pvz-plant-detail',
        component: () => import('@/features/armarium/projects/pvzwiki/views/PlantDetailPage.vue'),
      },
    ],
  },
  {
    path: '/armarium/project/:projectId',
    name: 'armarium-project-spa',
    component: themeLoader('armarium/views/ProjectView.vue'),
  },
  {
    path: '/collegium',
    component: resolveModuleLayout('collegium'),
    meta: { module: 'collegium' },
    children: [
      {
        path: '',
        name: 'collegium',
        component: themeLoader('collegium/views/CollegiumView.vue'),
      },
      {
        path: 'explorers',
        name: 'collegium-explorers',
        component: themeLoader('collegium/views/ExplorersView.vue'),
      },
      {
        path: 'packs',
        name: 'collegium-packs',
        component: themeLoader('collegium/views/PagePacksView.vue'),
      },
      {
        path: 'railway',
        name: 'collegium-railway',
        component: themeLoader('collegium/views/RailwayView.vue'),
      },
    ],
  },
  {
    path: '/director',
    name: 'director',
    component: themeLoader('director/views/DirectorView.vue'),
  },
  {
    path: '/factions',
    name: 'factions',
    component: themeLoader('director/views/FactionsView.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/app/pages/default/SettingsView.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/app/pages/default/NotFoundView.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // SPA 跳转默认回到页面顶部；浏览器前进/后退保留原滚动位置。
  // 同一路径仅 query 变化（如切楼层、切 tab）不滚动，避免视窗被强制拉回顶部。
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

// 最近足迹（主页右栏）：localStorage 记录，见 app/services/recentPages.ts
setupRecentPageTracking(router)

export default router
