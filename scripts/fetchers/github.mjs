// ============================================================
// fetchers/github.mjs — GitHub 仓库信息抓取
// ============================================================
import https from 'https';

const GH_REPO_REGEX = /github\.com\/([^/]+)\/([^/#?]+)/;

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'favorite-manager/1.0' } }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve(null); }
      });
    }).on('error', reject);
  });
}

/**
 * 从 GitHub URL 提取仓库信息
 * @param {string} url - GitHub 仓库链接
 * @returns {Promise<object|null>} { title, creator, stats_json, description, github }
 */
export async function fetchGithubInfo(url) {
  const match = url.match(GH_REPO_REGEX);
  if (!match) return null;

  const [, owner, repo] = match;
  const cleanRepo = repo.replace(/\.git$/, '');
  const apiUrl = `https://api.github.com/repos/${owner}/${cleanRepo}`;
  const data = await httpsGet(apiUrl);
  if (!data || data.message === 'Not Found') return null;

  return {
    title: data.full_name || `${owner}/${cleanRepo}`,
    creator: data.owner?.login || owner,
    description: data.description || '',
    github: url.replace(/\.git$/, ''),
    stats_json: JSON.stringify({
      stars: data.stargazers_count || 0,
      forks: data.forks_count || 0,
      license: data.license?.spdx_id || '',
    }),
    source: 'GitHub',
    cover_url: data.owner?.avatar_url || '',
  };
}

export function isGithubUrl(url) {
  return url.includes('github.com');
}
