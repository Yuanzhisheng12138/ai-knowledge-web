<script setup lang="ts">
import { ArrowLeft } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'

const router = useRouter()

function goHome(): void {
  void router.replace({ name: 'knowledge-bases' })
}
</script>

<template>
  <div class="page">
    <div class="panel not-found">
      <el-result icon="warning" title="页面不存在" sub-title="你访问的地址可能已被移动或删除。">
        <template #extra>
          <el-button type="primary" :icon="ArrowLeft" @click="goHome">返回知识库</el-button>
        </template>
      </el-result>
    </div>
  </div>
</template>

<style scoped>
.not-found {
  padding: 48px 24px;
}
</style>
