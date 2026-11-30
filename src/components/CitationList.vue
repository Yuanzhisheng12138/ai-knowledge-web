<script setup lang="ts">
import { Document } from '@element-plus/icons-vue'

import type { Citation } from '@/types'
import { formatPageLabel, formatScore } from '@/utils/format'

defineProps<{
  citations: Citation[]
}>()
</script>

<template>
  <div v-if="citations.length" class="citations">
    <div class="citations-head">
      <span class="citations-label">引用来源</span>
      <el-tag size="small" type="info" effect="plain">{{ citations.length }} 条</el-tag>
    </div>

    <el-collapse class="citation-collapse">
      <el-collapse-item
        v-for="(citation, index) in citations"
        :key="`${citation.chunk_id}-${index}`"
        :name="String(index)"
      >
        <template #title>
          <div class="citation-title">
            <el-icon class="doc-icon"><Document /></el-icon>
            <span class="doc-name">{{ citation.document_name || '未知文档' }}</span>
            <el-tag size="small" type="info" effect="plain">
              {{ formatPageLabel(citation.page) }}
            </el-tag>
            <el-tag size="small" type="success" effect="plain">
              相关度 {{ formatScore(citation.score) }}
            </el-tag>
          </div>
        </template>
        <p class="citation-snippet">{{ citation.snippet || '（无片段内容）' }}</p>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<style scoped>
.citations {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--app-border);
}

.citations-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.citations-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-secondary);
  letter-spacing: 0.3px;
}

.citation-collapse {
  border: none;
}

.citation-collapse :deep(.el-collapse-item__header) {
  min-height: 38px;
  height: auto;
  padding: 4px 0;
  font-size: 13px;
  line-height: 1.5;
  background: transparent;
}

.citation-collapse :deep(.el-collapse-item__wrap) {
  background: transparent;
}

.citation-collapse :deep(.el-collapse-item__content) {
  padding-bottom: 10px;
}

.citation-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.doc-icon {
  color: var(--app-primary);
}

.doc-name {
  font-weight: 500;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.citation-snippet {
  padding: 10px 12px;
  border-radius: var(--app-radius-sm);
  background: #f7f9fd;
  color: var(--app-text-secondary);
  font-size: 13px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
