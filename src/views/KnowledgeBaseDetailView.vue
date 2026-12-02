<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

import {
  ArrowLeft,
  ChatDotRound,
  Collection,
  Delete,
  Document,
  Edit,
  Refresh,
  Search,
  UploadFilled,
} from '@element-plus/icons-vue'
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormRules,
  type UploadRequestOptions,
} from 'element-plus'
import { useRoute, useRouter } from 'vue-router'

import { documentApi } from '@/api/document'
import { toApiError } from '@/api/http'
import DocumentStatusTag from '@/components/DocumentStatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useKnowledgeBaseStore } from '@/stores/knowledgeBase'
import type { KnowledgeBaseDocument } from '@/types'
import { isDocumentProcessing } from '@/utils/document'
import { formatDateTime, formatFileSize, truncate } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const kbStore = useKnowledgeBaseStore()

const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const kb = computed(() => {
  const value = kbStore.current
  if (!value || !id.value) return null
  return String(value.id) === id.value ? value : null
})

const documents = ref<KnowledgeBaseDocument[]>([])
const documentsLoading = ref(false)
const documentsError = ref('')
const uploading = ref(false)
const uploadPercent = ref(0)
const deletingDocumentId = ref('')

const editVisible = ref(false)
const saving = ref(false)
const editFormRef = ref<FormInstance>()
const editForm = reactive({
  name: '',
  description: '',
})
const editRules: FormRules = {
  name: [
    { required: true, message: '请输入知识库名称', trigger: 'blur' },
    { max: 64, message: '名称不能超过 64 个字符', trigger: 'blur' },
  ],
  description: [{ max: 300, message: '描述不能超过 300 个字符', trigger: 'blur' }],
}

const readyCount = computed(
  () => documents.value.filter((item) => item.status === 'ready').length,
)
const processingCount = computed(
  () => documents.value.filter((item) => isDocumentProcessing(item.status)).length,
)
const failedCount = computed(
  () => documents.value.filter((item) => item.status === 'failed').length,
)

let pollTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  void loadAll()
})

onUnmounted(() => {
  stopPolling()
})

watch(id, () => {
  documents.value = []
  documentsError.value = ''
  stopPolling()
  void loadAll()
})

async function loadAll(): Promise<void> {
  if (!id.value) return
  await Promise.all([kbStore.fetchOne(id.value), loadDocuments()])
}

async function loadDocuments(silent = false): Promise<void> {
  if (!id.value) return
  if (!silent) {
    documentsLoading.value = true
  }
  documentsError.value = ''
  try {
    const response = await documentApi.list(id.value)
    documents.value = response.items ?? []
  } catch (error) {
    documentsError.value = toApiError(error).message
    if (silent) stopPolling()
  } finally {
    if (!silent) documentsLoading.value = false
    syncPolling()
  }
}

