import type { EntityId } from './common'

export interface KnowledgeBase {
  id: EntityId
  name: string
  description: string
  doc_count: number
  created_at: string
}

export interface CreateKnowledgeBasePayload {
  name: string
  description?: string
}

export type UpdateKnowledgeBasePayload = CreateKnowledgeBasePayload

export interface SearchRequest {
  query: string
  top_k: number
}

export interface SearchResultItem {
  chunk_id: EntityId
  document_id: EntityId
  document_name: string
  /** 1 基页码；文档无页码信息（如 Markdown/TXT）时为 null。 */
  page: number | null
  content: string
  score: number
}

export interface SearchResponse {
  items: SearchResultItem[]
}
