// ============================================================
// link.mjs — 收藏关联管理
// 用法:
//   node scripts/link.mjs add <idA> <idB> [选项]
//   node scripts/link.mjs list <id>
//   node scripts/link.mjs rm <idA> <idB>
// ============================================================
import { getItem, addItemLink, getItemLinks, deleteItemLink } from './db.mjs';

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const jsonOutput = args.includes('--json');

  if (!cmd || cmd === 'help') {
    console.log('用法:');
    console.log('  node scripts/link.mjs add <idA> <idB> [--relation related] [--desc "描述"]');
    console.log('  node scripts/link.mjs list <id>');
    console.log('  node scripts/link.mjs rm <idA> <idB>');
    return;
  }

  if (cmd === 'add') {
    const idA = args[1];
    const idB = args[2];
    if (!idA || !idB) { console.error('请指定两个收藏的 ID'); process.exit(1); }
    const itemA = getItem(idA);
    const itemB = getItem(idB);
    if (!itemA) { console.error(`未找到: ${idA}`); process.exit(1); }
    if (!itemB) { console.error(`未找到: ${idB}`); process.exit(1); }

    const relation = extractArg(args, '--relation') || 'related';
    const desc = extractArg(args, '--desc') || null;
    addItemLink(idA, idB, relation, desc);

    if (jsonOutput) {
      console.log(JSON.stringify({ action: 'add', item_a: idA, item_b: idB, relation }, null, 2));
    } else {
      console.log(`✓ 已关联: ${itemA.title} ←[${relation}]→ ${itemB.title}`);
    }
    return;
  }

  if (cmd === 'list') {
    const id = args[1];
    if (!id) { console.error('请指定收藏 ID'); process.exit(1); }
    const links = getItemLinks(id);

    if (jsonOutput) {
      console.log(JSON.stringify(links, null, 2));
    } else {
      if (!links.length) { console.log(`(无关联)`); return; }
      console.log(`\n  关联 (${links.length}):\n`);
      for (const l of links) {
        const linked = getItem(l.linked_item_id);
        const title = linked ? linked.title : '(已删除)';
        console.log(`  [${l.relation}] ${title}`);
        if (l.description) console.log(`     → ${l.description}`);
      }
      console.log('');
    }
    return;
  }

  if (cmd === 'rm') {
    const idA = args[1];
    const idB = args[2];
    if (!idA || !idB) { console.error('请指定两个收藏的 ID'); process.exit(1); }
    const relation = extractArg(args, '--relation') || null;
    deleteItemLink(idA, idB, relation);

    if (jsonOutput) {
      console.log(JSON.stringify({ action: 'rm', item_a: idA, item_b: idB }, null, 2));
    } else {
      console.log(`✓ 已取消关联: ${idA} ↔ ${idB}`);
    }
    return;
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
