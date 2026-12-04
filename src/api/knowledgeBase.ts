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

export interface GrafanaTarget {
  alias: string
  url: string
  editable: boolean
  question_keywords?: string[]
}

export interface GrafanaTargets {
  items: string[]
  targets: GrafanaTarget[]
  can_manage: boolean
}

export type GrafanaTargetInput = Pick<GrafanaTarget, 'alias' | 'url'> & { fixed_vars: string[]; question_keywords: string[] }

export interface GrafanaPanelOption {
  id: number
  title: string
  group: string
  query_count: number
  selectable: boolean
}

export interface GrafanaPanelList {
  title: string
  panels: GrafanaPanelOption[]
}

export interface GrafanaMiniDashboard {
  id: string
  name: string
  dashboard_url: string
  panels: Array<{ id: number; title: string }>
  keywords: string[]
}

export type GrafanaMiniDashboardInput = Pick<GrafanaMiniDashboard, 'name' | 'dashboard_url' | 'keywords'> & { panel_ids: number[] }

export interface GrafanaPreview {
  status: 'ok' | 'empty' | 'failed'
  title?: string
  time_range?: string
  rows: Array<{
    query: string
    field: string
    unit: string
    last: string
    min: string
    max: string
    samples: string
    last_at: string
  }>
  queries?: Array<{ ref: string; status: 'ok' | 'empty' | 'failed' }>
}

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

  grafanaTargets(id: EntityId): Promise<GrafanaTargets> {
    return http.get<GrafanaTargets>(`${basePath(id)}/grafana-targets`)
  },

  listGrafanaPanels(id: EntityId, url: string): Promise<GrafanaPanelList> {
    return http.post<GrafanaPanelList>(`${basePath(id)}/grafana-targets/panels`, { url })
  },

  grafanaMiniDashboards(id: EntityId): Promise<ListResponse<GrafanaMiniDashboard>> {
    return http.get<ListResponse<GrafanaMiniDashboard>>(`${basePath(id)}/grafana-mini-dashboards`)
  },

  createGrafanaMiniDashboard(id: EntityId, payload: GrafanaMiniDashboardInput): Promise<GrafanaMiniDashboard> {
    return http.post<GrafanaMiniDashboard>(`${basePath(id)}/grafana-mini-dashboards`, payload)
  },

  updateGrafanaMiniDashboard(id: EntityId, miniId: string, payload: GrafanaMiniDashboardInput): Promise<GrafanaMiniDashboard> {
    return http.put<GrafanaMiniDashboard>(`${basePath(id)}/grafana-mini-dashboards/${encodeURIComponent(miniId)}`, payload)
  },

  removeGrafanaMiniDashboard(id: EntityId, miniId: string): Promise<void> {
    return http.delete<void>(`${basePath(id)}/grafana-mini-dashboards/${encodeURIComponent(miniId)}`)
  },

  testGrafanaTarget(
    id: EntityId,
    payload: { url: string; window_minutes: number },
    signal: AbortSignal,
  ): Promise<GrafanaPreview> {
    return http.post<GrafanaPreview>(`${basePath(id)}/grafana-targets/test`, payload, { signal })
  },

  createGrafanaTarget(id: EntityId, payload: GrafanaTargetInput): Promise<void> {
    return http.post<void>(`${basePath(id)}/grafana-targets`, payload)
  },

  updateGrafanaTarget(id: EntityId, payload: GrafanaTargetInput): Promise<void> {
    return http.put<void>(`${basePath(id)}/grafana-targets/${encodeURIComponent(payload.alias)}`, payload)
  },

  removeGrafanaTarget(id: EntityId, alias: string): Promise<void> {
    return http.delete<void>(`${basePath(id)}/grafana-targets/${encodeURIComponent(alias)}`)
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
