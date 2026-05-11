// ============================================================
// show.mjs — 查看收藏详情
// 用法: node scripts/show.mjs <id>
// ============================================================
import { getItem, getJournalEntries, getItemLinks, getTasks } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const id = args.find(a => !a.startsWith('--'));
  if (!id) {
    console.log('用法: node scripts/show.mjs <id>');
    console.log('  node scripts/show.mjs <id> --json');
    process.exit(1);
  }

  const item = getItem(id);
  if (!item) {
    console.error(`未找到: ${id}`);
    console.log('可用列表: node scripts/list.mjs');
    process.exit(1);
  }

  const jsonOutput = args.includes('--json');

  if (jsonOutput) {
    const journal = getJournalEntries(id);
    const links = getItemLinks(id);
    const tasks = getTasks(id);
    console.log(JSON.stringify({ ...item, journal, links, tasks }, null, 2));
    return;
  }

  // 格式化输出
  console.log(`\n  ${item.title}`);
  console.log(`  ID: ${item.id}`);
  console.log(`  ──────────────────────────────────`);
  if (item.url) console.log(`  链接: ${item.url}`);
  if (item.creator) console.log(`  作者: ${item.creator}`);
  if (item.source) console.log(`  来源: ${item.source}`);
  if (item.website) console.log(`  官网: ${item.website}`);
  if (item.github) console.log(`  GitHub: ${item.github}`);
  if (item.tags?.length) console.log(`  标签: ${item.tags.join(', ')}`);
  console.log(`  状态: ${item.status}`);
  if (item.rating > 0) console.log(`  评分: ${'★'.repeat(item.rating)}`);
  if (item.stats_json) {
    try {
      const stats = JSON.parse(item.stats_json);
      console.log(`  统计: ${Object.entries(stats).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    } catch {}
  }
  if (item.description) console.log(`\n  简介: ${item.description}`);
  if (item.notes) console.log(`\n  笔记:\n  ${item.notes.replace(/\n/g, '\n  ')}`);

  // 待办
  const tasks = getTasks(id);
  if (tasks.length) {
    console.log(`\n  待办:`);
    for (const t of tasks) {
      const done = t.status === 'done' ? '✓' : '○';
      console.log(`    ${done} ${t.content}`);
    }
  }

  // 时间线
  const journal = getJournalEntries(id);
  if (journal.length) {
    console.log(`\n  时间线:`);
    for (const j of journal) {
      console.log(`    ${j.date} ${j.icon} ${j.content}`);
    }
  }

  // 关联
  const links = getItemLinks(id);
  if (links.length) {
    console.log(`\n  关联:`);
    for (const l of links) {
      console.log(`    [${l.relation}] ${l.linked_item_id}`);
    }
  }

  console.log(`\n  收录: ${item.created_at}`);
  if (item.updated_at !== item.created_at) {
    console.log(`  更新: ${item.updated_at}`);
  }
  console.log('');
}

main();
