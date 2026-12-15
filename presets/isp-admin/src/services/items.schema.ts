import { z } from 'zod'

export const itemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название')
    .max(100, 'Не более 100 символов')
})
export const itemSchema = itemInputSchema.extend({
  id: z.string(),
  name: z.string()
})
export const itemListSchema = z.array(itemSchema)

export type ItemInput = z.infer<typeof itemInputSchema>
export type Item = z.infer<typeof itemSchema>
export type ItemList = z.infer<typeof itemListSchema>
