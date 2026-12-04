<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import {
  ChatDotRound,
  Close,
  Collection,
  Delete,
  Link,
  MagicStick,
  Paperclip,
  Plus,
  Promotion,
  VideoPause,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'

import { toApiError } from '@/api/http'
import AttachmentGallery from '@/components/AttachmentGallery.vue'
import CitationList from '@/components/CitationList.vue'
import { useChatStore } from '@/stores/chat'
import { useKnowledgeBaseStore } from '@/stores/knowledgeBase'
import { grafanaAliasPattern } from '@/utils/grafana'
import type { ChatSession, SendMessageAttachment } from '@/types'
import { formatDateTime } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const kbStore = useKnowledgeBaseStore()
const chatStore = useChatStore()

const selectedKbId = ref('')
const selectedSessionId = ref('')
const draft = ref('')
const creating = ref(false)
const deletingId = ref('')
const pendingImages = ref<PendingImage[]>([])
const pendingLinks = ref<string[]>([])
const linkDraft = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
let pendingKey = 0
const initialized = ref(false)
const messageListRef = ref<HTMLElement | null>(null)

const currentKb = computed(
  () => kbStore.items.find((item) => String(item.id) === selectedKbId.value) ?? null,
)

const hasSession = computed(() => chatStore.currentSessionId !== null)

const sessionTitle = computed(() => {
  if (chatStore.currentSession?.title) return chatStore.currentSession.title
  return selectedSessionId.value ? '历史会话' : '新对话'
})

const hasPendingAttachment = computed(
  () => pendingImages.value.length > 0 || pendingLinks.value.length > 0,
)

const canSend = computed(
  () =>
    hasSession.value &&
    (draft.value.trim().length > 0 || hasPendingAttachment.value) &&
    !chatStore.streaming,
)

/** 单张截图上限与后端 VISION_MAX_IMAGE_BYTES 默认值保持一致。 */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_ATTACHMENTS = 3
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

onMounted(() => {
  void initialize()
})

onUnmounted(() => {
  chatStore.stopStreaming()
})

watch(
  () => route.params.sessionId,
  (value) => {
    if (typeof value !== 'string' || !value) return
    if (chatStore.currentSessionId !== null && String(chatStore.currentSessionId) === value) {
      return
    }
    void openSession(value, false)
  },
)

watch(
  () => route.query.kb,
  (value) => {
    const kbId = typeof value === 'string' ? value : ''
    if (!kbId || kbId === selectedKbId.value || !initialized.value) return
    selectedKbId.value = kbId
    void handleKbChange(kbId)
  },
)

watch(
  () => [
    chatStore.messages.length,
    chatStore.messages[chatStore.messages.length - 1]?.content ?? '',
  ],
  () => {
    void scrollToBottom()
  },
  { flush: 'post' },
)

async function initialize(): Promise<void> {
  chatStore.reset()
  if (!kbStore.items.length) {
    await kbStore.fetchList()
  }

  const queryKb = typeof route.query.kb === 'string' ? route.query.kb : ''
  const firstKb = kbStore.items[0] ? String(kbStore.items[0].id) : ''
  selectedKbId.value = queryKb || firstKb

  if (selectedKbId.value) {
    await chatStore.fetchSessions(selectedKbId.value)
  }

  const routeSession = typeof route.params.sessionId === 'string' ? route.params.sessionId : ''
  if (routeSession) {
    await openSession(routeSession, false)
  } else if (chatStore.sessions.length) {
    await openSession(String(chatStore.sessions[0].id), false)
  }

  const alias = route.query.grafana
  const window = route.query.window
  if (hasSession.value && typeof alias === 'string' && grafanaAliasPattern.test(alias)
    && typeof window === 'string' && ['15m', '1h', '6h', '24h'].includes(window)) {
    draft.value = `/grafana ${alias} ${window}\n请分析这段时间内的主要变化和异常。`
    const { grafana: _grafana, window: _window, ...query } = route.query
    void router.replace({ query })
  }

  initialized.value = true
  await scrollToBottom()
}

async function handleKbChange(value: unknown): Promise<void> {
  const kbId = typeof value === 'string' ? value : String(value ?? '')
  selectedKbId.value = kbId
  selectedSessionId.value = ''
  draft.value = ''
  chatStore.reset()

  if (kbId) {
    await chatStore.fetchSessions(kbId)
    if (chatStore.sessions.length) {
      await openSession(String(chatStore.sessions[0].id), false)
    }
  }

  void router.replace({ name: 'chat', query: kbId ? { kb: kbId } : {} })
  await scrollToBottom()
}

async function openSession(sessionId: string, updateRoute = true): Promise<void> {
  selectedSessionId.value = sessionId
  await chatStore.selectSession(sessionId)
  if (selectedSessionId.value !== sessionId) return

  if (updateRoute) {
    void router.replace({
      name: 'chat-session',
      params: { sessionId },
      query: selectedKbId.value ? { kb: selectedKbId.value } : {},
    })
  }
  await scrollToBottom()
}

function handleSelectSession(session: ChatSession): void {
  void openSession(String(session.id))
}

async function handleDeleteSession(session: ChatSession): Promise<void> {
  const id = String(session.id)
  if (deletingId.value || (chatStore.streaming && selectedSessionId.value === id)) return
  deletingId.value = id
  try {
    await ElMessageBox.confirm(`确定删除「${session.title || '未命名会话'}」及其全部消息吗？删除后无法恢复。`, '删除对话', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消',
    })
  } catch {
    deletingId.value = ''
    return
  }
  try {
    await chatStore.deleteSession(session.id)
    if (selectedSessionId.value === id) {
      selectedSessionId.value = ''
      draft.value = ''
      pendingImages.value = []
      pendingLinks.value = []
      linkDraft.value = ''
      await router.replace({ name: 'chat', query: selectedKbId.value ? { kb: selectedKbId.value } : {} })
    }
    ElMessage.success('对话已删除')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    deletingId.value = ''
  }
}

