// ============================================================
// db.mjs — 数据库核心模块
// 自增 INTEGER id 为主键，slug 为可选可读别名
// ============================================================
import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'data.db');

let _db = null;

export function getDb() {
  if (_db) return _db;
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  _migrateIfNeeded(db);
  _initSchema(db);
  _db = db;
  return db;
}

// ---- 数据迁移（v1 TEXT id → v2 INTEGER id + slug） ----
function _migrateIfNeeded(db) {
  const hasOldSchema = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='items'"
  ).get();
  if (!hasOldSchema) return;

  // 检测是否已迁移（检查 id 列类型）
  const colInfo = db.prepare("PRAGMA table_info(items)").all();
  const idCol = colInfo.find(c => c.name === 'id');
  if (idCol && idCol.type === 'INTEGER') return; // 已迁移

  console.log('[migrate] 从 v1 TEXT id 迁移到 v2 INTEGER id + slug...');

  db.exec(`
    -- 建立旧表快照
    CREATE TEMP TABLE _old_items AS SELECT * FROM items;
    CREATE TEMP TABLE _old_item_tags AS SELECT * FROM item_tags;
    CREATE TEMP TABLE _old_journal AS SELECT * FROM journal_entries;
    CREATE TEMP TABLE _old_links AS SELECT * FROM item_links;

    DROP TABLE IF EXISTS items;
    DROP TABLE IF EXISTS item_tags;
    DROP TABLE IF EXISTS journal_entries;
    DROP TABLE IF EXISTS item_links;
  `);

  // 重建新 schema（不含 FTS，后面一起建）
  db.exec(`
    CREATE TABLE items (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      slug          TEXT UNIQUE,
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
  `);

  // 迁移数据：id 自动生成，旧 id 存为 slug
  const oldItems = db.prepare('SELECT * FROM _old_items').all();
  const insertItem = db.prepare(`
    INSERT INTO items (slug, title, url, source, creator, description, website, github,
                       cover_url, stats_json, status, notes, rating, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const idMap = {};
  for (const item of oldItems) {
    const info = insertItem.run(
      item.id, item.title, item.url, item.source, item.creator,
      item.description, item.website, item.github, item.cover_url,
      item.stats_json, item.status, item.notes, item.rating,
      item.created_at, item.updated_at
    );
    idMap[item.id] = info.lastInsertRowid;
  }

  // 迁移关联表
  const insertTag = db.prepare('INSERT INTO item_tags (item_id, tag_id) VALUES (?, ?)');
  for (const t of db.prepare('SELECT * FROM _old_item_tags').all()) {
    const newId = idMap[t.item_id];
    if (newId) insertTag.run(newId, t.tag_id);
  }

  const insertJournal = db.prepare('INSERT INTO journal_entries (item_id, date, icon, content) VALUES (?, ?, ?, ?)');
  for (const j of db.prepare('SELECT * FROM _old_journal').all()) {
    const newId = idMap[j.item_id];
    if (newId) insertJournal.run(newId, j.date, j.icon, j.content);
  }

  const insertLink = db.prepare('INSERT INTO item_links (item_id_a, item_id_b, relation, description) VALUES (?, ?, ?, ?)');
  for (const l of db.prepare('SELECT * FROM _old_links').all()) {
    const newA = idMap[l.item_id_a];
    const newB = idMap[l.item_id_b];
    if (newA && newB) insertLink.run(newA, newB, l.relation, l.description);
  }

  db.exec(`DROP TABLE IF EXISTS _old_items; DROP TABLE IF EXISTS _old_item_tags; DROP TABLE IF EXISTS _old_journal; DROP TABLE IF EXISTS _old_links;`);
  console.log(`[migrate] 完成: ${oldItems.length} 条收藏, 已分配 INTEGER id`);
}

// ---- 建表 ----
function _initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      slug          TEXT UNIQUE,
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

    CREATE TABLE IF NOT EXISTS tags (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item_tags (
      item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
      tag_id  INTEGER REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (item_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id   INTEGER REFERENCES items(id) ON DELETE CASCADE,
      date      TEXT NOT NULL,
      icon      TEXT DEFAULT '📝',
      content   TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(item_id, date, content)
    );

    CREATE TABLE IF NOT EXISTS item_links (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id_a    INTEGER REFERENCES items(id) ON DELETE CASCADE,
      item_id_b    INTEGER REFERENCES items(id) ON DELETE CASCADE,
      relation     TEXT NOT NULL DEFAULT 'related',
      description  TEXT,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(item_id_a, item_id_b, relation)
    );

    CREATE TABLE IF NOT EXISTS item_tasks (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id      INTEGER REFERENCES items(id) ON DELETE CASCADE,
      content      TEXT NOT NULL,
      status       TEXT DEFAULT 'pending',
      priority     INTEGER DEFAULT 0,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_item_tags_tag ON item_tags(tag_id);
    CREATE INDEX IF NOT EXISTS idx_journal_item ON journal_entries(item_id);
    CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(date);
    CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
    CREATE INDEX IF NOT EXISTS idx_items_source ON items(source);
    CREATE INDEX IF NOT EXISTS idx_item_tasks_item ON item_tasks(item_id);
    CREATE INDEX IF NOT EXISTS idx_item_links_a ON item_links(item_id_a);
    CREATE INDEX IF NOT EXISTS idx_item_links_b ON item_links(item_id_b);

    CREATE TRIGGER IF NOT EXISTS item_tags_ad AFTER DELETE ON item_tags BEGIN
      DELETE FROM tags WHERE id = OLD.tag_id AND NOT EXISTS (SELECT 1 FROM item_tags WHERE tag_id = OLD.tag_id);
    END;
  `);

  try {
    db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
      title, description, notes, creator,
      content='items', content_rowid='rowid'
    )`);
    // FTS 同步触发器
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
  } catch {}
}

// ============================================================
// CRUD — items
// ============================================================

/** 解析 id：数字或纯数字字符串 → INTEGER id，否则 → slug 查询 */
function _resolveId(db, id) {
  if (typeof id === 'number') return id;
  const trimmed = (id || '').trim();
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10);
  // 按 slug 查找
  const item = db.prepare('SELECT id FROM items WHERE slug = ?').get(trimmed);
  return item ? item.id : null;
}

export function addItem({ slug, title, url, source, creator, description, website, github,
                          cover_url, stats_json, status, notes, rating }) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO items (slug, title, url, source, creator, description, website, github,
                       cover_url, stats_json, status, notes, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug || null, title, url || null, source || null, creator || null,
    description || null, website || null, github || null,
    cover_url || null, stats_json || null,
    status || '收藏待研究', notes || null, rating || 0
  );
  return info.lastInsertRowid;
}

export function getItem(id) {
  const db = getDb();
  const resolved = _resolveId(db, id);
  if (!resolved) return null;
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(resolved);
  if (!item) return null;
  item.tags = db.prepare(`
    SELECT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.id WHERE it.item_id = ?
  `).all(resolved).map(r => r.name);
  return item;
}

export function getAllItems(filters = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (filters.tag) {
    conditions.push('i.id IN (SELECT it.item_id FROM item_tags it JOIN tags t ON t.id=it.tag_id WHERE t.name = ?)');
    params.push(filters.tag);
  }
  if (filters.source) { conditions.push('i.source = ?'); params.push(filters.source); }
  if (filters.status) { conditions.push('i.status = ?'); params.push(filters.status); }
  if (filters.search) {
    conditions.push('i.rowid IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?)');
    params.push(filters.search);
  }
  if (filters.recent) {
    conditions.push("i.created_at >= datetime('now', ?)");
    params.push(`-${filters.recent} days`);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const items = db.prepare(`SELECT i.* FROM items i ${where} ORDER BY i.created_at DESC`).all(...params);

  const tagStmt = db.prepare('SELECT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.id WHERE it.item_id = ?');
  for (const item of items) {
    item.tags = tagStmt.all(item.id).map(r => r.name);
  }
  return items;
}

export function updateItem(id, data) {
  const db = getDb();
  const resolved = _resolveId(db, id);
  if (!resolved) return;
  const fields = [];
  const values = [];
  for (const [key, val] of Object.entries(data)) {
    if (key === 'tags') continue;
    fields.push(`${key} = ?`);
    values.push(val);
  }
  if (fields.length) {
    fields.push("updated_at = datetime('now','localtime')");
    values.push(resolved);
    db.prepare(`UPDATE items SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }
  if (data.tags !== undefined) setTags(resolved, data.tags);
}

