<script setup lang="ts">
import { computed, type Component } from 'vue'

import {
  ArrowDown,
  ChatDotRound,
  Collection,
  InfoFilled,
  Reading,
  Search,
  Setting,
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import { getInitial } from '@/utils/format'

interface MenuItem {
  path: string
  label: string
  icon: Component
}

const menuItems: MenuItem[] = [
  { path: '/knowledge-bases', label: '知识库', icon: Collection },
  { path: '/chat', label: 'AI 对话', icon: ChatDotRound },
  { path: '/search', label: '检索测试', icon: Search },
  { path: '/settings', label: '设置', icon: Setting },
]

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const initial = computed(() => getInitial(authStore.displayName))
const pageTitle = computed(() =>
  typeof route.meta.title === 'string' ? route.meta.title : 'AI 知识库',
)

const activeMenu = computed(() => {
  const matched = menuItems.find(
    (item) => route.path === item.path || route.path.startsWith(`${item.path}/`),
  )
  return matched?.path ?? route.path
})

const sectionTitles: Record<string, string> = {
  '/knowledge-bases': '知识管理',
  '/chat': '智能问答',
  '/search': '召回评估',
  '/settings': '系统设置',
}

const activeSection = computed(
  () => sectionTitles[activeMenu.value] ?? '工作台',
)

function goHome(): void {
  void router.push({ name: 'knowledge-bases' })
}

async function handleCommand(command: string | number | object): Promise<void> {
  if (command === 'settings') {
    await router.push({ name: 'settings' })
    return
  }
  if (command === 'logout') {
    authStore.logout()
    ElMessage.success('已退出登录')
    await router.replace({ name: 'login' })
  }
}
</script>

<template>
  <el-container class="app-shell">
    <el-aside width="232px" class="app-aside">
      <button type="button" class="brand" @click="goHome">
        <span class="brand-mark">
          <el-icon :size="20"><Reading /></el-icon>
        </span>
        <span class="brand-text">
          <span class="brand-name">AI 知识库</span>
          <span class="brand-sub">Knowledge Studio</span>
        </span>
      </button>

      <el-menu :default-active="activeMenu" class="app-menu" router>
        <el-menu-item v-for="item in menuItems" :key="item.path" :index="item.path">
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
        </el-menu-item>
      </el-menu>

      <div class="aside-footer">
        <el-icon><InfoFilled /></el-icon>
        <span>接口契约 v1</span>
      </div>
    </el-aside>

    <el-container class="app-body">
      <el-header height="64px" class="app-header">
        <div class="header-heading">
          <span class="header-eyebrow">{{ activeSection }}</span>
          <h1 class="header-title">{{ pageTitle }}</h1>
        </div>

        <el-dropdown trigger="click" @command="handleCommand">
          <span class="user-trigger">
            <el-avatar :size="30" class="user-avatar">{{ initial }}</el-avatar>
            <span class="user-name">{{ authStore.displayName }}</span>
            <el-icon class="user-caret"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="settings">设置</el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-header>

      <el-main class="app-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.app-shell {
  height: 100vh;
  overflow: hidden;
}

.app-aside {
  display: flex;
  flex-direction: column;
  background: var(--app-surface);
  border-right: 1px solid var(--app-border);
  padding: 20px 14px 16px;
  overflow: hidden;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px 18px;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  color: inherit;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: 11px;
  color: #fff;
  background: linear-gradient(135deg, #4f7cff 0%, #7c4dff 100%);
  box-shadow: 0 6px 16px rgba(79, 124, 255, 0.35);
}

.brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.brand-name {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.brand-sub {
  font-size: 11px;
  color: var(--app-muted);
  letter-spacing: 0.4px;
}

.app-menu {
  flex: 1;
  border-right: none;
  overflow-y: auto;
  --el-menu-item-height: 44px;
  --el-menu-base-level-padding: 14px;
}

.app-menu :deep(.el-menu-item) {
  margin-bottom: 4px;
  border-radius: 10px;
  font-weight: 500;
  color: var(--app-text-secondary);
}

.app-menu :deep(.el-menu-item.is-active) {
  background: rgba(59, 108, 246, 0.1);
  color: var(--app-primary);
  font-weight: 600;
}

.app-menu :deep(.el-menu-item:hover) {
  background: #f3f6fc;
}

.aside-footer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 12px 4px;
  border-top: 1px solid var(--app-border);
  font-size: 12px;
  color: var(--app-muted);
}

.app-body {
  min-width: 0;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 28px;
  background: var(--app-surface);
  border-bottom: 1px solid var(--app-border);
}

.header-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.8px;
  color: var(--app-muted);
  text-transform: uppercase;
  line-height: 1.2;
}

.header-title {
  font-size: 17px;
  font-weight: 650;
  line-height: 1.4;
}

.user-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px 6px 6px;
  border-radius: 999px;
  cursor: pointer;
  outline: none;
  transition:
    background 0.2s ease,
    box-shadow 0.2s ease;
}

.user-trigger:hover {
  background: #f3f6fc;
}

.user-avatar {
  background: linear-gradient(135deg, #4f7cff 0%, #7c4dff 100%);
  color: #fff;
  font-weight: 600;
}

.user-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text-secondary);
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-caret {
  font-size: 12px;
  color: var(--app-muted);
}

.app-main {
  padding: 24px 28px 40px;
  overflow-y: auto;
  background: var(--app-bg);
}

@media (max-width: 960px) {
  .app-aside {
    width: 76px !important;
    padding: 16px 10px;
  }

  .brand {
    justify-content: center;
    padding: 6px 0 16px;
  }

  .brand-text,
  .aside-footer,
  .user-name,
  .header-eyebrow {
    display: none;
  }

  .app-menu :deep(.el-menu-item) {
    justify-content: center;
    padding: 0 !important;
  }

  .app-menu :deep(.el-menu-item span) {
    display: none;
  }

  .app-header {
    padding: 0 16px;
  }

  .app-main {
    padding: 16px;
  }
}
</style>
