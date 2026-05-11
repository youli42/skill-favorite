// ============================================================
// journal.mjs — 添加时间线记录
// 用法: node scripts/journal.mjs <id> <内容>
//       node scripts/journal.mjs <id> <内容> --icon "📺"
// ============================================================
import { getItem, addJournalEntry, getJournalEntries } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const id = args.find(a => !a.startsWith('--'));
  const iconIdx = args.indexOf('--icon');
  const icon = iconIdx !== -1 && iconIdx + 1 < args.length ? args[iconIdx + 1] : '📝';
  const dateIdx = args.indexOf('--date');
  const date = dateIdx !== -1 && dateIdx + 1 < args.length ? args[dateIdx + 1] : null;
  const jsonOutput = args.includes('--json');
  const listMode = args.includes('--list');

  if (!id) {
    console.log('用法:');
    console.log('  node scripts/journal.mjs <id> "内容"                   添加记录');
    console.log('  node scripts/journal.mjs <id> --icon "📺" "内容"      带图标');
    console.log('  node scripts/journal.mjs <id> --list                   查看时间线');
    console.log('  node scripts/journal.mjs <id> "内容" --json            JSON 输出');
    process.exit(1);
  }

  const item = getItem(id);
  if (!item) {
    console.error(`未找到: ${id}`);
    console.log('可用列表: node scripts/list.mjs');
    process.exit(1);
  }

  // 查看时间线
  if (listMode) {
    const entries = getJournalEntries(id);
    if (jsonOutput) {
      console.log(JSON.stringify(entries, null, 2));
    } else {
      console.log(`\n  ${item.title} — 时间线\n`);
      if (!entries.length) {
        console.log('  (暂无记录)');
      }
      for (const e of entries) {
        console.log(`  ${e.date} ${e.icon} ${e.content}`);
      }
      console.log('');
    }
    return;
  }

  // 添加记录
  const contentIdx = args.findIndex((a, i) => {
    if (a === id) return false;
    if (a.startsWith('--')) return false;
    if (i === args.length - 1 || args[i+1]?.startsWith('--')) return true;
    return false;
  });
  const content = args.find((a, i) => {
    if (a.startsWith('--')) return false;
    const idIdx = args.indexOf(id);
    return i > idIdx && !args[i-1]?.startsWith('--');
  });

  if (!content) {
    console.error('请提供记录内容');
    process.exit(1);
  }

  addJournalEntry(id, content, icon, date);

  if (jsonOutput) {
    console.log(JSON.stringify({ added: true, item_id: id, content, icon }));
  } else {
    console.log(`✓ 已添加记录到 ${item.title}`);
    console.log(`  ${icon} ${content}`);
  }
}

main();
