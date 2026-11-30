import { computed, ref } from 'vue'

import { defineStore } from 'pinia'

import { authApi } from '@/api/auth'
import type { AuthResponse, LoginPayload, RegisterPayload, User } from '@/types'
import {
  clearAuthStorage,
  getStoredUser,
  getToken,
  setStoredUser,
  setToken,
} from '@/utils/storage'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(getToken())
  const user = ref<User | null>(getStoredUser())

  const isAuthenticated = computed(() => Boolean(token.value))
  const displayName = computed(
    () => user.value?.display_name?.trim() || user.value?.username || '未登录',
  )

  function applySession(response: AuthResponse): void {
    token.value = response.token
    user.value = response.user
    setToken(response.token)
    setStoredUser(response.user)
  }

  async function login(payload: LoginPayload): Promise<void> {
    const response = await authApi.login(payload)
    applySession(response)
  }

  async function register(payload: RegisterPayload): Promise<void> {
    await authApi.register(payload)
    // 契约未规定注册接口的返回体，注册成功后直接登录。
    await login({ username: payload.username, password: payload.password })
  }

  /** 用已持久化的 token 拉取当前用户，网络异常时保留本地登录态。 */
  async function ensureUser(): Promise<User | null> {
    if (!token.value) return null
    if (user.value) return user.value
    const profile = await authApi.me()
    user.value = profile
    setStoredUser(profile)
    return profile
  }

  function clearSession(): void {
    token.value = null
    user.value = null
    clearAuthStorage()
  }

  function logout(): void {
    clearSession()
  }

  return {
    token,
    user,
    isAuthenticated,
    displayName,
    login,
    register,
    ensureUser,
    clearSession,
    logout,
  }
})
