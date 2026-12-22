
import { apiRequest } from './api'

export interface User {
  id: number
  email: string
  full_name: string
  role: 'customer' | 'vendor' | 'admin'
}

export interface LoginResponse {
  access_token: string
  token_type: string
  user: User
}

export interface RegisterData {
  email: string
  full_name: string
  password: string
  role: 'customer' | 'vendor'
}

export interface LoginData {
  email: string
  password: string
}

export function registerUser(data: RegisterData) {
  return apiRequest<User>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function loginUser(data: LoginData) {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function getCurrentUser(token: string) {
  return apiRequest<User>('/auth/me', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}
