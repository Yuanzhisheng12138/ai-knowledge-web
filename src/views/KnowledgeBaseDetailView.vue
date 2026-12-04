<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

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

import { chatApi } from '@/api/chat'
import { knowledgeBaseApi, type GrafanaMiniDashboard, type GrafanaPanelOption, type GrafanaPreview, type GrafanaTarget, type GrafanaTargets } from '@/api/knowledgeBase'
import { documentApi } from '@/api/document'
import { toApiError } from '@/api/http'
import DocumentStatusTag from '@/components/DocumentStatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useKnowledgeBaseStore } from '@/stores/knowledgeBase'
import type { KnowledgeBaseDocument } from '@/types'
import { isDocumentProcessing } from '@/utils/document'
import { grafanaAliasPattern } from '@/utils/grafana'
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

const grafana = ref<(GrafanaTargets & { kbId: string; error: string }) | null>(null)
const grafanaAlias = ref('')
const grafanaWindow = ref('1h')
const openingGrafana = ref(false)
const grafanaSettingsVisible = ref(false)
const grafanaFormVisible = ref(false)
const grafanaSaving = ref(false)
const editingGrafana = ref(false)
const grafanaForm = reactive({ alias: '', url: '', question_keywords: [] as string[] })
const miniVisible = ref(false)
const miniURL = ref('')
const miniSourceTitle = ref('')
const miniOptions = ref<GrafanaPanelOption[]>([])
const miniSelection = ref<GrafanaPanelOption[]>([])
const maxMiniPanels = 50
const miniKeywords = ref<string[]>([])
const miniName = ref('')
const editingMiniID = ref('')
const miniTable = ref<{ toggleRowSelection: (row: GrafanaPanelOption, selected?: boolean) => void }>()
const miniDashboards = ref<GrafanaMiniDashboard[]>([])
const miniLoading = ref(false)
const miniSaving = ref(false)
const miniError = ref('')
let miniRequest = 0
const fixedVars = ref<string[]>([])
const panelLink = computed<URL | null>(() => {
  try {
    return new URL(grafanaForm.url.trim())
  } catch {
    return null
  }
})
const bucketValue = computed(() => panelLink.value?.searchParams.get('var-bucket') ?? '')
const availableVars = computed<string[]>(() => {
  const keys = panelLink.value?.searchParams.keys() ?? []
  return [...new Set([...keys].filter((key) => key.startsWith('var-') && key !== 'var-bucket').map((key) => key.slice(4)))]
})
const savedVars = computed(() => [
  ...(bucketValue.value ? ['bucket'] : []),
  ...availableVars.value.filter((name) => fixedVars.value.includes(name)),
])
const templateURL = computed(() => {
  const parsed = panelLink.value
  if (!parsed) return ''
  const params = new URLSearchParams()
  const orgId = parsed.searchParams.get('orgId')
  const panelId = parsed.searchParams.get('viewPanel') ?? parsed.searchParams.get('panelId')
  if (!panelId) return ''
  if (orgId) params.set('orgId', orgId)
  params.set('viewPanel', panelId)
  for (const name of savedVars.value) {
    params.set(`var-${name}`, parsed.searchParams.get(`var-${name}`) ?? '')
  }
  return `${parsed.origin}${parsed.pathname}?${params.toString()}`
})
const queryStatusLabels = { ok: '有数据', empty: '无数据', failed: '失败' }
const previewMinutes = ref(60)
const grafanaPreview = ref<GrafanaPreview | null>(null)
const previewError = ref('')
const previewLoading = ref(false)
let previewRequest: AbortController | null = null
const grafanaForKb = computed(() => (grafana.value?.kbId === id.value ? grafana.value : null))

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
  previewRequest?.abort()
})

watch(id, () => {
  grafanaSettingsVisible.value = false
  miniVisible.value = false
  miniDashboards.value = []
  grafanaFormVisible.value = false
  documents.value = []
  documentsError.value = ''
  stopPolling()
  void loadAll()
})

