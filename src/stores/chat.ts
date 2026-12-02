import { computed, ref } from 'vue'

import { defineStore } from 'pinia'

import { chatApi, streamChatMessage } from '@/api/chat'
import { ApiError, toApiError } from '@/api/http'
import type {
  ChatAttachment,
  ChatMessage,
  ChatSession,
  Citation,
  EntityId,
  SendMessageAttachment,
} from '@/types'

function sameId(left: EntityId | null, right: EntityId): boolean {
  return left !== null && String(left) === String(right)
}

/** 后端若以 JSON 字符串返回 citations，这里统一转成数组。 */
function normalizeCitations(value: unknown): Citation[] {
  if (Array.isArray(value)) return value as Citation[]
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed as Citation[]
    } catch {
      /* 忽略无法解析的引用数据 */
    }
  }
  return []
}

/** 后端未返回附件时统一成空数组，避免视图重复判空。 */
function normalizeAttachments(value: unknown): ChatAttachment[] {
  if (Array.isArray(value)) return value as ChatAttachment[]
  return []
}

export const useChatStore = defineStore('chat', () => {
  const sessions = ref<ChatSession[]>([])
  const sessionsLoading = ref(false)
  const sessionsError = ref<string | null>(null)

  const currentSessionId = ref<EntityId | null>(null)
  const messages = ref<ChatMessage[]>([])
  const messagesLoading = ref(false)
  const messagesError = ref<string | null>(null)

  const streaming = ref(false)
  const streamError = ref<string | null>(null)

  let controller: AbortController | null = null
  let localSequence = 0

  const currentSession = computed(
    () => sessions.value.find((session) => sameId(currentSessionId.value, session.id)) ?? null,
  )

  async function fetchSessions(knowledgeBaseId: EntityId): Promise<void> {
    sessionsLoading.value = true
    sessionsError.value = null
    try {
      const response = await chatApi.listSessions(knowledgeBaseId)
      sessions.value = response.items ?? []
    } catch (error) {
      sessions.value = []
      sessionsError.value = toApiError(error).message
    } finally {
      sessionsLoading.value = false
    }
  }

  async function createSession(knowledgeBaseId: EntityId, title: string): Promise<ChatSession> {
    const session = await chatApi.createSession({
      knowledge_base_id: knowledgeBaseId,
      title,
    })
    sessions.value = [session, ...sessions.value.filter((item) => !sameId(item.id, session.id))]
    currentSessionId.value = session.id
    messages.value = []
    messagesError.value = null
    return session
  }

  async function selectSession(sessionId: EntityId): Promise<void> {
    stopStreaming()
    currentSessionId.value = sessionId
    messages.value = []
    messagesError.value = null
    messagesLoading.value = true
    try {
      const response = await chatApi.listMessages(sessionId)
      if (!sameId(currentSessionId.value, sessionId)) return
      messages.value = (response.items ?? []).map((message) => ({
        ...message,
        citations: normalizeCitations(message.citations),
        attachments: normalizeAttachments(message.attachments),
      }))
    } catch (error) {
      if (sameId(currentSessionId.value, sessionId)) messagesError.value = toApiError(error).message
    } finally {
      if (sameId(currentSessionId.value, sessionId)) messagesLoading.value = false
    }
  }

  async function deleteSession(sessionId: EntityId): Promise<void> {
    await chatApi.deleteSession(sessionId)
    sessions.value = sessions.value.filter((item) => !sameId(item.id, sessionId))
    if (sameId(currentSessionId.value, sessionId)) {
      stopStreaming()
      currentSessionId.value = null
      messages.value = []
      messagesLoading.value = false
      messagesError.value = null
      streamError.value = null
    }
  }

  function stopStreaming(): void {
    if (controller) {
      controller.abort()
      controller = null
    }
  }

  async function sendMessage(
    content: string,
    attachments: SendMessageAttachment[] = [],
  ): Promise<void> {
    const sessionId = currentSessionId.value
    if (sessionId === null) {
      throw new ApiError('请先选择或创建会话', 'no_session')
    }
    const text = content.trim()
    if ((!text && !attachments.length) || streaming.value) return

    streamError.value = null
    localSequence += 1
    messages.value.push({
      id: `local-user-${localSequence}`,
      role: 'user',
      content: text,
      citations: [],
      // 先占位，等后端推送 attachments 事件后补齐抽取结果。
      attachments: attachments.map((item, index) => ({
        id: `local-attachment-${index}`,
        kind: item.kind,
        label: item.kind === 'link' ? `链接${index + 1}` : `截图${index + 1}`,
        filename: item.filename ?? '',
        mime_type: item.media_type ?? '',
        source_url: item.url ?? '',
        ocr_status: 'pending',
        ocr_model: '',
        ocr_error: '',
        evidence: null,
        has_image: item.kind === 'image',
      })),
      created_at: new Date().toISOString(),
    })
    const userMessage = messages.value[messages.value.length - 1]

    localSequence += 1
    messages.value.push({
      id: `local-assistant-${localSequence}`,
      role: 'assistant',
      content: '',
      citations: [],
      created_at: new Date().toISOString(),
    })

    // 取数组中的响应式代理对象，后续增量修改才能触发视图更新
    const assistant = messages.value[messages.value.length - 1]

    streaming.value = true
    controller = new AbortController()

    try {
      await streamChatMessage(
        sessionId,
        text,
        attachments,
        {
          onDelta: (delta) => {
            assistant.content += delta
          },
          onAttachments: (_messageId, items) => {
            userMessage.attachments = items
          },
          onCitations: (citations) => {
            assistant.citations = citations
          },
          onDone: (messageId) => {
            if (messageId) assistant.id = messageId
          },
        },
        controller.signal,
      )
    } catch (error) {
      const apiError = toApiError(error)
      if (apiError.code === 'aborted') {
        if (!assistant.content) assistant.content = '（已停止生成）'
      } else {
        streamError.value = apiError.message
        assistant.content = assistant.content
          ? `${assistant.content}\n\n（生成中断：${apiError.message}）`
          : `生成回复失败：${apiError.message}`
        throw apiError
      }
    } finally {
      streaming.value = false
      controller = null
    }
  }

  function reset(): void {
    stopStreaming()
    sessions.value = []
    sessionsError.value = null
    currentSessionId.value = null
    messages.value = []
    messagesError.value = null
    streaming.value = false
    streamError.value = null
  }

  return {
    sessions,
    sessionsLoading,
    sessionsError,
    currentSessionId,
    currentSession,
    messages,
    messagesLoading,
    messagesError,
    streaming,
    streamError,
    fetchSessions,
    createSession,
    deleteSession,
    selectSession,
    sendMessage,
    stopStreaming,
    reset,
  }
})
