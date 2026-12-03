<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { Cpu, InfoFilled, Key, Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

import { getApiBaseUrl, toApiError } from '@/api/http'
import { settingsApi, type ModelEndpoint, type ModelSettings } from '@/api/settings'
import PageHeader from '@/components/PageHeader.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const apiBaseUrl = getApiBaseUrl()
const runtimeMode = import.meta.env.MODE

const loading = ref(false)
const error = ref<string | null>(null)
const settings = ref<ModelSettings | null>(null)

const models = computed<ModelEndpoint[]>(() => settings.value?.models ?? [])

const retrievalItems = computed(() => {
  const data = settings.value?.retrieval
  if (!data) return []
  return [
    { label: '向量召回 top_k', value: String(data.vector_top_k ?? '—'), hint: '向量检索返回的候选条数' },
    { label: '关键词召回 top_k', value: String(data.keyword_top_k ?? '—'), hint: '全文检索返回的候选条数' },
    { label: '融合常数 k', value: String(data.fusion_k ?? '—'), hint: 'RRF 融合公式中的 k' },
    { label: '重排保留条数', value: String(data.rerank_top_n ?? '—'), hint: '重排后进入提示词与引用的条数' },
    { label: '分块 token 预算', value: String(data.chunk_tokens ?? '—'), hint: '单个分块的目标 token 数' },
    { label: '分块重叠 token', value: String(data.overlap_tokens ?? '—'), hint: '相邻分块的重叠量' },
  ]
})

const secretItems = computed(() => {
  const data = settings.value?.secrets
  if (!data) return []
  return Object.entries(data).map(([name, present]) => ({ name, present }))
})

function locationLabel(location: ModelEndpoint['location']): string {
  switch (location) {
    case 'local':
      return '容器内部'
    case 'external':
      return '外部网关'
    default:
      return '未配置'
  }
}

function locationTagType(location: ModelEndpoint['location']): 'success' | 'warning' | 'info' {
  if (location === 'local') return 'success'
  if (location === 'external') return 'warning'
  return 'info'
}

async function loadSettings(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    settings.value = await settingsApi.models()
  } catch (err) {
    error.value = toApiError(err).message
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadSettings()
})

function handleRefresh(): void {
  void loadSettings()
  ElMessage.success('已刷新后端配置')
}
</script>

<template>
  <div class="page">
    <PageHeader title="设置" description="查看账号信息，以及后端实际生效的模型与检索配置（只读）。">
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="handleRefresh">刷新</el-button>
      </template>
    </PageHeader>

    <el-alert
      type="info"
      show-icon
      :closable="false"
      title="配置来自后端运行时环境变量"
      description="本页只读：展示后端启动时实际生效的模型端点与检索参数，密钥仅显示是否注入，不回显内容。修改配置需调整部署环境变量后重启服务。"
    />

    <el-alert
      v-if="error"
      :title="`读取配置失败：${error}`"
      type="error"
      show-icon
      :closable="false"
    />

    <section class="panel section">
      <div class="section-head">
        <div class="section-title">
          <el-icon><Key /></el-icon>
          <h3>账号信息</h3>
        </div>
        <el-tag size="small" type="success" effect="plain">已登录</el-tag>
      </div>

      <el-descriptions :column="2" border>
        <el-descriptions-item label="用户名">
          {{ authStore.user?.username || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="显示名称">
          {{ authStore.displayName }}
        </el-descriptions-item>
        <el-descriptions-item label="接口基础路径">
          <code class="code">{{ apiBaseUrl }}</code>
        </el-descriptions-item>
        <el-descriptions-item label="前端运行模式">
          <code class="code">{{ runtimeMode }}</code>
        </el-descriptions-item>
      </el-descriptions>
    </section>

    <section class="panel section">
      <div class="section-head">
        <div class="section-title">
          <el-icon><Cpu /></el-icon>
          <h3>模型配置</h3>
        </div>
        <el-tag size="small" type="info" effect="plain">只读 · 后端生效值</el-tag>
      </div>

      <div v-if="loading && !models.length" class="config-grid">
        <el-skeleton v-for="i in 4" :key="i" :rows="3" animated class="config-card" />
      </div>

      <div v-else class="config-grid">
        <div v-for="item in models" :key="item.kind" class="config-card">
          <div class="config-head">
            <span class="config-label">{{ item.label }}</span>
            <el-tag
              size="small"
              :type="item.configured ? locationTagType(item.location) : 'danger'"
              effect="plain"
            >
              {{ item.configured ? locationLabel(item.location) : '未配置' }}
            </el-tag>
          </div>
          <p class="config-value">{{ item.model || '—' }}</p>
          <p v-if="item.base_url" class="config-endpoint">
            <code class="code">{{ item.base_url }}</code>
          </p>
          <p v-for="line in item.detail" :key="line" class="config-hint">{{ line }}</p>
          <p v-if="item.note" class="config-warning">{{ item.note }}</p>
        </div>
      </div>

      <div class="section-head sub">
        <div class="section-title">
          <h3>检索与切分</h3>
        </div>
      </div>
      <div class="config-grid compact">
        <div v-for="item in retrievalItems" :key="item.label" class="config-card">
          <span class="config-label">{{ item.label }}</span>
          <p class="config-value">{{ item.value }}</p>
          <p class="config-hint">{{ item.hint }}</p>
        </div>
      </div>

      <div class="section-head sub">
        <div class="section-title">
          <h3>密钥注入状态</h3>
        </div>
      </div>
      <div class="secret-row">
        <el-tag
          v-for="item in secretItems"
          :key="item.name"
          size="small"
          :type="item.present ? 'success' : 'info'"
          effect="plain"
        >
          {{ item.name }}：{{ item.present ? '已注入' : '未设置' }}
        </el-tag>
      </div>

      <div class="readonly-note">
        <el-icon><InfoFilled /></el-icon>
        <span>
          标记为「容器内部」的端点表示由 podman-compose 内的服务提供（如 xinference 的 bge-m3 / bge-reranker-v2-m3），
          不产生外部调用费用；「外部网关」表示调用第三方 API。密钥值不会出现在本页。
        </span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.section {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-title .el-icon {
  color: var(--app-primary);
  font-size: 17px;
}

.section-title h3 {
  font-size: 15px;
  font-weight: 650;
}

.code {
  padding: 2px 6px;
  border-radius: 6px;
  background: #f1f4fa;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12.5px;
  color: var(--app-text-secondary);
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}

.config-card {
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius);
  background: #fbfcff;
}

.config-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.config-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text-secondary);
}

.config-value {
  margin-top: 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
}

.config-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--app-muted);
}

.section-head.sub {
  margin-top: 4px;
}

.config-grid.compact {
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.config-endpoint {
  margin-top: 6px;
}

.config-warning {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: #c45656;
}

.secret-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.readonly-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--app-radius-sm);
  background: #f7f9fd;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--app-muted);
}

.readonly-note .el-icon {
  flex: none;
  margin-top: 2px;
  color: var(--app-primary);
}
</style>
