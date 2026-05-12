// ============================================================
// tags.mjs — 标签管理
// 用法:
//   node scripts/tags.mjs list              列出所有标签（含计数）
//   node scripts/tags.mjs prune             清理孤儿标签
//   node scripts/tags.mjs rename <旧名> <新名>  重命名标签
// ============================================================
import { getDb, getAllTags } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const jsonOutput = args.includes('--json');

  if (!cmd || cmd === 'help') {
    console.log('用法:');
    console.log('  node scripts/tags.mjs list                      列出所有标签');
    console.log('  node scripts/tags.mjs prune                     清理孤儿标签');
    console.log('  node scripts/tags.mjs rename <旧名> <新名>      重命名标签（合并）');
    return;
  }

  if (cmd === 'list') {
    const tags = getAllTags();
    if (jsonOutput) {
      console.log(JSON.stringify(tags, null, 2));
    } else {
      if (!tags.length) { console.log('(无标签)'); return; }
      console.log(`共 ${tags.length} 个标签:\n`);
      for (const t of tags) {
        console.log(`  ${t.name} (${t.count})`);
      }
      console.log('');
    }
    return;
  }

  if (cmd === 'prune') {
    const db = getDb();
    const result = db.prepare(`
      DELETE FROM tags WHERE id IN (
        SELECT t.id FROM tags t LEFT JOIN item_tags it ON it.tag_id = t.id WHERE it.item_id IS NULL
      )
    `).run();
    if (jsonOutput) {
      console.log(JSON.stringify({ pruned: result.changes }));
    } else {
      console.log(`✓ 已清理 ${result.changes} 个孤儿标签`);
    }
    return;
  }

  if (cmd === 'rename') {
    const oldName = args[1];
    const newName = args[2];
    if (!oldName || !newName) { console.error('用法: node scripts/tags.mjs rename <旧名> <新名>'); process.exit(1); }
    const db = getDb();
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(oldName);
    if (!tag) { console.error(`标签 "${oldName}" 不存在`); process.exit(1); }

    // 检查新名称是否已存在
    const existing = db.prepare('SELECT id FROM tags WHERE name = ?').get(newName);
    if (existing) {
      // 合并：把所有旧标签的引用改到新标签
      db.prepare('UPDATE item_tags SET tag_id = ? WHERE tag_id = ?').run(existing.id, tag.id);
      db.prepare('DELETE FROM tags WHERE id = ?').run(tag.id);
      if (!jsonOutput) console.log(`✓ 已合并: "${oldName}" → "${newName}"`);
    } else {
      db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(newName, tag.id);
      if (!jsonOutput) console.log(`✓ 已重命名: "${oldName}" → "${newName}"`);
    }
    if (jsonOutput) {
      const updated = db.prepare('SELECT id, name FROM tags WHERE name = ?').get(newName);
      console.log(JSON.stringify({ renamed: true, from: oldName, to: newName, id: updated?.id }));
    }
    return;
  }
}

main();
