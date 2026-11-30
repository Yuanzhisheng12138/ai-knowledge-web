<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import {
  ArrowRight,
  ChatDotRound,
  Collection,
  Delete,
  Plus,
  Refresh,
  Search,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { useRouter } from 'vue-router'

import { toApiError } from '@/api/http'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useKnowledgeBaseStore } from '@/stores/knowledgeBase'
import type { KnowledgeBase } from '@/types'
import { formatDateTime } from '@/utils/format'

const router = useRouter()
const kbStore = useKnowledgeBaseStore()

const dialogVisible = ref(false)
const creating = ref(false)
const deletingId = ref('')
const formRef = ref<FormInstance>()

const form = reactive({
  name: '',
  description: '',
})

const rules: FormRules = {
  name: [
    { required: true, message: '请输入知识库名称', trigger: 'blur' },
    { max: 64, message: '名称不能超过 64 个字符', trigger: 'blur' },
  ],
  description: [{ max: 300, message: '描述不能超过 300 个字符', trigger: 'blur' }],
}

onMounted(() => {
  void kbStore.fetchList()
})

function openCreate(): void {
  form.name = ''
  form.description = ''
  dialogVisible.value = true
  formRef.value?.clearValidate()
}

function openDetail(kb: KnowledgeBase): void {
  void router.push({ name: 'knowledge-base-detail', params: { id: String(kb.id) } })
}

function openChat(kb: KnowledgeBase): void {
  void router.push({ name: 'chat', query: { kb: String(kb.id) } })
}

function openSearch(kb: KnowledgeBase): void {
  void router.push({ name: 'search', query: { kb: String(kb.id) } })
}

async function submitCreate(): Promise<void> {
  if (!formRef.value || creating.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  creating.value = true
  try {
    const created = await kbStore.create({
      name: form.name.trim(),
      description: form.description.trim(),
    })
    dialogVisible.value = false
    ElMessage.success('知识库已创建')
    openDetail(created)
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    creating.value = false
  }
}

async function handleDelete(kb: KnowledgeBase): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除知识库「${kb.name}」吗？其中的文档与对话记录将不可恢复。`,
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

  deletingId.value = String(kb.id)
  try {
    await kbStore.remove(kb.id)
    ElMessage.success('知识库已删除')
  } catch (error) {
    ElMessage.error(toApiError(error).message)
  } finally {
    deletingId.value = ''
  }
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="知识库"
      description="按主题组织文档，作为检索与对话的知识来源。"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="kbStore.loading" @click="kbStore.fetchList()">
          刷新
        </el-button>
        <el-button type="primary" :icon="Plus" @click="openCreate">新建知识库</el-button>
      </template>
    </PageHeader>

    <el-alert
      v-if="kbStore.error"
      :title="kbStore.error"
      type="error"
      show-icon
      :closable="false"
    />

    <div v-loading="kbStore.loading && kbStore.items.length > 0" class="kb-content">
      <div v-if="kbStore.loading && !kbStore.items.length" class="skeleton-grid">
        <div v-for="index in 3" :key="index" class="panel skeleton-card">
          <el-skeleton :rows="3" animated />
        </div>
      </div>

      <EmptyState
        v-else-if="!kbStore.items.length"
        :title="kbStore.error ? '知识库加载失败' : '还没有知识库'"
        :description="
          kbStore.error
            ? '请确认后端服务已启动，或稍后重试。'
            : '创建知识库后即可上传文档、测试检索并开始带引用溯源的对话。'
        "
      >
        <el-button v-if="kbStore.error" :icon="Refresh" @click="kbStore.fetchList()">
          重新加载
        </el-button>
        <el-button v-else type="primary" :icon="Plus" @click="openCreate">
          创建第一个知识库
        </el-button>
      </EmptyState>

      <div v-else class="kb-grid">
        <article
          v-for="kb in kbStore.items"
          :key="kb.id"
          class="kb-card panel"
          role="button"
          tabindex="0"
          @click="openDetail(kb)"
          @keydown.enter="openDetail(kb)"
        >
          <div class="kb-top">
            <span class="kb-icon">
              <el-icon><Collection /></el-icon>
            </span>
            <div class="kb-meta">
              <h3 class="kb-name">{{ kb.name }}</h3>
              <p class="kb-desc clamp-2">{{ kb.description || '暂无描述' }}</p>
            </div>
          </div>

          <div class="kb-stats">
            <span class="stat">
              <strong>{{ kb.doc_count }}</strong>
              篇文档
            </span>
            <span class="stat-divider" />
            <span>{{ formatDateTime(kb.created_at) }}</span>
          </div>

          <div class="kb-footer" @click.stop>
            <el-button text type="primary" @click="openDetail(kb)">
              进入知识库
              <el-icon class="el-icon--right"><ArrowRight /></el-icon>
            </el-button>
            <div class="kb-tools">
              <el-tooltip content="开始对话" placement="top">
                <el-button circle size="small" :icon="ChatDotRound" @click="openChat(kb)" />
              </el-tooltip>
              <el-tooltip content="检索测试" placement="top">
                <el-button circle size="small" :icon="Search" @click="openSearch(kb)" />
              </el-tooltip>
              <el-tooltip content="删除知识库" placement="top">
                <el-button
                  circle
                  size="small"
                  type="danger"
                  plain
                  :icon="Delete"
                  :loading="deletingId === String(kb.id)"
                  @click="handleDelete(kb)"
                />
              </el-tooltip>
            </div>
          </div>
        </article>
      </div>
    </div>

    <el-dialog
      v-model="dialogVisible"
      title="新建知识库"
      width="480px"
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
        <el-form-item label="名称" prop="name">
          <el-input
            v-model="form.name"
            maxlength="64"
            show-word-limit
            placeholder="例如：产品手册"
            @keyup.enter="submitCreate"
          />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="300"
            show-word-limit
            placeholder="简单描述知识库的用途（可选）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.kb-content {
  min-height: 240px;
}

.kb-grid,
.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(292px, 1fr));
  gap: 18px;
}

.skeleton-card {
  padding: 20px;
  min-height: 178px;
}

.kb-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
}

.kb-card:hover,
.kb-card:focus-visible {
  transform: translateY(-3px);
  border-color: #c9d7ff;
  box-shadow: 0 14px 32px rgba(59, 108, 246, 0.13);
  outline: none;
}

.kb-top {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.kb-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 11px;
  color: var(--app-primary);
  background: rgba(59, 108, 246, 0.1);
  font-size: 19px;
}

.kb-meta {
  min-width: 0;
}

.kb-name {
  font-size: 16px;
  font-weight: 650;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kb-desc {
  margin-top: 4px;
  min-height: 40px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-muted);
}

.kb-stats {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  color: var(--app-muted);
}

.stat strong {
  font-size: 15px;
  font-weight: 650;
  color: var(--app-text);
  margin-right: 2px;
}

.stat-divider {
  width: 1px;
  height: 12px;
  background: var(--app-border-strong);
}

.kb-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
}

.kb-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
