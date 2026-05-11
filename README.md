# 📦 favorites-manager

基于 SQLite 的个人收藏管理系统。AI 通过 CLI 操作，人通过浏览器查看。

## 快速开始

```bash
npm install better-sqlite3
node scripts/build.mjs   # 生成前端
# 双击 dist/index.html 即可查看
```

## CLI 命令

| 命令 | 用途 |
|------|------|
| `add.mjs <url>` | 添加收藏（自动抓取 B站/GitHub 元数据） |
| `list.mjs` | 列出全部（支持 `--tag` `--source` `--status` `--search`） |
| `show.mjs <id>` | 查看详情 |
| `edit.mjs <id>` | 修改字段/标签 |
| `rm.mjs <id>` | 删除（带确认） |
| `journal.mjs <id> "内容"` | 添加时间线记录 |
| `build.mjs` | 生成前端 |
| `export.mjs` | 导出 JSON/MD/CSV |

所有命令支持 `--json` 输出供 AI 解析。

## 架构

```
favorite/
├── data.db              ← SQLite 唯一数据源
├── scripts/             ← CLI 工具
├── dist/index.html      ← 静态前端
├── skills/              ← AI Skill
└── log/                 ← 决策日志
```

## Skill

系统为 AI 提供了 `favorites-manager` Skill，位于 `skills/favorites-manager/SKILL.md`。
