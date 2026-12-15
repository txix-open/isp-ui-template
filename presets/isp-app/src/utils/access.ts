import { sessionSchema, type Session } from '../types/auth.ts'

export function hasPermissions(
  granted: readonly string[],
  required: string | readonly string[],
  mode: 'any' | 'all' = 'any'
): boolean {
  const keys = typeof required === 'string' ? [required] : required
  if (keys.length === 0) return true
  return mode === 'all'
    ? keys.every((key) => granted.includes(key))
    : keys.some((key) => granted.includes(key))
}

export function isSession(value: unknown): value is Session {
  return sessionSchema.safeParse(value).success
}

export function safeReturnPath(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : '/'
}
