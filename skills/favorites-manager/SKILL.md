---
name: favorites-manager
description: "Manage the user's favorite/bookmark collection system. Use when the user says things like '收藏这个', '看看有什么收藏', '帮我整理收藏', or any request involving saving, viewing, searching, editing, or organizing bookmarks/links. This skill works with a SQLite-based CLI system at workspace/favorite/. Handles B站 videos, GitHub repos, Zhihu answers, and general web pages. Can auto-fetch metadata from URLs. Triggers: '收藏', 'bookmark', 'favorite', '收藏夹', '添加链接', '保存链接', '整理收藏'."
---

# Favorites Manager — AI 收藏管理系统

基于 SQLite 数据库 + Node.js CLI 的个人收藏管理系统。位于 `workspace/favorite/`。

## 核心理念

- **唯一数据源**: `data.db`（SQLite，WAL 模式）
- **操作接口**: `scripts/*.mjs`（所有脚本支持 `--json` 输出供 AI 解析）
- **可视化**: `node scripts/build.mjs` → 生成 `dist/index.html`
- **增量获取**: 添加链接时自动尝试抓取元数据，失败时降级记录原始内容

## 文件结构

```
favorite/
├── data.db              ← 数据库
├── scripts/
│   ├── add.mjs          ← 添加收藏（核心入口）
│   ├── list.mjs         ← 列表/筛选
│   ├── show.mjs         ← 查看详情
│   ├── edit.mjs         ← 编辑字段
│   ├── rm.mjs           ← 删除
│   ├── journal.mjs      ← 时间线记录
│   ├── build.mjs        ← 生成前端
│   ├── export.mjs       ← 导出备份
│   ├── db.mjs           ← 核心模块
│   └── fetchers/        ← 各平台抓取器
│       ├── bilibili.mjs ← B站（公共API，无需Cookie）
│       ├── github.mjs   ← GitHub（公共API，无需Cookie）
│       └── zhihu.mjs    ← 知乎（需要Cookie，从.env读取）
├── dist/index.html
└── skills/favorites-manager/SKILL.md
```

---

## 可用命令

所有命令在 `workspace/favorite/` 目录下执行。AI 调用时始终使用 `--json --no-interactive`。

### 添加收藏（核心入口）

```bash
node scripts/add.mjs <url> --json --no-interactive
```

add.mjs 会自动检测链接平台并进行增量获取：

| 来源 | 检测方式 | 自动获取 | 依赖 |
|------|---------|---------|------|
| B站 | `bilibili.com` / `b23.tv` | 标题、UP主、播放/点赞/硬币/收藏数、封面 | 公共API，无需Cookie |
| GitHub | `github.com` | 仓库名、作者、描述、star/fork/license | 公共API，无需Cookie |
| 知乎 | `zhihu.com` / `zhuanlan.zhihu.com` | 标题、作者、内容摘要、投票/评论数 | 需Cookie (`z_c0`等) |
| 其他网页 | 以上都不匹配 | 标题（从 HTML title 标签） | 无 |

**可选项：**
```bash
--title "自定义标题"     # 跳过自动抓取
--tags "UE5,Houdini"    # 直接指定标签
--notes "..."            # 笔记
--status "研究中"        # 设置状态
```

### 其他操作

```bash
node scripts/list.mjs [--tag 工具] [--source B站] [--status 收藏待研究] [--search 关键词] --json
node scripts/show.mjs <id> --json
node scripts/edit.mjs <id> --status "已看" --json
node scripts/rm.mjs <id> --force
node scripts/journal.mjs <id> "内容" --icon "📺"
node scripts/build.mjs
node scripts/export.mjs --format json
```

---

## 增量获取工作流（核心）

当用户分享一个链接时，AI 按以下流程操作：

### Step 1: 尝试自动抓取

```bash
node scripts/add.mjs <url> --json --no-interactive
```

add.mjs 内部流程：
1. 检测 URL 来源（B站/GitHub/知乎/网页）
2. 调用对应 fetcher 尝试获取元数据
3. 获取成功 → 完整写入数据库
4. 获取失败（超时/Cookie失效/被屏蔽）→ **静默降级**，不报错

