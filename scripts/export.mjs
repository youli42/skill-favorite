// ============================================================
// export.mjs — 数据导出/备份
// 用法: node scripts/export.mjs [选项]
// ============================================================
import { getDb, getAllItems, getAllTags, getJournalEntries, getItemLinks, getTasks } from './db.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAVORITE_DIR = path.resolve(__dirname, '..');

function main() {
  const args = process.argv.slice(2);
  const format = extractArg(args, '--format') || 'json';
  const db = getDb();

  if (format === 'json') {
    exportJson(db);
  } else if (format === 'md') {
    exportMd(db);
  } else if (format === 'csv') {
    exportCsv(db);
  } else {
    console.error('不支持的格式:', format);
    console.log('支持: json, md, csv');
    process.exit(1);
  }
}

function exportJson(db) {
  const items = getAllItems().map(item => {
    const journal = getJournalEntries(item.id, 1000);
    const links = getItemLinks(item.id);
    const tasks = getTasks(item.id);
    return { ...item, tags: item.tags || [], journal, links, tasks };
  });
  const tags = getAllTags();

  const output = {
    exported_at: new Date().toISOString(),
    total_items: items.length,
    total_tags: tags.length,
    items,
    tags,
  };

  console.log(JSON.stringify(output, null, 2));
}

function exportMd(db) {
  const items = getAllItems();
  const outDir = path.resolve(FAVORITE_DIR, 'export_md_' + Date.now());
  fs.mkdirSync(outDir, { recursive: true });

  for (const item of items) {
    const dir = path.join(outDir, item.id);
    fs.mkdirSync(dir, { recursive: true });

    // meta.md
    const tags = (item.tags || []).join(' · ') || '-';
    let meta = `# ${item.title}\n\n`;
    meta += `- **来源：** ${item.source || '未知'}\n`;
    if (item.creator) meta += `- **作者：** ${item.creator}\n`;
    if (item.url) meta += `- **链接：** ${item.url}\n`;
    if (item.website) meta += `- **官网：** ${item.website}\n`;
    if (item.github) meta += `- **GitHub：** ${item.github}\n`;
    meta += `- **标签：** ${tags}\n`;
    meta += `- **状态：** ${item.status || '收藏待研究'}\n`;
    if (item.rating > 0) meta += `- **评分：** ${'★'.repeat(item.rating)}\n`;
    if (item.stats_json) {
      try {
        const stats = JSON.parse(item.stats_json);
        meta += `- **统计：** ${Object.entries(stats).map(([k, v]) => `${k}=${v}`).join(', ')}\n`;
      } catch {}
    }
    if (item.description) meta += `\n${item.description}\n`;
    fs.writeFileSync(path.join(dir, 'meta.md'), meta, 'utf-8');

    // notes.md
    if (item.notes) {
      fs.writeFileSync(path.join(dir, 'notes.md'), item.notes, 'utf-8');
    }

    // journal.md
    const journal = getJournalEntries(item.id);
    if (journal.length) {
      let j = `# 日志 — ${item.title}\n\n`;
      for (const e of journal) {
        j += `## ${e.date}\n\n- ${e.icon} ${e.content}\n`;
      }
      fs.writeFileSync(path.join(dir, 'journal.md'), j, 'utf-8');
    }

    // tasks.md
    const tasks = getTasks(item.id);
    if (tasks.length) {
      let t = `# 待办 — ${item.title}\n\n`;
      for (const tk of tasks) {
        const done = tk.status === 'done' ? '✅' : '○';
        t += `- ${done} ${tk.content}\n`;
      }
      fs.writeFileSync(path.join(dir, 'tasks.md'), t, 'utf-8');
    }
  }

  console.log(`✓ 已导出到: ${outDir}`);
  console.log(`  项目数: ${items.length}`);
}

function exportCsv(db) {
  const items = getAllItems();
  const headers = ['id', 'title', 'url', 'source', 'creator', 'description', 'tags', 'status', 'rating', 'notes', 'created_at', 'updated_at'];
  const lines = [headers.join(',')];

  for (const item of items) {
    const row = headers.map(h => {
      if (h === 'tags') return (item.tags || []).join(';');
      const val = item[h] || '';
      // 转义 CSV
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return '"' + val.replace(/"/g, '""') + '"';
      }
      return val;
    });
    lines.push(row.join(','));
  }

  const outFile = path.resolve(FAVORITE_DIR, 'export_' + Date.now() + '.csv');
  fs.writeFileSync(outFile, lines.join('\n'), 'utf-8');
  console.log(`✓ 已导出 CSV: ${outFile}`);
  console.log(`  项目数: ${items.length}`);
}

function extractArg(args, name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  const eq = args.find(a => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  return null;
}

main();
