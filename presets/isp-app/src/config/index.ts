import { z } from 'zod'

const runtimeSchema = z.object({
  APP_NAME: z.string().optional(),
  APP_TOKEN: z.string().optional()
})
const parsed = runtimeSchema.safeParse(window.config ?? {})
if (!parsed.success) {
  const field = parsed.error.issues[0]?.path[0] ?? 'window.config'
  throw new Error(`Некорректная настройка ${String(field)}`)
}

export const appConfig = {
  name: parsed.data.APP_NAME ?? (import.meta.env.VITE_APP_NAME || APP_NAME),
  token: parsed.data.APP_TOKEN ?? (import.meta.env.VITE_APP_TOKEN || '')
}
