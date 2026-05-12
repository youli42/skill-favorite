// ============================================================
// serve.mjs — 极简文件服务器，只暴露收藏夹和 Life 看板
// 用法: nohup node serve.mjs > /dev/null 2>&1 &
// ============================================================
import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = 8765;
const BASE = new URL('.', import.meta.url).pathname;

const ROUTES = {
  '/favorite': path.resolve(BASE, '..', 'dist', 'index.html'),
  '/life':     path.resolve(BASE, '..', '..', 'life', 'dist', 'index.html'),
};

const server = http.createServer((req, res) => {
  const file = ROUTES[req.url];
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }
  try {
    const data = fs.readFileSync(file, 'utf-8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  } catch {
    res.writeHead(500);
    res.end('Error reading file');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`  → http://localhost:${PORT}/favorite   (收藏夹)`);
  console.log(`  → http://localhost:${PORT}/life       (Life 看板)`);
});