async function handleCreateSession(): Promise<void> {
  if (!selectedKbId.value) {
    ElMessage.warning('请先选择知识库')
    return
  }
  if (creating.value) return

  creating.value = true
  try {
    const session = await chatStore.createSession(selectedKbId.value, '新对话')
    selectedSessionId.value = String(session.id)
    draft.value = ''
    void router.replace({
      name: 'chat-session',
      params: { sessionId: String(session.id) },
      query: { kb: selectedKbId.value },
    })
    await scrollToBottom()
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    creating.value = false
  }
}

async function handleSend(): Promise<void> {
  const content = draft.value.trim()
  if ((!content && !hasPendingAttachment.value) || !hasSession.value || chatStore.streaming) return

  const attachments: SendMessageAttachment[] = [
    ...pendingImages.value.map((item) => ({
      kind: 'image' as const,
      filename: item.name,
      media_type: item.mediaType,
      data_base64: item.base64,
    })),
    ...pendingLinks.value.map((url) => ({ kind: 'link' as const, url })),
  ]

  draft.value = ''
  pendingImages.value = []
  pendingLinks.value = []
  try {
    await chatStore.sendMessage(content, attachments)
  } catch (error) {
    const apiError = toApiError(error)
    if (apiError.code !== 'aborted') {
      ElMessage.error(apiError.message)
    }
  }
  await scrollToBottom()
}

function handleComposerKeydown(event: Event): void {
  if (!(event instanceof KeyboardEvent)) return
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void handleSend()
}

function handleStop(): void {
  chatStore.stopStreaming()
}

