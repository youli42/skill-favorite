// ============================================================
// fetchers/bilibili.mjs — B站视频/信息抓取
// ============================================================
import https from 'https';

const BV_REGEX = /BV[a-zA-Z0-9]{10,12}/;
const BVIDEO_API = 'https://api.bilibili.com/x/web-interface/view?bvid=';

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.bilibili.com' } }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve(null); }
      });
    }).on('error', reject);
  });
}

/**
 * 从 B站 URL 提取信息
 * @param {string} url - B站视频链接
 * @returns {Promise<object|null>} { title, creator, stats_json, cover_url }
 */
export async function fetchBilibiliInfo(url) {
  const bvMatch = url.match(BV_REGEX);
  if (!bvMatch) return null;

  const bvid = bvMatch[0];
  const data = await httpsGet(BVIDEO_API + bvid);
  if (!data || data.code !== 0 || !data.data) return null;

  const v = data.data;
  return {
    title: v.title,
    creator: v.owner?.name || '',
    cover_url: v.pic || '',
    stats_json: JSON.stringify({
      plays: v.stat?.view || 0,
      likes: v.stat?.like || 0,
      coins: v.stat?.coin || 0,
      favs: v.stat?.favorite || 0,
    }),
    description: v.desc || '',
    source: 'B站',
  };
}

export function isBilibiliUrl(url) {
  return url.includes('bilibili.com') || url.includes('b23.tv');
}
