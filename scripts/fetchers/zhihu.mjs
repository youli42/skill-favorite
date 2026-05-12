// ============================================================
// fetchers/zhihu.mjs — 知乎回答/文章信息抓取
// 直接 HTTP API + Cookie，无需浏览器
// ============================================================
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_COOKIE_FILE = path.resolve(__dirname, '..', '..', '..', '.env', 'cookie-zhihu');

const ZHIHU_ANSWER_REGEX = /zhihu\.com\/question\/(\d+)\/answer\/(\d+)/;
const ZHIHU_QUESTION_REGEX = /zhihu\.com\/question\/(\d+)/;
const ZHIHU_ARTICLE_REGEX = /zhuanlan\.zhihu\.com\/p\/(\w+)/;

function httpsGetJson(url, cookie) {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Cookie': cookie,
        'Referer': 'https://www.zhihu.com/',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'x-requested-with': 'fetch',
      },
      timeout: 8000,
    };
    https.get(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        if (res.statusCode === 200) {
          try { resolve(JSON.parse(d)); }
          catch { resolve(null); }
        } else {
          resolve(null);
        }
      });
      res.on('error', () => resolve(null));
    }).on('error', () => resolve(null));
  });
}

function loadCookie() {
  // 优先级: 环境变量 > 环境变量指定文件 > 默认路径
  if (process.env.CN_ACCESS_COOKIE) return process.env.CN_ACCESS_COOKIE.trim();
  const cookieFile = process.env.CN_ACCESS_COOKIE_FILE || DEFAULT_COOKIE_FILE;
  if (fs.existsSync(cookieFile)) {
    return fs.readFileSync(cookieFile, 'utf-8').trim();
  }
  return null;
}

/**
 * 从 URL 提取知乎信息
 * @param {string} url
 * @returns {Promise<object|null>}
 */
export async function fetchZhihuInfo(url) {
  let type, id, questionId;
  const ansMatch = url.match(ZHIHU_ANSWER_REGEX);
  const artMatch = url.match(ZHIHU_ARTICLE_REGEX);
  const qMatch = url.match(ZHIHU_QUESTION_REGEX);

  if (ansMatch) { type = 'answer'; questionId = ansMatch[1]; id = ansMatch[2]; }
  else if (artMatch) { type = 'article'; id = artMatch[1]; }
  else if (qMatch) { type = 'question'; id = qMatch[1]; }
  else return null;

  const cookie = loadCookie();
  if (!cookie) {
    return fallbackInfo(type, id);
  }

  let data = null;
  if (type === 'answer') {
    data = await httpsGetJson(`https://www.zhihu.com/api/v4/answers/${id}?include=content`, cookie);
  } else if (type === 'article') {
    data = await httpsGetJson(`https://zhuanlan.zhihu.com/api/posts/${id}`, cookie);
  } else if (type === 'question') {
    data = await httpsGetJson(`https://www.zhihu.com/api/v4/questions/${id}?include=answer_count`, cookie);
  }

  if (data) {
    return parseApiResponse(data, type, url);
  }

  return fallbackInfo(type, id);
}

function parseApiResponse(data, type, url) {
  let title, creator, content, description, stats = {};

  if (type === 'answer') {
    title = data.question?.title || '';
    creator = data.author?.name || '';
    content = (data.content || '').replace(/<[^>]*>/g, '').trim();
    description = content.slice(0, 500);
    stats = {
      votes: data.voteup_count || 0,
      comments: data.comment_count || 0,
      collected: data.favorited_count || 0,
    };
  } else if (type === 'article') {
    title = data.title || '';
    creator = data.author?.name || '';
    content = (data.content || '').replace(/<[^>]*>/g, '').trim();
    description = data.excerpt || content.slice(0, 500);
    stats = {
      votes: data.voteup_count || 0,
      comments: data.comment_count || 0,
    };
  } else if (type === 'question') {
    title = data.title || '';
    creator = '';
    description = data.detail ? data.detail.replace(/<[^>]*>/g, '').slice(0, 500) : '';
    stats = {
      answers: data.answer_count || 0,
      followers: data.follower_count || 0,
    };
  }

  return {
    title: title || `知乎${type} #${idFromQuestion(type, data)}`,
    creator: creator || null,
    description: description || null,
    content: content || null,
    stats_json: Object.keys(stats).length ? JSON.stringify(stats) : null,
    source: '知乎',
  };
}

function fallbackInfo(type, id) {
  const labels = { answer: '回答', article: '文章', question: '问题' };
  return {
    title: `知乎${labels[type] || '内容'} #${id}`,
    creator: null,
    description: null,
    content: null,
    stats_json: null,
    source: '知乎',
  };
}

function idFromQuestion(type, data) {
  if (type === 'answer') return data.question?.id || data.id;
  return data.id;
}

export function isZhihuUrl(url) {
  return url.includes('zhihu.com') || url.includes('zhuanlan.zhihu.com');
}
