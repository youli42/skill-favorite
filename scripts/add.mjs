// ============================================================
// add.mjs — 添加收藏
// 用法: node scripts/add.mjs <url> [选项]
// ============================================================
import { getDb, ensureFtsTriggers, addItem, setTags, addJournalEntry, generateSlug, ensureUniqueSlug } from './db.mjs';
import { isBilibiliUrl, fetchBilibiliInfo } from './fetchers/bilibili.mjs';
import { isGithubUrl, fetchGithubInfo } from './fetchers/github.mjs';
import { isZhihuUrl, fetchZhihuInfo } from './fetchers/zhihu.mjs';
import https from 'https';
import readline from 'readline';

function question(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, a => { rl.close(); resolve(a.trim()); }));
}

async function fetchWebPageTitle(url) {
  return new Promise(resolve => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 8000, rejectUnauthorized: false,
    }, res => {
      if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); resolve(null); return; }
      let data = '';
      res.on('data', c => { data += c; if (data.length > 50000) req.destroy(); });
      res.on('end', () => {
        const m = data.match(/<title[^>]*>([^<]+)<\/title>/i);
        resolve(m ? m[1].trim() : null);
      });
      res.on('error', () => resolve(null));
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

function urlFallbackTitle(url) {
  try {
    const u = new URL(url);
    let name = u.hostname.replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length) {
      const last = decodeURIComponent(parts[parts.length - 1].replace(/\.[^.]+$/, ''));
      if (last && last.length < 40) name += ' / ' + last;
    }
    return name;
  } catch { return url.substring(0, 50); }
}

async function autoFetch(url) {
  if (isBilibiliUrl(url)) return await fetchBilibiliInfo(url);
  if (isGithubUrl(url)) return await fetchGithubInfo(url);
  if (isZhihuUrl(url)) return await fetchZhihuInfo(url);
  const title = await fetchWebPageTitle(url);
  if (title) return { title, source: '网页' };
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const urlIndex = args.findIndex(a => a.startsWith('http'));
  if (urlIndex === -1) {
    console.log('用法: node scripts/add.mjs <url> [选项]');
    console.log('  --title "标题"    --tags "UE5,Houdini"');
    console.log('  --notes "..."     --status "研究中"');
    console.log('  --json --no-interactive');
    process.exit(1);
  }

  const url = args[urlIndex];
  const optTitle = extractArg(args, '--title');
  const optTags = extractArg(args, '--tags');
  const optNotes = extractArg(args, '--notes');
  const optStatus = extractArg(args, '--status');
  const jsonOutput = args.includes('--json');
  const interactive = !args.includes('--no-interactive');

  let fetched = await autoFetch(url);
  let title = optTitle || fetched?.title || '';
  let tags = optTags ? optTags.split(',').map(s => s.trim()).filter(Boolean) : [];
  let notes = optNotes || '';
  let status = optStatus || '收藏待研究';
  let source = fetched?.source || '网页';

  if (!title) {
    const fb = urlFallbackTitle(url);
    if (interactive && !jsonOutput) {
      const input = await question(`标题 (留空用 "${fb}"): `);
      title = input || fb;
    } else { title = fb; }
    if (source === '网页' && !fetched) source = '链接';
  }

  if (interactive && !jsonOutput) {
    console.log('标题:', title);
    if (!tags.length) {
      const tagInput = await question('标签 (逗号分隔): ');
      tags = tagInput.split(/[,，]/).map(s => s.trim()).filter(Boolean);
    }
    const noteInput = await question('笔记 (可选): ');
    if (noteInput) notes = noteInput;
    const statusInput = await question(`状态 (默认: ${status}): `);
    if (statusInput) status = statusInput;
  }

  // 写入 DB：id 自增，slug 从标题生成
  const db = getDb();
  const slug = ensureUniqueSlug(db, generateSlug(title));
  ensureFtsTriggers();

  const newId = addItem({
    slug,
    title, url, source,
    creator: fetched?.creator || null,
    description: fetched?.description || null,
    website: fetched?.website || null,
    github: fetched?.github || null,
    cover_url: fetched?.cover_url || null,
    stats_json: fetched?.stats_json || null,
    status, notes: notes || null,
  });

  if (tags.length) setTags(newId, tags);
  addJournalEntry(newId, `收录: ${title}`, '📥');

  const item = getItem(newId);

  if (jsonOutput) {
    console.log(JSON.stringify(item, null, 2));
  } else {
    console.log(`\n✓ 已添加: ${title}`);
    console.log(`  ID: ${newId}  slug: ${slug}`);
    console.log(`  标签: ${tags.join(', ') || '(无)'}`);
    console.log(`  状态: ${status}`);
    console.log(`\n  查看: node scripts/show.mjs ${newId}`);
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
