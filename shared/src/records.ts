import type { BattleSystemId, CardType, CorePageColor, DepartmentId, FactionType, GuestStatus, PackType, PageType, PermissionLevel, RepositoryType } from './primitives.js'

import type { CardFinishId } from './card.js'

export type LibrarianRole =
  | 'curator'
  | 'librarian'
  | 'seeker'
  | 'chronicler'
  | 'internal'
  | 'director'

/** 附加单位的稀有度前缀；'' 表示常规馆员。 */
export type LibrarianRarity = '' | 'N' | 'R' | 'SR' | 'SSR' | 'RR' | 'UR'

export const RARITIES: ReadonlyArray<Exclude<LibrarianRarity, ''>> = ['N', 'R', 'SR', 'SSR', 'RR', 'UR']

/** 星级上限：与 frontend/public/art/turris/stars/star{1..6}.png 的贴图一一对应。 */
export const LIBRARIAN_STAR_MAX = 6

export interface Floor {
  id: number
  name: string
  latinName: string
  code: string
  designation: string
  theme: string
  battleSystem: BattleSystemId
  description: string
  sortOrder: number
  artwork: string
  /** 楼层元素属性（1~3 个）：ELEMENT_TYPES 值；空槽 = ELEMENT_EMPTY。 */
  attributes: string[]
  /** 最近编辑时间（ISO 字符串；楼层自身及所属馆员/异常实体的增删改由后端盖章，排序不盖章）；'' = 从未编辑。 */
  updatedAt: string
}

/** LOB 楼层的异常实体：名称 + 1~9 张情感书页/EGO（JSON）+ 实体编号，隶属楼层。 */
export interface AnomalyEntity {
  id: number
  floorId: number | null
  /** 实体编号，如 SCL-88889（可留空）。 */
  code: string
  /** 异常实体名称，如 欢乐泰迪。 */
  name: string
  /** AnomalySheet 的 JSON 字符串。 */
  sheet: string
  /** 整个异常实体的装订版本：规则母页、衍生二级卡与 EGO 工作区共用。 */
  finish: CardFinishId
  sortOrder: number
}

export interface Librarian {
  id: number
  name: string
  title: string
  department: DepartmentId
  role: LibrarianRole
  floorId: number | null
  /** 附加单位稀有度前缀（'' = 常规馆员）。 */
  rarity: string
  /** 星级（0/缺省 = 未评级；1~LIBRARIAN_STAR_MAX = 星数）。 */
  stars?: number
  /** 附加单位所属的正式馆员 ID；null/缺省 = 尚未绑定宿主；ANOMALY_HOST_ID = 异常实体宿主。 */
  hostLibrarianId?: number | null
  /** 立绘异形适配开关：1 = 启用异形适配（默认），0 = 原版强行适配（contain）。 */
  portraitAdapt?: number
  /** 隐藏属性显示开关：1 = 显示隐藏属性，0 = 关闭（默认）。按单位持久化。 */
  showHiddenAttrs?: number
  coreColor: CorePageColor
  affiliation: string
  status: string
  description: string
  sheet: string
  portrait: string
  portraitPreview: string
  sortOrder: number
}

export interface CorePage {
  id: number
  ownerId: number | null
  name: string
  hp: number
  stagger: number
  sanity: number
  passives: string
  mechanics: string
  color: CorePageColor
}

/**
 * 附加单位「宿主 = 异常实体」的哨兵值。hostLibrarianId 为 null = 未绑定、
 * 正整数 = 具体馆员宿主、本常量 = 笼统的「异常实体」宿主（情感书页/EGO 卡变出来的单位，
 * 不指向某个具体异常实体）。真实 librarian 主键恒为正整数，永不冲突。
 */
export const ANOMALY_HOST_ID = -1

export interface CombatPage {
  id: number
  name: string
  type: PageType
  floorId: number | null
  ownerId: number | null
  cost: number
  power: number
  effect: string
  cooldown: string
}

export interface Book {
  id: number
  title: string
  author: string
  source: string
  type: string
  synopsis: string
  worldId: number | null
}

export interface Repository {
  id: number
  name: string
  type: RepositoryType
  permission: PermissionLevel
  parentId: number | null
  functions: string
  description: string
  sortOrder: number
}

