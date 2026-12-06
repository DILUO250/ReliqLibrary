/**
 * 卡面底色适配：同一套引注/特殊区在深色卡面与浅色卡面上使用不同色板。
 *
 * 卡面组件把返回值展开到根元素的内联 style，RenderedText / SpecialZone 只消费
 * `--ref-*` / `--sz-*` 变量，因此不需要知道当前是哪套前缀主题。
 * 深色卡面用高明度暖色，浅色卡面用低明度深色，保证对比度。
 */
export interface RefPalette {
  '--ref-card': string
  '--ref-unit': string
  '--ref-passive': string
  '--ref-faction': string
  '--ref-quote': string
  '--ref-shadow': string
  '--sz-accent': string
  '--sz-accent-dual': string
  '--sz-accent-switch': string
  '--sz-tab-ink': string
}

const DARK: RefPalette = {
  '--ref-card': '#ffe9b8',
  '--ref-unit': '#ffd9cc',
  '--ref-passive': '#f0e3ff',
  '--ref-faction': '#e2ebf3',
  '--ref-quote': '#e6ddd1',
  '--ref-shadow': '0 1px 1px rgba(0, 0, 0, 0.35)',
  '--sz-accent': '#e0b96a',
  '--sz-accent-dual': '#d8a8c8',
  '--sz-accent-switch': '#9cc9dc',
  '--sz-tab-ink': '#0d2a36',
}

const LIGHT: RefPalette = {
  '--ref-card': '#7a5a1f',
  '--ref-unit': '#a63a26',
  '--ref-passive': '#5f3f86',
  '--ref-faction': '#3f4a55',
  '--ref-quote': '#6b6155',
  '--ref-shadow': 'none',
  '--sz-accent': '#8a6a24',
  '--sz-accent-dual': '#7d4b6b',
  '--sz-accent-switch': '#3f7f96',
  '--sz-tab-ink': '#f4fbff',
}

export function refPalette(light: boolean): RefPalette {
  return light ? LIGHT : DARK
}
