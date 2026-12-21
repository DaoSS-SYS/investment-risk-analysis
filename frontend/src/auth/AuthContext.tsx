import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { api, setAuthTokenProvider, setUnauthorizedHandler } from '../api/client'
import type { LoginResult, UserView } from '../api/types'

import { AuthContext, Roles } from './session'
import type { AuthState } from './session'
import { useQueryClient } from '@tanstack/react-query'

const StorageKey = 'riskanalysis.session'

interface StoredSession {
  token: string
  expiresAt: string
  user: UserView
}

/** Удаляет сеанс из обоих хранилищ. */
function clearStoredSession(): void {
  try {
    localStorage.removeItem(StorageKey)
    sessionStorage.removeItem(StorageKey)
  } catch {
    // Недоступность хранилища не препятствует выходу: состояние
    // приложения очищается в любом случае.
  }
}

/**
 * Читает сохранённый сеанс. Сеанс с истёкшим сроком действия маркера
 * не восстанавливается: обращение с таким маркером было бы отклонено
 * сервером, и пользователь увидел бы ошибку вместо страницы входа.
 */
function readStoredSession(): StoredSession | null {
  try {
    // Сеанс ищется в обоих хранилищах: постоянное применяется, когда
    // пользователь выбрал «не выходить на этом компьютере», хранилище
    // вкладки — когда не выбрал. Вкладочное проверяется первым: если
    // пользователь вошёл заново, не сохраняя сеанс, действует именно он.
    const raw = sessionStorage.getItem(StorageKey) ?? localStorage.getItem(StorageKey)

    if (!raw) {
      return null
    }

    const session = JSON.parse(raw) as StoredSession

    if (!session.token || !Array.isArray(session.user?.roles) || !(Date.parse(session.expiresAt) > Date.now())) {
      clearStoredSession()
      return null
    }

    return session
  } catch {
    // Хранилище может быть недоступно либо содержать запись
    // несовместимого вида: в обоих случаях сеанс считается отсутствующим.
    return null
  }
}

/**
 * Состояние проверки подлинности.
 *
 * Маркер доступа сохраняется в хранилище браузера, чтобы обновление
 * страницы не требовало повторного входа. Срок действия маркера
 * проверяется при восстановлении сеанса.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(readStoredSession)
  const queryClient = useQueryClient()

  const logout = useCallback(() => {
    clearStoredSession()
    setSession(null)
    queryClient.clear()
  }, [queryClient])

  // Клиент программного интерфейса получает маркер через функцию, а не
  // через замыкание: это позволяет ему обращаться к текущему значению,
  // не завися от состояния компонентов.
  useLayoutEffect(() => {
    setAuthTokenProvider(() => session?.token ?? null)
    setUnauthorizedHandler(logout)
  }, [session, logout])

  const login = useCallback(
    async (userName: string, password: string, remember = true) => {
      const result: LoginResult = await api.auth.login(userName, password)

      const stored: StoredSession = {
        token: result.token,
        expiresAt: result.expiresAt,
        user: result.user,
      }

      try {
        // Выбор хранилища и есть содержание признака «не выходить
        // на этом компьютере»: постоянное хранилище переживает закрытие
        // браузера, хранилище вкладки — нет. Срок действия самого
        // маркера задан сервером и признаком не изменяется.
        clearStoredSession()

        const storage = remember ? localStorage : sessionStorage
        storage.setItem(StorageKey, JSON.stringify(stored))
      } catch {
        // Невозможность сохранить сеанс не препятствует работе:
        // он будет утрачен при обновлении страницы.
      }

      setSession(stored)
    },
    [],
  )

  const value = useMemo<AuthState>(() => {
    const roles = session?.user.roles ?? []

    const isInRole = (...required: string[]) =>
      required.some((role) => roles.includes(role))

    return {
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: session !== null,
      login,
      logout,
      isInRole,
      canManagePortfolios: isInRole(Roles.Analyst, Roles.Administrator),
      canManageReferenceData: isInRole(Roles.Administrator),
      canManageUsers: isInRole(Roles.Administrator),
    }
  }, [session, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