interface PendingImage {
  key: string
  name: string
  mediaType: string
  dataUrl: string
  base64: string
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

/** 把图片文件转成待发送的预览（同一条消息最多 MAX_ATTACHMENTS 张）。 */
async function addImageFiles(files: File[]): Promise<void> {
  const remaining = MAX_ATTACHMENTS - pendingImages.value.length - pendingLinks.value.length
  if (remaining <= 0) {
    ElMessage.warning(`单条消息最多附带 ${MAX_ATTACHMENTS} 个附件`)
    return
  }

  for (const file of files.slice(0, remaining)) {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      ElMessage.warning(`${file.name}：仅支持 PNG / JPEG / WebP / GIF 截图`)
      continue
    }
    if (file.size > MAX_IMAGE_BYTES) {
      ElMessage.warning(`${file.name}：图片超过 8MB，请先压缩`)
      continue
    }
    try {
      const dataUrl = await fileToDataUrl(file)
      const commaIndex = dataUrl.indexOf(',')
      if (commaIndex < 0) continue
      pendingKey += 1
      pendingImages.value.push({
        key: `pending-${pendingKey}`,
        name: file.name || `screenshot-${pendingKey}.png`,
        mediaType: file.type,
        dataUrl,
        base64: dataUrl.slice(commaIndex + 1),
      })
    } catch {
      ElMessage.error(`${file.name}：读取失败`)
    }
  }
}

/** 支持 Ctrl+V 直接粘贴剪贴板里的截图，这是售后最常用的路径。 */
function handleComposerPaste(event: ClipboardEvent): void {
  const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
    file.type.startsWith('image/'),
  )
  if (!files.length) return
  event.preventDefault()
  void addImageFiles(files)
}

function handleFileChange(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return
  const files = Array.from(event.target.files ?? [])
  void addImageFiles(files)
  event.target.value = ''
}

function handleComposerDragOver(event: DragEvent): void {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  dragging.value = true
}

function handleComposerDragLeave(): void {
  dragging.value = false
}

function handleComposerDrop(event: DragEvent): void {
  event.preventDefault()
  dragging.value = false
  const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
    file.type.startsWith('image/'),
  )
  if (files.length) void addImageFiles(files)
}

function addPendingLink(): void {
  const url = linkDraft.value.trim()
  if (!url) return
  if (!/^https?:\/\//i.test(url)) {
    ElMessage.warning('请填写 http(s) 开头的面板链接')
    return
  }
  if (pendingImages.value.length + pendingLinks.value.length >= MAX_ATTACHMENTS) {
    ElMessage.warning(`单条消息最多附带 ${MAX_ATTACHMENTS} 个附件`)
    return
  }
  if (pendingLinks.value.includes(url)) {
    ElMessage.info('该链接已添加')
    return
  }
  pendingLinks.value.push(url)
  linkDraft.value = ''
}

function removePendingImage(index: number): void {
  pendingImages.value.splice(index, 1)
}

function removePendingLink(index: number): void {
  pendingLinks.value.splice(index, 1)
}

async function reloadKnowledgeBases(): Promise<void> {
  await kbStore.fetchList()
  if (!kbStore.items.length) return
  const fallback = selectedKbId.value || String(kbStore.items[0].id)
  selectedKbId.value = fallback
  await handleKbChange(fallback)
}

function goCreateKb(): void {
  void router.push({ name: 'knowledge-bases' })
}

async function scrollToBottom(): Promise<void> {
  await nextTick()
  const element = messageListRef.value
  if (element) {
    element.scrollTop = element.scrollHeight
  }
}
</script>