export function deleteItem(id) {
  const db = getDb();
  const resolved = _resolveId(db, id);
  if (!resolved) return;
  db.prepare('DELETE FROM items WHERE id = ?').run(resolved);
}

// ============================================================
// 标签操作
// ============================================================

function _ensureTag(name) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM tags WHERE name = ?').get(name.trim());
  if (existing) return existing.id;
  const info = db.prepare('INSERT INTO tags (name) VALUES (?)').run(name.trim());
  return info.lastInsertRowid;
}

export function setTags(itemId, tagNames) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return;
  db.prepare('DELETE FROM item_tags WHERE item_id = ?').run(resolved);
  for (const name of tagNames) {
    const tagId = _ensureTag(name);
    db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(resolved, tagId);
  }
}

export function addTag(itemId, tagName) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return;
  const tagId = _ensureTag(tagName);
  db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(resolved, tagId);
}

export function removeTag(itemId, tagName) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return;
  const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tagName);
  if (tag) db.prepare('DELETE FROM item_tags WHERE item_id = ? AND tag_id = ?').run(resolved, tag.id);
}

export function getAllTags() {
  const db = getDb();
  return db.prepare(`
    SELECT t.*, COUNT(it.item_id) AS count
    FROM tags t LEFT JOIN item_tags it ON it.tag_id = t.id
    GROUP BY t.id ORDER BY count DESC
  `).all();
}

