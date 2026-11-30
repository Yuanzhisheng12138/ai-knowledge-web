import type { ApiMessage, AuthResponse, LoginPayload, RegisterPayload, User } from '@/types'

import { http } from './http'

export const authApi = {
  /** POST /auth/register */
  register(payload: RegisterPayload): Promise<ApiMessage> {
    return http.post<ApiMessage>('/auth/register', payload)
  },

  /** POST /auth/login */
  login(payload: LoginPayload): Promise<AuthResponse> {
    return http.post<AuthResponse>('/auth/login', payload)
  },

  /** GET /auth/me */
  me(): Promise<User> {
    return http.get<User>('/auth/me')
  },
}
