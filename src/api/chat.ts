import type {
  ApiErrorBody,
  ChatAttachmentsPayload,
  ChatCitationsPayload,
  ChatDeltaPayload,
  ChatDonePayload,
  ChatErrorPayload,
  ChatMessage,
  ChatSession,
  Citation,
  CreateChatSessionPayload,
  EntityId,
  ListResponse,
  SendMessageAttachment,
  SendMessagePayload,
} from '@/types'
import { parseSseData, SseParser, type ServerSentEvent } from '@/utils/sse'
import { getToken } from '@/utils/storage'

import { ApiError, getApiBaseUrl, http, notifyUnauthorized, toApiError } from './http'

export const chatApi = {
  deleteSession(sessionId: EntityId): Promise<void> {
    return http.delete<void>(`/chat/sessions/${encodeURIComponent(String(sessionId))}`)
  },

  /** POST /chat/sessions */
  createSession(payload: CreateChatSessionPayload): Promise<ChatSession> {
    return http.post<ChatSession>('/chat/sessions', payload)
  },

  /** GET /chat/sessions?knowledge_base_id= */
  listSessions(knowledgeBaseId?: EntityId): Promise<ListResponse<ChatSession>> {
    return http.get<ListResponse<ChatSession>>('/chat/sessions', {
      params: knowledgeBaseId === undefined ? undefined : { knowledge_base_id: knowledgeBaseId },
    })
  },

  /** GET /chat/sessions/{id}/messages */
  listMessages(sessionId: EntityId): Promise<ListResponse<ChatMessage>> {
    return http.get<ListResponse<ChatMessage>>(
      `/chat/sessions/${encodeURIComponent(String(sessionId))}/messages`,
    )
  },
}

export interface ChatStreamHandlers {
  onDelta?: (content: string) => void
  /** 视觉模型对截图的抽取结果（早于 citations 推送）。 */
  onAttachments?: (messageId: string, attachments: ChatAttachmentsPayload['attachments']) => void
  onCitations?: (citations: Citation[]) => void
  onDone?: (messageId: string) => void
  /** 流建立后发生的错误会先回调，再以 ApiError 形式 reject。 */
  onError?: (error: ApiError) => void
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: string }).name === 'AbortError'
}

async function readErrorBody(response: Response): Promise<ApiError> {
  let apiError = new ApiError(
    `对话请求失败（HTTP ${response.status}）`,
    'chat_request_failed',
    response.status,
  )
  try {
    const body = (await response.json()) as ApiErrorBody
    if (body?.error?.message) {
      apiError = new ApiError(
        body.error.message,
        body.error.code || 'chat_request_failed',
        response.status,
      )
    }
  } catch {
    /* 非 JSON 错误体，保留默认提示 */
  }
  if (response.status === 401) {
    notifyUnauthorized()
  }
  return apiError
}

/**
 * POST /chat/sessions/{id}/messages 并解析 text/event-stream。
 * EventSource 只支持 GET，因此这里使用 fetch + ReadableStream 手动解析。
 */
export async function streamChatMessage(
  sessionId: EntityId,
  content: string,
  attachments: SendMessageAttachment[] | undefined,
  handlers: ChatStreamHandlers = {},
  signal?: AbortSignal,
): Promise<void> {
  const url = `${getApiBaseUrl()}/chat/sessions/${encodeURIComponent(String(sessionId))}/messages`
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const payload: SendMessagePayload = { content }
  if (attachments && attachments.length) {
    payload.attachments = attachments
  }

  const reportError = (error: ApiError): ApiError => {
    handlers.onError?.(error)
    return error
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (isAbortError(error)) throw new ApiError('已停止生成', 'aborted')
    throw reportError(toApiError(error))
  }

  if (!response.ok) {
    throw reportError(await readErrorBody(response))
  }
  if (!response.body) {
    throw reportError(new ApiError('当前浏览器不支持流式响应', 'stream_unsupported'))
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  const parser = new SseParser()

  const dispatch = (event: ServerSentEvent): void => {
    switch (event.event) {
      case 'delta': {
        const data = parseSseData<ChatDeltaPayload>(event.data)
        if (data?.content) handlers.onDelta?.(data.content)
        break
      }
      case 'attachments': {
        const data = parseSseData<ChatAttachmentsPayload>(event.data)
        if (data?.attachments) handlers.onAttachments?.(data.message_id, data.attachments)
        break
      }
      case 'citations': {
        const data = parseSseData<ChatCitationsPayload>(event.data)
        handlers.onCitations?.(data?.citations ?? [])
        break
      }
      case 'done': {
        const data = parseSseData<ChatDonePayload>(event.data)
        handlers.onDone?.(data?.message_id ?? '')
        break
      }
      case 'error': {
        const data = parseSseData<ChatErrorPayload>(event.data)
        throw new ApiError(data?.message || '对话生成失败', 'chat_stream_error')
      }
      default:
        break
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      for (const event of parser.feed(decoder.decode(value, { stream: true }))) {
        dispatch(event)
      }
    }
    for (const event of parser.feed(decoder.decode())) {
      dispatch(event)
    }
    for (const event of parser.end()) {
      dispatch(event)
    }
  } catch (error) {
    if (isAbortError(error)) throw new ApiError('已停止生成', 'aborted')
    throw reportError(toApiError(error))
  } finally {
    reader.releaseLock()
  }
}

/**
 * 取回附件原图并转成 object URL。
 * 鉴权走 Authorization 头，因此不能直接用 <img src> 指向接口地址。
 */
export async function fetchAttachmentObjectUrl(attachmentId: EntityId): Promise<string> {
  const url = `${getApiBaseUrl()}/attachments/${encodeURIComponent(String(attachmentId))}/content`
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(url, { headers })
  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized()
    throw new ApiError(`加载截图失败（HTTP ${response.status}）`, 'attachment_load_failed', response.status)
  }
  const blob = await response.blob()
  return URL.createObjectURL(blob)
}
