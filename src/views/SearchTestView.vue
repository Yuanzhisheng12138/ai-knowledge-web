<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { ChatDotRound, Document, Refresh, Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'

import { toApiError } from '@/api/http'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useKnowledgeBaseStore } from '@/stores/knowledgeBase'
import type { SearchResultItem } from '@/types'
import { formatPageLabel, formatScore, scoreToPercent } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const kbStore = useKnowledgeBaseStore()

const selectedKbId = ref('')
const query = ref('')
const topK = ref(5)
const loading = ref(false)
const searched = ref(false)
const error = ref('')
const elapsedMs = ref(0)
const results = ref<SearchResultItem[]>([])

onMounted(async () => {
  if (!kbStore.items.length) {
    await kbStore.fetchList()
  }
  const queryKb = typeof route.query.kb === 'string' ? route.query.kb : ''
  const firstKb = kbStore.items[0] ? String(kbStore.items[0].id) : ''
  selectedKbId.value = queryKb || firstKb
})

async function reloadKnowledgeBases(): Promise<void> {
  await kbStore.fetchList()
  if (!selectedKbId.value && kbStore.items.length) {
    selectedKbId.value = String(kbStore.items[0].id)
  }
}

async function handleSearch(): Promise<void> {
  if (loading.value) return
  if (!selectedKbId.value) {
    ElMessage.warning('请先选择知识库')
    return
  }
  const text = query.value.trim()
  if (!text) {
    ElMessage.warning('请输入检索问题')
    return
  }

  loading.value = true
  searched.value = true
  error.value = ''
  const start = performance.now()

  try {
    const response = await knowledgeBaseApi.search(selectedKbId.value, {
      query: text,
      top_k: topK.value,
    })
    results.value = response.items ?? []
    elapsedMs.value = Math.max(0, Math.round(performance.now() - start))
  } catch (err) {
    results.value = []
    error.value = toApiError(err).message
  } finally {
    loading.value = false
  }
}

function handleQueryKeydown(event: Event): void {
  if (!(event instanceof KeyboardEvent)) return
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void handleSearch()
}

function goChat(): void {
  void router.push({
    name: 'chat',
    query: selectedKbId.value ? { kb: selectedKbId.value } : {},
  })
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="检索测试"
      description="直接验证知识库的召回效果，观察命中片段与相关度分数。"
    >
      <template #actions>
        <el-button :icon="ChatDotRound" @click="goChat">去对话</el-button>
      </template>
    </PageHeader>

    <el-alert
      v-if="kbStore.error"
      :title="kbStore.error"
      type="error"
      show-icon
      :closable="false"
    >
      <el-button link type="primary" @click="reloadKnowledgeBases">重新加载</el-button>
    </el-alert>

    <section class="panel search-form">
      <div class="form-grid">
        <div class="field">
          <label class="field-label">知识库</label>
          <el-select
            v-model="selectedKbId"
            placeholder="选择知识库"
            :disabled="!kbStore.items.length"
            class="full-width"
          >
            <el-option
              v-for="kb in kbStore.items"
              :key="kb.id"
              :label="kb.name"
              :value="String(kb.id)"
            />
          </el-select>
          <p v-if="!kbStore.items.length" class="field-hint">
            暂无知识库，请先创建知识库并上传文档。
          </p>
        </div>

        <div class="field topk-field">
          <label class="field-label">返回条数（top_k）</label>
          <el-input-number
            v-model="topK"
            :min="1"
            :max="20"
            :step="1"
            controls-position="right"
            class="full-width"
          />
        </div>
      </div>

      <div class="field">
        <label class="field-label">检索问题</label>
        <el-input
          v-model="query"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="例如：如何申请报销？"
          @keydown.enter.exact="handleQueryKeydown"
        />
      </div>

      <div class="form-actions">
        <span v-if="searched && !loading && !error" class="muted">
          共 {{ results.length }} 条结果，用时 {{ elapsedMs }} ms
        </span>
        <span v-else />
        <el-button type="primary" :icon="Search" :loading="loading" @click="handleSearch">
          开始检索
        </el-button>
      </div>
    </section>

    <div v-if="loading" class="results">
      <div v-for="index in 3" :key="index" class="panel result-card">
        <el-skeleton :rows="3" animated />
      </div>
    </div>

    <EmptyState
      v-else-if="error"
      title="检索失败"
      :description="error"
    >
      <el-button :icon="Refresh" @click="handleSearch">重试</el-button>
    </EmptyState>

    <EmptyState
      v-else-if="searched && !results.length"
      title="没有命中片段"
      description="尝试换个问法，或确认相关文档已完成解析并进入「已就绪」状态。"
    />

    <EmptyState
      v-else-if="!searched"
      title="输入问题开始检索"
      description="检索结果会展示文档名、页码、片段内容与相关度分数，可用于评估召回质量。"
    />

    <div v-else class="results">
      <article
        v-for="(item, index) in results"
        :key="`${item.chunk_id}-${index}`"
        class="panel result-card"
      >
        <div class="result-head">
          <div class="result-title">
            <span class="rank">#{{ index + 1 }}</span>
            <el-icon class="doc-icon"><Document /></el-icon>
            <span class="doc-name">{{ item.document_name || '未知文档' }}</span>
            <el-tag size="small" type="info" effect="plain">
              {{ formatPageLabel(item.page) }}
            </el-tag>
          </div>

          <div class="score">
            <span class="score-text">{{ formatScore(item.score) }}</span>
            <el-progress
              :percentage="scoreToPercent(item.score) ?? 0"
              :stroke-width="6"
              :show-text="false"
              class="score-bar"
            />
          </div>
        </div>

        <p class="result-content">{{ item.content }}</p>

        <div class="result-foot">
          <span>片段 ID {{ item.chunk_id }}</span>
          <span>文档 ID {{ item.document_id }}</span>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.search-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px;
}

.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 18px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text-secondary);
}

.field-hint {
  font-size: 12px;
  color: var(--app-muted);
}

.full-width {
  width: 100%;
}

.form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 4px;
  border-top: 1px solid var(--app-border);
}

.form-actions .el-button {
  margin-left: auto;
}

.results {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.result-card {
  padding: 18px 20px;
}

.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.result-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(59, 108, 246, 0.1);
  color: var(--app-primary);
  font-size: 12px;
  font-weight: 700;
}

.doc-icon {
  color: var(--app-primary);
}

.doc-name {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 360px;
}

.score {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 180px;
}

.score-text {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-text-secondary);
  font-variant-numeric: tabular-nums;
}

.score-bar {
  flex: 1;
  min-width: 90px;
}

.result-content {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: var(--app-radius-sm);
  background: #f7f9fd;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--app-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

.result-foot {
  display: flex;
  gap: 16px;
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--app-muted);
}

@media (max-width: 760px) {
  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .form-actions .el-button {
    width: 100%;
  }

  .score {
    width: 100%;
  }
}
</style>
