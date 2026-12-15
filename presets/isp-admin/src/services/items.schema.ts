import { z } from 'zod'

export const itemInputSchema = z.object({
  name: z.string()
})
export const itemSchema = itemInputSchema.extend({ id: z.string() })
export const itemListSchema = z.array(itemSchema)

export type ItemInput = z.infer<typeof itemInputSchema>
export type Item = z.infer<typeof itemSchema>
export type ItemList = z.infer<typeof itemListSchema>
