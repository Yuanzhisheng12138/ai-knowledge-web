import type { User } from '@/types'

const TOKEN_KEY = 'ai-knowledge-web.token'
const USER_KEY = 'ai-knowledge-web.user'

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    /* 隐私模式等场景下 localStorage 不可用时静默降级 */
  }
}

export function getToken(): string | null {
  return readStorage(TOKEN_KEY)
}

export function setToken(token: string): void {
  writeStorage(TOKEN_KEY, token)
}

export function removeToken(): void {
  writeStorage(TOKEN_KEY, null)
}

export function getStoredUser(): User | null {
  const raw = readStorage(USER_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<User> | null
    if (parsed && typeof parsed.username === 'string') {
      return {
        id: parsed.id ?? '',
        username: parsed.username,
        display_name: parsed.display_name ?? parsed.username,
        created_at: parsed.created_at,
      }
    }
  } catch {
    /* 忽略损坏的缓存 */
  }
  return null
}

export function setStoredUser(user: User | null): void {
  writeStorage(USER_KEY, user ? JSON.stringify(user) : null)
}

export function clearAuthStorage(): void {
  writeStorage(TOKEN_KEY, null)
  writeStorage(USER_KEY, null)
}
