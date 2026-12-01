<script setup lang="ts">
import { Paperclip } from '@element-plus/icons-vue'
import { onBeforeUnmount, ref, watch } from 'vue'

import { fetchAttachmentObjectUrl } from '@/api/chat'
import type { ChatAttachment } from '@/types'

const props = defineProps<{
  attachments: ChatAttachment[]
  /** 紧凑模式下不展示抽取出的证据摘要（用于输入框内的待发送预览）。 */
  compact?: boolean
}>()

const objectUrls = ref<Record<string, string>>({})
const failedIds = ref<Record<string, boolean>>({})

/**
 * 先累积再整体赋值，避免同一轮多次触发 watch 时互相覆盖。
 */
async function loadThumbnails(): Promise<void> {
  const next = { ...objectUrls.value }
  let changed = false
  for (const item of props.attachments) {
    if (!item.has_image) continue
    if (next[item.id]) continue
    try {
      next[item.id] = await fetchAttachmentObjectUrl(item.id)
      changed = true
    } catch {
      failedIds.value = { ...failedIds.value, [item.id]: true }
    }
  }
  if (changed) objectUrls.value = next
}

watch(
  () => props.attachments.map((item) => `${item.id}:${item.has_image}`).join(','),
  () => {
    void loadThumbnails()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  Object.values(objectUrls.value).forEach((url) => URL.revokeObjectURL(url))
})

function statusTagType(status: ChatAttachment['ocr_status']): 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'done':
      return 'success'
    case 'pending':
      return 'warning'
    case 'failed':
      return 'danger'
    default:
      return 'info'
  }
}

function statusLabel(status: ChatAttachment['ocr_status']): string {
  switch (status) {
    case 'done':
      return '已解析'
    case 'pending':
      return '解析中'
    case 'failed':
      return '解析失败'
    default:
      return '未解析'
  }
}
</script>

<template>
  <div v-if="attachments.length" class="attachment-gallery" :class="{ compact }">
    <figure v-for="item in attachments" :key="item.id" class="attachment-card">
      <div class="thumb">
        <img
          v-if="objectUrls[item.id]"
          :src="objectUrls[item.id]"
          :alt="item.label || item.filename"
          loading="lazy"
        />
        <div v-else class="thumb-placeholder">
          <el-icon><Paperclip /></el-icon>
          <span v-if="failedIds[item.id]">预览加载失败</span>
          <span v-else>{{ item.kind === 'link' ? '面板链接' : '截图' }}</span>
        </div>
      </div>

      <figcaption class="meta">
        <div class="meta-head">
          <span class="label">{{ item.label || item.filename || '附件' }}</span>
          <el-tag size="small" :type="statusTagType(item.ocr_status)" effect="plain">
            {{ statusLabel(item.ocr_status) }}
          </el-tag>
        </div>

        <a
          v-if="item.kind === 'link' && item.source_url"
          class="source-link"
          :href="item.source_url"
          target="_blank"
          rel="noreferrer noopener"
        >
          {{ item.source_url }}
        </a>

        <div v-if="!compact && item.evidence" class="evidence">
          <p v-if="item.evidence.metric" class="evidence-line">
            指标：{{ item.evidence.metric }}
          </p>
          <p v-if="item.evidence.anomaly_window" class="evidence-line">
            异常区间：{{ item.evidence.anomaly_window }}
          </p>
          <p v-if="item.evidence.peak_value" class="evidence-line">
            峰值：{{ item.evidence.peak_value }}
          </p>
          <p v-if="item.evidence.threshold" class="evidence-line">
            阈值：{{ item.evidence.threshold }}
          </p>
          <p v-if="item.evidence.facts?.length" class="evidence-facts">
            {{ item.evidence.facts.join('；') }}
          </p>
          <p v-if="item.evidence.promql" class="evidence-promql">
            PromQL：{{ item.evidence.promql }}
          </p>
        </div>

        <p v-else-if="!compact && item.ocr_error" class="evidence-error">
          {{ item.ocr_error }}
        </p>
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.attachment-gallery {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 10px;
}

.attachment-card {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: #fff;
  max-width: 420px;
}

.thumb {
  flex: 0 0 auto;
  width: 96px;
  height: 68px;
  border-radius: 8px;
  overflow: hidden;
  background: #f4f6fb;
  display: flex;
  align-items: center;
  justify-content: center;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  color: var(--app-muted);
}

.meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.meta-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-text);
}

.source-link {
  font-size: 11.5px;
  color: var(--app-primary);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 280px;
}

.evidence-line {
  margin: 0;
  font-size: 11.5px;
  color: var(--app-text-secondary);
}

.evidence-facts {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-muted);
}

.evidence-promql {
  margin: 2px 0 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--app-text-secondary);
  word-break: break-all;
}

.evidence-error {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: #c45656;
}

.compact .attachment-card {
  max-width: 260px;
}

.compact .thumb {
  width: 64px;
  height: 48px;
}
</style>