<template>
  <div class="chat-page panel">
    <aside class="session-panel">
      <div class="session-head">
        <el-select
          v-model="selectedKbId"
          placeholder="选择知识库"
          :disabled="kbStore.loading || !kbStore.items.length"
          class="kb-select"
          @change="handleKbChange"
        >
          <el-option
            v-for="kb in kbStore.items"
            :key="kb.id"
            :label="kb.name"
            :value="String(kb.id)"
          />
        </el-select>
        <el-button
          type="primary"
          class="new-session-btn"
          :icon="Plus"
          :loading="creating"
          :disabled="!selectedKbId || chatStore.streaming"
          @click="handleCreateSession"
        >
          新建会话
        </el-button>
      </div>

      <div class="session-list">
        <div v-if="!initialized || chatStore.sessionsLoading" class="session-loading">
          <el-skeleton :rows="4" animated />
        </div>

        <el-alert
          v-else-if="chatStore.sessionsError"
          :title="chatStore.sessionsError"
          type="error"
          :closable="false"
          show-icon
        >
          <el-button link type="primary" @click="reloadKnowledgeBases">重新加载</el-button>
        </el-alert>

        <el-alert
          v-else-if="kbStore.error"
          :title="kbStore.error"
          type="error"
          :closable="false"
          show-icon
        >
          <el-button link type="primary" @click="reloadKnowledgeBases">重新加载</el-button>
        </el-alert>

        <div v-else-if="!kbStore.items.length && !kbStore.loading" class="session-empty">
          <el-icon class="empty-icon"><Collection /></el-icon>
          <p class="empty-title">还没有知识库</p>
          <p class="empty-desc">先创建知识库并上传文档，才能开始对话。</p>
          <el-button type="primary" size="small" @click="goCreateKb">去创建知识库</el-button>
        </div>

        <div v-else-if="!chatStore.sessions.length" class="session-empty">
          <el-icon class="empty-icon"><ChatDotRound /></el-icon>
          <p class="empty-title">暂无会话</p>
          <p class="empty-desc">点击上方「新建会话」开始提问。</p>
        </div>

        <div
          v-for="session in chatStore.sessions"
          :key="session.id"
          class="session-item"
          :class="{ active: selectedSessionId === String(session.id) }"
        >
          <button type="button" class="session-select" @click="handleSelectSession(session)">
            <span class="session-name">{{ session.title || '未命名会话' }}</span>
            <span class="session-time">{{ formatDateTime(session.created_at) }}</span>
          </button>
          <el-button class="session-delete" text circle :icon="Delete"
            :aria-label="`删除对话：${session.title || '未命名会话'}`"
            :title="chatStore.streaming && selectedSessionId === String(session.id) ? '请先停止生成再删除' : '删除对话'"
            :loading="deletingId === String(session.id)"
            :disabled="!!deletingId || (chatStore.streaming && selectedSessionId === String(session.id))"
            @click.stop="handleDeleteSession(session)" />
        </div>
      </div>
    </aside>

    <section class="chat-panel">
      <header class="chat-head">
        <div class="chat-heading">
          <span class="chat-title">{{ sessionTitle }}</span>
          <span class="chat-sub">
            {{ currentKb ? `知识库：${currentKb.name}` : '请选择知识库' }}
          </span>
        </div>
        <div class="chat-actions">
          <el-tag v-if="chatStore.streaming" type="warning" effect="light" round size="small">
            生成中
          </el-tag>
          <el-button
            v-if="chatStore.streaming"
            size="small"
            :icon="VideoPause"
            @click="handleStop"
          >
            停止
          </el-button>
        </div>
      </header>

      <div ref="messageListRef" class="message-list">
        <div v-if="!selectedKbId" class="conversation-empty">
          <el-icon class="welcome-icon"><Collection /></el-icon>
          <h3>请选择知识库</h3>
          <p>在左上角选择知识库后即可开始对话。</p>
        </div>

        <div v-else-if="chatStore.messagesLoading" class="message-loading">
          <el-skeleton :rows="5" animated />
        </div>

        <div v-else-if="!hasSession" class="conversation-empty">
          <el-icon class="welcome-icon"><ChatDotRound /></el-icon>
          <h3>开始新的对话</h3>
          <p>创建会话后即可基于「{{ currentKb?.name || '当前知识库' }}」提问。</p>
          <el-button
            type="primary"
            :icon="Plus"
            :disabled="chatStore.streaming"
            @click="handleCreateSession"
          >
            新建会话
          </el-button>
        </div>

        <template v-else>
          <el-alert
            v-if="chatStore.messagesError"
            :title="chatStore.messagesError"
            type="error"
            show-icon
            :closable="false"
            class="chat-alert"
          />

          <div v-if="!chatStore.messages.length" class="conversation-empty">
            <el-icon class="welcome-icon"><MagicStick /></el-icon>
            <h3>开始新的对话</h3>
            <p>
              基于「{{ currentKb?.name || '当前知识库' }}」中的文档回答问题，并在下方展示引用来源。
            </p>
          </div>

          <div
            v-for="(message, index) in chatStore.messages"
            :key="`${message.id}-${index}`"
            class="message-row"
            :class="message.role === 'user' ? 'from-user' : 'from-assistant'"
          >
            <el-avatar v-if="message.role === 'user'" :size="34" class="avatar-user">
              我
            </el-avatar>
            <el-avatar v-else :size="34" class="avatar-assistant">
              <el-icon><MagicStick /></el-icon>
            </el-avatar>

            <div class="message-body">
              <div class="bubble" :class="message.role">
                <AttachmentGallery
                  v-if="message.role === 'user' && message.attachments && message.attachments.length"
                  :attachments="message.attachments"
                />
                <p v-if="message.content" class="message-text">
                  {{ message.content }}
                  <span
                    v-if="
                      chatStore.streaming &&
                      message.role === 'assistant' &&
                      index === chatStore.messages.length - 1
                    "
                    class="stream-cursor"
                  />
                </p>
                <div
                  v-else-if="
                    chatStore.streaming &&
                    message.role === 'assistant' &&
                    index === chatStore.messages.length - 1
                  "
                  class="typing"
                >
                  <span />
                  <span />
                  <span />
                </div>
                <p v-else class="message-text muted">（无内容）</p>

                <CitationList
                  v-if="
                    message.role === 'assistant' &&
                    message.citations &&
                    message.citations.length
                  "
                  :citations="message.citations"
                />
              </div>

              <div class="message-meta">
                <span>{{ message.role === 'user' ? '你' : 'AI 助手' }}</span>
                <span v-if="message.created_at">{{ formatDateTime(message.created_at) }}</span>
              </div>
            </div>
          </div>
        </template>
      </div>

      <footer
        class="composer"
        :class="{ dragging }"
        @dragover="handleComposerDragOver"
        @dragleave="handleComposerDragLeave"
        @drop="handleComposerDrop"
      >
        <el-alert
          v-if="chatStore.streamError"
          :title="chatStore.streamError"
          type="error"
          show-icon
          :closable="false"
          class="composer-alert"
        />

        <div v-if="pendingImages.length || pendingLinks.length" class="pending-strip">
          <div v-for="(item, index) in pendingImages" :key="item.key" class="pending-image">
            <img :src="item.dataUrl" :alt="item.name" />
            <span class="pending-name">{{ item.name }}</span>
            <el-button
              link
              :icon="Close"
              class="pending-remove"
              aria-label="移除截图"
              @click="removePendingImage(index)"
            />
          </div>
          <div v-for="(url, index) in pendingLinks" :key="url" class="pending-link">
            <el-icon><Link /></el-icon>
            <span class="pending-name">{{ url }}</span>
            <el-button
              link
              :icon="Close"
              class="pending-remove"
              aria-label="移除链接"
              @click="removePendingLink(index)"
            />
          </div>
        </div>

        <div v-if="dragging" class="drop-hint">松开以附上监控截图</div>

        <el-input
          v-model="draft"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 5 }"
          resize="none"
          placeholder="输入问题，Enter 发送，Shift + Enter 换行；可直接粘贴（Ctrl+V）截图"
          :disabled="!hasSession || chatStore.streaming"
          @keydown.enter.exact="handleComposerKeydown"
          @paste="handleComposerPaste"
        />

        <div class="composer-tools">
          <input
            ref="fileInputRef"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            class="file-input"
            @change="handleFileChange"
          />
          <el-button
            :icon="Paperclip"
            size="small"
            :disabled="!hasSession || chatStore.streaming"
            @click="fileInputRef?.click()"
          >
            上传截图
          </el-button>
          <el-input
            v-model="linkDraft"
            size="small"
            placeholder="粘贴 Grafana 面板链接"
            class="link-input"
            :disabled="!hasSession || chatStore.streaming"
            @keydown.enter.prevent="addPendingLink"
          />
          <el-button size="small" :icon="Link" :disabled="!linkDraft.trim()" @click="addPendingLink">
            添加链接
          </el-button>
          <span class="composer-tip">
            可附带 {{ MAX_ATTACHMENTS }} 个附件，截图会由视觉模型解析成结构化事实
          </span>
        </div>

        <div class="composer-bar">
          <span class="composer-hint">答案由 AI 基于知识库生成，请注意核对引用内容。</span>
          <div class="row">
            <el-button v-if="chatStore.streaming" :icon="VideoPause" @click="handleStop">
              停止生成
            </el-button>
            <el-button
              type="primary"
              :icon="Promotion"
              :loading="chatStore.streaming"
              :disabled="!canSend"
              @click="handleSend"
            >
              发送
            </el-button>
          </div>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.chat-page {
  display: grid;
  grid-template-columns: 272px minmax(0, 1fr);
  height: calc(100vh - 128px);
  min-height: 540px;
  overflow: hidden;
}

