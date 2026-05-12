# GitHub — 获取详情

## URL 识别

- 包含 `github.com`
- 自动提取 `owner/repo`

## 自动获取字段

| 字段 | 来源 | 说明 |
|------|------|------|
| `title` | API | `owner/repo` |
| `creator` | API | 仓库所有者 |
| `description` | API | 仓库描述 |
| `github` | — | 仓库链接 |
| `stats_json` | API | `{stars, forks, license}` |

## 依赖

**无需 Token**。调用 `api.github.com` 公共接口（60 req/h 限制，个人够用）。

## 示例

```bash
node scripts/add.mjs "https://github.com/op7418/guizang-ppt-skill" --json --no-interactive
```
