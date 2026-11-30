import type { EntityId, KnowledgeBaseDocument, ListResponse } from '@/types'

import { http, uploadFile } from './http'

function documentsPath(knowledgeBaseId: EntityId): string {
  return `/knowledge-bases/${encodeURIComponent(String(knowledgeBaseId))}/documents`
}

export const documentApi = {
  /** GET /knowledge-bases/{id}/documents */
  list(knowledgeBaseId: EntityId): Promise<ListResponse<KnowledgeBaseDocument>> {
    return http.get<ListResponse<KnowledgeBaseDocument>>(documentsPath(knowledgeBaseId))
  },

  /** POST /knowledge-bases/{id}/documents，multipart/form-data，字段名 file */
  upload(
    knowledgeBaseId: EntityId,
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<KnowledgeBaseDocument> {
    return uploadFile<KnowledgeBaseDocument>(documentsPath(knowledgeBaseId), file, {
      onProgress,
    })
  },

  /** GET /documents/{id} */
  get(id: EntityId): Promise<KnowledgeBaseDocument> {
    return http.get<KnowledgeBaseDocument>(`/documents/${encodeURIComponent(String(id))}`)
  },

  /** DELETE /documents/{id} */
  remove(id: EntityId): Promise<void> {
    return http.delete<void>(`/documents/${encodeURIComponent(String(id))}`)
  },
}
