import type { EntityId } from './common'

export type ChatRole = 'user' | 'assistant' | 'system'

export type CitationSourceType = 'document' | 'observation' | 'link'

export interface Citation {
  document_id: EntityId | null
  document_name: string
  chunk_id: EntityId | null
  /** 引用来源类型：文档片段 / 截图观测证据 / 面板链接。 */
  source_type?: CitationSourceType
  /** 观测证据对应的附件 id，用于取回原图。 */
  attachment_id?: string | null
  /** 观测证据的短标签，例如「截图1」。 */
  label?: string | null
  /** 1 基页码；文档无页码信息（如 Markdown/TXT）时为 null。 */
  page: number | null
  snippet: string
  score: number
}

/** 视觉模型从监控截图抽取出的结构化事实。 */
export interface ObservationEvidence {
  title: string
  chart_type: string
  metric: string
  units: string
  time_range: string
  anomaly_window: string
  peak_value: string
  threshold: string
  series: Array<{ name: string; points: string[] }>
  table: Array<Record<string, string>>
  facts: string[]
  promql: string
  notes: string
  source_url?: string
}

export type AttachmentOCRStatus = 'pending' | 'done' | 'failed' | 'skipped'

/** 用户消息附带的观测证据。 */
export interface ChatAttachment {
  id: string
  kind: 'image' | 'link'
  label: string
  filename: string
  mime_type: string
  source_url: string
  ocr_status: AttachmentOCRStatus
  ocr_model: string
  ocr_error: string
  evidence: ObservationEvidence | null
  /** 为 true 表示可通过 /attachments/{id}/content 取回原图。 */
  has_image: boolean
}

/** 发送消息时提交的附件（图片以 base64 内联，避免多一次上传状态）。 */
export interface SendMessageAttachment {
  kind: 'image' | 'link'
  filename?: string
  media_type?: string
  data_base64?: string
  url?: string
}

export interface ChatSession {
  id: EntityId
  knowledge_base_id: EntityId
  title: string
  created_at?: string
}

export interface CreateChatSessionPayload {
  knowledge_base_id: EntityId
  title: string
}

export interface ChatMessage {
  id: EntityId
  role: ChatRole
  content: string
  citations?: Citation[] | null
  attachments?: ChatAttachment[] | null
  created_at?: string
}

export interface SendMessagePayload {
  content: string
  attachments?: SendMessageAttachment[]
}

/* ---------- SSE 事件负载 ---------- */

export interface ChatDeltaPayload {
  content: string
}

export interface ChatCitationsPayload {
  citations: Citation[]
}

export interface ChatAttachmentsPayload {
  message_id: string
  attachments: ChatAttachment[]
}

export interface ChatDonePayload {
  message_id: string
}

export interface ChatErrorPayload {
  message: string
}
