export interface CardMaterialRecipe {
  directory: string
  label: string
  textures: Record<'frame' | 'surface' | 'rules' | 'chip' | 'cost', string>
  colors: {
    onCost: string
    surfaceBase: string
    rulesBase: string
    artEdge: string
    chipEdge: string
    chipIcon: string
    chipRange: string
    diefxNo: string
  }
}

function prefixRecipe(
  directory: string,
  label: string,
  colors: CardMaterialRecipe['colors'],
): CardMaterialRecipe {
  return {
    directory,
    label,
    textures: { frame: 'frame.webp', surface: 'surface.webp', rules: 'rules.webp', chip: 'chip.webp', cost: 'cost.webp' },
    colors,
  }
}

export const CARD_MATERIALS = {
  walnut: {
    directory: 'walnut',
    label: '胡桃木馆藏卡',
    textures: {
      frame: 'standard-frame-walnut.webp',
      surface: '../shared/shared-paper-cotton.webp',
      rules: '../shared/shared-paper-cotton.webp',
      chip: 'standard-chip-bone.webp',
      cost: 'standard-cost-bronze.webp',
    },
    colors: {
      onCost: '#fff0c9', surfaceBase: '#e8dcc2', rulesBase: '#e8dcc2', artEdge: '#5a4027',
      chipEdge: '#7b5a32', chipIcon: '#743d30', chipRange: '#793b2d', diefxNo: '#743d30',
    },
  },
  gold: {
    directory: 'gold',
    label: '黄金望之卡',
    textures: {
      frame: 'shm-frame-hammered-gold.webp', surface: 'shm-surface-brushed-gold.webp',
      rules: 'shm-rules-ivory-enamel.webp', chip: 'shm-chip-ivory-gold.webp', cost: 'shm-cost-dark-bronze.webp',
    },
    colors: {
      onCost: '#fff3cf', surfaceBase: '#c59b45', rulesBase: '#f0e5c9', artEdge: '#76551c',
      chipEdge: '#a77d2a', chipIcon: '#6f3e08', chipRange: '#6e2d08', diefxNo: '#6f3e08',
    },
  },
  relic: prefixRecipe('relic', '紫绒遗物卡', {
    onCost: '#fff0c9', surfaceBase: '#24132f', rulesBase: '#211126', artEdge: '#5f496f',
    chipEdge: '#8a6a9a', chipIcon: '#e7bdf2', chipRange: '#ffd18a', diefxNo: '#e7bdf2',
  }),
  ego: prefixRecipe('ego', '青珐琅自我卡', {
    onCost: '#fff3cf', surfaceBase: '#0d6a5c', rulesBase: '#0b4d43', artEdge: '#83bda4',
    chipEdge: '#a4dbc1', chipIcon: '#e2c977', chipRange: '#ffe08a', diefxNo: '#e2c977',
  }),
  dst: prefixRecipe('dst', '焦红扭曲卡', {
    onCost: '#fff1e7', surfaceBase: '#a91828', rulesBase: '#7f111f', artEdge: '#dc6964',
    chipEdge: '#f08078', chipIcon: '#ffd0a4', chipRange: '#ffe0ad', diefxNo: '#ffd0a4',
  }),
  def: prefixRecipe('def', '蓝钢守护卡', {
    onCost: '#eff8f5', surfaceBase: '#245d85', rulesBase: '#164362', artEdge: '#82aabd',
    chipEdge: '#8eb4c7', chipIcon: '#e1f2f2', chipRange: '#e1f2f2', diefxNo: '#28495a',
  }),
  gx: prefixRecipe('gx', '午夜超越卡', {
    onCost: '#f1eee4', surfaceBase: '#26374a', rulesBase: '#1a293a', artEdge: '#7f99b2',
    chipEdge: '#8fa6bb', chipIcon: '#e28a6f', chipRange: '#ffd0ae', diefxNo: '#e28a6f',
  }),
  ex: prefixRecipe('ex', '象牙典藏卡', {
    onCost: '#f4eddb', surfaceBase: '#eee9dc', rulesBase: '#f4f0e4', artEdge: '#52737a',
    chipEdge: '#52737a', chipIcon: '#376a72', chipRange: '#9b4f38', diefxNo: '#376a72',
  }),
  elit1: prefixRecipe('elit1', '橄榄精英卡', {
    onCost: '#f0eedb', surfaceBase: '#31402c', rulesBase: '#222d1e', artEdge: '#93a878',
    chipEdge: '#a9bd97', chipIcon: '#d8c26f', chipRange: '#ffe08a', diefxNo: '#d8c26f',
  }),
  elit2: prefixRecipe('elit2', '棕金统帅卡', {
    onCost: '#f6ecd2', surfaceBase: '#4a341c', rulesBase: '#33240f', artEdge: '#c2a768',
    chipEdge: '#cbb27a', chipIcon: '#e6c46a', chipRange: '#ffe6a0', diefxNo: '#e6c46a',
  }),
} satisfies Record<string, CardMaterialRecipe>

export type CardMaterialId = keyof typeof CARD_MATERIALS

const PREFIX_MATERIALS: Record<string, CardMaterialId> = {
  '': 'walnut', 'SHM.': 'gold', 'V.': 'relic', 'EGO.': 'ego', 'DST.': 'dst',
  'DEF.': 'def', 'GX.': 'gx', 'EX.': 'ex', 'ELIT1.': 'elit1', 'ELIT2.': 'elit2',
}

export function materialForPrefix(prefix: string | undefined): { id: CardMaterialId; recipe: CardMaterialRecipe } {
  const id = PREFIX_MATERIALS[String(prefix ?? '').trim()] ?? 'walnut'
  return { id, recipe: CARD_MATERIALS[id] }
}
