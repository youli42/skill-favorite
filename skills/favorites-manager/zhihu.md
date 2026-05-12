# 知乎 — 获取详情

## URL 识别

| 类型 | 格式 |
|------|------|
| 回答 | `zhihu.com/question/{qid}/answer/{aid}` |
| 问题 | `zhihu.com/question/{qid}` |
| 文章 | `zhuanlan.zhihu.com/p/{id}` |

## 自动获取字段（有 Cookie 时）

| 字段 | 说明 |
|------|------|
| `title` | 问题/文章标题 |
| `creator` | 作者名 |
| `description` | 内容摘要（500字） |
| `stats_json` | `{votes, comments, collected}` |

## Cookie 依赖

**需要登录 Cookie** 才能获取知乎内容详情。Cookie 文件位置（按优先级）：

1. 环境变量 `CN_ACCESS_COOKIE`（直接指定 Cookie 字符串）
2. 环境变量 `CN_ACCESS_COOKIE_FILE`（指向自定义 Cookie 文件）
3. **默认路径** `workspace/.env/cookie-zhihu`（推荐）

Cookie 文件格式为一行 Cookie 字符串，如：
```
d_c0=xxx; z_c0=xxx; __zse_ck=xxx; SESSIONID=xxx
```

更新 Cookie 命令：
```bash
cat > /opencode/Claw/Jarvis/workspace/.env/cookie-zhihu
# 粘贴新 Cookie，Ctrl+D 保存
```

> ⚠️ `workspace/.env/` 目录不在 git 中，Cookie 文件不会提交到仓库。

## 降级行为

**无 Cookie / Cookie 失效时**，add.mjs 自动降级：
- `source` 标记为"知乎"
- `title` 设为占位 `"知乎回答 #id"`
- 不影响收藏功能

## 示例

```bash
# 正常（有Cookie）
node scripts/add.mjs "https://www.zhihu.com/question/477550829/answer/2042973766" --json --no-interactive
# → 返回完整标题/作者/内容摘要

# 降级（无Cookie）
# → 返回 { title: "知乎回答 #2042973766", source: "知乎" }
# → 告知用户：已收藏，但当前无法获取详情
```
