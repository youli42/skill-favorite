# 日志 — favorite

## 2026-05-11

- 📁 新建 favorite 文件夹
- 📥 已归档：Bili-SyncPlay、PPT-Skill

## 2026-05-11 (v2.0 升级)

- 🗄️ 从 markdown 文件夹升级为 SQLite 数据库架构
- 🏗️ 创建 `scripts/db.mjs` — 核心模块，含 FTS5 全文搜索
- 🏗️ 创建 `scripts/add.mjs` — 添加收藏，支持 B站/GitHub 自动抓取
- 🏗️ 创建 `scripts/list.mjs` / `show.mjs` / `edit.mjs` / `rm.mjs`
- 🏗️ 创建 `scripts/journal.mjs` — 时间线记录
- 🏗️ 创建 `scripts/build.mjs` — 生成静态前端 `dist/index.html`
- 🏗️ 创建 `scripts/export.mjs` — 导出 JSON/MD/CSV
- 🧠 创建 AI Skill: `favorites-manager`（位于 `/root/.agent/skills/`）
- 📝 创建 `log/` 目录记录项目决策
- ✅ 迁移 Bili-SyncPlay、AI-PPT-Skill 到数据库
