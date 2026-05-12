// ============================================================
// db.mjs — 数据库核心模块
// 所有脚本共用此模块，自动初始化 database + 表结构
// ============================================================
import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'data.db');

// ---- 单例 ----
let _db = null;

export function getDb() {
  if (_db) return _db;

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  _initSchema(db);
  _db = db;
  return db;
}

// ---- 建表 ----
function _initSchema(db) {
  db.exec(`
    -- 核心表：收藏项
    CREATE TABLE IF NOT EXISTS items (
      id            TEXT PRIMARY KEY,
      title         TEXT NOT NULL,
      url           TEXT,
      source        TEXT,
      creator       TEXT,
      description   TEXT,
      website       TEXT,
      github        TEXT,
      cover_url     TEXT,
      stats_json    TEXT,
      status        TEXT DEFAULT '收藏待研究',
      notes         TEXT,
      rating        INTEGER DEFAULT 0,
      created_at    TEXT DEFAULT (datetime('now','localtime')),
      updated_at    TEXT DEFAULT (datetime('now','localtime'))
    );

    -- 标签表
    CREATE TABLE IF NOT EXISTS tags (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    -- 多对多关系
    CREATE TABLE IF NOT EXISTS item_tags (
      item_id TEXT REFERENCES items(id) ON DELETE CASCADE,
      tag_id  INTEGER REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (item_id, tag_id)
    );

    -- 时间线日志
    CREATE TABLE IF NOT EXISTS journal_entries (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id   TEXT REFERENCES items(id) ON DELETE CASCADE,
      date      TEXT NOT NULL,
      icon      TEXT DEFAULT '📝',
      content   TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(item_id, date, content)
    );

    -- 收藏项之间的关联关系
    CREATE TABLE IF NOT EXISTS item_links (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id_a    TEXT REFERENCES items(id) ON DELETE CASCADE,
      item_id_b    TEXT REFERENCES items(id) ON DELETE CASCADE,
      relation     TEXT NOT NULL DEFAULT 'related',
      description  TEXT,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(item_id_a, item_id_b, relation)
    );

    -- 每个收藏的可追踪待办
    CREATE TABLE IF NOT EXISTS item_tasks (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id      TEXT REFERENCES items(id) ON DELETE CASCADE,
      content      TEXT NOT NULL,
      status       TEXT DEFAULT 'pending',
      priority     INTEGER DEFAULT 0,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      completed_at TEXT
    );

    -- 索引
    CREATE INDEX IF NOT EXISTS idx_item_tags_tag ON item_tags(tag_id);
    CREATE INDEX IF NOT EXISTS idx_journal_item ON journal_entries(item_id);
    CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(date);
    CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
    CREATE INDEX IF NOT EXISTS idx_items_source ON items(source);
    CREATE INDEX IF NOT EXISTS idx_item_tasks_item ON item_tasks(item_id);
    CREATE INDEX IF NOT EXISTS idx_item_links_a ON item_links(item_id_a);
    CREATE INDEX IF NOT EXISTS idx_item_links_b ON item_links(item_id_b);

    -- 删 item_tags 时自动清理孤儿标签
    CREATE TRIGGER IF NOT EXISTS item_tags_ad AFTER DELETE ON item_tags BEGIN
      DELETE FROM tags WHERE id = OLD.tag_id AND NOT EXISTS (SELECT 1 FROM item_tags WHERE tag_id = OLD.tag_id);
    END;
  `);

  // FTS5 全文搜索（单独处理，因为 VIRTUAL TABLE 不能包在 IF NOT EXISTS 里）
  try {
    db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
      title, description, notes, creator,
      content='items', content_rowid='rowid'
    )`);
  } catch {
    // 偶尔并发创建会报错，忽略即可
  }
}

// ============================================================
// 同步触发器：items 更新后自动刷新 FTS
// ============================================================
export function ensureFtsTriggers() {
  const db = getDb();
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS items_ai AFTER INSERT ON items BEGIN
      INSERT INTO items_fts(rowid, title, description, notes, creator)
      VALUES (new.rowid, new.title, new.description, new.notes, new.creator);
    END;
    CREATE TRIGGER IF NOT EXISTS items_ad AFTER DELETE ON items BEGIN
      INSERT INTO items_fts(items_fts, rowid, title, description, notes, creator)
      VALUES ('delete', old.rowid, old.title, old.description, old.notes, old.creator);
    END;
    CREATE TRIGGER IF NOT EXISTS items_au AFTER UPDATE ON items BEGIN
      INSERT INTO items_fts(items_fts, rowid, title, description, notes, creator)
      VALUES ('delete', old.rowid, old.title, old.description, old.notes, old.creator);
      INSERT INTO items_fts(rowid, title, description, notes, creator)
      VALUES (new.rowid, new.title, new.description, new.notes, new.creator);
    END;
  `);
}

