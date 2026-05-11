---
name: favorites-manager
description: "Manage the user's favorite/bookmark collection system. Use when the user says things like '收藏这个', '看看有什么收藏', '帮我整理收藏', or any request involving saving, viewing, searching, editing, or organizing bookmarks/links. This skill works with a SQLite-based CLI system at workspace/favorite/. Handles B站 videos, GitHub repos, and general web pages. Can auto-fetch metadata from URLs. Triggers: '收藏', 'bookmark', 'favorite', '收藏夹', '添加链接', '保存链接', '整理收藏'."
---

# Favorites Manager — AI 收藏管理系统

## 系统概述

基于 SQLite 数据库 + Node.js CLI 的个人收藏管理系统。位于 `workspace/favorite/`。

### 核心理念
- **唯一数据源**: `data.db`（SQLite，WAL 模式）
- **操作接口**: `scripts/*.mjs`（所有脚本支持 `--json` 输出供 AI 解析）
- **可视化**: `node scripts/build.mjs` → 生成 `dist/index.html`（双击即可看）
- **AI 优先**: 所有脚本设计为非交互模式（参数驱动），AI 可直接调用

### 文件结构
```
favorite/
├── data.db              ← 数据库
├── scripts/             ← CLI 工具
│   ├── add.mjs          ← 添加收藏
│   ├── list.mjs         ← 列表/筛选
│   ├── show.mjs         ← 查看详情
│   ├── edit.mjs         ← 编辑字段
│   ├── rm.mjs           ← 删除（带确认）
│   ├── journal.mjs      ← 时间线记录
│   ├── build.mjs        ← 生成前端
│   ├── export.mjs       ← 导出备份
│   ├── db.mjs           ← 核心模块
│   └── fetchers/
│       ├── bilibili.mjs ← B站抓取
│       └── github.mjs   ← GitHub抓取
├── dist/index.html      ← 前端（build 产物）
├── skills/              ← AI Skill
└── log/                 ← 项目决策日志
```

---

## 可用命令

所有命令在 `workspace/favorite/` 目录下执行。

### 1. 添加收藏

```bash
node scripts/add.mjs <url> [选项]

# 常用方式 — 自动抓取元数据
node scripts/add.mjs https://github.com/user/repo --tags "工具,开源"
node scripts/add.mjs https://www.bilibili.com/video/BVxxx --tags "教程,UE5"

# 手动指定所有字段
node scripts/add.mjs <url> \
  --title "自定义标题" \
  --tags "标签1,标签2" \
  --notes "笔记内容" \
  --status "收藏待研究" \
  --json

# AI 推荐使用 --json 获取结构化结果
node scripts/add.mjs <url> --json --no-interactive
```

**自动抓取支持**:
| 来源 | 自动获取 |
|------|---------|
| B站 (bilibili.com / b23.tv) | 标题、UP主、播放/点赞/硬币/收藏数、封面 |
| GitHub (github.com) | 仓库名、作者、描述、star/fork/license |
| 其他网页 | 标题（从 HTML title 标签） |

### 2. 列出收藏

```bash
node scripts/list.mjs                            # 全部
node scripts/list.mjs --tag 工具                 # 按标签
node scripts/list.mjs --source B站               # 按来源
node scripts/list.mjs --status 收藏待研究         # 按状态
node scripts/list.mjs --search 关键词            # 全文搜索（FTS5）
node scripts/list.mjs --recent 7                 # 最近7天
node scripts/list.mjs --json                     # JSON 格式（AI 推荐）
```

### 3. 查看详情

```bash
node scripts/show.mjs <id>                       # 格式化输出
node scripts/show.mjs <id> --json                # JSON 格式（AI 推荐）
```

### 4. 编辑收藏

```bash
node scripts/edit.mjs <id> --title "新标题"
node scripts/edit.mjs <id> --status "已看"
node scripts/edit.mjs <id> --notes "新笔记"
node scripts/edit.mjs <id> --add-tag "新标签"
node scripts/edit.mjs <id> --rm-tag "旧标签"
node scripts/edit.mjs <id> --rating 3
node scripts/edit.mjs <id> --json                # 返回修改后的完整数据
```

### 5. 删除收藏

```bash
node scripts/rm.mjs <id>                         # 交互式确认
node scripts/rm.mjs <id> --force                 # 直接删除
```

### 6. 时间线记录

```bash
node scripts/journal.mjs <id> "今天看了第二节"           # 添加记录
node scripts/journal.mjs <id> "今天看了第二节" --icon "📺"
node scripts/journal.mjs <id> --list                    # 查看时间线
```

### 7. 重建前端

```bash
node scripts/build.mjs                           # 生成 dist/index.html
node scripts/build.mjs --watch                   # 监听 DB 变化自动重建
```

---

## 领域约定

### ID 命名规则
- 由 `add.mjs` 自动生成：标题小写 + 连字符
- 例如："Bili SyncPlay" → `bili-syncplay`

### 标签规范
- 中文标签，2-4 个为宜
- 用","分隔（支持中文逗号）
- 统一同一概念的标签名（不要"工具"和"Tools"并存）

### 状态机
```
收藏待研究 ──→ 研究中 ──→ 已看
                  │            │
                  └──→ 搁置    └──→ 已归档
```
- **收藏待研究**: 刚收进来，还没看
- **研究中**: 正在看/试用
- **已看**: 看完了
- **搁置**: 暂时不打算继续了
- **已归档**: 已处理完成

### Rating
0=未评分, 1-5=评分。>0 的在前端优先展示。

---

## AI 工作流示例

### 场景 1：用户说"收藏这个链接"

```
用户: 收藏这个 https://github.com/vercel/ai
AI:
  1. 执行: node scripts/add.mjs <url> --json --no-interactive
  2. 解析 JSON，查看自动抓取的标题/描述/stats
  3. 如果缺少标签/笔记，主动问用户补全
  4. 执行: node scripts/build.mjs（重建前端）
```

### 场景 2：用户说"看看我有什么收藏"

```
AI:
  1. 执行: node scripts/list.mjs --json
  2. 按标签/来源/状态整理展示给用户
```

### 场景 3：用户说"这个我看过了"

```
用户: bili-syncplay 我看过了
AI:
  1. 执行: node scripts/edit.mjs bili-syncplay --status "已看" --json
  2. 执行: node scripts/journal.mjs bili-syncplay "已看完" --icon "✅"
  3. 执行: node scripts/build.mjs
```

### 场景 4：用户说"帮我整理收藏"

```
AI:
  1. 执行: node scripts/list.mjs --status "收藏待研究" --json
  2. 对长期未动的项目建议状态变更
  3. 发现 tag 冗余: "你有'AI'和'Ai'两个标签，要不要统一？"
```

---

## 注意事项

1. **工作目录**: 所有命令在 `workspace/favorite/` 下执行
2. **--json 是 AI 的默认输出格式** — 优先使用
3. **交互模式禁止**: AI 调用时始终使用 `--no-interactive` 或参数驱动，避免阻塞等待
4. **数据变更后执行 `node scripts/build.mjs`** — 保持前端同步
5. **DB 位置**: `favorite/data.db`，SQLite 格式，可用任何 SQLite 工具直接查看