/** 有文档处于解析流水线中时，每 3 秒静默刷新一次状态。 */
function syncPolling(): void {
  if (documentsError.value) {
    stopPolling()
    return
  }
  const hasProcessing = documents.value.some((item) => isDocumentProcessing(item.status))
  if (hasProcessing && pollTimer === null) {
    pollTimer = setInterval(() => {
      void loadDocuments(true)
    }, 3000)
  }
  if (!hasProcessing) {
    stopPolling()
  }
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function handleUpload(options: UploadRequestOptions): Promise<void> {
  if (!id.value || uploading.value) return

  uploading.value = true
  uploadPercent.value = 0
  try {
    await documentApi.upload(id.value, options.file, (percent) => {
      uploadPercent.value = percent
    })
    ElMessage.success(`已上传「${options.file.name}」，正在后台解析`)
    await loadDocuments()
    await kbStore.fetchOne(id.value)
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    uploading.value = false
  }
}

async function handleDeleteDocument(doc: KnowledgeBaseDocument): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除文档「${doc.filename}」吗？`, '删除文档', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
    })
  } catch {
    return
  }

  deletingDocumentId.value = String(doc.id)
  try {
    await documentApi.remove(doc.id)
    documents.value = documents.value.filter((item) => String(item.id) !== String(doc.id))
    ElMessage.success('文档已删除')
    if (id.value) {
      await kbStore.fetchOne(id.value)
    }
    syncPolling()
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    deletingDocumentId.value = ''
  }
}

function openEdit(): void {
  if (!kb.value) return
  editForm.name = kb.value.name
  editForm.description = kb.value.description
  editVisible.value = true
  editFormRef.value?.clearValidate()
}

async function submitEdit(): Promise<void> {
  if (!editFormRef.value || !id.value || saving.value) return
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    await kbStore.update(id.value, {
      name: editForm.name.trim(),
      description: editForm.description.trim(),
    })
    editVisible.value = false
    ElMessage.success('知识库已更新')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    saving.value = false
  }
}

async function handleDeleteKnowledgeBase(): Promise<void> {
  if (!kb.value) return
  try {
    await ElMessageBox.confirm(
      `删除后将无法恢复，确定删除知识库「${kb.value.name}」吗？`,
      '删除知识库',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      },
    )
  } catch {
    return
  }

  try {
    await kbStore.remove(kb.value.id)
    ElMessage.success('知识库已删除')
    await router.replace({ name: 'knowledge-bases' })
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  }
}

function goBack(): void {
  void router.push({ name: 'knowledge-bases' })
}

function openChat(): void {
  if (!id.value) return
  void router.push({ name: 'chat', query: { kb: id.value } })
}

function openSearch(): void {
  if (!id.value) return
  void router.push({ name: 'search', query: { kb: id.value } })
}

function reload(): void {
  void loadAll()
}
</script>

<template>
  <div class="page">
    <div class="back-row">
      <el-button text :icon="ArrowLeft" @click="goBack">返回知识库</el-button>
    </div>

    <section v-if="kbStore.currentLoading && !kb" class="panel loading-panel">
      <el-skeleton :rows="4" animated />
    </section>

    <EmptyState
      v-else-if="!kb && kbStore.currentError"
      title="知识库加载失败"
      :description="kbStore.currentError"
    >
      <el-button :icon="Refresh" @click="reload">重试</el-button>
      <el-button @click="goBack">返回列表</el-button>
    </EmptyState>

    <template v-else-if="kb">
      <section class="panel kb-hero">
        <div class="kb-hero-main">
          <div class="row">
            <span class="kb-icon">
              <el-icon><Collection /></el-icon>
            </span>
            <h2 class="kb-title">{{ kb.name }}</h2>
          </div>
          <p class="kb-desc">{{ kb.description || '暂无描述' }}</p>
          <div class="kb-meta-row">
            <el-tag effect="plain" size="small">ID {{ kb.id }}</el-tag>
            <span>创建于 {{ formatDateTime(kb.created_at) }}</span>
            <span>{{ kb.doc_count }} 篇文档</span>
          </div>
        </div>

        <div class="kb-hero-actions">
          <el-button :icon="Edit" @click="openEdit">编辑</el-button>
          <el-button :icon="Search" @click="openSearch">检索测试</el-button>
          <el-button type="primary" :icon="ChatDotRound" @click="openChat">开始对话</el-button>
          <el-button type="danger" plain :icon="Delete" @click="handleDeleteKnowledgeBase">
            删除
          </el-button>
        </div>
      </section>

      <el-alert
        v-if="kbStore.currentError"
        :title="kbStore.currentError"
        type="warning"
        show-icon
        :closable="false"
      />

      <section class="panel section">
        <PageHeader
          title="文档"
          description="上传后由后端异步解析、分块与向量化，处理中的状态会自动刷新。"
        >
          <template #actions>
            <span class="stat-chip">就绪 {{ readyCount }}</span>
            <span v-if="processingCount" class="stat-chip warning">
              处理中 {{ processingCount }}
            </span>
            <span v-if="failedCount" class="stat-chip danger">失败 {{ failedCount }}</span>
            <el-button :icon="Refresh" :loading="documentsLoading" @click="loadDocuments()">
              刷新
            </el-button>
          </template>
        </PageHeader>

        <div class="upload-block">
          <el-upload
            class="uploader"
            drag
            :show-file-list="false"
            :disabled="uploading"
            accept=".pdf,.doc,.docx,.xlsx,.xlsm,.csv,.tsv,.txt,.md,.markdown"
            :http-request="handleUpload"
          >
            <el-icon class="upload-icon"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              将文件拖到此处，或 <em>点击上传</em>
            </div>
            <template #tip>
              <div class="el-upload__tip">
                支持 PDF / Word / Excel / CSV / Markdown / TXT，单次上传一个文件；上传后自动进入解析流水线。CSV 支持完整解析最多 100000 行 / 256 列，超限会报错；Excel 每个工作表目前仅解析前 2000 行 / 60 列。
              </div>
            </template>
          </el-upload>

          <div v-if="uploading" class="upload-progress">
            <el-progress :percentage="uploadPercent" :stroke-width="8" striped striped-flow />
            <span class="muted">正在上传文件…</span>
          </div>
        </div>

        <el-alert
          v-if="documentsError"
          :title="documentsError"
          type="error"
          show-icon
          :closable="false"
          class="docs-error"
        />

        <el-table v-loading="documentsLoading" :data="documents" empty-text="暂无文档">
          <el-table-column label="文件名" min-width="240">
            <template #default="{ row }">
              <div class="doc-name-cell">
                <el-icon class="doc-icon"><Document /></el-icon>
                <span class="doc-name">{{ row.filename }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="大小" width="110">
            <template #default="{ row }">{{ formatFileSize(row.size_bytes) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="130">
            <template #default="{ row }">
              <DocumentStatusTag :status="row.status" />
            </template>
          </el-table-column>
          <el-table-column label="上传时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="错误信息" min-width="180">
            <template #default="{ row }">
              <el-tooltip
                v-if="row.error_message"
                :content="row.error_message"
                placement="top"
              >
                <span class="error-text">{{ truncate(row.error_message, 30) }}</span>
              </el-tooltip>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="90" align="right">
            <template #default="{ row }">
              <el-button
                text
                type="danger"
                :loading="deletingDocumentId === String(row.id)"
                @click="handleDeleteDocument(row)"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </section>
    </template>

    <el-dialog
      v-model="editVisible"
      title="编辑知识库"
      width="480px"
      :close-on-click-modal="false"
    >
      <el-form
        ref="editFormRef"
        :model="editForm"
        :rules="editRules"
        label-position="top"
        @submit.prevent
      >
        <el-form-item label="名称" prop="name">
          <el-input v-model="editForm.name" maxlength="64" show-word-limit />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input
            v-model="editForm.description"
            type="textarea"
            :rows="3"
            maxlength="300"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.back-row {
  display: flex;
  align-items: center;
}

.loading-panel {
  padding: 24px;
}

.kb-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  padding: 24px;
  flex-wrap: wrap;
  background:
    radial-gradient(620px 200px at 100% 0%, rgba(79, 124, 255, 0.08), transparent 70%),
    var(--app-surface);
}

.kb-hero-main {
  min-width: 0;
  flex: 1;
}

.kb-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  color: var(--app-primary);
  background: rgba(59, 108, 246, 0.1);
  font-size: 21px;
}

.kb-title {
  font-size: 22px;
  font-weight: 700;
  word-break: break-word;
}

.kb-desc {
  margin-top: 10px;
  max-width: 720px;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--app-text-secondary);
  white-space: pre-wrap;
}

.kb-meta-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 14px;
  font-size: 12.5px;
  color: var(--app-muted);
}

.kb-hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px;
}

.stat-chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-secondary);
  background: #f1f4fa;
}

.stat-chip.warning {
  color: #b3730b;
  background: #fdf3e2;
}

.stat-chip.danger {
  color: #c2402f;
  background: #fdecea;
}

.upload-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.uploader :deep(.el-upload-dragger) {
  padding: 26px 20px;
  border-radius: var(--app-radius);
  border-color: var(--app-border-strong);
  background: #fafbfe;
  transition:
    border-color 0.2s ease,
    background 0.2s ease;
}

.uploader :deep(.el-upload-dragger:hover) {
  border-color: var(--app-primary);
  background: #f5f8ff;
}

.upload-icon {
  font-size: 40px;
  color: #9db5ff;
  margin-bottom: 6px;
}

.upload-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.upload-progress .el-progress {
  flex: 1;
}

.docs-error {
  border-radius: var(--app-radius-sm);
}

.doc-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.doc-icon {
  flex: none;
  color: var(--app-primary);
}

.doc-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error-text {
  color: #c2402f;
  cursor: help;
}
</style>