.session-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--app-border);
  background: #fbfcff;
}

.session-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-bottom: 1px solid var(--app-border);
}

.kb-select {
  width: 100%;
}

.new-session-btn {
  width: 100%;
}

.session-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
}

.session-loading {
  padding: 8px;
}

.session-item {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 2px;
  width: 100%;
  margin-bottom: 4px;
  padding: 10px 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.session-select {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.session-select .session-name { max-width: 100%; }
.session-delete { flex-shrink: 0; }

.session-item:hover {
  background: #f1f5fd;
}

.session-item.active {
  background: rgba(59, 108, 246, 0.1);
}

.session-name {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-item.active .session-name {
  color: var(--app-primary);
  font-weight: 600;
}

.session-time {
  font-size: 11.5px;
  color: var(--app-muted);
}

.session-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 42px 18px;
  text-align: center;
}

.empty-icon {
  font-size: 30px;
  color: #b9c6dd;
  margin-bottom: 4px;
}

.empty-title {
  font-size: 14px;
  font-weight: 600;
}

.empty-desc {
  font-size: 12px;
  color: var(--app-muted);
  line-height: 1.6;
  margin-bottom: 8px;
}

.chat-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--app-surface);
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 22px;
  border-bottom: 1px solid var(--app-border);
}

.chat-heading {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.chat-title {
  font-size: 15px;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-sub {
  font-size: 12px;
  color: var(--app-muted);
}

.chat-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.message-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 24px 26px;
  background:
    radial-gradient(800px 300px at 50% -10%, rgba(79, 124, 255, 0.05), transparent 70%),
    #f8fafd;
}

.message-loading {
  max-width: 640px;
  margin: 0 auto;
}

.chat-alert,
.composer-alert {
  margin-bottom: 14px;
  border-radius: var(--app-radius-sm);
}

.composer-alert {
  margin-bottom: 10px;
}

.message-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  max-width: 880px;
  margin: 0 auto 20px;
}

