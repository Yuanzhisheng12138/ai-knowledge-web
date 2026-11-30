import type { EntityId } from './common'

export interface User {
  id: EntityId
  username: string
  display_name: string
  created_at?: string
}

export interface LoginPayload {
  username: string
  password: string
}

export interface RegisterPayload {
  username: string
  password: string
  display_name: string
}

export interface AuthResponse {
  token: string
  user: User
}