// ============================================================
// 时间线
// ============================================================

export function addJournalEntry(itemId, content, icon = '📝', date = null) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return;
  const entryDate = date || new Date().toLocaleDateString('sv-SE');
  db.prepare(`
    INSERT OR IGNORE INTO journal_entries (item_id, date, icon, content)
    VALUES (?, ?, ?, ?)
  `).run(resolved, entryDate, icon, content);
}

export function getJournalEntries(itemId = null, limit = 50) {
  const db = getDb();
  if (itemId) {
    const resolved = _resolveId(db, itemId);
    if (!resolved) return [];
    return db.prepare(`
      SELECT * FROM journal_entries WHERE item_id = ? ORDER BY date DESC, id DESC LIMIT ?
    `).all(resolved, limit);
  }
  return db.prepare(`
    SELECT je.*, i.title AS item_title FROM journal_entries je
    JOIN items i ON i.id = je.item_id
    ORDER BY je.date DESC, je.id DESC LIMIT ?
  `).all(limit);
}

// ============================================================
// 关联关系
// ============================================================

export function addItemLink(itemIdA, itemIdB, relation = 'related', description = null) {
  const db = getDb();
  const a = _resolveId(db, itemIdA);
  const b = _resolveId(db, itemIdB);
  if (!a || !b) return;
  const [x, y] = a < b ? [a, b] : [b, a];
  db.prepare(`INSERT OR IGNORE INTO item_links (item_id_a, item_id_b, relation, description) VALUES (?, ?, ?, ?)`).run(x, y, relation, description);
}

export function getItemLinks(itemId) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return [];
  return db.prepare(`
    SELECT il.*,
      CASE WHEN il.item_id_a = ? THEN il.item_id_b ELSE il.item_id_a END AS linked_item_id
    FROM item_links il WHERE il.item_id_a = ? OR il.item_id_b = ?
    ORDER BY il.created_at DESC
  `).all(resolved, resolved, resolved);
}

export function deleteItemLink(itemIdA, itemIdB, relation = null) {
  const db = getDb();
  const a = _resolveId(db, itemIdA);
  const b = _resolveId(db, itemIdB);
  if (!a || !b) return;
  const [x, y] = a < b ? [a, b] : [b, a];
  if (relation) {
    db.prepare(`DELETE FROM item_links WHERE item_id_a = ? AND item_id_b = ? AND relation = ?`).run(x, y, relation);
  } else {
    db.prepare(`DELETE FROM item_links WHERE item_id_a = ? AND item_id_b = ?`).run(x, y);
  }
}

// ============================================================
// 任务
// ============================================================

export function addTask(itemId, content, priority = 0) {
  const db = getDb();
  const resolved = _resolveId(db, itemId);
  if (!resolved) return;
  return db.prepare(`INSERT INTO item_tasks (item_id, content, priority) VALUES (?, ?, ?)`).run(resolved, content, priority);
}

export function updateTask(taskId, data) {
  const db = getDb();
  const fields = []; const values = [];
  for (const [key, val] of Object.entries(data)) {
    fields.push(`${key} = ?`); values.push(val);
  }
  if (data.status === 'done' && !data.completed_at) {
    fields.push("completed_at = datetime('now','localtime')");
  }
  values.push(taskId);
  db.prepare(`UPDATE item_tasks SET ${fields.join(', ')} WHERE id = ?`).run(...values);
}

export function getTasks(itemId = null, status = null) {
  const db = getDb();
  const conditions = []; const params = [];
  if (itemId) {
    const resolved = _resolveId(db, itemId);
    if (!resolved) return [];
    conditions.push('item_id = ?'); params.push(resolved);
  }
  if (status) { conditions.push('status = ?'); params.push(status); }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  return db.prepare(`SELECT * FROM item_tasks ${where} ORDER BY priority DESC, created_at ASC`).all(...params);
}

// ============================================================
// 工具
// ============================================================

export function generateSlug(title) {
  return title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').replace(/^-|-$/g, '').substring(0, 30) || 'item';
}

/** 确保 slug 唯一，冲突时加后缀 */
export function ensureUniqueSlug(db, baseSlug) {
  let slug = baseSlug;
  let counter = 2;
  while (db.prepare('SELECT id FROM items WHERE slug = ?').get(slug)) {
    const suffix = counter.toString(36);
    slug = baseSlug.substring(0, 30 - suffix.length - 1) + '-' + suffix;
    counter++;
  }
  return slug;
}

// 如果直接执行此文件，初始化/迁移数据库
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = getDb();
  console.log('✓ 数据库已就绪:', DB_PATH);
  process.exit(0);
}
