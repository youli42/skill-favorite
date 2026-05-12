// ============================================================
// fetchers/zhihu.mjs — 知乎回答/文章信息抓取
// 需要 Cookie 才能获取完整内容，否则仅做基础标记
// ============================================================
import { execSync } from 'child_process';
import fs from 'fs';

const CN_ACCESS_SCRIPT = '/root/.claude/skills/cn-site-cookie-access/scripts/cn_access.mjs';

const ZHIHU_ANSWER_REGEX = /zhihu\.com\/question\/(\d+)\/answer\/(\d+)/;
const ZHIHU_QUESTION_REGEX = /zhihu\.com\/question\/(\d+)/;
const ZHIHU_ARTICLE_REGEX = /zhuanlan\.zhihu\.com\/p\/(\w+)/;

/**
 * 从 URL 提取知乎信息
 * @param {string} url
 * @returns {Promise<object|null>} { title, creator, description, source, content? }
 */
export async function fetchZhihuInfo(url) {
  let type, id, questionId;
  const ansMatch = url.match(ZHIHU_ANSWER_REGEX);
  const qMatch = url.match(ZHIHU_QUESTION_REGEX);
  const artMatch = url.match(ZHIHU_ARTICLE_REGEX);

  if (ansMatch) { type = 'answer'; questionId = ansMatch[1]; id = ansMatch[2]; }
  else if (artMatch) { type = 'article'; id = artMatch[1]; }
  else if (qMatch) { type = 'question'; id = qMatch[1]; }
  else return null;

  // 有 Cookie 时：用 Playwright 完整抓取
  const html = await tryFetchWithCookies(url);
  if (html) {
    const parsed = parseZhihuHtml(html, url, type);
    if (parsed.title) return parsed;
  }

  // 无 Cookie 时：返回基础标记
  const label = { answer: '回答', article: '文章', question: '问题' }[type] || '内容';
  return {
    title: `知乎${label} #${id}`,
    creator: null,
    description: null,
    source: '知乎',
    content: null,
  };
}

async function tryFetchWithCookies(url) {
  if (!fs.existsSync(CN_ACCESS_SCRIPT)) return null;
  const cookie = process.env.CN_ACCESS_COOKIE;
  if (!cookie) return null;

  try {
    return execSync(
      `node ${CN_ACCESS_SCRIPT} --url "${url}" --cookie "${cookie}" --output html --headless true --stealth basic --timeout 15000 --verbose false`,
      { timeout: 20000, encoding: 'utf-8', maxBuffer: 1024 * 1024 }
    );
  } catch {
    const cookieFile = process.env.CN_ACCESS_COOKIE_FILE;
    if (!cookieFile) return null;
    try {
      return execSync(
        `node ${CN_ACCESS_SCRIPT} --url "${url}" --cookie-file "${cookieFile}" --output html --headless true --stealth basic --timeout 15000 --verbose false`,
        { timeout: 20000, encoding: 'utf-8', maxBuffer: 1024 * 1024 }
      );
    } catch { return null; }
  }
}

function parseZhihuHtml(html, url, type) {
  const getMeta = (prop) => {
    const r = new RegExp(`<meta[^>]*property="${prop}"[^>]*content="([^"]+)"`, 'i');
    const m = html.match(r);
    return m ? m[1].trim() : null;
  };

  let title = getMeta('og:title') || '';
  if (!title) {
    const tm = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (tm) title = tm[1].replace(/ - 知乎$/, '').trim();
  }

  const creator = getMeta('og:article:author') || '';
  let description = getMeta('og:description') || getMeta('description') || '';

  // 尝试提取回答内容
  let content = '';
  const contentMatch = html.match(/"content"\s*:\s*"((?:[^"\\]|\\.)*)"/)
    || html.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (contentMatch) {
    content = contentMatch[1]
      .replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\//g, '/')
      .replace(/<[^>]*>/g, '').slice(0, 2000);
  }

  if (!description && content) description = content.slice(0, 500);
  if (!title) {
    const labels = { answer: '回答', article: '文章', question: '问题' };
    title = `知乎${labels[type] || '内容'}`;
  }

  return { title, creator, description, source: '知乎', content };
}

export function isZhihuUrl(url) {
  return url.includes('zhihu.com') || url.includes('zhuanlan.zhihu.com');
}
