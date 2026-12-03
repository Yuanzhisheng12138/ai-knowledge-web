import { http } from './http'

/** 后端实际生效的模型端点（只读，密钥不回显）。 */
export interface ModelEndpoint {
  kind: 'llm' | 'embedding' | 'rerank' | 'vision'
  label: string
  configured: boolean
  model: string
  /** 已脱敏：scheme://host[:port]，不含路径与凭证。 */
  base_url: string
  /** local（compose 内部服务）/ external（外部网关）/ unset。 */
  location: 'local' | 'external' | 'unset'
  detail: string[]
  note?: string
}

export interface ModelSettings {
  models: ModelEndpoint[]
  retrieval: Record<string, number>
  /** 只表示密钥是否已注入，不含内容。 */
  secrets: Record<string, boolean>
}

export const settingsApi = {
  /** GET /settings/models */
  models(): Promise<ModelSettings> {
    return http.get<ModelSettings>('/settings/models')
  },
}
