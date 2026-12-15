import { apiPaths } from '../constants/apiPaths'
import {
  sessionSchema,
  profileSchema,
  type LoginInput,
  type Profile,
  type Session
} from '../types/auth'
import { baseApi } from './baseApi'

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<Session, LoginInput>({
      responseSchema: sessionSchema,
      query: (body) => ({ url: apiPaths.login, method: 'POST', body })
    }),
    profile: builder.query<Profile, void>({
      query: () => ({ url: apiPaths.profile, method: 'POST', body: {} }),
      responseSchema: profileSchema,
      providesTags: ['Profile']
    }),
    logout: builder.mutation<void, void>({
      query: () => ({ url: apiPaths.logout, method: 'POST', body: {} })
    })
  })
})
