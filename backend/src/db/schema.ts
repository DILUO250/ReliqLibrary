import type Database from 'better-sqlite3'
import { FIELD_SEED } from '@rtl/shared'

const DDL = `
CREATE TABLE IF NOT EXISTS floors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  latinName TEXT DEFAULT '',
  code TEXT DEFAULT '',
  designation TEXT DEFAULT '',
  theme TEXT DEFAULT '',
  battleSystem TEXT DEFAULT 'base',
  description TEXT DEFAULT '',
  sortOrder INTEGER DEFAULT 0,
  artwork TEXT DEFAULT '',
  attributes TEXT DEFAULT '[]',
  updatedAt TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS librarians (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  title TEXT DEFAULT '',
  department TEXT DEFAULT 'armarium',
  role TEXT DEFAULT 'librarian',
  floorId INTEGER DEFAULT NULL,
  rarity TEXT DEFAULT '',
  hostLibrarianId INTEGER DEFAULT NULL,
  stars INTEGER DEFAULT 0,
  coreColor TEXT DEFAULT 'neutral',
  affiliation TEXT DEFAULT '',
  status TEXT DEFAULT '在任',
  description TEXT DEFAULT '',
  sheet TEXT DEFAULT '',
  portrait TEXT DEFAULT '',
  portraitPreview TEXT DEFAULT '',
  portraitAdapt INTEGER DEFAULT 1,
  showHiddenAttrs INTEGER DEFAULT 0,
  sortOrder INTEGER DEFAULT 0
);

-- 异常实体（LOB 楼层专属，与楼层绑定）：名称 + 1~9 张情感书页 + EGO 的 JSON。
CREATE TABLE IF NOT EXISTS anomaly_entities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  floorId INTEGER DEFAULT NULL,
  code TEXT DEFAULT '',
  name TEXT DEFAULT '',
  sheet TEXT DEFAULT '',
  finish TEXT NOT NULL DEFAULT 'expressionist',
  sortOrder INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS core_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ownerId INTEGER DEFAULT NULL,
  name TEXT DEFAULT '',
  hp INTEGER DEFAULT 0,
  stagger INTEGER DEFAULT 0,
  sanity INTEGER DEFAULT 0,
  passives TEXT DEFAULT '',
  mechanics TEXT DEFAULT '',
  color TEXT DEFAULT 'neutral'
);

CREATE TABLE IF NOT EXISTS combat_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'combat',
  floorId INTEGER DEFAULT NULL,
  ownerId INTEGER DEFAULT NULL,
  cost INTEGER DEFAULT 0,
  power INTEGER DEFAULT 0,
  effect TEXT DEFAULT '',
  cooldown TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  author TEXT DEFAULT '',
  source TEXT DEFAULT '',
  type TEXT DEFAULT '馆藏',
  synopsis TEXT DEFAULT '',
  worldId INTEGER DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS anomalies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT DEFAULT '',
  name TEXT NOT NULL,
  level TEXT DEFAULT 'safe',
  subLevel TEXT DEFAULT 'safe-stable',
  status TEXT DEFAULT 'discovered',
  appearance TEXT DEFAULT '',
  containment TEXT DEFAULT '',
  appendix TEXT DEFAULT '',
  worldId INTEGER DEFAULT NULL,
  note TEXT DEFAULT '',
  report TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS literary_worlds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bookId INTEGER DEFAULT NULL,
  name TEXT NOT NULL,
  rules TEXT DEFAULT '',
  holdsEntityId INTEGER DEFAULT NULL,
  note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS supernatural_spaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT DEFAULT '',
  name TEXT NOT NULL,
  level TEXT DEFAULT 'safe',
  subLevel TEXT DEFAULT 'safe-logos',
  status TEXT DEFAULT 'discovered',
  rules TEXT DEFAULT '',
  resources TEXT DEFAULT '',
  anchorStatus TEXT DEFAULT '',
  note TEXT DEFAULT '',
  report TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS repositories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'entity',
  permission TEXT DEFAULT 'B',
  parentId INTEGER DEFAULT NULL,
  functions TEXT DEFAULT '',
  description TEXT DEFAULT '',
  sortOrder INTEGER DEFAULT 0
);

-- 研究项目注册表（藏书阁 Tab4）：PVZ 百科这类小库的登记处；
-- 每个项目一个入口卡片，点击跳 path（openMode=tab 新窗口 / spa 站内）。
CREATE TABLE IF NOT EXISTS armarium_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  latinName TEXT DEFAULT '',
  repository TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  status TEXT DEFAULT '',
  openMode TEXT DEFAULT 'spa',
  path TEXT DEFAULT '',
  cover TEXT DEFAULT '',
  sortOrder INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receiverName TEXT NOT NULL,
  issuedDate TEXT DEFAULT '',
  items TEXT DEFAULT '',
  status TEXT DEFAULT '已签发',
  note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS guests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  origin TEXT DEFAULT '',
  invitationId INTEGER DEFAULT NULL,
  isUninvited INTEGER DEFAULT 0,
  floorId INTEGER DEFAULT NULL,
  status TEXT DEFAULT 'invited',
  result TEXT DEFAULT '',
  bookId INTEGER DEFAULT NULL,
  note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS page_packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'standard',
  contents TEXT DEFAULT '',
  optimizedFor TEXT DEFAULT '',
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  packId INTEGER DEFAULT NULL,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'tool',
  effect TEXT DEFAULT '',
  slotLimit TEXT DEFAULT '',
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS rail_stations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  orderNo INTEGER DEFAULT 0,
  boss TEXT DEFAULT '',
  theme TEXT DEFAULT '',
  drops TEXT DEFAULT '',
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS energy_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT DEFAULT '',
  amount REAL DEFAULT 0,
  source TEXT DEFAULT '',
  note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS factions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'neutral',
  goal TEXT DEFAULT '',
  description TEXT DEFAULT '',
  relationship TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS director_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  title TEXT DEFAULT '',
  content TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lore_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  module TEXT DEFAULT 'world',
  category TEXT DEFAULT '',
  content TEXT DEFAULT '',
  sortOrder INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS term_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  visible INTEGER DEFAULT 1,
  sortOrder INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS term_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sectionId INTEGER NOT NULL REFERENCES term_sections(id) ON DELETE CASCADE,
  groupTitle TEXT DEFAULT '',
  name TEXT NOT NULL,
  tags TEXT DEFAULT '[]',
  tagColors TEXT DEFAULT '[]',
  tagFormats TEXT DEFAULT '[]',
  format TEXT DEFAULT '{}',
  description TEXT DEFAULT '',
  hasParam INTEGER DEFAULT 0,
  sortOrder INTEGER DEFAULT 0
);

-- 字段字典：名字里「字段 :: 实例」写法用到的公共字段（15 条，启动时按 FIELD_SEED 自动补齐）。
-- 只是「颜色 / 图标 / 简介」的资料表，不约束任何数据；私人字段不进这张表。
CREATE TABLE IF NOT EXISTS field_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE NOT NULL,
  name TEXT UNIQUE NOT NULL,
  grp TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  rule TEXT DEFAULT '',
  color TEXT DEFAULT '',
  icon TEXT DEFAULT '',
  sortOrder INTEGER DEFAULT 0
);

-- 术语字典修改历史（48 小时滚动窗口）：词典页「管理员面板 → 修改历史」的数据源。
-- 刻意不进 TABLES —— 它是运行时审计日志，不参与 db-snapshot.json 全表快照，
-- 也没有通用 CRUD 路由；过期由 db/termHistory.ts 的 pruneTermHistory() 清理。
CREATE TABLE IF NOT EXISTS term_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  targetId INTEGER DEFAULT NULL,
  targetName TEXT DEFAULT '',
  sectionTitle TEXT DEFAULT '',
  changes TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS pvz_plants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codename TEXT UNIQUE NOT NULL,
  numericId INTEGER DEFAULT 0,
  name TEXT NOT NULL,
  englishName TEXT DEFAULT '',
  image TEXT DEFAULT '',
  world TEXT DEFAULT '',
  familyCode TEXT DEFAULT '',
  familyName TEXT DEFAULT '',
  familyIcon TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  path TEXT DEFAULT '',
  isCustom INTEGER DEFAULT 0,
  sunCost INTEGER,
  recharge INTEGER,
  toughness INTEGER,
  damage INTEGER,
  range TEXT,
  introduction TEXT,
  chat TEXT,
  ability TEXT DEFAULT '[]',
  traits TEXT DEFAULT '[]',
  wikiFull TEXT,
  sortOrder INTEGER DEFAULT 0
);

-- PVZ 关键词：主键为英文代号（slug），植物行的 traits JSON 直接存这些代号，
-- 因此主键必须保持 TEXT 且 NOT NULL——改数字自增会打断全部 traits 引用。
CREATE TABLE IF NOT EXISTS pvz_keywords (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT ''
);

-- 域外书架（馆长层 / 主页面板）：登记馆外本地项目（如 SillyTavern），
-- 主页书架据此渲染书脊并「开馆」（features/launcher/ 拉起 launchPath）/「入馆」（开 url）。
-- launchPath 与 url 至少填一项；enabled INTEGER 1/0（下架 = 书脊取走、记录保留）。
CREATE TABLE IF NOT EXISTS external_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  launchPath TEXT DEFAULT '',
  url TEXT DEFAULT '',
  spineColor TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1,
  sortOrder INTEGER DEFAULT 0
);

-- 目录页（索引）：所有"所属关系"外键列 + 术语表的 sectionId。
-- 数据量大时避免全表扫描；IF NOT EXISTS 保证幂等。
CREATE INDEX IF NOT EXISTS idx_librarians_floor ON librarians(floorId);
CREATE INDEX IF NOT EXISTS idx_anomaly_entities_floor ON anomaly_entities(floorId);
CREATE INDEX IF NOT EXISTS idx_combat_pages_floor ON combat_pages(floorId);
CREATE INDEX IF NOT EXISTS idx_combat_pages_owner ON combat_pages(ownerId);
CREATE INDEX IF NOT EXISTS idx_core_pages_owner ON core_pages(ownerId);
CREATE INDEX IF NOT EXISTS idx_books_world ON books(worldId);
CREATE INDEX IF NOT EXISTS idx_anomalies_world ON anomalies(worldId);
CREATE INDEX IF NOT EXISTS idx_literary_worlds_book ON literary_worlds(bookId);
CREATE INDEX IF NOT EXISTS idx_literary_worlds_entity ON literary_worlds(holdsEntityId);
CREATE INDEX IF NOT EXISTS idx_guests_invitation ON guests(invitationId);
CREATE INDEX IF NOT EXISTS idx_guests_floor ON guests(floorId);
CREATE INDEX IF NOT EXISTS idx_guests_book ON guests(bookId);
CREATE INDEX IF NOT EXISTS idx_cards_pack ON cards(packId);
CREATE INDEX IF NOT EXISTS idx_repositories_parent ON repositories(parentId);
CREATE INDEX IF NOT EXISTS idx_term_entries_section ON term_entries(sectionId);
CREATE INDEX IF NOT EXISTS idx_term_history_at ON term_history(at);
`

