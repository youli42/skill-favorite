// ============================================================
// list.mjs — 列出收藏
// 用法: node scripts/list.mjs [选项]
// ============================================================
import { getAllItems, getAllTags } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const filters = {};

  const tag = extractArg(args, '--tag');
  const source = extractArg(args, '--source');
  const status = extractArg(args, '--status');
  const search = extractArg(args, '--search');
  const recent = extractArg(args, '--recent');

  if (tag) filters.tag = tag;
  if (source) filters.source = source;
  if (status) filters.status = status;
  if (search) filters.search = search;
  if (recent) filters.recent = parseInt(recent) || 7;

  const items = getAllItems(filters);
  const jsonOutput = args.includes('--json');

  if (jsonOutput) {
    console.log(JSON.stringify(items, null, 2));
    return;
  }

  // 表格输出
  if (!items.length) {
    console.log('(无匹配项)');
    return;
  }

  console.log(`共 ${items.length} 项收藏:\n`);
  for (const item of items) {
    const tags = (item.tags || []).join(', ');
    console.log(`  ${item.id}`);
    console.log(`    ${item.title}`);
    if (tags) console.log(`    标签: ${tags}`);
    console.log(`    状态: ${item.status || '收藏待研究'} | 来源: ${item.source || '未知'} | ${item.created_at || ''}`);
    console.log('');
  }

  // 标签统计
  if (!tag && !search) {
    const allTags = getAllTags();
    console.log('--- 标签统计 ---');
    for (const t of allTags) {
      console.log(`  ${t.name}: ${t.count}`);
    }
  }
}

function extractArg(args, name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  const eq = args.find(a => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  return null;
}

main();