// ============================================================
// CRUD — items
// ============================================================

export function addItem(data) {
  const db = getDb();
  const { id, title, url, source, creator, description, website, github,
          cover_url, stats_json, status, notes, rating } = data;

  db.prepare(`
    INSERT INTO items (id, title, url, source, creator, description, website, github,
                       cover_url, stats_json, status, notes, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    title, url || null, source || null, creator || null,
    description || null, website || null, github || null,
    cover_url || null, stats_json || null,
    status || '收藏待研究', notes || null, rating || 0
  );

  return id;
}

export function getItem(id) {
  const db = getDb();
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!item) return null;

  item.tags = db.prepare(`
    SELECT t.name FROM tags t
    JOIN item_tags it ON it.tag_id = t.id
    WHERE it.item_id = ?
  `).all(id).map(r => r.name);

  return item;
}

export function getAllItems(filters = {}) {
  const db = getDb();
  const { tag, source, status, search, recent } = filters;
  const conditions = [];
  const params = [];

  if (tag) {
    conditions.push(`i.id IN (SELECT it.item_id FROM item_tags it JOIN tags t ON t.id=it.tag_id WHERE t.name = ?)`);
    params.push(tag);
  }
  if (source) {
    conditions.push('i.source = ?');
    params.push(source);
  }
  if (status) {
    conditions.push('i.status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push(`i.rowid IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?)`);
    params.push(search);
  }
  if (recent) {
    conditions.push(`i.created_at >= datetime('now', ?)`);
    params.push(`-${recent} days`);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const items = db.prepare(`
    SELECT i.* FROM items i ${where} ORDER BY i.created_at DESC
  `).all(...params);

  // 获取每个 item 的标签
  const tagStmt = db.prepare(`
    SELECT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.id WHERE it.item_id = ?
  `);
  for (const item of items) {
    item.tags = tagStmt.all(item.id).map(r => r.name);
  }

  return items;
}

export function updateItem(id, data) {
  const db = getDb();
  const fields = [];
  const values = [];

  for (const [key, val] of Object.entries(data)) {
    if (key === 'tags') continue; // 标签单独处理
    fields.push(`${key} = ?`);
    values.push(val);
  }

  if (fields.length) {
    fields.push('updated_at = datetime(\'now\',\'localtime\')');
    values.push(id);
    db.prepare(`UPDATE items SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }

  // 标签更新
  if (data.tags !== undefined) {
    setTags(id, data.tags);
  }
}

export function deleteItem(id) {
  const db = getDb();
  db.prepare('DELETE FROM items WHERE id = ?').run(id);
}

// ============================================================
// 标签操作
// ============================================================

function _ensureTag(name) {
  const db = getDb();
  const trimmed = name.trim();
  const existing = db.prepare('SELECT id FROM tags WHERE name = ?').get(trimmed);
  if (existing) return existing.id;
  const info = db.prepare('INSERT INTO tags (name) VALUES (?)').run(trimmed);
  return info.lastInsertRowid;
}

export function setTags(itemId, tagNames) {
  const db = getDb();
  db.prepare('DELETE FROM item_tags WHERE item_id = ?').run(itemId);
  for (const name of tagNames) {
    const tagId = _ensureTag(name);
    db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(itemId, tagId);
  }
}

export function addTag(itemId, tagName) {
  const tagId = _ensureTag(tagName);
  getDb().prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(itemId, tagId);
}

export function removeTag(itemId, tagName) {
  const db = getDb();
  const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tagName);
  if (tag) {
    db.prepare('DELETE FROM item_tags WHERE item_id = ? AND tag_id = ?').run(itemId, tag.id);
  }
}

export function getAllTags() {
  const db = getDb();
  return db.prepare(`
    SELECT t.*, COUNT(it.item_id) AS count
    FROM tags t
    LEFT JOIN item_tags it ON it.tag_id = t.id
    GROUP BY t.id
    ORDER BY count DESC
  `).all();
}

// ============================================================
// 时间线
// ============================================================

