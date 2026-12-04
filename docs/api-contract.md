# 后端 API 契约（v1）

本文件是前端实现所遵循的接口契约快照，由协调方统一制定。前端不得擅自扩展或修改字段；如契约需要变更，应先同步后端与前端。

## 通用约定

- 基础路径：`/api/v1`
- 鉴权：除登录/注册外的接口均需 `Authorization: Bearer <JWT>`
- 请求/响应：`application/json`（文件上传为 `multipart/form-data`，流式对话为 `text/event-stream`）
- 列表响应统一为：

```json
{ "items": [] }
```

- 统一错误体（非 2xx）：

```json
{
  "error": {
    "code": "document_not_found",
    "message": "文档不存在"
  }
}
```

- ID：Go 后端可能使用整型主键，前端类型统一声明为 `string | number`，并在 URL 中转为字符串。

## 鉴权

### POST /auth/register

请求：

```json
{
  "username": "alice",
  "password": "secret123",
  "display_name": "Alice"
}
```

响应体契约未明确规定；前端注册成功后会立即调用登录接口。建议返回 `2xx` 与可选提示信息。

### POST /auth/login

请求：

```json
{
  "username": "alice",
  "password": "secret123"
}
```

响应：

```json
{
  "token": "<jwt>",
  "user": {
    "id": 1,
    "username": "alice",
    "display_name": "Alice"
  }
}
```

> `user` 的完整字段由后端用户模型决定；前端使用 `id`、`username`、`display_name`，`created_at` 可选。

### GET /auth/me

响应：当前用户对象（字段同上）。

## 知识库

### GET /knowledge-bases

响应：

```json
{
  "items": [
    {
      "id": 1,
      "name": "产品手册",
      "description": "面向客服的产品知识",
      "doc_count": 3,
      "created_at": "2026-01-01T08:00:00Z"
    }
  ]
}
```

### POST /knowledge-bases

请求：

```json
{ "name": "产品手册", "description": "面向客服的产品知识" }
```

响应：创建后的知识库对象。

### GET /knowledge-bases/{id}

响应：知识库对象。

### PUT /knowledge-bases/{id}

请求：

```json
{ "name": "产品手册（新版）", "description": "更新后的描述" }
```

响应：更新后的知识库对象。

### DELETE /knowledge-bases/{id}

响应：`2xx`，无约定响应体。

## 文档

### POST /knowledge-bases/{id}/documents

- `Content-Type: multipart/form-data`
- 文件字段名固定为 `file`

响应：上传后的文档对象（建议包含 `id`、`filename`、`size_bytes`、`status` 等字段）。

### GET /knowledge-bases/{id}/documents

响应：

```json
{
  "items": [
    {
      "id": 11,
      "filename": "员工手册.pdf",
      "size_bytes": 204800,
      "status": "parsing",
      "error_message": null,
      "created_at": "2026-01-01T08:05:00Z"
    }
  ]
}
```

### GET /documents/{id}

响应：单个文档对象。

### DELETE /documents/{id}

响应：`2xx`，无约定响应体。

### 文档状态

| 状态 | 含义 | 前端处理 |
| --- | --- | --- |
| `pending` | 已上传，等待处理 | 显示「等待解析」，参与轮询 |
| `parsing` | 解析中 | 显示「解析中」，参与轮询 |
| `chunking` | 分块中 | 显示「分块中」，参与轮询 |
| `embedding` | 向量化中 | 显示「向量化中」，参与轮询 |
| `ready` | 可检索 | 显示「已就绪」，停止轮询 |
| `failed` | 处理失败 | 显示「解析失败」，展示 `error_message` |

> 详情页在存在 `pending/parsing/chunking/embedding` 文档时每 3 秒静默轮询一次文档列表；全部进入 `ready/failed` 或离开页面后停止。

## 检索

### POST /knowledge-bases/{id}/search

请求：

```json
{ "query": "如何申请报销？", "top_k": 5 }
```

响应：

```json
{
  "items": [
    {
      "chunk_id": "chunk-12",
      "document_id": 11,
      "document_name": "员工手册.pdf",
      "page": 3,
      "content": "员工可在费用发生后 30 日内提交报销申请……",
      "score": 0.82
    }
  ]
}
```

- `page`：1 基页码；当文档没有页码信息（例如 Markdown / TXT）时为 JSON `null`，前端展示为「无页码」。
- `score` 推荐为 `0~1` 的相关度；前端同时兼容 `0~100` 的百分数表示。
- 关键词检索为 OR 语义：多词查询只要命中任一关键词即可召回，不会因部分词未命中而漏召回。

## 对话

### POST /chat/sessions

请求：

```json
{ "knowledge_base_id": 1, "title": "新对话" }
```

响应：创建后的会话对象：

```json
{
  "id": 100,
  "knowledge_base_id": 1,
  "title": "新对话",
  "created_at": "2026-01-01T09:00:00Z"
}
```

