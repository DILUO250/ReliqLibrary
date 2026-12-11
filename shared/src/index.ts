/**
 * 遗迹图书馆 · 共享领域模型统一入口。
 * 实现按领域拆分；消费者继续统一从 @rtl/shared 导入。
 */

export * from './primitives.js'
export * from './card.js'
export * from './anomalyBattle.js'
export * from './librarian.js'
export * from './battleSystems.js'
export * from './records.js'
export * from './anomaly.js'
export * from './space.js'

export * from './battleSim/index.js'
export * from './marks.js'
export * from './cardZones.js'
export * from './fields.js'
