import type {
  CreateKnowledgeBasePayload,
  EntityId,
  KnowledgeBase,
  ListResponse,
  SearchRequest,
  SearchResponse,
  UpdateKnowledgeBasePayload,
} from '@/types'

import { http } from './http'

function basePath(id: EntityId): string {
  return `/knowledge-bases/${encodeURIComponent(String(id))}`
}

export const knowledgeBaseApi = {
  /** GET /knowledge-bases */
  list(): Promise<ListResponse<KnowledgeBase>> {
    return http.get<ListResponse<KnowledgeBase>>('/knowledge-bases')
  },

  /** POST /knowledge-bases */
  create(payload: CreateKnowledgeBasePayload): Promise<KnowledgeBase> {
    return http.post<KnowledgeBase>('/knowledge-bases', {
      name: payload.name,
      description: payload.description ?? '',
    })
  },

  /** GET /knowledge-bases/{id} */
  get(id: EntityId): Promise<KnowledgeBase> {
    return http.get<KnowledgeBase>(basePath(id))
  },

  /** PUT /knowledge-bases/{id} */
  update(id: EntityId, payload: UpdateKnowledgeBasePayload): Promise<KnowledgeBase> {
    return http.put<KnowledgeBase>(basePath(id), {
      name: payload.name,
      description: payload.description ?? '',
    })
  },

  /** DELETE /knowledge-bases/{id} */
  remove(id: EntityId): Promise<void> {
    return http.delete<void>(basePath(id))
  },

  /** POST /knowledge-bases/{id}/search */
  search(id: EntityId, payload: SearchRequest): Promise<SearchResponse> {
    return http.post<SearchResponse>(`${basePath(id)}/search`, payload)
  },
}
