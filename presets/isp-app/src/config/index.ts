import { z } from 'zod'
const configString = z.string()
function stringConfig(key: string, fallback: string): string {
  const value = window.config?.[key]
  if (value === undefined) return fallback
  const result = configString.safeParse(value)
  if (!result.success) throw new Error(`Некорректная настройка ${key}`)
  return result.data
}
export const appConfig = {
  name: stringConfig('APP_NAME', import.meta.env.VITE_APP_NAME || APP_NAME),
  token: stringConfig('APP_TOKEN', import.meta.env.VITE_APP_TOKEN || '')
}
