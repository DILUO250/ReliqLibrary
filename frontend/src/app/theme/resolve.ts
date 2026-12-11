// 主题组件解析器：全站唯一"按主题取组件 + 缺失回退 default"入口。
// loadUiVersion() 只允许在 theme.ts 与本文件出现；路由与功能组件一律经这里解析，
// 禁止在任何组件/视图里散落版本判断。

import { defineAsyncComponent } from 'vue'
import type { AsyncComponentLoader } from 'vue'
import type { CardFinishId } from '@rtl/shared'
import { DEFAULT_CARD_FINISH, normalizeCardFinish } from '@rtl/shared'
import { loadUiVersion } from './theme'

type ThemeId = 'legacy' | 'repentance' | 'default'

// 主题树内全部 .vue 组件（懒加载）。key 形如 '../pages/default/turris/floor/FloorsView.vue'
const THEME_MODULES = import.meta.glob('../pages/**/*.vue')

function currentTheme(): ThemeId {
  return loadUiVersion() === 'legacy' ? 'legacy' : 'repentance'
}

export const supportsCardFinish = (): boolean => currentTheme() === 'repentance'

/**
 * 给定主题树内相对路径（如 'turris/floor/FloorsView.vue'），返回当前主题的懒加载器。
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

// —— 叶子解析：按单张卡牌 / 当前异常实体的装订版本取组件。
// 原初主题忽略装订版本，始终使用原有视觉。
export const resolveCard = (finish: CardFinishId = DEFAULT_CARD_FINISH): AsyncComponentLoader => {
  const id = normalizeCardFinish(finish)
  if (currentTheme() !== 'repentance' || id === 'paperback') return themeLoader('turris/card/paperback/Card.vue')
  return themeLoader(id === 'realistic' ? 'turris/card/realistic/Card.vue' : 'turris/card/expressionist/Card.vue')
}
export const resolveMiniCard = (finish: CardFinishId = DEFAULT_CARD_FINISH): AsyncComponentLoader => {
  const id = normalizeCardFinish(finish)
  if (currentTheme() !== 'repentance' || id === 'paperback') {
    return (() => import('../pages/utility/turris/card/MiniCard.vue')) as AsyncComponentLoader
  }
  return themeLoader(id === 'realistic' ? 'turris/card/realistic/TicketThumb.vue' : 'turris/card/expressionist/TicketThumb.vue')
}
export const resolveSecondaryCard = (finish: CardFinishId = DEFAULT_CARD_FINISH): AsyncComponentLoader => {
  const id = normalizeCardFinish(finish)
  if (currentTheme() !== 'repentance' || id === 'paperback') return resolveCard(id)
  return themeLoader(id === 'realistic' ? 'turris/card/realistic/TicketCard.vue' : 'turris/card/expressionist/TicketCard.vue')
}
export const resolveAnomalies = (finish: CardFinishId = DEFAULT_CARD_FINISH): AsyncComponentLoader => {
  const id = normalizeCardFinish(finish)
  if (currentTheme() !== 'repentance' || id === 'paperback') return themeLoader('turris/anomaly/paperback/Anomalies.vue')
  return themeLoader(id === 'realistic' ? 'turris/anomaly/realistic/Anomalies.vue' : 'turris/anomaly/expressionist/Anomalies.vue')
}

const componentCache = new Map<string, ReturnType<typeof defineAsyncComponent>>()
function cached(key: string, loader: () => AsyncComponentLoader): ReturnType<typeof defineAsyncComponent> {
  const existing = componentCache.get(key)
  if (existing) return existing
  const component = defineAsyncComponent(loader())
  componentCache.set(key, component)
  return component
}

export const cardComponent = (finish?: CardFinishId): ReturnType<typeof defineAsyncComponent> =>
  cached(`card:${normalizeCardFinish(finish)}`, () => resolveCard(finish))
export const miniCardComponent = (finish?: CardFinishId): ReturnType<typeof defineAsyncComponent> =>
  cached(`mini:${normalizeCardFinish(finish)}`, () => resolveMiniCard(finish))
export const secondaryCardComponent = (finish?: CardFinishId): ReturnType<typeof defineAsyncComponent> =>
  cached(`secondary:${normalizeCardFinish(finish)}`, () => resolveSecondaryCard(finish))
export const anomaliesComponent = (finish?: CardFinishId): ReturnType<typeof defineAsyncComponent> =>
  cached(`anomalies:${normalizeCardFinish(finish)}`, () => resolveAnomalies(finish))
export const resolvePreview = (): AsyncComponentLoader => themeLoader('turris/librarian/PreviewModal.vue')
export const resolveTermsText = (): AsyncComponentLoader => themeLoader('turris/terms/RenderedText.vue')

// —— 路由级解析：外壳与藏书阁 Tab（存在主题间结构差异，不能走统一 relPath） ——

// 模块外壳：忏悔版按模块独立外壳（turris 位于 layout/，其余模块暂居模块根目录），
// 原初/默认共用 shared/ModuleLayout.vue；忏悔版缺失时回退 default 的 shared。
export function resolveModuleLayout(module: 'turris' | 'armarium' | 'collegium'): AsyncComponentLoader {
  if (currentTheme() === 'repentance') {
    const relPath = module === 'turris' ? 'turris/layout/ModuleLayout.vue' : `${module}/ModuleLayout.vue`
    const own = THEME_MODULES[`../pages/repentance/${relPath}`]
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
