<script setup lang="ts">
import { ref, useId } from 'vue'

import { ArrowDown, ArrowUp, Document, Link, PictureFilled } from '@element-plus/icons-vue'

import type { Citation } from '@/types'
import { formatPageLabel, formatScore } from '@/utils/format'

defineProps<{
  citations: Citation[]
}>()

const expanded = ref(false)
const listId = useId()

function isDocument(citation: Citation): boolean {
  return (citation.source_type ?? 'document') === 'document'
}

function sourceLabel(citation: Citation): string {
  if (isDocument(citation)) return ''
  return citation.source_type === 'link' ? '面板链接' : '观测证据'
}
</script>

<template>
  <div v-if="citations.length" class="citations">
    <div class="citations-head">
      <span class="citations-label">引用来源</span>
      <el-tag size="small" type="info" effect="plain">{{ citations.length }} 条</el-tag>
      <el-button
        class="citations-toggle"
        link
        type="primary"
        size="small"
        :icon="expanded ? ArrowUp : ArrowDown"
        :aria-expanded="expanded"
        :aria-controls="listId"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起引用' : '展开引用' }}
      </el-button>
    </div>

    <div :id="listId" :hidden="!expanded">
      <el-collapse v-if="expanded" class="citation-collapse">
        <el-collapse-item
          v-for="(citation, index) in citations"
          :key="`${citation.attachment_id ?? citation.chunk_id}-${index}`"
          :name="String(index)"
        >
          <template #title>
            <div class="citation-title">
              <el-icon class="doc-icon">
                <Document v-if="isDocument(citation)" />
                <Link v-else-if="citation.source_type === 'link'" />
                <PictureFilled v-else />
              </el-icon>
              <el-tag
                v-if="!isDocument(citation)"
                size="small"
                type="warning"
                effect="plain"
              >
                {{ sourceLabel(citation) }}{{ citation.label ? ` · ${citation.label}` : '' }}
              </el-tag>
              <span class="doc-name">{{ citation.document_name || '未知来源' }}</span>
              <template v-if="isDocument(citation)">
                <el-tag size="small" type="info" effect="plain">
                  {{ formatPageLabel(citation.page) }}
                </el-tag>
                <el-tag size="small" type="success" effect="plain">
                  相关度 {{ formatScore(citation.score) }}
                </el-tag>
              </template>
            </div>
          </template>
          <p class="citation-snippet">{{ citation.snippet || '（无片段内容）' }}</p>
          <a
            v-if="citation.source_type === 'link' && citation.document_name"
            class="citation-link"
            :href="citation.document_name"
            target="_blank"
            rel="noreferrer noopener"
          >
            打开面板
          </a>
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<style scoped>
.citation-link {
  display: inline-block;
  margin-top: 6px;
  font-size: 12px;
  color: var(--app-primary);
  text-decoration: none;
}

.citations {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--app-border);
}

.citations-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.citations-toggle {
  margin-left: auto;
}

.citations-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-secondary);
  letter-spacing: 0.3px;
}

.citation-collapse {
  margin-top: 6px;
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
