import { createApi } from '@reduxjs/toolkit/query/react'
import { axiosBaseQuery } from 'isp-admin-ui-kit'

import {
  itemListSchema,
  itemSchema,
  type Item,
  type ItemInput,
  type ItemList
} from './items.schema'
export type { Item, ItemInput, ItemList } from './items.schema'

// Учебный контракт. При подключении backend замените его подтверждённым API.
export const itemsApi = createApi({
  reducerPath: 'itemsApi',
  baseQuery: axiosBaseQuery({
    baseUrl: `${import.meta.env.BASE_URL}api/example/items`
  }),
  catchSchemaFailure: () => ({
    status: 'CUSTOM_ERROR' as const,
    error: 'INVALID_RESPONSE',
    data: { message: 'Сервер вернул данные в неожиданном формате' }
  }),
  tagTypes: ['Items'],
  endpoints: (builder) => ({
    list: builder.query<ItemList, void>({
      query: () => ({ url: '/list', method: 'post', data: {} }),
      responseSchema: itemListSchema,
      providesTags: ['Items']
    }),
    create: builder.mutation<Item, ItemInput>({
      query: (data) => ({ url: '/create', method: 'post', data }),
      responseSchema: itemSchema,
      invalidatesTags: ['Items']
    }),
    update: builder.mutation<Item, Item>({
      query: (data) => ({ url: '/update', method: 'post', data }),
      responseSchema: itemSchema,
      invalidatesTags: ['Items']
    }),
    remove: builder.mutation<void, string>({
      query: (id) => ({ url: '/delete', method: 'post', data: { id } }),
      invalidatesTags: ['Items']
    })
  })
})
