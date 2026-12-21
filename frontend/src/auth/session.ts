import { createContext, useContext } from 'react'
import type { UserView } from '../api/types'

/**
 * Роли системы. Состав отражает распределение обязанностей в организации.
 */
export const Roles = {
  Administrator: 'Administrator',
  Analyst: 'Analyst',
  Viewer: 'Viewer',
} as const

export interface AuthState {
  user: UserView | null
  token: string | null
  isAuthenticated: boolean
  login: (userName: string, password: string, remember?: boolean) => Promise<void>
  logout: () => void
  isInRole: (...roles: string[]) => boolean
  canManagePortfolios: boolean
  canManageReferenceData: boolean
  canManageUsers: boolean
}

export const AuthContext = createContext<AuthState | null>(null)

/** Возвращает состояние проверки подлинности. */
export function useAuth(): AuthState {
  const context = useContext(AuthContext)

  if (context === null) {
    throw new Error('useAuth должен вызываться внутри AuthProvider')
  }

  return context
}

/** Наименование роли на русском языке. */
export function describeRole(role: string): string {
  const names: Record<string, string> = {
    Administrator: 'Администратор',
    Analyst: 'Аналитик',
    Viewer: 'Наблюдатель',
  }

  return names[role] ?? role
}