.message-row.from-user {
  flex-direction: row-reverse;
}

.avatar-user {
  flex: none;
  background: #3b6cf6;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}

.avatar-assistant {
  flex: none;
  background: linear-gradient(135deg, #4f7cff 0%, #7c4dff 100%);
  color: #fff;
}

.message-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 78%;
}

.from-user .message-body {
  align-items: flex-end;
}

.bubble {
  padding: 12px 16px;
  border-radius: 14px;
  border: 1px solid var(--app-border);
  background: #fff;
  box-shadow: 0 2px 10px rgba(31, 45, 61, 0.04);
}

.bubble.user {
  border-color: #3b6cf6;
  background: #3b6cf6;
  color: #fff;
}

.bubble.assistant {
  border-top-left-radius: 4px;
}

.bubble.user {
  border-top-right-radius: 4px;
}

.message-text {
  font-size: 14px;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}

.message-text.muted {
  color: var(--app-muted);
}

.message-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
  padding: 0 4px;
  font-size: 11.5px;
  color: var(--app-muted);
}

.from-user .message-meta {
  justify-content: flex-end;
}

.stream-cursor {
  display: inline-block;
  width: 2px;
  height: 14px;
  margin-left: 2px;
  vertical-align: -2px;
  background: var(--app-primary);
  animation: blink 1s steps(2, start) infinite;
}

