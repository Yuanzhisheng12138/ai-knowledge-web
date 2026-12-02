# AI 知识库 Web

基于 Vue 3 的前端应用，覆盖知识库管理、文档上传与解析状态、检索测试，以及带引用溯源的流式 AI 对话。后端按统一的 `/api/v1` 契约提供能力（Go 实现），详细接口见 [docs/api-contract.md](docs/api-contract.md)。

## 技术栈

- Vue 3.5 + TypeScript 5 + Vite 5
- Element Plus 2（默认主题，中文界面）
- Pinia 2 + Vue Router 4
- Axios（REST）+ fetch / ReadableStream（SSE）

> 构建环境要求 Node.js ≥ 18.18（本地验证使用 Node 18.20.8 与 pnpm 10.11.0），因此固定 Vite 5.x。

## 功能页面

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `/login` | 登录 / 注册 | 登录、注册切换；成功后写入 token 并跳转 |
| `/knowledge-bases` | 知识库列表 | 列表、新建、删除，快速进入对话/检索 |
| `/knowledge-bases/:id` | 知识库详情 | 编辑知识库、拖拽上传（PDF/Word/Excel/CSV/Markdown/TXT）、文档列表与解析状态轮询、删除 |
| `/chat`、`/chat/:sessionId` | AI 对话 | 会话列表、SSE 打字机增量、停止生成、引用展开、**粘贴/上传监控截图与面板链接** |
| `/search` | 检索测试 | 选择知识库、`top_k`、命中片段与相关度分数 |
| `/settings` | 设置 | 账号信息与模型配置只读占位（接口待接入） |

除 `/login` 外的路由都要求登录；未登录访问会重定向并携带 `redirect` 参数。

## 观测证据（对话附件）

对话页输入框支持三种方式附带观测证据，最多 3 个：

1. **Ctrl+V 粘贴截图**（售后最常用路径）
2. **拖拽图片到输入框**
3. **点击「上传截图」选择文件**，或用「粘贴 Grafana 面板链接」登记链接

约束与行为：

- 仅接受 PNG / JPEG / WebP / GIF，单张 ≤ 8 MB；
- 发送后服务端调用视觉模型把截图解析成结构化事实，前端在用户消息下方展示
  「指标 / 异常区间 / 峰值 / 阈值 / 事实」，并在引用面板中以「观测证据 · 截图1」标注；
- 解析中、解析失败、未解析（链接默认不抓取）都会以标签形式明示，不会静默失败；
- 缩略图通过 `GET /api/v1/attachments/{id}/content` 带鉴权取回后转 object URL，
  token 不会出现在 URL 中；
- 相关实现：`src/components/AttachmentGallery.vue`、`src/views/ChatView.vue`、`src/api/chat.ts`。

## 目录结构

```text
.
├── src
│   ├── api/            # 类型化请求层：http / auth / knowledgeBase / document / chat(SSE)
│   ├── components/     # 布局、页头、空状态、文档状态标签、引用卡片
│   ├── router/         # 路由与登录守卫
│   ├── stores/         # Pinia：auth / knowledgeBase / chat
│   ├── types/          # 与后端契约一一对应的 TS 类型
│   ├── utils/          # 格式化、localStorage、SSE 解析、文档状态工具
│   ├── views/          # 登录、知识库列表/详情、对话、检索测试、设置、404
│   ├── styles/         # 全局样式与设计变量
│   ├── App.vue
│   ├── main.ts
│   └── env.d.ts
├── public/             # 静态资源（favicon）
├── docs/api-contract.md
├── .github/workflows/ci.yml
├── Dockerfile
├── nginx.conf
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量（可选，默认已指向 /api/v1）
cp .env.example .env

# 3. 启动开发服务器（默认 http://localhost:5173）
pnpm dev
```

开发服务器会把 `/api` 代理到 `http://localhost:8080`（见 `vite.config.ts`）。请先启动 Go 后端。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | 后端接口基础路径；生产环境通常保持同源相对路径，由 nginx 反向代理 |

