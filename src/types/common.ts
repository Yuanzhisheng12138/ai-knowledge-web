/** 后端实体 ID 统一按字符串处理，兼容 Go 中的整型或字符串主键。 */
export type EntityId = string | number

/** 后端统一错误体：{"error":{"code":"...","message":"..."}} */
export interface ApiErrorDetail {
  code: string
  message: string
}

export interface ApiErrorBody {
  error: ApiErrorDetail
}

/** 列表接口统一返回 {"items":[...]} */
export interface ListResponse<T> {
  items: T[]
}

/** 仅返回提示信息的简单响应 */
export interface ApiMessage {
  message?: string
}
