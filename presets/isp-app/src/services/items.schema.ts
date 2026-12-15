import { z } from 'zod'

const itemStatusSchema = z.enum(['active', 'archived'])
export type ItemStatus = z.infer<typeof itemStatusSchema>
export const itemInputSchema = z.object({
  name: z.string(),
  status: itemStatusSchema
})
export const itemSchema = itemInputSchema.extend({ id: z.string() })
export const itemListSchema = z.object({
  items: z.array(itemSchema),
  total: z.number().int().nonnegative()
})

export type ItemInput = z.infer<typeof itemInputSchema>
export type Item = z.infer<typeof itemSchema>
export type ItemList = z.infer<typeof itemListSchema>
