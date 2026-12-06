/**
 * 司书导出对外接口（2026-12 可读性重做后的薄封装）。
 *
 * 真正的活在三处：
 *   model.ts      sheet JSON → 文档模型（唯一解析口径）
 *   render-md.ts  模型 → Markdown（纯文本基线）
 *   render-html.ts 模型 → HTML（带颜色/字号/排版，传阅与打印用）
 *
 * 这里只做默认值填充，不写任何排版逻辑。
 */
import { buildLibrarianDoc, type LibDoc, type LibrarianLike, type LibrarianRenderOpts } from './model'
import { renderLibDocMarkdown } from './render-md'
import { renderLibDocHtml } from './render-html'
import { s } from './md'

export type { LibDoc, LibrarianLike, LibrarianRenderOpts } from './model'

/** 司书 → Markdown。 */
export function renderLibrarian(lib: LibrarianLike, opts: LibrarianRenderOpts = {}): string {
  return renderLibDocMarkdown(buildLibrarianDoc(lib, opts), { headingLevel: opts.headingLevel })
}

/** 司书 → HTML 单文件（自带样式，浏览器 / Word / 打印三用）。 */
export function renderLibrarianHtml(
  lib: LibrarianLike,
  opts: LibrarianRenderOpts & { subtitle?: string; meta?: string } = {},
): string {
  const doc: LibDoc = buildLibrarianDoc(lib, opts)
  const title = s(lib.name) || s(lib.title) || '未命名'
  const subtitle = opts.subtitle ?? [s(lib.name), s(lib.rarity)].filter(Boolean).join(' · ')
  return renderLibDocHtml(doc, { title, subtitle: subtitle || 'RELIQUIARUM · TURRIS', meta: opts.meta })
}

/** 单名司书导出（兼容旧入口，自动查宿主名）。 */
export function renderLibrarianMarkdown(lib: LibrarianLike, allLibrarians: readonly LibrarianLike[] = []): string {
  return renderLibrarian(lib, { allLibrarians })
}
