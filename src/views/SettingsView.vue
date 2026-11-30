<script setup lang="ts">
import { Cpu, InfoFilled, Key } from '@element-plus/icons-vue'

import { getApiBaseUrl } from '@/api/http'
import PageHeader from '@/components/PageHeader.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const apiBaseUrl = getApiBaseUrl()
const runtimeMode = import.meta.env.MODE

const modelItems = [
  {
    label: '对话模型',
    value: '待接入（由后端配置）',
    hint: '用于生成带引用溯源的回答，后续支持选择模型与温度。',
  },
  {
    label: '向量模型',
    value: '待接入（由后端配置）',
    hint: '用于文档分块入库与检索阶段的 embedding 计算。',
  },
  {
    label: '分块策略',
    value: '由后端统一决定',
    hint: 'chunk size、overlap 等参数暂不开放前端修改。',
  },
  {
    label: '召回条数',
    value: '默认 top_k = 5',
    hint: '可在「检索测试」页面临时调整，用于评估召回效果。',
  },
]
</script>

<template>
  <div class="page">
    <PageHeader
      title="设置"
      description="查看当前账号与接口信息。模型配置能力仍在规划中，本页暂为只读占位。"
    />

    <el-alert
      type="info"
      show-icon
      :closable="false"
      title="模型配置接口尚未开放"
      description="后端契约暂未包含配置读写接口，本页仅展示占位信息，不会保存任何修改。后续接入时再补充表单与校验。"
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
        <el-tag size="small" type="warning" effect="plain">只读占位</el-tag>
      </div>

      <div class="config-grid">
        <div v-for="item in modelItems" :key="item.label" class="config-card">
          <div class="config-head">
            <span class="config-label">{{ item.label }}</span>
            <el-tag size="small" type="info" effect="plain">待接入</el-tag>
          </div>
          <p class="config-value">{{ item.value }}</p>
          <p class="config-hint">{{ item.hint }}</p>
        </div>
      </div>

      <div class="readonly-note">
        <el-icon><InfoFilled /></el-icon>
        <span>
          计划后续通过设置接口读取与更新模型参数；在契约确定前，前端不会猜测字段或发起请求。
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
