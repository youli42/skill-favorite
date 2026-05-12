# B站 — 获取详情

## URL 识别

- 包含 `bilibili.com` 或 `b23.tv`
- 自动提取 `BV` 号

## 自动获取字段

| 字段 | 来源 | 说明 |
|------|------|------|
| `title` | API | 视频标题 |
| `creator` | API | UP主名称 |
| `description` | API | 视频简介 |
| `cover_url` | API | 封面图链接 |
| `stats_json` | API | `{plays, likes, coins, favs}` |

## 依赖

**无需 Cookie**。直接调用 `api.bilibili.com` 公共接口。

## 示例

```bash
node scripts/add.mjs "https://www.bilibili.com/video/BV1vR5E6EEyy" --json --no-interactive
```
