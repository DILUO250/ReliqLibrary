/**
 * 二级卡牌缩略图尺寸。
 *
 * 缩略图**不是**真卡面的等比缩小版（那套是 `turris/card/paperback/Card.vue` 的 width 驱动缩放，
 * 比例固定 1.7、高度随内容变）。缩略图是独立设计的示意图：
 *   - 尺寸与卡牌内容完全无关，永远是 MINI_CARD_WIDTH × (MINI_CARD_WIDTH × MINI_CARD_ASPECT)
 *   - 内部只放「费用 / 卡名 / 类型标签 / 卡图」，效果与骰子用占位骨架表示省略
 *   - 详情必须点开看（Anomalies.vue 的 Modal 全尺寸卡面）
 *
 * 调尺寸只改这两个数（内部全是 em，以 100 宽为基准等比缩放）：
 *   宽 100 / 高 120 时观感最接近「次级信息」——比正方形更像一张卡。
 */
export const MINI_CARD_WIDTH = 90

/** 缩略图宽高比：1.2 = 宽 100 / 高 120。 */
export const MINI_CARD_ASPECT = 1.54

export function miniCardHeight(width: number = MINI_CARD_WIDTH): number {
  return Math.round(width * MINI_CARD_ASPECT)
}
