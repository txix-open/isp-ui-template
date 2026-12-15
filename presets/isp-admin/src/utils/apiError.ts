import { z } from 'zod'

const apiError = z.object({
  status: z.union([z.number(), z.string()]).optional(),
  data: z.unknown().optional()
})
const messageBody = z.object({ message: z.string().trim().min(1) })

export function getApiErrorMessage(error: unknown): string {
  const response =
    error && typeof error === 'object' && 'response' in error
      ? (error.response ?? error)
      : error
  const parsed = apiError.safeParse(response)
  if (!parsed.success) return 'Не удалось выполнить запрос'
  const { status, data } = parsed.data
  const body = messageBody.safeParse(data)
  if (body.success) return body.data.message
  if (status === 403) return 'Недостаточно прав для этой операции'
  if (status === 401) return 'Сессия завершена. Войдите повторно.'
  if (status === 409 || status === 412)
    return 'Не удалось сохранить изменения. Проверьте актуальные данные.'
  if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR')
    return 'Сервер не ответил. Проверьте соединение и состояние записи.'
  return 'Не удалось выполнить запрос. Повторите попытку.'
}
