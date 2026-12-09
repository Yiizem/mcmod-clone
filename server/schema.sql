-- MC百科复刻站 · 数据库结构（SQLite 3）
-- 学号：24001010430  姓名：孟思颐佳

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 模组（列表 + 详情共用）
CREATE TABLE IF NOT EXISTS mods (
  id         INTEGER PRIMARY KEY,              -- 模组编号，与 mcmod.cn class id 对应
  name       TEXT    NOT NULL,
  ename      TEXT    DEFAULT '',
  intro      TEXT    DEFAULT '',
  cover      TEXT    DEFAULT '',
  cats       TEXT    DEFAULT '[]',             -- JSON 数组：所属分类
  vers       TEXT    DEFAULT '[]',             -- JSON 数组：支持的游戏版本
  items      TEXT    DEFAULT '[]',             -- JSON 数组：[{t,src}]
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_mods_name ON mods(name);

-- 分类
CREATE TABLE IF NOT EXISTS categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL UNIQUE,
  sort  INTEGER NOT NULL DEFAULT 0
);

-- 用户（密码加盐哈希存储，明文不落库）
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  username   TEXT NOT NULL UNIQUE,
  pwd_hash   TEXT NOT NULL,
  salt       TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'user',     -- admin / user
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 登录会话（token 表）
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  expires_at TEXT NOT NULL
);

-- 短评（模组详情页 / 后台评论管理）
CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  mod_id     INTEGER,
  author     TEXT NOT NULL,
  text       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',  -- pending / ok / reject
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status);

-- 后台内容（帖子 / 日志 / 资料）
CREATE TABLE IF NOT EXISTS posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT '帖子',
  author     TEXT NOT NULL,
  body       TEXT DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending',  -- pending / ok / reject
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);