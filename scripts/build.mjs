// ============================================================
// build.mjs — 从 DB 生成静态前端 dist/index.html
// ============================================================
import { getDb, getAllItems, getAllTags, getJournalEntries, getItemLinks, getTasks } from './db.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_CLASS = { 'B站': 'bilibili', 'GitHub': 'github', '知乎': 'zhihu', 'YouTube': 'youtube' };
function sourceClass(s) { return SOURCE_CLASS[s] || (s || 'other').toLowerCase(); }
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const OUT_FILE = path.join(DIST_DIR, 'index.html');

function esc(s) {
  if (!s && s !== 0) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function build() {
  const db = getDb();

  // 读取全部数据
  const items = getAllItems();
  const tags = getAllTags();

  // 预取每项的 journal/links/tasks 用于内嵌到 JS data
  const enrichedItems = items.map(item => {
    const journal = getJournalEntries(item.id, 100);
    const links = getItemLinks(item.id).map(l => {
      const linked = db.prepare('SELECT title FROM items WHERE id = ?').get(l.linked_item_id);
      return { ...l, linked_title: linked ? linked.title : '(已删除)' };
    });
    const tasks = getTasks(item.id);
    return {
      ...item,
      tags: item.tags || [],
      stats_json: item.stats_json ? JSON.parse(item.stats_json) : null,
      _journal: journal,
      _links: links,
      _tasks: tasks,
    };
  });

  const statuses = ['收藏待研究', '研究中', '已看', '搁置', '已归档'];
  const sources = [...new Set(items.map(i => i.source).filter(Boolean))];

  // 卡片 HTML（静态渲染）
  const itemCards = items.map(item => {
    const tagsHtml = (item.tags || []).map(t =>
      `<span class="tag" onclick="event.stopPropagation();filterByTag('${esc(t)}');return false">${esc(t)}</span>`
    ).join('');
    const statusLabel = item.status || '收藏待研究';

    return `<div class="card" data-id="${esc(item.id)}" data-tags="${esc((item.tags || []).join(','))}" data-source="${esc(item.source || '')}" data-status="${esc(statusLabel)}" onclick="showDetail('${esc(item.id)}')">
      <div class="card-header">
        <span class="card-source ${esc(sourceClass(item.source))}">${esc(item.source || '其他')}</span>
        <span class="card-status status-${esc(statusLabel)}">${esc(statusLabel)}</span>
      </div>
      <h3 class="card-title">${esc(item.title)}</h3>
      ${item.creator ? `<div class="card-creator">${esc(item.creator)}</div>` : ''}
      ${item.notes ? `<div class="card-desc">${esc(item.notes)}</div>` : ''}
      ${item.description ? `<div class="card-desc">${esc(item.description)}</div>` : ''}
      <div class="card-tags">${tagsHtml}</div>
      ${item.rating > 0 ? `<div class="card-rating">${'★'.repeat(item.rating)}</div>` : ''}
    </div>`;
  }).join('\n');

  // 侧边栏
  const tagListHtml = tags.map(t =>
    `<li><a href="#" onclick="filterByTag('${esc(t.name)}');return false">${esc(t.name)} <span class="count">${t.count}</span></a></li>`
  ).join('\n');
  const sourceListHtml = sources.map(s =>
    `<li><a href="#" onclick="filterBySource('${esc(s)}');return false">${esc(s)}</a></li>`
  ).join('\n');
  const statusListHtml = statuses.map(s =>
    `<li><a href="#" onclick="filterByStatus('${esc(s)}');return false">${esc(s)}</a></li>`
  ).join('\n');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>收藏管理</title>
<style>
  :root {
    --bg: #0f0f0f;
    --card-bg: #1a1a1a;
    --text: #e5e5e5;
    --text-secondary: #888;
    --border: #2a2a2a;
    --primary: #818cf8;
    --primary-light: #1e1e3a;
    --tag-bg: #2a2a2a;
    --radius: 12px;
    --shadow: 0 1px 3px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.2);
    --shadow-lg: 0 10px 25px rgba(0,0,0,0.4);
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans SC", sans-serif;
    background: var(--bg);
    color: var(--text);
    display: flex;
    min-height: 100vh;
  }
  .sidebar {
    width: 240px;
    background: var(--card-bg);
    border-right: 1px solid var(--border);
    padding: 24px 16px;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow-y: auto;
    flex-shrink: 0;
  }
  .sidebar h2 { font-size: 18px; font-weight: 700; margin-bottom: 20px; color: var(--primary); }
  .sidebar-section { margin-bottom: 20px; }
  .sidebar-section h3 { font-size: 12px; font-weight: 600; text-transform: uppercase; color: var(--text-secondary); letter-spacing: 0.5px; margin-bottom: 8px; }
  .sidebar ul { list-style: none; }
  .sidebar ul li a { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; border-radius: 6px; color: var(--text); text-decoration: none; font-size: 14px; transition: background 0.15s; cursor: pointer; }
  .sidebar ul li a:hover { background: var(--primary-light); color: var(--primary); }
  .sidebar .count { font-size: 12px; color: var(--text-secondary); background: var(--tag-bg); padding: 1px 7px; border-radius: 10px; }
  .sidebar .reset-filter { display: block; width: 100%; padding: 8px; margin-top: 16px; border: 1px solid var(--border); border-radius: 6px; background: var(--card-bg); cursor: pointer; font-size: 13px; color: var(--text-secondary); transition: all 0.15s; }
  .sidebar .reset-filter:hover { border-color: var(--primary); color: var(--primary); }
  .main { flex: 1; padding: 24px 32px; max-width: calc(100% - 240px); }
  .search-bar { margin-bottom: 24px; display: flex; gap: 12px; align-items: center; }
  .search-bar input { flex: 1; max-width: 400px; padding: 10px 16px; border: 1px solid var(--border); border-radius: 8px; font-size: 14px; outline: none; transition: border 0.15s; }
  .search-bar input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(129,140,248,0.15); }
  .search-bar .result-count { font-size: 13px; color: var(--text-secondary); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
  .card { background: var(--card-bg); border-radius: var(--radius); padding: 16px; box-shadow: var(--shadow); cursor: pointer; transition: all 0.2s; border: 1px solid transparent; }
  .card:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); border-color: var(--primary); }
  .card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .card-source { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 4px; background: var(--tag-bg); color: var(--text-secondary); }
  .card-source.bilibili { background: #fb7299; color: #fff; }
  .card-source.github { background: #6b7280; color: #fff; }
  .card-source.zhihu { background: #1772f6; color: #fff; }
  .card-source.youtube { background: #ff0000; color: #fff; }
  .card-status { font-size: 11px; padding: 2px 8px; border-radius: 4px; background: var(--tag-bg); }
  .status-收藏待研究 { background: #3a2e00; color: #fbbf24; }
  .status-研究中 { background: #0a2e4a; color: #60a5fa; }
  .status-已看 { background: #0a2e1a; color: #34d399; }
  .status-搁置 { background: #1a1a1a; color: #9ca3af; }
  .status-已归档 { background: #1a1a1a; color: #6b7280; }
  .card-title { font-size: 15px; font-weight: 600; margin-bottom: 6px; line-height: 1.4; }
  .card-creator { font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
  .card-desc { font-size: 13px; color: var(--text-secondary); margin-bottom: 8px; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .card-tags { display: flex; flex-wrap: wrap; gap: 4px; }
  .tag { font-size: 11px; padding: 2px 8px; background: var(--primary-light); color: var(--primary); border-radius: 4px; cursor: pointer; transition: background 0.15s; }
  .tag:hover { background: var(--primary); color: white; }
  .card-rating { margin-top: 6px; font-size: 14px; color: #f59e0b; }
  .empty-hint { color: var(--text-secondary); font-size: 13px; padding: 8px 0; }
  .modal-overlay { display: none; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); z-index: 1000; justify-content: center; align-items: flex-start; padding: 40px 20px; overflow-y: auto; }
  .modal-overlay.active { display: flex; }
  .modal { background: var(--card-bg); border-radius: var(--radius); max-width: 700px; width: 100%; padding: 32px; box-shadow: var(--shadow-lg); position: relative; animation: modalIn 0.2s ease-out; }
  @keyframes modalIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
  .modal-close { position: absolute; top: 16px; right: 16px; background: none; border: none; font-size: 24px; cursor: pointer; color: var(--text-secondary); width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 8px; transition: background 0.15s; }
  .modal-close:hover { background: var(--tag-bg); }
  .modal h2 { font-size: 22px; font-weight: 700; margin-bottom: 4px; padding-right: 40px; }
  .modal-meta { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .modal-section { margin-bottom: 20px; }
  .modal-section h3 { font-size: 14px; font-weight: 600; color: var(--text-secondary); margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px solid var(--border); }
  .modal-field { display: flex; gap: 8px; margin-bottom: 4px; font-size: 14px; }
  .modal-field .label { color: var(--text-secondary); font-weight: 500; min-width: 60px; flex-shrink: 0; }
  .modal-field .value a { color: var(--primary); text-decoration: none; }
  .modal-field .value a:hover { text-decoration: underline; }
  .modal .notes-content { font-size: 14px; line-height: 1.6; white-space: pre-wrap; }
  .journal-entry { display: flex; gap: 8px; padding: 4px 0; font-size: 14px; align-items: baseline; }
  .journal-icon { font-size: 16px; }
  .journal-date { color: var(--text-secondary); font-size: 12px; min-width: 80px; }
  .task-entry { display: flex; gap: 8px; align-items: center; padding: 4px 0; font-size: 14px; }
  .task-done { color: var(--text-secondary); text-decoration: line-through; }
  .link-entry { padding: 4px 0; font-size: 14px; }
  .link-relation { font-size: 11px; padding: 1px 6px; background: var(--tag-bg); border-radius: 4px; color: var(--text-secondary); }
  .hidden { display: none !important; }
  @media (max-width: 768px) { .sidebar { display: none; } .main { max-width: 100%; padding: 16px; } .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>

<aside class="sidebar">
  <h2>📦 收藏</h2>
  <div class="sidebar-section"><h3>标签</h3><ul>${tagListHtml}</ul></div>
  <div class="sidebar-section"><h3>来源</h3><ul>${sourceListHtml}</ul></div>
  <div class="sidebar-section"><h3>状态</h3><ul>${statusListHtml}</ul></div>
  <button class="reset-filter" onclick="resetFilter()">清除所有筛选</button>
</aside>

<div class="main">
  <div class="search-bar">
    <input type="text" id="search" placeholder="搜索收藏..." oninput="filterCards()">
    <span class="result-count" id="resultCount"></span>
  </div>
  <div class="grid" id="cardGrid">${itemCards}</div>
</div>

<div class="modal-overlay" id="modal" onclick="if(event.target===this)closeDetail()">
  <div class="modal" id="modalContent"></div>
</div>

<script>
const itemsData = ${JSON.stringify(enrichedItems)};

 function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function filterCards() {
  const q = document.getElementById('search').value.toLowerCase();
  const cards = document.querySelectorAll('.card');
  let n = 0;
  cards.forEach(c => {
    const title = c.querySelector('.card-title').textContent.toLowerCase();
    const desc = c.querySelector('.card-desc')?.textContent.toLowerCase() || '';
    const tags = (c.dataset.tags || '').toLowerCase();
    const ok = !q || title.includes(q) || desc.includes(q) || tags.includes(q);
    c.classList.toggle('hidden', !ok);
    if (ok) n++;
  });
  document.getElementById('resultCount').textContent = n + ' / ' + cards.length;
}

function filterByTag(tag) {
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('hidden', !(c.dataset.tags||'').includes(tag)));
  document.getElementById('search').value = '';
  updateCount();
}
function filterBySource(src) {
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('hidden', c.dataset.source !== src));
  document.getElementById('search').value = '';
  updateCount();
}
function filterByStatus(st) {
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('hidden', c.dataset.status !== st));
  document.getElementById('search').value = '';
  updateCount();
}
function resetFilter() {
  document.querySelectorAll('.card').forEach(c => c.classList.remove('hidden'));
  document.getElementById('search').value = '';
  updateCount();
}
function updateCount() {
  const shown = document.querySelectorAll('.card:not(.hidden)').length;
  const total = document.querySelectorAll('.card').length;
  document.getElementById('resultCount').textContent = shown + ' / ' + total;
}

function showDetail(id) {
  const item = itemsData.find(i => i.id === Number(id));
  if (!item) return;

  const statsHtml = item.stats_json ? Object.entries(item.stats_json).map(([k,v]) =>
    '<span style="margin-right:12px;font-size:13px;color:#666">' + k + ': <strong>' + v + '</strong></span>'
  ).join('') : '';

  const journalHtml = (item._journal||[]).map(j =>
    '<div class="journal-entry"><span class="journal-icon">' + esc(j.icon) + '</span><span class="journal-date">' + esc(j.date) + '</span><span class="journal-content">' + esc(j.content) + '</span></div>'
  ).join('') || '<div class="empty-hint">暂无记录</div>';

  const tasksHtml = (item._tasks||[]).map(t =>
    '<div class="task-entry ' + (t.status==='done'?'task-done':'') + '"><input type="checkbox" ' + (t.status==='done'?'checked':'') + ' disabled><span>' + esc(t.content) + '</span></div>'
  ).join('') || '<div class="empty-hint">暂无待办</div>';

  const linksHtml = (item._links||[]).map(l =>
    '<div class="link-entry"><span class="link-relation">' + esc(l.relation) + '</span> → <a href="#" onclick="showDetail(\\'' + esc(l.linked_item_id) + '\\');return false">' + esc(l.linked_title) + '</a></div>'
  ).join('') || '<div class="empty-hint">暂无关联</div>';

  const modal = document.getElementById('modalContent');
  modal.innerHTML =
    '<button class="modal-close" onclick="closeDetail()">&times;</button>' +
    '<h2>' + esc(item.title) + '</h2>' +
    '<div class="modal-meta">' +
      '<span class="card-source ' + esc(sourceClass(item.source)) + '">' + esc(item.source||'其他') + '</span>' +
      '<span class="card-status status-' + esc(item.status||'收藏待研究') + '">' + esc(item.status||'收藏待研究') + '</span>' +
    '</div>' +
    '<div class="modal-section"><h3>基本信息</h3>' +
      (item.url ? '<div class="modal-field"><span class="label">链接</span><span class="value"><a href="' + esc(item.url) + '" target="_blank">' + esc(item.url) + '</a></span></div>' : '') +
      (item.creator ? '<div class="modal-field"><span class="label">作者</span><span class="value">' + esc(item.creator) + '</span></div>' : '') +
      (item.website ? '<div class="modal-field"><span class="label">官网</span><span class="value"><a href="' + esc(item.website) + '" target="_blank">' + esc(item.website) + '</a></span></div>' : '') +
      (item.github ? '<div class="modal-field"><span class="label">GitHub</span><span class="value"><a href="' + esc(item.github) + '" target="_blank">' + esc(item.github) + '</a></span></div>' : '') +
      (item.tags && item.tags.length ? '<div class="modal-field"><span class="label">标签</span><span class="value">' + item.tags.map(t => '<span class="tag" onclick="closeDetail();setTimeout(function(){filterByTag(\\'' + esc(t) + '\\')},100)">' + esc(t) + '</span>').join(' ') + '</span></div>' : '') +
      (statsHtml ? '<div class="modal-field"><span class="label">统计</span><span class="value">' + statsHtml + '</span></div>' : '') +
      (item.rating > 0 ? '<div class="modal-field"><span class="label">评分</span><span class="value">' + '★'.repeat(item.rating) + '</span></div>' : '') +
    '</div>' +
    (item.description ? '<div class="modal-section"><h3>简介</h3><div class="notes-content">' + esc(item.description) + '</div></div>' : '') +
    (item.notes ? '<div class="modal-section"><h3>笔记</h3><div class="notes-content">' + esc(item.notes) + '</div></div>' : '') +
    (item.cover_url ? '<div class="modal-section"><h3>封面</h3><img src="' + esc(item.cover_url) + '" style="max-width:100%;border-radius:8px" alt="cover"></div>' : '') +
    '<div class="modal-section"><h3>待办</h3>' + tasksHtml + '</div>' +
    '<div class="modal-section"><h3>时间线</h3>' + journalHtml + '</div>' +
    '<div class="modal-section"><h3>关联</h3>' + linksHtml + '</div>' +
    '<div style="font-size:12px;color:#999;margin-top:16px">收录: ' + esc(item.created_at||'未知') + ' | ID: ' + esc(item.id) + '</div>';

  document.getElementById('modal').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeDetail() {
  document.getElementById('modal').classList.remove('active');
  document.body.style.overflow = '';
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });
updateCount();
</script>
</body>
</html>`;

  if (!fs.existsSync(DIST_DIR)) fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, html, 'utf-8');
  console.log('✓ 前端已生成:', OUT_FILE);
}

const args = process.argv.slice(2);
if (args.includes('--watch')) {
  build();
  const watchPath = path.resolve(__dirname, '..', 'data.db');
  fs.watchFile(watchPath, { interval: 2000 }, () => {
    console.log('  DB 变化，重新构建...');
    try { build(); } catch (e) { console.error('  构建失败:', e.message); }
  });
  console.log('  监听中 (Ctrl+C 停止)...');
} else {
  build();
}
