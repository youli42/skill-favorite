---
name: favorites-manager
description: "Manage the user's favorite/bookmark collection system. Use when the user says things like '收藏这个', '看看有什么收藏', '帮我整理收藏', or any request involving saving, viewing, searching, editing, or organizing bookmarks/links. Triggers: '收藏', 'bookmark', 'favorite', '收藏夹', '添加链接', '保存链接', '整理收藏'."
---

# Favorites Manager — AI 收藏管理系统

基于 SQLite + Node.js CLI。位于 `workspace/favorite/`。

## ID 体系

```
items.id: INTEGER PRIMARY KEY AUTOINCREMENT（1, 2, 3...）
items.slug: TEXT UNIQUE（可选可读别名，如 "bili-syncplay"）
```

**所有命令同时支持数字 ID 和 slug 查找**。AI 通过 `--json` 获取 ID 后，后续操作直接用数字：

```
list.mjs --json → [{id: 42, slug: "bili-syncplay", ...}]
show.mjs 42     ✔  或  show.mjs bili-syncplay  ✔
edit.mjs 42     ✔
link.mjs add 42 43  ✔
```

## 核心命令

所有命令在 `workspace/favorite/` 下执行。AI 调用时始终加 `--json --no-interactive`。

### 添加收藏

```bash
node scripts/add.mjs <url> --json --no-interactive
# 可选：--title --tags --notes --status
```

### 查询操作

```bash
node scripts/list.mjs [--tag 工具] [--source B站] [--status 收藏待研究] [--search 关键词] --json
node scripts/show.mjs <id> --json
```

### 编辑操作

```bash
node scripts/edit.mjs <id> --status "已看" --json               # 单条
node scripts/edit.mjs --all --status "已看" --json               # 批量全部
node scripts/edit.mjs --tag 工具 --add-tag "AI" --json           # 按筛选批量
```

### 其他

```bash
node scripts/rm.mjs <id> --force
node scripts/journal.mjs <id> "内容" --icon "📺"
node scripts/link.mjs add <idA> <idB> --relation "相关"          # 添加关联
node scripts/link.mjs list <id>
node scripts/tags.mjs prune                                       # 清理孤儿标签
node scripts/build.mjs                                            # 重建前端
```

## 平台获取详情

add.mjs 自动检测 URL 来源，各平台细节见子文件。

| 来源 | 文件 | 依赖 |
|------|------|------|
| B站 | [`bilibili.md`](bilibili.md) | 公共 API |
| GitHub | [`github.md`](github.md) | 公共 API |
| 知乎 | [`zhihu.md`](zhihu.md) | 需 Cookie |
| 其他网页 | [`web.md`](web.md) | 仅取 title |

## 工作流

```
用户分享链接 → add.mjs → fetcher 尝试获取元数据
  ├─ 成功 → 写入完整信息 → 问标签 → build
  └─ 失败 → 静默降级 → 告知用户 → build
```

## 领域约定

- **ID**: 自增数字，AI 操作标准
- **slug**: 从标题自动生成，最长 30 字符，可选别名
- **标签**: 中文，2-4 个，逗号分隔
- **状态机**: 收藏待研究 → 研究中 → 已看 / 搁置 / 已归档