watch(
  [grafanaFormVisible, () => grafanaForm.url, previewMinutes],
  () => {
    previewRequest?.abort()
    previewRequest = null
    previewLoading.value = false
    previewError.value = ''
    grafanaPreview.value = null
  },
  { flush: 'sync' },
)

watch([miniURL, miniVisible], () => {
  miniRequest++
  miniSourceTitle.value = ''
  miniOptions.value = []
  miniSelection.value = []
  miniError.value = ''
  miniLoading.value = false
}, { flush: 'sync' })

async function loadAll(): Promise<void> {
  if (!id.value) return
  await Promise.all([kbStore.fetchOne(id.value), loadDocuments(), loadGrafanaTargets()])
}

async function loadGrafanaTargets(): Promise<void> {
  const kbId = id.value
  try {
    const [response, groups] = await Promise.all([knowledgeBaseApi.grafanaTargets(kbId), knowledgeBaseApi.grafanaMiniDashboards(kbId)])
    if (id.value !== kbId) return
    const items = response.items ?? []
    miniDashboards.value = groups.items ?? []
    grafana.value = { kbId, items, targets: response.targets ?? [], can_manage: response.can_manage, error: '' }
    if (!items.includes(grafanaAlias.value)) grafanaAlias.value = items[0] ?? ''
  } catch (error) {
    if (id.value !== kbId) return
    grafana.value = { kbId, items: [], targets: [], can_manage: false, error: toApiError(error).message }
    grafanaAlias.value = ''
  }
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

function openGrafanaForm(target?: GrafanaTarget): void {
  editingGrafana.value = target?.editable ?? false
  grafanaForm.alias = editingGrafana.value ? (target?.alias ?? '') : ''
  grafanaForm.url = target?.url ?? ''
  grafanaForm.question_keywords = [...(target?.question_keywords ?? [])]
  fixedVars.value = editingGrafana.value ? [...availableVars.value] : []
  previewMinutes.value = 60
  grafanaFormVisible.value = true
}

function miniPanelTitles(group: GrafanaMiniDashboard): string {
  return group.panels.map((panel) => panel.title).join('、')
}

function openGrafanaMini(group?: GrafanaMiniDashboard): void {
  editingMiniID.value = group?.id ?? ''
  miniName.value = group?.name ?? ''
  miniURL.value = group?.dashboard_url ?? ''
  miniKeywords.value = [...(group?.keywords ?? [])]
  miniVisible.value = true
  if (group) void fetchGrafanaPanels(group.panels.map((panel) => panel.id))
}

async function fetchGrafanaPanels(selectedIDs = miniSelection.value.map((panel) => panel.id)): Promise<void> {
  const kbId = id.value
  const url = miniURL.value.trim()
  if (!kbId || miniLoading.value || !url) return
  const request = ++miniRequest
  miniLoading.value = true
  miniError.value = ''
  miniOptions.value = []
  miniSelection.value = []
  try {
    const result = await knowledgeBaseApi.listGrafanaPanels(kbId, url)
    if (request !== miniRequest || kbId !== id.value) return
    miniSourceTitle.value = result.title
    miniOptions.value = result.panels
    await nextTick()
    if (request !== miniRequest || kbId !== id.value) return
    for (const panel of miniOptions.value) {
      if (panel.selectable && selectedIDs.includes(panel.id)) miniTable.value?.toggleRowSelection(panel, true)
    }
    if (selectedIDs.some((selected) => !result.panels.some((panel) => panel.id === selected && panel.selectable))) {
      miniError.value = '部分原有面板已移除或不可查询，保存前请核对选择。'
    }
  } catch (error) {
    if (request === miniRequest) miniError.value = toApiError(error).message
  } finally {
    if (request === miniRequest) miniLoading.value = false
  }
}

async function saveGrafanaMini(): Promise<void> {
  const kbId = id.value
  if (!kbId || miniSaving.value) return
  const payload = {
    name: miniName.value.trim(),
    dashboard_url: miniURL.value.trim(),
    panel_ids: miniSelection.value.map((panel) => panel.id),
    keywords: miniKeywords.value,
  }
  if (!payload.name || !payload.keywords.length || payload.panel_ids.length < 1 || payload.panel_ids.length > maxMiniPanels) {
    miniError.value = `请填写名称和关键词，并选择 1–${maxMiniPanels} 个面板。`
    return
  }
  miniSaving.value = true
  miniError.value = ''
  try {
    if (editingMiniID.value) {
      await knowledgeBaseApi.updateGrafanaMiniDashboard(kbId, editingMiniID.value, payload)
    } else {
      await knowledgeBaseApi.createGrafanaMiniDashboard(kbId, payload)
    }
    if (id.value !== kbId) return
    miniVisible.value = false
    await loadGrafanaTargets()
    ElMessage.success('mini Dashboard 已保存')
  } catch (error) {
    if (id.value === kbId && miniVisible.value) miniError.value = toApiError(error).message
  } finally {
    miniSaving.value = false
  }
}

async function deleteGrafanaMini(group: GrafanaMiniDashboard): Promise<void> {
  const kbId = id.value
  try {
    await ElMessageBox.confirm(`确定删除「${group.name}」？原 Grafana 看板和面板不受影响。`, '删除 mini Dashboard', { type: 'warning' })
  } catch {
    return
  }
  if (id.value !== kbId) return
  try {
    await knowledgeBaseApi.removeGrafanaMiniDashboard(kbId, group.id)
    if (id.value === kbId) await loadGrafanaTargets()
    ElMessage.success('mini Dashboard 已删除')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  }
}

async function testGrafanaTarget(): Promise<void> {
  const kbId = id.value
  const url = grafanaForm.url.trim()
  if (!kbId || previewLoading.value) return
  previewError.value = ''
  grafanaPreview.value = null
  if (!/^https?:\/\//i.test(url)) {
    previewError.value = '请填写完整的 Grafana 面板链接。'
    return
  }

  const controller = new AbortController()
  previewRequest = controller
  previewLoading.value = true
  try {
    const response = await knowledgeBaseApi.testGrafanaTarget(
      kbId,
      { url, window_minutes: previewMinutes.value },
      controller.signal,
    )
    if (!controller.signal.aborted) grafanaPreview.value = response
  } catch (error) {
    if (!controller.signal.aborted) previewError.value = toApiError(error).message
  } finally {
    if (previewRequest === controller) {
      previewRequest = null
      previewLoading.value = false
    }
  }
}

async function saveGrafanaTarget(): Promise<void> {
  const kbId = id.value
  const alias = grafanaForm.alias.trim()
  const url = grafanaForm.url.trim()
  if (grafanaSaving.value || !kbId) return
  if (!grafanaAliasPattern.test(alias)) {
    ElMessage.warning('别名需为 1–64 个字符，可用中文、字母、数字、连字符或下划线，并以字母或数字开头')
    return
  }
  if (!/^https?:\/\//i.test(url)) {
    ElMessage.warning('请填写以 http:// 或 https:// 开头的 Grafana 面板链接')
    return
  }
  grafanaSaving.value = true
  try {
    const payload = { alias, url, fixed_vars: savedVars.value, question_keywords: grafanaForm.question_keywords }
    if (editingGrafana.value) {
      await knowledgeBaseApi.updateGrafanaTarget(kbId, payload)
    } else {
      await knowledgeBaseApi.createGrafanaTarget(kbId, payload)
    }
    if (id.value !== kbId) return
    grafanaFormVisible.value = false
    await loadGrafanaTargets()
    if (grafanaForKb.value?.items.includes(alias)) grafanaAlias.value = alias
    ElMessage.success('面板绑定已保存')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    grafanaSaving.value = false
  }
}

async function deleteGrafanaTarget(target: GrafanaTarget): Promise<void> {
  const kbId = id.value
  try {
    await ElMessageBox.confirm(`确定删除「${target.alias}」的知识库绑定？`, '删除面板绑定', { type: 'warning' })
  } catch {
    return
  }
  if (id.value !== kbId) return
  try {
    await knowledgeBaseApi.removeGrafanaTarget(kbId, target.alias)
    if (id.value === kbId) await loadGrafanaTargets()
    ElMessage.success('面板绑定已删除')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  }
}

async function openGrafanaChat(): Promise<void> {
  const kbId = id.value
  const alias = grafanaAlias.value
  const window = grafanaWindow.value
  if (!kbId || !alias || openingGrafana.value) return
  openingGrafana.value = true
  try {
    const session = await chatApi.createSession({ knowledge_base_id: kbId, title: `Grafana · ${alias}` })
    if (id.value !== kbId) return
    await router.push({
      name: 'chat-session',
      params: { sessionId: String(session.id) },
      query: { kb: kbId, grafana: alias, window },
    })
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    openingGrafana.value = false
  }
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
        <PageHeader title="Grafana 监控">
          <template v-if="grafanaForKb?.can_manage" #actions>
            <el-button @click="grafanaSettingsVisible = true">管理 mini Dashboard</el-button>
          </template>
        </PageHeader>
        <el-alert v-if="grafanaForKb?.error" :title="grafanaForKb.error" type="warning" :closable="false" />
        <p v-if="miniDashboards.length" class="kb-desc">
          已配置 {{ miniDashboards.length }} 个 mini Dashboard。对话中粘贴 Grafana 看板链接并描述问题，即可查询匹配的面板组。
        </p>
        <div v-if="grafanaForKb?.items.length" class="grafana-controls">
          <el-select v-model="grafanaAlias" aria-label="监控面板">
            <el-option v-for="alias in grafanaForKb.items" :key="alias" :label="alias" :value="alias" />
          </el-select>
          <el-select v-model="grafanaWindow" aria-label="查询时间">
            <el-option label="最近 15 分钟" value="15m" />
            <el-option label="最近 1 小时" value="1h" />
            <el-option label="最近 6 小时" value="6h" />
            <el-option label="最近 24 小时" value="24h" />
          </el-select>
          <el-button type="primary" :loading="openingGrafana" @click="openGrafanaChat">在对话中查询</el-button>
        </div>
        <p v-else-if="!miniDashboards.length && !grafanaForKb?.error" class="kb-desc">{{ grafanaForKb ? '此知识库还没有配置 mini Dashboard。' : '正在加载 Grafana 配置…' }}</p>
      </section>

      <el-dialog v-model="grafanaSettingsVisible" title="管理 Grafana 配置" width="min(860px, 94vw)">
        <el-button type="primary" @click="openGrafanaMini()">新建 mini Dashboard</el-button>
        <el-table :data="miniDashboards" row-key="id" empty-text="尚未创建 mini Dashboard">
          <el-table-column prop="name" label="mini Dashboard" min-width="150" />
          <el-table-column prop="dashboard_url" label="Grafana 基础链接" min-width="180" show-overflow-tooltip />
          <el-table-column label="面板" min-width="210" show-overflow-tooltip>
            <template #default="{ row }">{{ miniPanelTitles(row) }}</template>
          </el-table-column>
          <el-table-column label="关键词" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.keywords.join('、') }}</template>
          </el-table-column>
          <el-table-column label="操作" width="140">
            <template #default="{ row }">
              <el-button link type="primary" @click="openGrafanaMini(row)">编辑</el-button>
              <el-button link type="danger" @click="deleteGrafanaMini(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <p v-if="grafanaForKb?.targets.length" class="grafana-preview-heading"><strong>单面板绑定</strong></p>
        <el-table v-if="grafanaForKb?.targets.length" :data="grafanaForKb.targets" row-key="alias">
          <el-table-column prop="alias" label="别名" min-width="160" />
          <el-table-column label="问题关键词" min-width="160">
            <template #default="{ row }">{{ row.question_keywords?.join('、') || '—' }}</template>
          </el-table-column>
          <el-table-column label="来源" width="110">
            <template #default="{ row }">{{ row.editable ? '知识库' : '环境配置' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="175">
            <template #default="{ row }">
              <template v-if="row.editable">
                <el-button link type="primary" @click="openGrafanaForm(row)">编辑</el-button>
                <el-button link type="danger" @click="deleteGrafanaTarget(row)">删除</el-button>
              </template>
              <el-button v-else link type="primary" @click="openGrafanaForm(row)">复制为新绑定</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-dialog>
      <el-dialog v-model="miniVisible" :title="editingMiniID ? '编辑 mini Dashboard' : '新建 mini Dashboard'" width="min(850px, 94vw)">
        <el-form label-position="top" @submit.prevent="fetchGrafanaPanels()">
          <el-form-item label="名称">
            <el-input v-model="miniName" maxlength="64" placeholder="例如 PCS 停机排查" />
          </el-form-item>
          <el-form-item label="这组面板用于排查什么">
            <el-select v-model="miniKeywords" multiple filterable allow-create default-first-option :reserve-keyword="false"
              placeholder="例如 停机、脱网、功率中断，每个词输入后按回车" />
          </el-form-item>
          <el-form-item label="Grafana 基础链接">
            <el-input v-model="miniURL" type="textarea" :rows="2" maxlength="4096" :disabled="miniSaving"
              placeholder="粘贴外层 Grafana 看板链接" />
            <span class="grafana-form-hint">对话按看板 UID、组织和实例匹配模板。已设为互通的区域可以复用模板，取数使用粘贴的链接。</span>
          </el-form-item>
          <el-button :loading="miniLoading" :disabled="!miniURL.trim() || miniSaving" @click="fetchGrafanaPanels()">
            获取面板列表
          </el-button>
        </el-form>
        <el-alert v-if="miniError" :title="miniError" type="error" :closable="false" show-icon />
        <div v-if="miniSourceTitle">
          <p class="grafana-preview-heading"><strong>{{ miniSourceTitle }}</strong> · 已选 {{ miniSelection.length }} / {{ maxMiniPanels }} 个</p>
          <el-alert v-if="miniSelection.length > maxMiniPanels" :title="`最多可选 ${maxMiniPanels} 个面板，请取消多余选择。`"
            type="warning" :closable="false" />
          <el-table ref="miniTable" :data="miniOptions" row-key="id" max-height="390" @selection-change="miniSelection = $event">
            <el-table-column type="selection" width="48" :selectable="(row: GrafanaPanelOption) => row.selectable && !miniSaving" />
            <el-table-column prop="title" label="面板" min-width="220" />
            <el-table-column prop="group" label="分区" min-width="130" />
            <el-table-column label="查询" width="110">
              <template #default="{ row }">{{ row.selectable ? row.query_count + ' 条' : '暂不支持' }}</template>
            </el-table-column>
          </el-table>
          <p class="grafana-form-hint">选中的面板保存为一组。对话会依据故障描述和关键词选择相关面板，设备变量和时间来自粘贴的链接。</p>
        </div>
        <template #footer>
          <el-button :disabled="miniSaving" @click="miniVisible = false">取消</el-button>
          <el-button type="primary" :loading="miniSaving" :disabled="!miniSelection.length || miniSelection.length > maxMiniPanels || miniLoading"
            @click="saveGrafanaMini">保存 mini Dashboard</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="grafanaFormVisible" :title="editingGrafana ? '编辑面板' : '添加面板'" width="min(760px, 94vw)">
        <el-form label-position="top" @submit.prevent="saveGrafanaTarget">
          <el-form-item label="别名">
            <el-input v-model="grafanaForm.alias" :disabled="editingGrafana" maxlength="64" placeholder="例如 有功功率" />
          </el-form-item>
          <el-form-item label="问题关键词">
            <el-select v-model="grafanaForm.question_keywords" multiple filterable allow-create default-first-option :reserve-keyword="false"
              placeholder="例如 PCS停机、告警，每个词输入后按回车" />
            <span class="grafana-form-hint">对话问题包含任意一个关键词时，会优先使用此模板。</span>
          </el-form-item>
          <el-form-item label="Grafana 面板链接">
            <el-input v-model="grafanaForm.url" type="textarea" :rows="2" maxlength="4096" />
            <span class="grafana-form-hint">链接须带 viewPanel 或 panelId。取数使用链接中的 Grafana 地址和设备变量。</span>
          </el-form-item>
          <el-form-item label="保存为面板模板">
            <div v-if="bucketValue" class="grafana-bucket">
              <el-tag type="info">固定 var-bucket={{ bucketValue }}</el-tag>
            </div>
            <el-select v-if="availableVars.length" v-model="fixedVars" multiple clearable placeholder="选择其他需要固定的变量">
              <el-option v-for="name in availableVars" :key="name" :label="name" :value="name" />
            </el-select>
            <span class="grafana-form-hint">有 var-bucket 时自动固定。其余设备变量由对话中粘贴的完整链接补齐。</span>
            <code v-if="templateURL" class="grafana-template-url">{{ templateURL }}</code>
          </el-form-item>
          <el-form-item label="测试时段">
            <el-select v-model="previewMinutes" style="width: 12rem" aria-label="测试时段">
              <el-option label="最近 15 分钟" :value="15" />
              <el-option label="最近 1 小时" :value="60" />
              <el-option label="最近 3 小时" :value="180" />
              <el-option label="最近 6 小时" :value="360" />
            </el-select>
            <el-button
              class="grafana-preview-button"
              :loading="previewLoading"
              :disabled="!grafanaForm.url.trim()"
              @click="testGrafanaTarget"
            >测试取数</el-button>
          </el-form-item>
        </el-form>
        <div aria-live="polite">
          <el-alert v-if="previewError" :title="previewError" type="error" :closable="false" show-icon />
          <el-alert
            v-else-if="grafanaPreview?.status === 'empty'"
            title="本时段没有返回数据。可以扩大时段，或确认填写的是包含设备变量的完整链接。"
            type="info"
            :closable="false"
            show-icon
          />
          <el-alert
            v-else-if="grafanaPreview?.status === 'failed'"
            title="面板查询失败，请核对数据源后重试。"
            type="error"
            :closable="false"
            show-icon
          />
          <div v-if="grafanaPreview?.queries?.length" class="grafana-query-status">
            <el-tag v-for="(query, index) in grafanaPreview.queries" :key="index" size="small"
              :type="query.status === 'ok' ? 'success' : query.status === 'failed' ? 'danger' : 'info'">
              {{ query.ref }} · {{ queryStatusLabels[query.status] }}
            </el-tag>
          </div>
          <template v-if="grafanaPreview?.status === 'ok'">
            <p class="grafana-preview-heading"><strong>{{ grafanaPreview.title }}</strong> · {{ grafanaPreview.time_range }}</p>
            <el-table :data="grafanaPreview.rows" max-height="260" size="small">
              <el-table-column prop="query" label="查询" width="75" />
              <el-table-column prop="field" label="字段 / 序列" min-width="170" show-overflow-tooltip />
              <el-table-column label="最后值" min-width="90" show-overflow-tooltip>
                <template #default="{ row }"><span :title="row.last_at">{{ row.last || '—' }}</span></template>
              </el-table-column>
              <el-table-column label="最小 / 最大" min-width="135" show-overflow-tooltip>
                <template #default="{ row }">{{ row.min || '—' }} / {{ row.max || '—' }}</template>
              </el-table-column>
              <el-table-column label="单位" width="70">
                <template #default="{ row }">{{ row.unit || '—' }}</template>
              </el-table-column>
              <el-table-column prop="samples" label="样本数" width="80" />
            </el-table>
          </template>
        </div>
        <template #footer>
          <el-button @click="grafanaFormVisible = false">取消</el-button>
          <el-button type="primary" :loading="grafanaSaving" @click="saveGrafanaTarget">保存</el-button>
        </template>
      </el-dialog>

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
.grafana-controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, max-content));
  gap: 12px;
  align-items: center;
}

.grafana-bucket {
  width: 100%;
}

.grafana-template-url {
  display: block;
  width: 100%;
  overflow-wrap: anywhere;
  line-height: 1.5;
}

.grafana-query-status {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0;
}

.grafana-preview-button {
  margin-left: 8px;
}

.grafana-preview-heading {
  margin: 8px 0;
}

.grafana-form-hint {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.grafana-controls .el-select {
  width: 12rem;
}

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