function ensureColumn(
  db: Database.Database,
  table: string,
  column: string,
  ddl: string,
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`)
  }
}

// 删除幽灵列（存在才删，幂等）。仅用于"没人用、没人能编辑、来历不明"的遗留列；
// 列被引用（前端读写/钩子/索引）时必须先清理引用再删。
function dropColumn(db: Database.Database, table: string, column: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`)
  }
}

export function migrate(db: Database.Database): void {
  db.exec(DDL)
  ensureColumn(db, 'floors', 'artwork', "TEXT DEFAULT ''")
  // 2026-09-22 迎书楼总览页：楼层"最近编辑"排序依据（PUT/POST/reorder 盖章，routes/index.ts）
  ensureColumn(db, 'floors', 'updatedAt', "TEXT DEFAULT ''")
  // 2026-11 元素属性：楼层 1~3 个元素属性（JSON 字符串数组，ELEMENT_TYPES 值 + 留空哨兵）。
  ensureColumn(db, 'floors', 'attributes', "TEXT DEFAULT '[]'")
  ensureColumn(db, 'librarians', 'sheet', "TEXT DEFAULT ''")
  ensureColumn(db, 'librarians', 'portrait', "TEXT DEFAULT ''")
  ensureColumn(db, 'librarians', 'portraitPreview', "TEXT DEFAULT ''")
  ensureColumn(db, 'librarians', 'sortOrder', 'INTEGER DEFAULT 0')
  ensureColumn(db, 'librarians', 'rarity', "TEXT DEFAULT ''")
  // 附加单位的正式宿主；NULL = 尚未绑定，由运营手动指定。
  ensureColumn(db, 'librarians', 'hostLibrarianId', 'INTEGER DEFAULT NULL')
  // 星级（0 = 未评级）；贴图 art/turris/stars/star{n}.png，展示形态待定。
  ensureColumn(db, 'librarians', 'stars', 'INTEGER DEFAULT 0')
  // 立绘异形适配开关：1 = 启用异形适配，0 = 原版强行适配（contain）。默认开。
  ensureColumn(db, 'librarians', 'portraitAdapt', 'INTEGER DEFAULT 1')
  // 隐藏属性显示开关：1 = 显示隐藏属性，0 = 关闭（默认）。按单位持久化。
  ensureColumn(db, 'librarians', 'showHiddenAttrs', 'INTEGER DEFAULT 0')
  db.exec('CREATE INDEX IF NOT EXISTS idx_librarians_host ON librarians(hostLibrarianId)')
  ensureColumn(db, 'term_entries', 'hasParam', 'INTEGER DEFAULT 0')
  ensureColumn(db, 'anomalies', 'report', "TEXT DEFAULT ''")
  ensureColumn(db, 'supernatural_spaces', 'report', "TEXT DEFAULT ''")
  // 异常实体装订版本：整个规则母页、衍生二级卡与 EGO 工作区共用；缺省表现主义。
  ensureColumn(db, 'anomaly_entities', 'finish', "TEXT NOT NULL DEFAULT 'expressionist'")
  // 2026-09 C组幽灵列清退（趁数据未进入这些列时删除，代价最低）：
  // - floors.receptionType：导数据遗留，界面无消费，设定已放弃
  // - pvz_plants.family：与 familyCode/familyName/familyIcon 双写同一信息
  // - pvz_plants.wikiThumb：缩略图功能已死，前端从不读取
  // - energy_records.expeditionId：指向从未存在的"远征表"，悬空
  dropColumn(db, 'floors', 'receptionType')
  dropColumn(db, 'pvz_plants', 'family')
  dropColumn(db, 'pvz_plants', 'wikiThumb')
  dropColumn(db, 'energy_records', 'expeditionId')
  // 2026-12 字段二次规范化：追忆、异格整字段移入新分类 CCTV。
  // INSERT OR IGNORE 不会改已有行，这里显式 UPDATE（幂等，重复迁移无害）。
  db.prepare(
    "UPDATE field_entries SET grp = 'CCTV' WHERE key IN ('zhuiyi', 'yige') AND grp != 'CCTV'",
  ).run()
  seedFields(db)
}

/** 字段字典补种：15 个公共字段按 key 逐条 INSERT OR IGNORE（已有的行不动，可随意在后台改颜色/简介）。 */
function seedFields(db: Database.Database): void {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO field_entries (key, name, grp, summary, rule, color, icon, sortOrder) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (const f of FIELD_SEED) {
    insert.run(f.key, f.name, f.grp, f.summary, f.rule, f.color, f.icon, f.sortOrder)
  }
}

export const TABLES = [
  'floors',
  'librarians',
  'anomaly_entities',
  'core_pages',
  'combat_pages',
  'books',
  'anomalies',
  'literary_worlds',
  'supernatural_spaces',
  'repositories',
  'armarium_projects',
  'invitations',
  'guests',
  'page_packs',
  'cards',
  'rail_stations',
  'energy_records',
  'factions',
  'director_entries',
  'lore_entries',
  'term_sections',
  'term_entries',
  'field_entries',
  'pvz_plants',
  'pvz_keywords',
  'external_projects',
] as const

export type TableName = (typeof TABLES)[number]
