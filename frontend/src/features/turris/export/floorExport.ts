/**
 * 兼容壳（2026-12 导出功能大更新）。
 *
 * 导出引擎已拆到 `export/` 下的独立文件：
 *   md.ts        通用文本工具（清洗 / 编号 / 缩进）
 *   zip.ts       纯前端 store 模式打包
 *   librarian.ts 司书渲染（体例对齐《历史层司书.docx》）
 *   floor.ts     楼层渲染
 *   terms.ts     术语词典渲染
 *   fields.ts    字段词典渲染
 *   index.ts     编排 / 批量 / 下载
 *
 * 此文件保留旧路径的 import 兼容（`features/turris/export/floorExport`），
 * 新代码请直接从 `@/features/turris/export` 引。
 */
export * from './index'
