<script setup lang="ts">
import { computed, reactive, ref } from 'vue'

import {
  Avatar,
  ChatLineRound,
  DataAnalysis,
  Lock,
  UploadFilled,
  User,
} from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'

import { toApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

type Mode = 'login' | 'register'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const mode = ref<Mode>('login')
const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMessage = ref('')

const form = reactive({
  username: '',
  password: '',
  display_name: '',
})

const isRegister = computed(() => mode.value === 'register')

const rules = computed<FormRules>(() => ({
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 32, message: '用户名长度应为 3-32 个字符', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 64, message: '密码长度至少 6 位', trigger: 'blur' },
  ],
  ...(isRegister.value
    ? {
        display_name: [{ required: true, message: '请输入显示名称', trigger: 'blur' }],
      }
    : {}),
}))

function switchMode(next: Mode): void {
  if (mode.value === next) return
  mode.value = next
  errorMessage.value = ''
  formRef.value?.clearValidate()
}

async function submit(): Promise<void> {
  if (!formRef.value || loading.value) return

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  errorMessage.value = ''

  try {
    if (isRegister.value) {
      await authStore.register({
        username: form.username.trim(),
        password: form.password,
        display_name: form.display_name.trim(),
      })
      ElMessage.success('注册成功，已自动登录')
    } else {
      await authStore.login({
        username: form.username.trim(),
        password: form.password,
      })
      ElMessage.success('登录成功')
    }

    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const target =
      redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/knowledge-bases'
    await router.replace(target)
  } catch (error) {
    errorMessage.value = toApiError(error).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-shell">
      <section class="login-hero">
        <div class="hero-brand">
          <span class="hero-mark">
            <el-icon :size="20"><DataAnalysis /></el-icon>
          </span>
          <span>AI 知识库</span>
        </div>

        <h1 class="hero-title">
          把散落的文档，变成<br />
          <span>可对话的知识</span>
        </h1>
        <p class="hero-desc">
          上传资料、自动解析入库，用自然语言检索并获得带引用溯源的回答。当前版本覆盖知识库、文档、
          检索与对话的完整闭环。
        </p>

        <ul class="hero-features">
          <li>
            <el-icon><UploadFilled /></el-icon>
            <div>
              <strong>文档管理</strong>
              <span>拖拽上传，解析状态实时可见</span>
            </div>
          </li>
          <li>
            <el-icon><ChatLineRound /></el-icon>
            <div>
              <strong>流式对话</strong>
              <span>SSE 逐字输出，回答即时呈现</span>
            </div>
          </li>
          <li>
            <el-icon><DataAnalysis /></el-icon>
            <div>
              <strong>引用溯源</strong>
              <span>展示文档、页码、片段与相关度</span>
            </div>
          </li>
        </ul>

        <p class="hero-foot">Knowledge Studio · 初期工程版本</p>
      </section>

      <section class="login-card">
        <div class="card-head">
          <h2>{{ isRegister ? '创建账号' : '欢迎回来' }}</h2>
          <p class="muted">
            {{ isRegister ? '注册后即可创建你的第一个知识库' : '登录以继续管理你的知识库' }}
          </p>
        </div>

        <div class="mode-switch" role="tablist">
          <button
            type="button"
            :class="{ active: !isRegister }"
            role="tab"
            :aria-selected="!isRegister"
            @click="switchMode('login')"
          >
            登录
          </button>
          <button
            type="button"
            :class="{ active: isRegister }"
            role="tab"
            :aria-selected="isRegister"
            @click="switchMode('register')"
          >
            注册
          </button>
        </div>

        <el-alert
          v-if="errorMessage"
          :title="errorMessage"
          type="error"
          show-icon
          :closable="false"
          class="form-alert"
        />

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          size="large"
          @submit.prevent
        >
          <el-form-item label="用户名" prop="username">
            <el-input
              v-model="form.username"
              placeholder="请输入用户名"
              :prefix-icon="User"
              autocomplete="username"
              @keyup.enter="submit"
            />
          </el-form-item>

          <el-form-item v-if="isRegister" label="显示名称" prop="display_name">
            <el-input
              v-model="form.display_name"
              placeholder="例如：张三"
              :prefix-icon="Avatar"
              @keyup.enter="submit"
            />
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              placeholder="请输入密码"
              :prefix-icon="Lock"
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              @keyup.enter="submit"
            />
          </el-form-item>

          <el-button
            type="primary"
            class="submit-btn"
            :loading="loading"
            @click="submit"
          >
            {{ isRegister ? '注册并登录' : '登录' }}
          </el-button>
        </el-form>

        <p class="switch-hint">
          {{ isRegister ? '已有账号？' : '还没有账号？' }}
          <el-link
            type="primary"
            :underline="false"
            @click="switchMode(isRegister ? 'login' : 'register')"
          >
            {{ isRegister ? '去登录' : '立即注册' }}
          </el-link>
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 32px 20px;
  background:
    radial-gradient(1100px 520px at 8% -10%, rgba(79, 124, 255, 0.16), transparent 60%),
    radial-gradient(900px 480px at 95% 110%, rgba(124, 77, 255, 0.14), transparent 60%),
    var(--app-bg);
}

.login-shell {
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  width: 100%;
  max-width: 1040px;
  min-height: 620px;
  border-radius: 24px;
  overflow: hidden;
  background: var(--app-surface);
  box-shadow: 0 30px 80px rgba(31, 45, 61, 0.16);
}

.login-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 48px 44px;
  color: #eef2ff;
  background:
    radial-gradient(520px 320px at 110% 0%, rgba(124, 77, 255, 0.55), transparent 60%),
    radial-gradient(420px 300px at -10% 100%, rgba(79, 124, 255, 0.5), transparent 60%),
    linear-gradient(150deg, #1b2540 0%, #243258 55%, #2f3f6b 100%);
  overflow: hidden;
}

.login-hero::after {
  content: '';
  position: absolute;
  inset: auto -60px -80px auto;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.hero-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.3px;
}

.hero-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.hero-title {
  margin-top: 44px;
  font-size: 34px;
  line-height: 1.35;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.hero-title span {
  background: linear-gradient(90deg, #9db5ff, #cbb8ff);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero-desc {
  margin-top: 18px;
  max-width: 420px;
  font-size: 14px;
  line-height: 1.85;
  color: rgba(238, 242, 255, 0.72);
}

.hero-features {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 34px 0 0;
  padding: 0;
  list-style: none;
}

.hero-features li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.hero-features .el-icon {
  margin-top: 3px;
  font-size: 18px;
  color: #9db5ff;
}

.hero-features div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hero-features strong {
  font-size: 14px;
  font-weight: 600;
}

.hero-features span {
  font-size: 12.5px;
  color: rgba(238, 242, 255, 0.62);
}

.hero-foot {
  margin-top: auto;
  padding-top: 32px;
  font-size: 12px;
  color: rgba(238, 242, 255, 0.45);
  letter-spacing: 0.4px;
}

.login-card {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 48px 44px;
}

.card-head h2 {
  font-size: 24px;
  font-weight: 700;
}

.card-head p {
  margin-top: 6px;
  font-size: 13px;
}

.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin: 24px 0 20px;
  padding: 4px;
  border-radius: 12px;
  background: #f1f4fa;
}

.mode-switch button {
  padding: 9px 12px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--app-text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.2s ease,
    color 0.2s ease,
    box-shadow 0.2s ease;
}

.mode-switch button.active {
  background: var(--app-surface);
  color: var(--app-primary);
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(31, 45, 61, 0.08);
}

.form-alert {
  margin-bottom: 16px;
  border-radius: 10px;
}

.submit-btn {
  width: 100%;
  margin-top: 4px;
  height: 44px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
}

.switch-hint {
  margin-top: 18px;
  text-align: center;
  font-size: 13px;
  color: var(--app-muted);
}

@media (max-width: 920px) {
  .login-shell {
    grid-template-columns: 1fr;
    max-width: 480px;
    min-height: auto;
  }

  .login-hero {
    display: none;
  }

  .login-card {
    padding: 36px 28px;
  }
}
</style>
