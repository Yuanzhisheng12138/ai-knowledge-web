<script setup lang="ts">
import { computed } from 'vue'

import { ElTag } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'

import type { DocumentStatus } from '@/types'
import { isDocumentProcessing } from '@/utils/document'

const props = defineProps<{
  status: DocumentStatus
}>()

const meta = computed<{ label: string; type: 'success' | 'warning' | 'danger' | 'info' }>(() => {
  switch (props.status) {
    case 'pending':
      return { label: '等待解析', type: 'info' }
    case 'parsing':
      return { label: '解析中', type: 'warning' }
    case 'chunking':
      return { label: '分块中', type: 'warning' }
    case 'embedding':
      return { label: '向量化中', type: 'warning' }
    case 'ready':
      return { label: '已就绪', type: 'success' }
    case 'failed':
      return { label: '解析失败', type: 'danger' }
    default:
      return { label: '未知状态', type: 'info' }
  }
})

const processing = computed(() => isDocumentProcessing(props.status))
</script>

<template>
  <ElTag :type="meta.type" effect="light" round size="small" class="status-tag">
    <el-icon v-if="processing" class="is-loading status-icon"><Loading /></el-icon>
    <span>{{ meta.label }}</span>
  </ElTag>
</template>

<style scoped>
.status-tag {
  gap: 4px;
}

.status-icon {
  margin-right: 4px;
}
</style>
