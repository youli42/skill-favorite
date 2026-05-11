// ============================================================
// add.mjs — 添加新收藏
// 用法: node scripts/add.mjs <url> [选项]
// ============================================================
import { getDb, ensureFtsTriggers, addItem, setTags, addJournalEntry, generateId } from './db.mjs';
import { isBilibiliUrl, fetchBilibiliInfo } from './fetchers/bilibili.mjs';
import { isGithubUrl, fetchGithubInfo } from './fetchers/github.mjs';
import https from 'https';
import readline from 'readline';

function question(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, a => { rl.close(); resolve(a.trim()); }));
}

async function fetchWebPageTitle(url) {
  return new Promise(resolve => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 8000 }, res => {
      let data = '';
      res.on('data', c => { data += c; if (data.length > 50000) res.destroy(); });
      res.on('end', () => {
        const m = data.match(/<title[^>]*>([^<]+)<\/title>/i);
        resolve(m ? m[1].trim() : null);
      });
      res.on('error', () => resolve(null));
    }).on('error', () => resolve(null));
  });
}

async function autoFetch(url) {
  if (isBilibiliUrl(url)) return await fetchBilibiliInfo(url);
  if (isGithubUrl(url)) return await fetchGithubInfo(url);

  // 普通网页：只抓标题
  const title = await fetchWebPageTitle(url);
  if (title) return { title, source: '网页' };
  return null;
}

// ============================================================
async function main() {
  const args = process.argv.slice(2);
  const urlIndex = args.findIndex(a => a.startsWith('http'));
  if (urlIndex === -1) {
    console.log('用法: node scripts/add.mjs <url> [选项]');
    console.log('选项:');
    console.log('  --title     "标题"          手动指定标题');
    console.log('  --tags      "UE5,Houdini"   直接指定标签');
    console.log('  --notes     "..."           笔记');
    console.log('  --status    "研究中"         设置状态');
    console.log('  --json                       JSON 输出（供 AI 解析）');
    console.log('  --no-interactive             不交互，仅靠参数');
    process.exit(1);
  }

  const url = args[urlIndex];
  const optTitle = extractArg(args, '--title');
  const optTags = extractArg(args, '--tags');
  const optNotes = extractArg(args, '--notes');
  const optStatus = extractArg(args, '--status');
  const jsonOutput = args.includes('--json');
  const interactive = !args.includes('--no-interactive');

  // 自动抓取
  let fetched = await autoFetch(url);
  let title = optTitle || fetched?.title || '';
  let tags = optTags ? optTags.split(',').map(s => s.trim()).filter(Boolean) : [];
  let notes = optNotes || '';
  let status = optStatus || '收藏待研究';

  // 交互式补全
  if (interactive && !jsonOutput) {
    if (!title) {
      title = await question('标题: ');
    } else {
      console.log('标题:', title);
    }

    if (!tags.length) {
      const tagInput = await question('标签 (逗号分隔，如 "工具,UE5"): ');
      tags = tagInput.split(/[,，]/).map(s => s.trim()).filter(Boolean);
    }

    const noteInput = await question('笔记 (可选，回车跳过): ');
    if (noteInput) notes = noteInput;

    const statusInput = await question(`状态 (默认: ${status}): `);
    if (statusInput) status = statusInput;
  }

  if (!title) {
    console.error('错误: 标题不能为空');
    process.exit(1);
  }

  // 生成 ID 并写入 DB
  const id = generateId(title);
  getDb();
  ensureFtsTriggers();

  addItem({
    id,
    title,
    url: url,
    source: fetched?.source || '网页',
    creator: fetched?.creator || null,
    description: fetched?.description || null,
    website: fetched?.website || null,
    github: fetched?.github || null,
    cover_url: fetched?.cover_url || null,
    stats_json: fetched?.stats_json || null,
    status,
    notes: notes || null,
  });

  if (tags.length) setTags(id, tags);
  addJournalEntry(id, `收录: ${title}`, '📥');

  if (jsonOutput) {
    const { getItem } = await import('./db.mjs');
    console.log(JSON.stringify(getItem(id), null, 2));
  } else {
    console.log(`\n✓ 已添加: ${title}`);
    console.log(`  ID: ${id}`);
    console.log(`  标签: ${tags.join(', ') || '(无)'}`);
    console.log(`  状态: ${status}`);
    console.log('\n  查看: node scripts/show.mjs ' + id);
  }
}

function extractArg(args, name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  // 也支持 --name=value
  const eq = args.find(a => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  return null;
}

main().catch(e => { console.error('错误:', e.message); process.exit(1); });