export function addJournalEntry(itemId, content, icon = '📝', date = null) {
  const db = getDb();
  const entryDate = date || new Date().toISOString().slice(0, 10);
  const result = db.prepare(`
    INSERT INTO journal_entries (item_id, date, icon, content)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(item_id, date, content) DO NOTHING
  `).run(itemId, entryDate, icon, content);
  return result.changes > 0; // true=实际写入, false=被 UNIQUE 约束拦截
}

export function getJournalEntries(itemId = null, limit = 50) {
  const db = getDb();
  if (itemId) {
    return db.prepare(`
      SELECT * FROM journal_entries WHERE item_id = ? ORDER BY date DESC, id DESC LIMIT ?
    `).all(itemId, limit);
  }
  return db.prepare(`
    SELECT je.*, i.title AS item_title
    FROM journal_entries je
    JOIN items i ON i.id = je.item_id
    ORDER BY je.date DESC, je.id DESC LIMIT ?
  `).all(limit);
}

// ============================================================
// 关联关系
// ============================================================

export function addItemLink(itemIdA, itemIdB, relation = 'related', description = null) {
  const db = getDb();
  const [a, b] = itemIdA < itemIdB ? [itemIdA, itemIdB] : [itemIdB, itemIdA];
  db.prepare(`
    INSERT OR IGNORE INTO item_links (item_id_a, item_id_b, relation, description)
    VALUES (?, ?, ?, ?)
  `).run(a, b, relation, description);
}

export function getItemLinks(itemId) {
  const db = getDb();
  return db.prepare(`
    SELECT il.*,
      CASE WHEN il.item_id_a = ? THEN il.item_id_b ELSE il.item_id_a END AS linked_item_id
    FROM item_links il
    WHERE il.item_id_a = ? OR il.item_id_b = ?
    ORDER BY il.created_at DESC
  `).all(itemId, itemId, itemId);
}

export function deleteItemLink(itemIdA, itemIdB, relation = null) {
  const db = getDb();
  const [a, b] = itemIdA < itemIdB ? [itemIdA, itemIdB] : [itemIdB, itemIdA];
  if (relation) {
    db.prepare(`DELETE FROM item_links WHERE item_id_a = ? AND item_id_b = ? AND relation = ?`).run(a, b, relation);
  } else {
    db.prepare(`DELETE FROM item_links WHERE item_id_a = ? AND item_id_b = ?`).run(a, b);
  }
}

// ============================================================
// 任务
// ============================================================

export function addTask(itemId, content, priority = 0) {
  const db = getDb();
  return db.prepare(`
    INSERT INTO item_tasks (item_id, content, priority) VALUES (?, ?, ?)
  `).run(itemId, content, priority);
}

export function updateTask(taskId, data) {
  const db = getDb();
  const fields = [];
  const values = [];
  for (const [key, val] of Object.entries(data)) {
    fields.push(`${key} = ?`);
    values.push(val);
  }
  if (data.status === 'done' && !data.completed_at) {
    fields.push('completed_at = datetime(\'now\',\'localtime\')');
  }
  values.push(taskId);
  db.prepare(`UPDATE item_tasks SET ${fields.join(', ')} WHERE id = ?`).run(...values);
}

export function getTasks(itemId = null, status = null) {
  const db = getDb();
  const conditions = [];
  const params = [];
  if (itemId) { conditions.push('item_id = ?'); params.push(itemId); }
  if (status) { conditions.push('status = ?'); params.push(status); }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  return db.prepare(`SELECT * FROM item_tasks ${where} ORDER BY priority DESC, created_at ASC`).all(...params);
}

// ============================================================
// 工具函数
// ============================================================

export function generateId(title) {
  // 生成简短可读的 ID，最长 30 字符
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 30);
  return slug || 'item-' + Date.now().toString(36);
}

/** 确保 ID 唯一，若冲突则加后缀 */
export function ensureUniqueId(db, baseId) {
  let id = baseId;
  let counter = 2;
  while (db.prepare('SELECT id FROM items WHERE id = ?').get(id)) {
    const suffix = counter.toString(36);
    id = baseId.substring(0, 30 - suffix.length - 1) + '-' + suffix;
    counter++;
  }
  return id;
}

// 如果直接执行此文件，初始化数据库
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = getDb();
  ensureFtsTriggers();
  console.log('✓ 数据库已初始化:', DB_PATH);
  console.log('  位置:', DB_PATH);
  process.exit(0);
}