### GET /chat/sessions?knowledge_base_id={id}

响应（统一列表约定）：

```json
{
  "items": [
    {
      "id": 100,
      "knowledge_base_id": 1,
      "title": "新对话",
      "created_at": "2026-01-01T09:00:00Z"
    }
  ]
}
```

### GET /chat/sessions/{id}/messages

响应：

```json
{
  "items": [
    {
      "id": 1000,
      "role": "assistant",
      "content": "根据员工手册，报销需在 30 日内提交。",
      "citations": [
        {
          "document_id": 11,
          "document_name": "员工手册.pdf",
          "chunk_id": "chunk-12",
          "page": 3,
          "snippet": "员工可在费用发生后 30 日内提交报销申请……",
          "score": 0.82
        }
      ],
      "created_at": "2026-01-01T09:00:05Z"
    }
  ]
}
```

- `role` 取值：`user` | `assistant` | `system`
- `citations` 为引用数组；后端若返回 JSON 字符串，前端也会兼容解析。
- `citations[].page`：1 基页码；文档无页码信息（例如 Markdown / TXT）时为 JSON `null`，前端展示为「无页码」。

### POST /chat/sessions/{id}/messages

请求：

```json
{ "content": "报销期限是多久？" }
```

响应：`Content-Type: text/event-stream`。客户端使用 `fetch` + `ReadableStream` 解析，逐事件处理：

| 事件名 | data |
| --- | --- |
| `delta` | `{"content":"..."}` 增量文本 |
| `citations` | `{"citations":[{document_id,document_name,chunk_id,page,snippet,score}]}`，`page` 可为 `null` |
| `done` | `{"message_id":1234}` 生成结束 |
| `error` | `{"message":"..."}` 生成失败 |

示例：

```text
event: delta
data: {"content":"根据员工手册，"}

event: delta
data: {"content":"报销需在费用发生后 30 日内提交。"}

event: citations
data: {"citations":[{"document_id":11,"document_name":"员工手册.pdf","chunk_id":"chunk-12","page":3,"snippet":"员工可在费用发生后 30 日内提交报销申请……","score":0.82}]}

event: done
data: {"message_id":1000}
```

前端行为：

- 收到 `delta` 立即追加到当前 assistant 消息（打字机效果）。
- 收到 `citations` 后展示可展开的引用卡片（文档名、页码、片段、分数）。
- 收到 `done` 结束流式状态，并用 `message_id` 替换本地临时 ID。
- 收到 `error` 或非 2xx 时展示错误信息；若已有部分内容则保留并在末尾标注中断。
- 用户在生成过程中点击「停止」会中止 `fetch`（`AbortController`），已生成内容保留。

## Grafana 面板配置（前端映射）

后端在 `/api/v1/knowledge-bases/{id}` 下提供 Grafana 面板配置接口，前端在知识库详情页
「Grafana 监控」区块使用。完整字段定义见 `ai-knowledge-server/docs/api-contract.md`
的「Grafana 面板配置」章节，这里只列前端用法。

| 前端方法 | 后端接口 | 用途 |
| --- | --- | --- |
| `grafanaTargets(id)` | `GET /grafana-targets` | 别名列表（含 `editable`） |
| `createGrafanaTarget` / `updateGrafanaTarget` | `POST` / `PUT` | 新建 / 编辑别名 |
| `removeGrafanaTarget` | `DELETE /grafana-targets/{alias}` | 删除别名（预置别名禁用） |
| `testGrafanaTarget` | `POST /grafana-targets/test` | 试取数，展示字段/值/时间 |
| `listGrafanaPanels` | `POST /grafana-targets/panels` | 按看板 URL 列出可选面板 |
| `grafanaMiniDashboards` 及 CRUD | `/grafana-mini-dashboards` | 精简看板管理 |

两条前端侧的约定：

- 别名格式校验使用 `src/utils/grafana.ts` 的 `grafanaAliasPattern`，
  与后端规则一致（字母/数字开头，允许 `_`、`-`，最长 64）。
- 对话页支持路由参数 `?grafana=<别名>&window=<窗口>` 预填 `/grafana` 命令，
  窗口只接受 `15m` / `1h` / `6h` / `24h`；填充后会立即清除这两个参数。

## 前端文件映射

| 契约模块 | 前端实现 |
| --- | --- |
| 通用 HTTP、错误解包、token 注入 | `src/api/http.ts` |
| 鉴权 | `src/api/auth.ts`、`src/stores/auth.ts` |
| 知识库 / 检索 | `src/api/knowledgeBase.ts` |
| 文档 | `src/api/document.ts` |
| 对话与 SSE | `src/api/chat.ts`、`src/utils/sse.ts`、`src/stores/chat.ts` |
| 类型定义 | `src/types/*.ts` |