/** 藏书阁 Tab4「研究项目」注册表（armarium_projects 表的镜像）。 */
export interface ArmariumProject {
  id: number
  title: string
  latinName: string
  /** 所属书库：自由文本（repositories 表空置期间的临时决定，见 CONVENTIONS §2.3 讨论）。 */
  repository: string
  summary: string
  status: string
  /** tab = 新窗口打开独立应用；spa = 站内路由跳转。 */
  openMode: 'tab' | 'spa'
  path: string
  cover: string
  sortOrder: number
}

export interface Invitation {
  id: number
  receiverName: string
  issuedDate: string
  items: string
  status: string
  note: string
}

export interface Guest {
  id: number
  name: string
  origin: string
  invitationId: number | null
  isUninvited: number
  floorId: number | null
  status: GuestStatus
  result: string
  bookId: number | null
  note: string
}

export interface PagePack {
  id: number
  name: string
  type: PackType
  contents: string
  optimizedFor: string
  description: string
}

export interface Card {
  id: number
  packId: number | null
  name: string
  type: CardType
  effect: string
  slotLimit: string
  description: string
}

export interface RailStation {
  id: number
  name: string
  /** 列名与 SQLite 对齐为 orderNo（`order` 是 SQL 保留字，当年镜像时写错了）。 */
  orderNo: number
  boss: string
  theme: string
  drops: string
  description: string
}

export interface EnergyRecord {
  id: number
  date: string
  amount: number
  source: string
  note: string
}

export interface Faction {
  id: number
  name: string
  type: FactionType
  goal: string
  description: string
  relationship: string
}

export interface DirectorEntry {
  id: number
  name: string
  category: string
  title: string
  content: string
}

export interface LoreEntry {
  id: number
  slug: string
  title: string
  module: DepartmentId | 'world'
  category: string
  content: string
  sortOrder: number
}

/** 术语分区（词典页左侧目录）。 */
export interface TermSection {
  id: number
  slug: string
  title: string
  /** 是否在词典页可见（0/1）。 */
  visible: number
  sortOrder: number
}

/** 术语条目：tags/tagColors/tagFormats/ability 类字段为 JSON 字符串，前端 store 负责往返。 */
export interface TermEntry {
  id: number
  sectionId: number
  groupTitle: string
  name: string
  tags: string
  tagColors: string
  tagFormats: string
  format: string
  description: string
  /** 带参数位词条：插入面板据此生成 `“词条” X层` 形态（0/1）。 */
  hasParam: number
  sortOrder: number
}

/** PVZ 图鉴植物行（pvzwiki 前端另有运行时形态 PlantEntity，此处为 SQLite 行镜像）。 */
export interface PvzPlant {
  id: number
  codename: string
  numericId: number
  name: string
  englishName: string
  image: string
  world: string
  familyCode: string
  familyName: string
  familyIcon: string
  summary: string
  path: string
  isCustom: number
  sunCost: number | null
  recharge: number | null
  toughness: number | null
  damage: number | null
  range: string | null
  introduction: string | null
  chat: string | null
  /** JSON 字符串：string[]。 */
  ability: string
  /** JSON 字符串：string[]，存 pvz_keywords 的代号（slug）。 */
  traits: string
  wikiFull: string | null
  sortOrder: number
}

/**
 * PVZ 关键词。主键是英文代号（slug）且 NOT NULL——pvz_plants.traits JSON
 * 直接存代号引用词条，**禁止**改成数字自增主键（会打断全部 traits 引用）。
 */
export interface PvzKeyword {
  id: string
  name: string
  description: string
}

/**
 * 域外书架条目（馆长层 / 草稿 4.1 主页仪表盘化）：
 * 登记一个馆外的本地项目（如 SillyTavern），供主页书架「开馆 / 入馆」。
 * launchPath 与 url 至少填一项——只读不启动的纯网页项目可以只填 url；
 * 只有本地界面没有网页的项目可以只填 launchPath（此时在馆探测不可用）。
 * spineColor 为空 = 前端按收录顺序从预设皮革色循环分配（展示层职责）。
 * enabled 对应 SQLite INTEGER（1 上架 / 0 下架），与 guests.isUninvited 同惯例。
 */
export interface ExternalProject {
  id: number
  name: string
  description: string
  launchPath: string
  url: string
  spineColor: string
  enabled: number
  sortOrder: number
}

export interface LauncherStatus {
  running: boolean | null
}

export interface OverviewStats {
  floors: number
  librarians: number
  anomalies: number
  spaces: number
  books: number
  repositories: number
  guests: number
  stations: number
  energyTotal: number
  entries: number
}
