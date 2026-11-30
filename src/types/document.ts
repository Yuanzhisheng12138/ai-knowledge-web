import type { EntityId } from './common'

/** 文档解析流水线状态 */
export type DocumentStatus =
  | 'pending'
  | 'parsing'
  | 'chunking'
  | 'embedding'
  | 'ready'
  | 'failed'

export interface KnowledgeBaseDocument {
  id: EntityId
  filename: string
  size_bytes: number
  status: DocumentStatus
  error_message?: string | null
  created_at: string
}
