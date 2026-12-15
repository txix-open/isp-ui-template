import { z } from 'zod'

export const sessionSchema = z.object({
  headerName: z
    .string()
    .regex(/^x-[a-z0-9-]+$/i)
    .refine((name) => name.toLowerCase() !== 'x-application-token'),
  token: z
    .string()
    .regex(/^\P{Cc}+$/u)
    .refine((value) => value.trim().length > 0)
})

export const profileSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string(),
  permissions: z.array(z.string())
})

export type Session = z.infer<typeof sessionSchema>
export type Profile = z.infer<typeof profileSchema>
export interface LoginInput {
  email: string
  password: string
}
