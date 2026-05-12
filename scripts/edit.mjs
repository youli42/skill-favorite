// ============================================================
// edit.mjs — 编辑收藏（支持单条 + 批量）
// 用法:
//   node scripts/edit.mjs <id> [选项]              单条编辑
//   node scripts/edit.mjs --all [选项]              全部编辑
//   node scripts/edit.mjs --tag 工具 [选项]         按标签批量编辑
//   node scripts/edit.mjs --source B站 [选项]       按来源批量编辑
//   node scripts/edit.mjs --status 收藏待研究 [选项] 按状态批量编辑
// ============================================================
import { getItem, updateItem, getAllItems, addTag, removeTag } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  const allMode = args.includes('--all');

  // 批量筛选参数
  const filterTag = extractArg(args, '--tag');
  const filterSource = extractArg(args, '--source');
  const filterStatus = extractArg(args, '--status');

  // 收集修改字段
  const updates = {};
  const addTagName = extractArg(args, '--add-tag');
  const rmTagName = extractArg(args, '--rm-tag');

  for (const field of ['title', 'status', 'notes', 'description', 'url', 'creator', 'source', 'website', 'github']) {
    const val = extractArg(args, `--${field}`);
    if (val !== null) updates[field] = val;
  }
  const rating = extractArg(args, '--rating');
  if (rating !== null) updates.rating = parseInt(rating);

  const hasChanges = Object.keys(updates).length > 0 || addTagName || rmTagName;
  if (!hasChanges) {
    console.log('用法:');
    console.log('  单条编辑: node scripts/edit.mjs <id> --status "已看"');
    console.log('  批量编辑:');
    console.log('    node scripts/edit.mjs --all --status "已看"              全部');
    console.log('    node scripts/edit.mjs --tag 工具 --status "已看"        按标签');
    console.log('    node scripts/edit.mjs --source B站 --add-tag "已看"    按来源');
    console.log('  选项: --title --status --notes --tags --add-tag --rm-tag --rating --json');
    process.exit(1);
  }

  // ---- 确定目标 ----
  let targets = [];

  if (allMode || filterTag || filterSource || filterStatus) {
    // 批量模式
    targets = getAllItems({
      tag: filterTag,
      source: filterSource,
      status: filterStatus,
    });
    if (!targets.length) {
      console.log('没有匹配的收藏');
      return;
    }
  } else {
    // 单条模式
    const id = args.find(a => !a.startsWith('--') && !a.startsWith('http'));
    if (!id) { console.error('请指定 ID 或使用 --all'); process.exit(1); }
    const item = getItem(id);
    if (!item) { console.error(`未找到: ${id}`); process.exit(1); }
    targets = [item];
  }

  // ---- 执行修改 ----
  let modified = 0;
  for (const item of targets) {
    if (Object.keys(updates).length) updateItem(item.id, updates);
    if (addTagName) addTag(item.id, addTagName);
    if (rmTagName) removeTag(item.id, rmTagName);
    modified++;
  }

  // ---- 输出 ----
  if (jsonOutput) {
    const results = targets.map(t => {
      const updated = getItem(t.id);
      return { id: t.id, title: t.title, ...(addTagName ? { added_tag: addTagName } : {}), ...(rmTagName ? { removed_tag: rmTagName } : {}) };
    });
    console.log(JSON.stringify({ modified, results }, null, 2));
  } else {
    console.log(`✓ 已修改 ${modified} 条收藏`);
    for (const field of Object.keys(updates)) {
      console.log(`  ${field}: ${updates[field]}`);
    }
    if (addTagName) console.log(`  +标签: ${addTagName}`);
    if (rmTagName) console.log(`  -标签: ${rmTagName}`);
    if (filterTag || filterSource || filterStatus) {
      const filters = [filterTag && `tag=${filterTag}`, filterSource && `source=${filterSource}`, filterStatus && `status=${filterStatus}`].filter(Boolean).join(', ');
      console.log(`  筛选: ${filters}`);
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
