import axios, { type AxiosProgressEvent, type AxiosRequestConfig } from 'axios'

import type { ApiErrorBody } from '@/types'
import { clearAuthStorage, getToken } from '@/utils/storage'

const DEFAULT_API_BASE_URL = '/api/v1'

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL
  const base = configured && configured.trim() ? configured.trim() : DEFAULT_API_BASE_URL
  return base.replace(/\/+$/, '')
}

/** 统一的业务异常，视图层只需读取 message。 */
export class ApiError extends Error {
  readonly code: string
  readonly status?: number

  constructor(message: string, code = 'unknown_error', status?: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined
    const code = body?.error?.code ?? 'request_failed'
    let message = body?.error?.message

    if (!message) {
      if (error.code === 'ECONNABORTED') {
        message = '请求超时，请稍后重试'
      } else if (!error.response) {
        message = '无法连接服务器，请检查网络或后端服务'
      } else {
        message = `请求失败（HTTP ${error.response.status}）`
      }
    }
    return new ApiError(message, code, error.response?.status)
  }

  if (error instanceof Error) return new ApiError(error.message)
  return new ApiError('发生未知错误')
}

/** 由 main.ts 注入：token 失效时清理登录态并跳转登录页。 */
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

/** fetch/SSE 等非 axios 请求遇到 401 时复用同一套登录态清理逻辑。 */
export function notifyUnauthorized(): void {
  clearAuthStorage()
  unauthorizedHandler?.()
}

const instance = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 30_000,
})

instance.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

instance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error)
    const requestUrl = axios.isAxiosError(error) ? (error.config?.url ?? '') : ''

    // 仅登录/注册表单的 401 由页面自行展示；其余请求（含 /auth/me）需要清理登录态
    const isAuthFormRequest =
      requestUrl.startsWith('/auth/login') || requestUrl.startsWith('/auth/register')
    if (apiError.status === 401 && !isAuthFormRequest) {
      notifyUnauthorized()
    }

    return Promise.reject(apiError)
  },
)

export interface UploadOptions {
  onProgress?: (percent: number) => void
}

export const http = {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return instance.get<T>(url, config).then((response) => response.data)
  },
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return instance.post<T>(url, data, config).then((response) => response.data)
  },
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return instance.put<T>(url, data, config).then((response) => response.data)
  },
  delete<T = void>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return instance.delete<T>(url, config).then((response) => response.data)
  },
}

/** 上传单个文件，FormData 字段名固定为 file。 */
export function uploadFile<T>(
  url: string,
  file: File,
  options: UploadOptions = {},
): Promise<T> {
  const formData = new FormData()
  formData.append('file', file)

  return instance
    .post<T>(url, formData, {
      timeout: 120_000,
      onUploadProgress: (event: AxiosProgressEvent) => {
        if (event.total) {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100))
          options.onProgress?.(percent)
        }
      },
    })
    .then((response) => response.data)
}
