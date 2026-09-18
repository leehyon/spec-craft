# SpecCraft

基于 Remix 全栈框架与 LLM 构建的 **ASPICE 4.0 汽车需求工程工具**。将客户的自然语言需求文档（PDF / 纯文本）沿 ASPICE 需求链逐层结构化：**客户需求 CRS → 系统需求 SRS → 软件需求 SWRS → 测试用例 TestCase**，并自动生成**双向追溯矩阵**，全程 AI 审计留痕。

界面采用暖纸（Ivory & Warm Paper）色调、中西文混排字体（Noto Serif SC / Newsreader / JetBrains Mono）。

---

## 目录

- [核心功能](#核心功能)
- [ASPICE 需求链](#aspice-需求链)
- [系统架构](#系统架构)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [数据库重置](#数据库重置)
- [环境变量配置](#环境变量配置)
- [使用指南](#使用指南)
- [常见问题](#常见问题)
- [开源协议](#开源协议)

---

## 核心功能

- 🔐 **用户身份认证**：Cookie Session + Bcrypt，注册 / 登录 / 密码重置（Nodemailer 投递重置 Token）。
- 📁 **多工程工作台**：多项目隔离管理；支持**公共项目**（任何人可浏览，仅作者可编辑）与 **Fork**（复制到自己空间独立演进）。
- 📄 **客户需求录入**：手动粘贴，或上传 **PDF / TXT / MD** 自动提取文本（magic-bytes 校验、5MB 上限、50K 字符截断）；内置 **AI 润色**（32K 字符上限）。
- ✦ **AI 结构化提取**：一段需求文档 → 结构化 CRS 条目（shall 语句、Domain 分类、优先级、来源追溯、缺失信息标记 OI）。
- ⚡ **层级派生**：CRS → SRS → SWRS → TestCase 逐层 AI 派生，每层条目需人工 **Accept** 后才作为下一层的输入。
- 🔗 **追溯矩阵**：4 列对齐展示 CRS→SRS→SWRS→TC 链路，自动统计孤儿条目缺口（ASPICE 评估硬性证据）。
- 🐞 **开放问题（OpenIssue）**：AI 提取时自动标记信息缺失（OI-xxxx），也可手动创建，支持 Resolve / Reopen。
- 🗑 **项目删除**：owner 专属，弹窗二次确认 + 输入完整项目名防误删，事务级级联清理 7 张子表。
- ⚡ **并发与幂等保护**：前端按钮锁定 + 服务端 30s 幂等槽（执行完立即释放，失败不占用窗口），防止重复扣费。

## ASPICE 需求链

```text
客户需求文档 (PDF/TXT/粘贴)
      │  AI 提取
      ▼
01 CRS 客户需求 ──Accept──►  02 SRS 系统需求 ──Accept──►  03 SWRS 软件需求 ──Accept──►  04 TC 测试用例
      │                          │                            │
      └──────────── 05 追溯矩阵（自动统计孤儿缺口）────────────┘
                        06 开放问题 OpenIssue（AI 标记 + 手动创建）
```

- **每层条目**：refId（项目内独立序列，如各自从 CRS-0001 起）、shall 语句、Domain、优先级、状态（Draft / Accepted / Rejected / Needs Clarification）。
- **人工卡点**：AI 只生成 Draft，用户 Accept 后才进入下一层派生输入。
- **AI 审计**：每次 LLM 调用写一条 `AiRun`（输入快照、模型名、状态、失败诊断），可追溯。
- **refId 复合唯一**（projectId + refId）：多个项目可各自拥有 CRS-0001，并发提取带 P2002 自动重试。

## 系统架构

```mermaid
graph TD
    subgraph Client["前端客户端"]
        UI["React 18 + Tailwind CSS"]
        Tabs["6 Tab 工作区<br/>(CRS / SRS / SWRS / TC / 追溯矩阵 / OI)"]
    end

    subgraph Server["Remix 全栈服务端"]
        Router["Loaders / Actions"]
        Auth["认证与权限<br/>(requireProjectAccess: owner/viewer)"]
        AspipeAPI["ASPICE API<br/>(extract-crs / derive-srs / derive-swrs / generate-tests)"]
        LLM["LLM 封装层<br/>(JSON 解析容错 + AiRun 审计 + refId 重试)"]
        Idem["幂等槽 (claimSlot / releaseSlot)"]
    end

    subgraph Data["数据持久层"]
        DB[("SQLite (Prisma)<br/>Project / CrsItem / SrsItem /<br/>SwrsItem / TestCase / OpenIssue / AiRun")]
    end

    subgraph Ext["外部服务"]
        AI["OpenAI 兼容 API<br/>(DeepSeek / GLM / Kimi / OpenAI)"]
        SMTP["SMTP 邮件"]
    end

    UI --> Router
    Router --> Auth --> DB
    Router --> Idem
    Router --> AspipeAPI --> LLM --> AI
    AspipeAPI --> DB
    Auth --> SMTP
```

## 技术栈

| 领域 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **全栈框架** | [Remix](https://remix.run/) v2 + React 18 | SSR、路由级 Loader / Action、Fetcher 局部提交 |
| **构建管线** | [Vite](https://vitejs.dev/) v6 | HMR 与轻量生产打包 |
| **样式** | Tailwind CSS | 暖纸主题定制调色板 |
| **数据持久化** | [Prisma](https://www.prisma.io/) v6 + SQLite | 7 张业务表，事务级级联删除（60s 超时） |
| **安全认证** | bcryptjs + Remix Cookie Session | 密码加盐哈希、项目级 ACL |
| **AI 接入** | [OpenAI SDK](https://github.com/openai/openai-node) | 统一 Chat Completions 协议，任意兼容服务商 |
| **PDF 提取** | [unpdf](https://github.com/unjs/unpdf) (PDF.js v4) | 服务端文本提取，magic-bytes 类型校验 |
| **邮件** | Nodemailer | 密码重置投递 |

## 项目结构

```text
auto-spec/
├── app/
│   ├── components/
│   │   ├── RequirementTable.tsx   # 通用需求表格（4 层复用，inline 编辑 + Accept/Reject）
│   │   ├── Card.tsx               # 卡片（支持 titleId 锚点）
│   │   └── FileDropZone.tsx       # PDF 上传提取
│   ├── routes/
│   │   ├── projects.$projectId.tsx        # 工程母版（6 Tab + 统计条 + 删除）
│   │   ├── projects.$projectId._index.tsx # 01 CRS：文档录入 / PDF 上传 / AI 润色 / 提取
│   │   ├── projects.$projectId.srs.tsx    # 02 SRS 派生
│   │   ├── projects.$projectId.swrs.tsx   # 03 SWRS 派生
│   │   ├── projects.$projectId.tests.tsx  # 04 测试用例生成
│   │   ├── projects.$projectId.traceability.tsx # 05 追溯矩阵
│   │   ├── projects.$projectId.issues.tsx # 06 开放问题
│   │   ├── api.aspice.extract-crs.ts      # ASPICE API × 4（均带三层 try/catch）
│   │   ├── api.aspice.derive-srs.ts
│   │   ├── api.aspice.derive-swrs.ts
│   │   ├── api.aspice.generate-tests.ts
│   │   └── api.polish-requirement.ts      # AI 润色
│   └── utils/
│       ├── aspine/…                       # prompts（4 个 system prompt）+ llm.server（JSON 容错 / refId 重试 / AiRun）
│       ├── openai.server.ts               # LLM 统一调用（reasoning 控制 + 空响应诊断）
│       ├── auth.server.ts                 # requireProjectAccess（read/write/fork 权限矩阵）
│       ├── idempotency.server.ts          # claimSlot / releaseSlot
│       └── file-extract.server.ts         # PDF/TXT/MD 提取
├── prisma/
│   ├── schema.prisma                      # 7 张表 + 复合唯一约束
│   └── migrations/
└── .env.example
```

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env
#    编辑 .env：填 OPENAI_API_KEY / OPENAI_BASE_URL / AI_MODEL / SESSION_SECRET

# 3. 初始化数据库
npx prisma generate
npx prisma migrate dev

# 4. 启动
npm run dev
# 浏览器打开 http://localhost:5173
```

## 数据库重置

按破坏性从小到大三种方式：

### 方式一：清空全部数据，保留表结构（最常用）

```bash
npx prisma migrate reset --force
```

Prisma 官方命令：删库 → 重放所有 migration →（可选）跑 seed。用户、项目、CRS/SRS/SWRS/TC 全部清空，表结构完整保留，与迁移状态严格一致。reset 后重新注册账号即可，`.env` 中的 API 配置不受影响。

### 方式二：只清业务数据，保留用户账号

```bash
sqlite3 prisma/dev.db "DELETE FROM CrsItem; DELETE FROM SrsItem; DELETE FROM SwrsItem; \
DELETE FROM TestCase; DELETE FROM OpenIssue; DELETE FROM AiRun; \
DELETE FROM ProjectViewer; DELETE FROM Project;"
```

适合保留登录账号、只清测试项目数据的场景。注意先删子表再删 `Project`（虽有外键级联，显式按序删除更稳）。

### 方式三：彻底从零重建（含迁移历史）

```bash
rm prisma/dev.db prisma/dev.db-journal
npx prisma migrate deploy
npx prisma generate
```

适合验证 migration 链在全新环境能否跑通（如新同事 clone 项目后首次初始化）。

> **日常开发建议**：清测试数据优先用方式一，它和 Prisma 迁移状态保持同步，不会出现「migration 记录说有表但库里没有」的漂移问题。

## 环境变量配置

```bash
DATABASE_URL="file:./dev.db"
SESSION_SECRET="change-this-to-a-strong-random-string"
APP_URL="http://localhost:5173"

# AI（必填三项）
OPENAI_API_KEY=sk-***
OPENAI_BASE_URL=https://api.deepseek.com   # 留空走 OpenAI 官方
AI_MODEL=deepseek-chat                     # 必填，无默认值

# AI 思考模式控制（可选）
AI_REASONING_EFFORT="low"                  # low/medium/high；"off" 不传该字段
# AI_EXTRA_BODY='{"thinking": {"type": "disabled"}}'  # vendor-specific 参数注入

# SMTP（密码重置邮件，可选）
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-app-password"
```

### AI Provider 速查

| 服务商 | `OPENAI_BASE_URL` | 推荐 `AI_MODEL` |
| :--- | :--- | :--- |
| **DeepSeek**（国内首选） | `https://api.deepseek.com` | `deepseek-chat` |
| **智谱 GLM** | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.6` |
| **月之暗面 Kimi** | `https://api.moonshot.cn/v1` | `moonshot-v1-128k` |
| **阿里云通义千问** | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| **OpenAI 官方** | （留空） | `gpt-4o` |

**关于 reasoning / thinking 模式**：DeepSeek V4 / Kimi K3 / GLM-5 默认开启思考，可能把 `max_tokens` 全花在 `reasoning_content` 上导致正文为空。本项目做了三层防护：

1. `AI_REASONING_EFFORT="low"`（默认）—— OpenAI 标准 `reasoning_effort` 字段；
2. system prompt 末尾强制指令 —— "禁止 reasoning，第一字符必须是 `[` 或 `{`"；
3. `max_tokens: 32K`（ASPICE 调用）给足输出预算。

仍遇到 `模型把输出预算全部花在 reasoning 上` 时：缩短输入（建议 ≤ 8K 字符），或用 `AI_EXTRA_BODY` 强制关闭（示例见上）。

## 使用指南

1. **注册登录** → 进入项目控制台。
2. **新建工程** → 输入名称与简述。
3. **录入客户需求**（01 CRS Tab）：
   - 直接在文本框粘贴；或点「📄 上传 PDF / TXT」自动提取到文本框；
   - 可选「✦ AI 润色」整理语言（≤ 32K 字符）；
   - 点「✦ 提取 CRS →」—— **直接使用文本框当前内容**，无需先保存。
4. **审阅 CRS**：双击单元格可 inline 编辑；逐条「✓ Accept」或「✕ Reject」。
5. **逐层派生**：切到 02 SRS Tab →「⚡ 从 CRS 派生 SRS」→ 审阅 Accept → 03 SWRS → 04 TC，重复此过程。
6. **查追溯矩阵**（05）：自动按 CRS 分组展示全链路，顶部汇总孤儿缺口（无父项的条目）。
7. **处理开放问题**（06）：AI 标记的 OI 条目 + 手动创建，Resolve / Reopen。
8. **删除项目**：头部「🗑 删除」（仅 owner 可见）→ 弹窗输入完整项目名确认 → 级联清除全部数据。

## 常见问题

### 1. `npm run dev` 报错 `'remix' 不是内部或外部命令`
重新 `npm install`，确认 Node.js ≥ 20。

### 2. Prisma 报错 / 缺表
确认执行过 `npx prisma generate` 与 `npx prisma migrate dev`。

### 3. 提取 CRS 报「AI 提取失败：LLM 输出无法解析为 JSON 数组」
解析器已做多级容错（剥离 markdown 代码块、自然语言前言、`{items: [...]}` 包裹）。报错信息会附 LLM 原文前 500 字符便于排查。若频繁出现，换非 thinking 模型或缩短输入。

### 4. 「操作过于频繁，请稍候 30 秒后再试」
服务端幂等槽保护（防重复扣费）。执行完成（无论成功失败）槽会立即释放，只有真正并发请求会被拦。若按钮显示"提取中/派生中"期间请等待完成。

### 5. `database is locked`（SQLite）
SQLite 单写者。开发时若有其他进程（脚本、DB 工具）持有长事务会阻塞写入。关闭其他连接即可；Prisma 事务超时已调至 60s。

### 6. 删除项目时 Socket timeout
大量子条目级联删除超出事务窗口。已通过显式 `deleteMany` 序列 + 60s 事务超时缓解；数据量极大时分批删除。

## 开源协议

MIT