### Step 2: 检查结果

```json
// 成功示例（知乎）
{
  "title": "面试过了一周，如何向hr 询问结果？",
  "creator": "无言的影子",
  "description": "面试过后...",
  "source": "知乎",
  "stats_json": "{\"votes\":114,\"comments\":23}"
}

// 降级示例（无Cookie）
{
  "title": "知乎回答 #2042973766",
  "creator": null,
  "source": "知乎"
}
```

### Step 3: 结果处理

| 返回结果 | AI 行为 |
|---------|---------|
| **有 title 和 description** | ✅ 告知用户已收藏+内容预览 |
| **仅有占位 title**（如"知乎回答 #xxx"） | 告知用户已收藏，内容暂不可获取（Cookie/网络问题） |
| **缺少标签** | 主动询问用户是否需要加标签 |

### Step 4: 重建前端

```bash
node scripts/build.mjs
```

---

## 领域约定

### ID 命名规则
- 由 `add.mjs` 自动生成：标题小写 + 连字符
- 例如："面试过了一周，如何向hr 询问结果？" → `面试过了一周-如何向hr-询问结果`

### 标签规范
- 中文标签，2-4 个为宜，用逗号分隔
- 统一同一概念的标签名（不要"工具"和"Tools"并存）

### 状态机
```
收藏待研究 ──→ 研究中 ──→ 已看
                  │            │
                  └──→ 搁置    └──→ 已归档
```

---

## AI 工作流示例

### 场景 1：收藏一个知乎链接（正常）

```
用户: 收藏这个 https://www.zhihu.com/question/477550829/answer/2042973766
AI:
  1. 执行: node scripts/add.mjs <url> --json --no-interactive
  2. 返回 JSON 包含完整标题/作者/内容摘要
  3. 向用户确认并问标签
  4. 执行: node scripts/build.mjs
```

### 场景 2：收藏一个知乎链接（Cookie失效）

```
用户: 收藏这个 https://www.zhihu.com/question/xxx/answer/xxx
AI:
  1. 执行: node scripts/add.mjs <url> --json --no-interactive
  2. 返回: { title: "知乎回答 #xxx", source: "知乎" }
  3. 告知用户: "已收藏链接，但当前Cookie无法获取知乎内容详情。
     你有空时可以更新一下Cookie。"
  4. 执行: node scripts/build.mjs
```

### 场景 3：用户分享一段内容（无链接）

```
用户: 我看到一个说法，说面试过了一周可以打电话问HR结果
AI:
  1. 判断没有 URL → 这是笔记/灵感
  2. 可以用 add.mjs 但需要 --title 参数
  3. 或者先记在 notes 里，等用户找到链接再更新
```

### 场景 4：收藏 B站/GitHub

```
用户: 收藏这个B站视频 https://www.bilibili.com/video/BV1vR5E6EEyy
AI:
  1. 执行: node scripts/add.mjs <url> --json --no-interactive
  2. 自动拿到标题/UP主/播放数据
  3. 问用户标签
```

---

## Cookie 说明

某些平台（知乎）需要登录 Cookie 才能获取内容。Cookie 存储在以下路径，按优先级读取：

1. 环境变量 `CN_ACCESS_COOKIE`
2. 环境变量 `CN_ACCESS_COOKIE_FILE` 指向的文件
3. 默认路径 `workspace/.env/cookie-zhihu`

Cookie 失效时 fetcher 自动降级，不影响收藏功能。更新 Cookie：

```bash
cat > /opencode/Claw/Jarvis/workspace/.env/cookie-zhihu
# （粘贴新 Cookie，Ctrl+D 保存）
```

---

## 注意事项

1. **工作目录**: 所有命令在 `workspace/favorite/` 下执行
2. **--json --no-interactive 是 AI 的默认参数** — 始终使用
3. **数据变更后执行 `node scripts/build.mjs`** — 保持前端同步
4. **增量获取失败不报错** — add.mjs 内部自动降级，不阻塞流程
