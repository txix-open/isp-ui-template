import { apiPaths } from '../constants/apiPaths'
import { baseApi } from './baseApi'
import {
  itemListSchema,
  itemSchema,
  type Item,
  type ItemInput,
  type ItemList,
  type ItemStatus
} from './items.schema'
export type { Item, ItemInput, ItemList, ItemStatus } from './items.schema'

export interface ListParams {
  search: string
  status: ItemStatus | ''
  page: number
  pageSize: number
  order: 'asc' | 'desc'
}
export const itemsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    list: builder.query<ItemList, ListParams>({
      query: (body) => ({
        url: `${apiPaths.items}/list`,
        method: 'POST',
        body
      }),
      responseSchema: itemListSchema,
      providesTags: ['Items']
    }),
    create: builder.mutation<Item, ItemInput>({
      query: (body) => ({
        url: `${apiPaths.items}/create`,
        method: 'POST',
        body
      }),
      responseSchema: itemSchema,
      invalidatesTags: ['Items']
    }),
    update: builder.mutation<Item, Item>({
      query: (body) => ({
        url: `${apiPaths.items}/update`,
        method: 'POST',
        body
      }),
      responseSchema: itemSchema,
      invalidatesTags: ['Items']
    }),
    remove: builder.mutation<void, string>({
      query: (id) => ({
        url: `${apiPaths.items}/delete`,
        method: 'POST',
        body: { id }
      }),
      invalidatesTags: ['Items']
    })
  })
})
