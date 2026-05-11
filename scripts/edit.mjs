// ============================================================
// edit.mjs — 编辑收藏
// 用法: node scripts/edit.mjs <id> [选项]
// ============================================================
import { getDb, getItem, updateItem, addTag, removeTag, getAllTags } from './db.mjs';
import readline from 'readline';

function question(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, a => { rl.close(); resolve(a.trim()); }));
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find(a => !a.startsWith('--') && !a.startsWith('http'));
  if (!id) {
    console.log('用法: node scripts/edit.mjs <id> [选项]');
    console.log('  --title     "新标题"');
    console.log('  --status    "已看"');
    console.log('  --notes     "新笔记"');
    console.log('  --add-tag   "新标签"');
    console.log('  --rm-tag    "旧标签"');
    console.log('  --rating    3');
    console.log('  --json              JSON 输出');
    process.exit(1);
  }

  const item = getItem(id);
  if (!item) {
    console.error(`未找到: ${id}`);
    process.exit(1);
  }

  const jsonOutput = args.includes('--json');
  const interactive = !args.some(a => a.startsWith('--') && a !== '--json');

  // 收集修改
  const updates = {};
  let changed = false;

  const setField = (name, field) => {
    const val = extractArg(args, `--${name}`);
    if (val !== null) { updates[field || name] = val; changed = true; }
  };

  setField('title');
  setField('status');
  setField('notes');
  setField('description');
  setField('url');
  setField('creator');
  setField('source');
  setField('website');
  setField('github');
  const rating = extractArg(args, '--rating');
  if (rating !== null) { updates.rating = parseInt(rating); changed = true; }

  const addTagName = extractArg(args, '--add-tag');
  const rmTagName = extractArg(args, '--rm-tag');

  if (addTagName || rmTagName) changed = true;

  // 交互模式
  if (interactive) {
    console.log(`\n  编辑: ${item.title} (${id})\n`);
    const newTitle = await question(`标题 [${item.title}]: `);
    if (newTitle) updates.title = newTitle;

    const newStatus = await question(`状态 [${item.status}]: `);
    if (newStatus) updates.status = newStatus;

    const newNotes = await question(`笔记 (当前: ${item.notes || '(空)'}): `);
    if (newNotes) updates.notes = newNotes;

    const tagAction = await question(`添加标签? (输入标签名，回车跳过): `);
    if (tagAction) {
      // 这里用 addTag 后面
    }
  }

  if (!changed) {
    console.log('未做任何修改');
    return;
  }

  // 执行修改
  if (Object.keys(updates).length) {
    updateItem(id, updates);
  }
  if (addTagName) addTag(id, addTagName);
  if (rmTagName) removeTag(id, rmTagName);

  if (jsonOutput) {
    console.log(JSON.stringify(getItem(id), null, 2));
  } else {
    console.log('\n✓ 已更新');
    if (addTagName) console.log(`  + 标签: ${addTagName}`);
    if (rmTagName) console.log(`  - 标签: ${rmTagName}`);
    for (const [k, v] of Object.entries(updates)) {
      console.log(`  ${k}: ${v}`);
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

main().catch(e => { console.error('错误:', e.message); process.exit(1); });
