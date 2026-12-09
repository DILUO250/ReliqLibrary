// 主题组件解析器：全站唯一"按主题取组件 + 缺失回退 default"入口。
// loadUiVersion() 只允许在 theme.ts 与本文件出现；路由与功能组件一律经这里解析，
// 禁止在任何组件/视图里散落版本判断。

import type { AsyncComponentLoader } from 'vue'
import { loadCardFinish, loadUiVersion } from './theme'

type ThemeId = 'legacy' | 'repentance' | 'default'

// 主题树内全部 .vue 组件（懒加载）。key 形如 '../pages/default/turris/views/FloorsView.vue'
const THEME_MODULES = import.meta.glob('../pages/**/*.vue')

function currentTheme(): ThemeId {
  return loadUiVersion() === 'legacy' ? 'legacy' : 'repentance'
}

/**
 * 给定主题树内相对路径（如 'turris/views/FloorsView.vue'），返回当前主题的懒加载器。
 * 当前主题缺失该组件时回退 default；default 也缺失则抛错（属于迁移遗漏）。
 */
export function themeLoader(relPath: string): AsyncComponentLoader {
  const order: ThemeId[] = [currentTheme(), 'default']
  for (const t of order) {
    const key = `../pages/${t}/${relPath}`
    const loader = THEME_MODULES[key]
    if (loader) return loader as unknown as AsyncComponentLoader
  }
  throw new Error(`[theme] 找不到组件: ${relPath}`)
}

// —— 叶子解析：功能组件（编辑器、battle）取当前主题的样式叶子 ——
function useHardcover(): boolean {
  return currentTheme() === 'repentance' && loadCardFinish() === 'hardcover'
}

export const resolveCard = (): AsyncComponentLoader =>
  themeLoader(useHardcover() ? 'turris/card/hardcover/Card.vue' : 'turris/card/Card.vue')
export const resolveMiniCard = (): AsyncComponentLoader =>
  useHardcover()
    ? themeLoader('turris/card/hardcover/TicketThumb.vue')
    : (() => import('../pages/utility/turris/card/MiniCard.vue')) as AsyncComponentLoader
export const resolveSecondaryCard = (): AsyncComponentLoader =>
  useHardcover() ? themeLoader('turris/card/hardcover/TicketCard.vue') : resolveCard()
export const resolveAnomalies = (): AsyncComponentLoader =>
  themeLoader(useHardcover() ? 'turris/components/hardcover/Anomalies.vue' : 'turris/components/Anomalies.vue')
export const resolvePreview = (): AsyncComponentLoader => themeLoader('turris/editor/PreviewModal.vue')
export const resolveTermsText = (): AsyncComponentLoader => themeLoader('turris/terms/RenderedText.vue')

// —— 路由级解析：外壳与藏书阁 Tab（存在主题间结构差异，不能走统一 relPath） ——

// 模块外壳：忏悔版按模块独立外壳（repentance/<module>/ModuleLayout.vue），
// 原初/默认共用 shared/ModuleLayout.vue；忏悔版缺失时回退 default 的 shared。
export function resolveModuleLayout(module: 'turris' | 'armarium' | 'collegium'): AsyncComponentLoader {
  if (currentTheme() === 'repentance') {
    const own = THEME_MODULES[`../pages/repentance/${module}/ModuleLayout.vue`]
    if (own) return own as unknown as AsyncComponentLoader
  }
  return themeLoader('shared/ModuleLayout.vue')
}

// 藏书阁 Tab：忏悔版每个 Tab 一个独立视图，原初/默认统一走 ArmariumView（单组件五 Tab）。
export function resolveArmariumView(
  tab: 'Overview' | 'Entities' | 'Spaces' | 'Projects' | 'Librarians',
): AsyncComponentLoader {
  if (currentTheme() === 'repentance') {
    return themeLoader(`armarium/views/${tab}View.vue`)
  }
  return themeLoader('armarium/views/ArmariumView.vue')
}
