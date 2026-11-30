<script setup lang="ts">
import { onMounted } from 'vue'

import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

onMounted(() => {
  if (authStore.isAuthenticated) {
    // 刷新页面后同步一次用户资料；失败时保留本地登录态，由路由守卫处理无 token 的情况。
    authStore.ensureUser().catch(() => undefined)
  }
})
</script>

<template>
  <router-view />
</template>