Vite 环境变量在**构建时**注入，修改后需要重新构建。

## 脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务器 |
| `pnpm type-check` | `vue-tsc --noEmit` 类型检查 |
| `pnpm build` | 类型检查 + 生产构建，产物位于 `dist/` |
| `pnpm preview` | 本地预览生产构建 |

## 与后端契约的对应关系

| 模块 | 接口 | 前端文件 |
| --- | --- | --- |
| 鉴权 | `POST /auth/register`、`POST /auth/login`、`GET /auth/me` | `src/api/auth.ts`、`src/stores/auth.ts` |
| 知识库 | `GET/POST /knowledge-bases`、`GET/PUT/DELETE /knowledge-bases/{id}` | `src/api/knowledgeBase.ts` |
| 文档 | `POST/GET /knowledge-bases/{id}/documents`、`GET/DELETE /documents/{id}` | `src/api/document.ts`、`KnowledgeBaseDetailView` |
| 检索 | `POST /knowledge-bases/{id}/search` | `src/api/knowledgeBase.ts`、`SearchTestView` |
| 对话 | `POST/GET /chat/sessions`、`GET /chat/sessions/{id}/messages` | `src/api/chat.ts` |
| 流式消息 | `POST /chat/sessions/{id}/messages`（`text/event-stream`） | `src/api/chat.ts`、`src/utils/sse.ts`、`ChatView` |

- 鉴权：`Authorization: Bearer <token>`，token 同时持久化在 `localStorage` 与 Pinia。
- 统一错误体：`{"error":{"code":"...","message":"..."}}`，由 `src/api/http.ts` 解包为 `ApiError`。
- 401 处理：自动清理登录态并跳转登录页（登录/注册接口自身除外）。
- SSE 事件：`delta` / `citations` / `done` / `error`，使用 `fetch` + `ReadableStream` 自行解析（`EventSource` 不支持 POST）。`streamChatMessage` 提供 `onDelta` / `onCitations` / `onDone` / `onError` 回调，同时以 Promise reject 传递错误，便于视图层统一提示。

## 构建与部署

```bash
pnpm build
pnpm preview
```

### Docker

```bash
docker build -t ai-knowledge-web .

# 默认后端：http://server:8080（与 ai-knowledge-deploy 的 compose 服务名一致）
docker run --rm -p 8080:80 ai-knowledge-web

# 覆盖后端地址：只写 host:port，不要带协议
docker run --rm -p 8080:80 -e API_UPSTREAM=api.internal:8080 ai-knowledge-web
```

镜像为多阶段构建：Node 20 构建静态资源，nginx 托管 `dist/`，并配置 SPA history 回退。`nginx.conf` 是 nginx 配置模板，镜像启动时由官方 entrypoint 通过 `envsubst` 渲染：

- `API_UPSTREAM` 环境变量默认值为 `server:8080`（定义在 Dockerfile），模板会拼接为 `http://server:8080`，与 ai-knowledge-deploy 的 compose 服务名一致；也可在 compose 中通过 `environment: { API_UPSTREAM: server:8080 }` 覆盖。
- `/api/` 反代已按 SSE 要求关闭缓冲并延长超时。
- `resolver 127.0.0.11` 使用 Docker 内置 DNS；非 Docker / 非 compose 部署请同步调整 `resolver` 与 `API_UPSTREAM`。

## 质量与 CI

`.github/workflows/ci.yml` 在 push 到 `master` 与 PR 时执行：

```bash
pnpm install --frozen-lockfile
pnpm type-check
pnpm build
```

## 已知限制

- 「设置」页的模型配置为只读占位，后端尚未提供配置接口，页面不会发送写请求。
- 对话消息按纯文本渲染（保留换行），暂未接入 Markdown / 代码高亮。
- 文档上传一次一个文件；解析状态在有文档处于 `pending/parsing/chunking/embedding` 时每 3 秒轮询，离开页面即停止。
- 后端不可用时，各页面均提供错误提示与重试入口，不会白屏；但无法进行真实联调验证。