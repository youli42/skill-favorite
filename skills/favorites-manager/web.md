# 通用网页 — 获取详情

## URL 识别

非 B站 / 非 GitHub / 非 知乎 的所有链接。

## 自动获取字段

| 字段 | 来源 | 说明 |
|------|------|------|
| `title` | HTML `<title>` 标签 | 仅此一项 |
| `source` | — | 固定为"网页" |

## 获取方式

`https.get` 请求页面，取 `<title>` 标签内容。8 秒超时。

## 标题兜底

如果取不到 title（超时/SSL错误/非HTML），自动从 URL 提取：
- `https://roastfish042.987408.xyz/test?_wv=1` → `"roastfish042.987408.xyz / test"`
- 来源标记改为"链接"

## 示例

```bash
node scripts/add.mjs "https://example.com" --json --no-interactive
```
