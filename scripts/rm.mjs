// ============================================================
// rm.mjs — 删除收藏（带确认，防误删）
// 用法: node scripts/rm.mjs <id> [--force]
// ============================================================
import { getItem, deleteItem } from './db.mjs';
import readline from 'readline';

function question(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, a => { rl.close(); resolve(a.trim().toLowerCase()); }));
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find(a => !a.startsWith('--'));
  if (!id) {
    console.log('用法: node scripts/rm.mjs <id> [--force]');
    process.exit(1);
  }

  const item = getItem(id);
  if (!item) {
    console.error(`未找到: ${id}`);
    process.exit(1);
  }

  const force = args.includes('--force');
  const jsonOutput = args.includes('--json');

  if (!force) {
    console.log(`\n  即将删除:`);
    console.log(`    ${item.title} (${id})`);
    console.log(`    标签: ${(item.tags || []).join(', ') || '(无)'}`);
    console.log(`    状态: ${item.status}`);
    console.log('');

    const confirm = await question('  确认删除? (y/N): ');
    if (confirm !== 'y' && confirm !== 'yes') {
      console.log('  已取消');
      return;
    }
  }

  deleteItem(id);

  if (jsonOutput) {
    console.log(JSON.stringify({ deleted: true, id }));
  } else {
    console.log(`✓ 已删除: ${item.title}`);
    console.log(`  如需恢复请重新添加`);
  }
}

main().catch(e => { console.error('错误:', e.message); process.exit(1); });
