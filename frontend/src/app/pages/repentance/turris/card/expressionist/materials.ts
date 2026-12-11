export interface ExpressionistRecipe {
  label: string
  pattern: 'hatch' | 'dots'
  specialHead: string
  specialHeadInk: string
  frame: {
    base: string
    outer: string
    highlight: string
    recess: string
  }
  colors: {
    accent: string
    accent2: string
    onCost: string
    surfaceBase: string
    rulesBase: string
    ink: string
    inkDim: string
    artEdge: string
    chipEdge: string
    chipIcon: string
    chipRange: string
    diefxNo: string
  }
}

export const EXPRESSIONIST_MATERIALS = {
  standard: {
    label: '朱红丝网装订卡', pattern: 'hatch', specialHead: '#765219', specialHeadInk: '#f2e6cf',
    frame: { base: '#6f211d', outer: '#8b4a3f', highlight: '#b95b4e', recess: '#4a2621' },
    colors: {
      accent: '#d73a31', accent2: '#11100f', onCost: '#e6dcc5', surfaceBase: '#e6dcc5', rulesBase: '#eee5d2',
      ink: '#11100f', inkDim: '#5c554a', artEdge: '#11100f', chipEdge: '#11100f', chipIcon: '#d73a31', chipRange: '#11100f', diefxNo: '#d73a31',
    },
  },
  gold: {
    label: '芥末黄装订卡', pattern: 'dots', specialHead: '#11100f', specialHeadInk: '#f0dfad',
    frame: { base: '#5c3b0b', outer: '#8b6425', highlight: '#d8a82e', recess: '#412a0b' },
    colors: {
      accent: '#11100f', accent2: '#d73a31', onCost: '#11100f', surfaceBase: '#ddb638', rulesBase: '#f0dfad',
      ink: '#11100f', inkDim: '#584718', artEdge: '#11100f', chipEdge: '#11100f', chipIcon: '#11100f', chipRange: '#11100f', diefxNo: '#a62d26',
    },
  },
  relic: {
    label: '紫黑错版装订卡', pattern: 'hatch', specialHead: '#6f4b93', specialHeadInk: '#f2e6cf',
    frame: { base: '#b88aff', outer: '#c4a2e8', highlight: '#e2c4ff', recess: '#49375d' },
    colors: {
      accent: '#b88aff', accent2: '#d73a31', onCost: '#11100f', surfaceBase: '#261b2d', rulesBase: '#302137',
      ink: '#f0e4ce', inkDim: '#b6a8b9', artEdge: '#b88aff', chipEdge: '#b88aff', chipIcon: '#e6dcc5', chipRange: '#e6dcc5', diefxNo: '#e6c15a',
    },
  },
  ego: {
    label: '青绿破版装订卡', pattern: 'dots', specialHead: '#1f6656', specialHeadInk: '#e6dcc5',
    frame: { base: '#42a88f', outer: '#79c4af', highlight: '#91d6b7', recess: '#275c4e' },
    colors: {
      accent: '#42a88f', accent2: '#e6c15a', onCost: '#11100f', surfaceBase: '#13221e', rulesBase: '#19352c',
      ink: '#e6dcc5', inkDim: '#9ab3a8', artEdge: '#42a88f', chipEdge: '#42a88f', chipIcon: '#42a88f', chipRange: '#e6dcc5', diefxNo: '#e6c15a',
    },
  },
  dst: {
    label: '朱红装订卡', pattern: 'hatch', specialHead: '#11100f', specialHeadInk: '#f2e6cf',
    frame: { base: '#4b2325', outer: '#8a4b45', highlight: '#e6dcc5', recess: '#321413' },
    colors: {
      accent: '#11100f', accent2: '#e6dcc5', onCost: '#e6dcc5', surfaceBase: '#bd312b', rulesBase: '#a92824',
      ink: '#f2e6cf', inkDim: '#e0b5a5', artEdge: '#11100f', chipEdge: '#e6dcc5', chipIcon: '#e6dcc5', chipRange: '#e6dcc5', diefxNo: '#11100f',
    },
  },
  def: {
    label: '烟青盾形装订卡', pattern: 'dots', specialHead: '#255b6b', specialHeadInk: '#f2e6cf',
    frame: { base: '#255b6b', outer: '#6794a1', highlight: '#7ca6b2', recess: '#1d4552' },
    colors: {
      accent: '#255b6b', accent2: '#d73a31', onCost: '#e6dcc5', surfaceBase: '#b8ccca', rulesBase: '#d9e0d8',
      ink: '#11100f', inkDim: '#41595c', artEdge: '#11100f', chipEdge: '#255b6b', chipIcon: '#255b6b', chipRange: '#11100f', diefxNo: '#255b6b',
    },
  },
  gx: {
    label: '午夜橙线装订卡', pattern: 'hatch', specialHead: '#9d4b32', specialHeadInk: '#f2e6cf',
    frame: { base: '#6e9db9', outer: '#a0c2d4', highlight: '#b8d4df', recess: '#3c5c70' },
    colors: {
      accent: '#e2784f', accent2: '#6e9db9', onCost: '#11100f', surfaceBase: '#1d2733', rulesBase: '#25374a',
      ink: '#e6dcc5', inkDim: '#a6b3bd', artEdge: '#6e9db9', chipEdge: '#e2784f', chipIcon: '#e2784f', chipRange: '#e6dcc5', diefxNo: '#e2784f',
    },
  },
  ex: {
    label: '骨白套准装订卡', pattern: 'hatch', specialHead: '#315f5b', specialHeadInk: '#f2e6cf',
    frame: { base: '#315f5b', outer: '#6e9d94', highlight: '#7aa39b', recess: '#244a45' },
    colors: {
      accent: '#3f7d78', accent2: '#d73a31', onCost: '#e6dcc5', surfaceBase: '#e6dcc5', rulesBase: '#f0e8d7',
      ink: '#11100f', inkDim: '#5d6a67', artEdge: '#3f7d78', chipEdge: '#3f7d78', chipIcon: '#3f7d78', chipRange: '#11100f', diefxNo: '#3f7d78',
    },
  },
  elit1: {
    label: '苔绿一阶装订卡', pattern: 'dots', specialHead: '#596b3f', specialHeadInk: '#f2e6cf',
    frame: { base: '#a9bd70', outer: '#c2d396', highlight: '#d2df9c', recess: '#607443' },
    colors: {
      accent: '#a9bd70', accent2: '#d73a31', onCost: '#11100f', surfaceBase: '#3b462f', rulesBase: '#45513a',
      ink: '#e6dcc5', inkDim: '#b3bea1', artEdge: '#a9bd70', chipEdge: '#a9bd70', chipIcon: '#d8c26f', chipRange: '#e6dcc5', diefxNo: '#d8c26f',
    },
  },
  elit2: {
    label: '棕黑二阶装订卡', pattern: 'hatch', specialHead: '#76511c', specialHeadInk: '#f2e6cf',
    frame: { base: '#d0a94e', outer: '#e2c47c', highlight: '#f0d38a', recess: '#75591f' },
    colors: {
      accent: '#d0a94e', accent2: '#d73a31', onCost: '#11100f', surfaceBase: '#2b211b', rulesBase: '#38291f',
      ink: '#e6dcc5', inkDim: '#c2a98a', artEdge: '#d0a94e', chipEdge: '#d0a94e', chipIcon: '#d0a94e', chipRange: '#e6dcc5', diefxNo: '#d0a94e',
    },
  },
} satisfies Record<string, ExpressionistRecipe>

export type ExpressionistMaterialId = keyof typeof EXPRESSIONIST_MATERIALS

const PREFIX_MATERIALS: Record<string, ExpressionistMaterialId> = {
  '': 'standard', 'SHM.': 'gold', 'V.': 'relic', 'EGO.': 'ego', 'DST.': 'dst',
  'DEF.': 'def', 'GX.': 'gx', 'EX.': 'ex', 'ELIT1.': 'elit1', 'ELIT2.': 'elit2',
}

export function expressionistMaterialForPrefix(prefix: string | undefined): { id: ExpressionistMaterialId; recipe: ExpressionistRecipe } {
  const id = PREFIX_MATERIALS[String(prefix ?? '').trim()] ?? 'standard'
  return { id, recipe: EXPRESSIONIST_MATERIALS[id] }
}
