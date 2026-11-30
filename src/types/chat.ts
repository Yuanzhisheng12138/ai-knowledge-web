import type { EntityId } from './common'

export type ChatRole = 'user' | 'assistant' | 'system'

export interface Citation {
  document_id: EntityId
  document_name: string
  chunk_id: EntityId
  page: number
  snippet: string
  score: number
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
  created_at?: string
}

export interface SendMessagePayload {
  content: string
}

/* ---------- SSE 事件负载 ---------- */

export interface ChatDeltaPayload {
  content: string
}

export interface ChatCitationsPayload {
  citations: Citation[]
}

export interface ChatDonePayload {
  message_id: string
}

export interface ChatErrorPayload {
  message: string
}
