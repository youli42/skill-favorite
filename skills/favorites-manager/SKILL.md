---
name: favorites-manager
description: "Manage the user's favorite/bookmark collection system. Use when the user says things like '收藏这个', '看看有什么收藏', '帮我整理收藏', or any request involving saving, viewing, searching, editing, or organizing bookmarks/links. Triggers: '收藏', 'bookmark', 'favorite', '收藏夹', '添加链接', '保存链接', '整理收藏'."
---

# Favorites Manager — AI 收藏管理系统

基于 SQLite + Node.js CLI。位于 `workspace/favorite/`。

## 核心命令

所有命令在 `workspace/favorite/` 下执行。AI 调用时始终加 `--json --no-interactive`。

### 添加收藏

```bash
node scripts/add.mjs <url> --json --no-interactive
```

可选：`--title` `--tags` `--notes` `--status`

### 其他操作

```bash
node scripts/list.mjs [--tag 工具] [--source B站] [--status 收藏待研究] [--search 关键词] --json
node scripts/show.mjs <id> --json
node scripts/edit.mjs <id> --status "已看" --json               # 单条编辑
node scripts/edit.mjs --all --status "已看" --json               # 批量编辑全部
node scripts/edit.mjs --tag 工具 --add-tag "AI" --json           # 按筛选批量编辑
node scripts/rm.mjs <id> --force
node scripts/journal.mjs <id> "内容" --icon "📺"
node scripts/link.mjs add <idA> <idB> --relation "相关"          # 添加关联
node scripts/link.mjs list <id>                                   # 查看关联
node scripts/build.mjs                                            # 数据变更后执行
node scripts/export.mjs --format json
```

## 平台获取详情

add.mjs 自动检测 URL 来源，调用对应 fetcher。各平台细节见：

| 来源 | 文件 | 依赖 |
|------|------|------|
| B站 | [`bilibili.md`](bilibili.md) | 公共 API，无 Cookie |
| GitHub | [`github.md`](github.md) | 公共 API，无 Cookie |
| 知乎 | [`zhihu.md`](zhihu.md) | 需 Cookie，有降级 |
| 其他网页 | [`web.md`](web.md) | 仅取 title，有兜底 |

## 工作流

```
用户分享链接 → add.mjs → fetcher 尝试获取元数据
  ├─ 成功 → 写入完整信息 → 问标签 → build
  └─ 失败 → 静默降级，写入基础信息 → 告知用户 → build
```

## 领域约定

- **ID**: 标题小写+连字符，自动生成
- **标签**: 中文，2-4 个，逗号分隔
- **状态机**: 收藏待研究 → 研究中 → 已看 / 搁置 / 已归档