.typing {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
}

.typing span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #b9c6dd;
  animation: typing-bounce 1.2s infinite ease-in-out;
}

.typing span:nth-child(2) {
  animation-delay: 0.15s;
}

.typing span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes blink {
  to {
    visibility: hidden;
  }
}

@keyframes typing-bounce {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.6;
  }
  30% {
    transform: translateY(-4px);
    opacity: 1;
  }
}

.conversation-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 480px;
  margin: 8vh auto 0;
  text-align: center;
  color: var(--app-muted);
}

.welcome-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  margin-bottom: 6px;
  border-radius: 18px;
  font-size: 26px;
  color: var(--app-primary);
  background: rgba(59, 108, 246, 0.1);
}

.conversation-empty h3 {
  font-size: 16px;
  font-weight: 650;
  color: var(--app-text);
}

.conversation-empty p {
  font-size: 13px;
  line-height: 1.8;
}

.conversation-empty .el-button {
  margin-top: 8px;
}

.composer {
  padding: 14px 22px 18px;
  border-top: 1px solid var(--app-border);
  background: var(--app-surface);
}

.composer :deep(.el-textarea__inner) {
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.7;
  box-shadow: 0 0 0 1px var(--app-border) inset;
}

.composer :deep(.el-textarea__inner:focus) {
  box-shadow: 0 0 0 1px var(--app-primary) inset;
}

.composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}

.composer.dragging {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 2px rgba(59, 108, 246, 0.18) inset;
}

.pending-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.pending-image,
.pending-link {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: #fbfcff;
  max-width: 320px;
}

.pending-image img {
  width: 42px;
  height: 32px;
  border-radius: 5px;
  object-fit: cover;
}

.pending-name {
  font-size: 11.5px;
  color: var(--app-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pending-remove {
  flex: 0 0 auto;
}

.drop-hint {
  margin-bottom: 8px;
  padding: 6px 10px;
  border: 1px dashed var(--app-primary);
  border-radius: 8px;
  font-size: 12px;
  color: var(--app-primary);
  text-align: center;
}

.composer-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.file-input {
  display: none;
}

.link-input {
  max-width: 280px;
}

.composer-tip {
  font-size: 11.5px;
  color: var(--app-muted);
}

.composer-hint {
  font-size: 11.5px;
  color: var(--app-muted);
}

@media (max-width: 1100px) {
  .chat-page {
    grid-template-columns: 232px minmax(0, 1fr);
  }
}

@media (max-width: 860px) {
  .chat-page {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    height: calc(100vh - 96px);
  }

  .session-panel {
    max-height: 190px;
    border-right: none;
    border-bottom: 1px solid var(--app-border);
  }

  .session-head {
    flex-direction: row;
    padding: 10px 12px;
  }

  .new-session-btn {
    width: auto;
    flex: none;
  }

  .session-list {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 8px 12px;
  }

  .session-item {
    width: 180px;
    flex: none;
    margin-bottom: 0;
    background: #f5f8ff;
  }

  .session-empty,
  .session-loading {
    display: none;
  }

  .message-list {
    padding: 16px;
  }

  .message-body {
    max-width: 84%;
  }

  .composer {
    padding: 12px 14px 14px;
  }

  .composer-hint {
    display: none;
  }
}
</style>
