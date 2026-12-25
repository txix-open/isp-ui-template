import { execFileSync } from 'node:child_process'
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RESERVED_NAMES = ['Items', 'Base', 'Create', 'Auth', 'Profile']
const FIELD_TYPES = ['text', 'textarea', 'number', 'boolean', 'select']
const FIELD_COMPONENTS = {
  text: 'FormInput',
  textarea: 'FormTextArea',
  number: 'FormInputNumber',
  boolean: 'FormSwitch',
  select: 'FormSelect'
}
const VERBS = ['list', 'create', 'update', 'remove']
const PERMISSION_KEYS = ['view', 'create', 'edit', 'remove']
const MAX_FIELDS = 40
const MAX_OPTIONS = 50

const quote = (value) => JSON.stringify(value)
const kebabCase = (name) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const attr = (value) => value.replace(/"/g, '&quot;')

function singleLine(value, what, max = 120) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    /[\r\n]/.test(value) ||
    value.trim().length > max
  )
    throw new Error(`${what} must be a single line of 1–${max} characters`)
  return value.trim()
}

function parseOptions(field, options) {
  if (
    !Array.isArray(options) ||
    !options.length ||
    options.length > MAX_OPTIONS
  )
    throw new Error(
      `${field}: select needs an options array of 1–${MAX_OPTIONS} entries`
    )
  const values = new Set()
  return options.map((option, index) => {
    const at = `${field} option #${index + 1}`
    if (!option || typeof option !== 'object' || Array.isArray(option))
      throw new Error(`${at}: expected an object`)
    const { value, label } = option
    if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value))
      throw new Error(`${at}: value must be a non-empty single line`)
    if (values.has(value))
      throw new Error(`${at}: duplicate option value "${value}"`)
    values.add(value)
    return { value, label: singleLine(label, `${at} label`) }
  })
}

function parseFields(list) {
  if (!Array.isArray(list) || !list.length || list.length > MAX_FIELDS)
    throw new Error(
      `fields must be a non-empty array of up to ${MAX_FIELDS} entries`
    )
  const names = new Set()
  let searches = 0
  return list.map((field, index) => {
    const at = `Field #${index + 1}`
    if (!field || typeof field !== 'object' || Array.isArray(field))
      throw new Error(`${at}: expected an object`)
    const { name, label, type } = field
    if (typeof name !== 'string' || !/^[a-z][A-Za-z0-9]*$/.test(name))
      throw new Error(`${at}: name must be camelCase, for example productName`)
    if (name === 'id')
      throw new Error(`${at}: "id" is reserved for the record identifier`)
    if (names.has(name))
      throw new Error(`${at}: duplicate field name "${name}"`)
    names.add(name)
    const title = singleLine(label, `${at} (${name}) label`)
    if (!FIELD_TYPES.includes(type))
      throw new Error(
        `${at} (${name}): type must be one of ${FIELD_TYPES.join(', ')}`
      )
    const required = field.required ?? false
    if (typeof required !== 'boolean')
      throw new Error(`${at} (${name}): required must be a boolean`)
    const out = { name, label: title, type, required }
    if (field.maxLength !== undefined) {
      if (!['text', 'textarea'].includes(type))
        throw new Error(
          `${at} (${name}): maxLength applies to text and textarea only`
        )
      if (
        !Number.isInteger(field.maxLength) ||
        field.maxLength <= 0 ||
        field.maxLength > 10000
      )
        throw new Error(
          `${at} (${name}): maxLength must be an integer from 1 to 10000`
        )
      out.maxLength = field.maxLength
    }
    if (field.search !== undefined) {
      if (!['text', 'textarea'].includes(type))
        throw new Error(
          `${at} (${name}): search applies to text and textarea only`
        )
      if (typeof field.search !== 'boolean')
        throw new Error(`${at} (${name}): search must be a boolean`)
      if (field.search) {
        searches += 1
        if (searches > 1)
          throw new Error('At most one field can be marked search: true')
        out.search = true
      }
    }
    if (type === 'select') out.options = parseOptions(at, field.options)
    else if (field.options !== undefined)
      throw new Error(`${at} (${name}): options apply to select only`)
    return out
  })
}

export function parseContract(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Contract must be a JSON object')
  const { name, title, preset, route } = raw
  if (
    typeof name !== 'string' ||
    !/^[A-Z][A-Za-z0-9]{1,48}$/.test(name) ||
    RESERVED_NAMES.includes(name)
  )
    throw new Error(
      'Use a unique PascalCase name. Items, Base, Create, Auth and Profile are reserved.'
    )
  const sectionTitle = singleLine(title, 'Section title')
  if (!['isp-app', 'isp-admin'].includes(preset))
    throw new Error(
      `Contract preset must be "isp-app" or "isp-admin"; got ${quote(preset ?? null)}`
    )
  const paths = {}
  for (const key of VERBS) {
    const value =
      raw.paths && typeof raw.paths === 'object' ? raw.paths[key] : undefined
    paths[key] = value
    if (typeof value !== 'string' || !/^[\w-]+(?:\/[\w-]+)*$/.test(value))
      throw new Error('Provide a relative POST path under api/ for ' + key)
  }
  const permissions = {}
  for (const key of PERMISSION_KEYS) {
    const value =
      raw.permissions && typeof raw.permissions === 'object'
        ? raw.permissions[key]
        : undefined
    permissions[key] = value
    if (typeof value !== 'string' || !value.trim())
      throw new Error('Missing permission for ' + key)
  }
  let routePath = route
  if (routePath === undefined) routePath = '/' + kebabCase(name)
  else if (
    typeof routePath !== 'string' ||
    !/^\/[a-z0-9][a-z0-9-]*$/.test(routePath) ||
    routePath === '/'
  )
    throw new Error('Route must be a kebab-case path like "/products"')
  const fields = raw.fields === undefined ? undefined : parseFields(raw.fields)
  return {
    name,
    title: sectionTitle,
    preset,
    paths,
    permissions,
    routePath,
    fields
  }
}

// ---------- field-driven code builders ----------

function zodEntry(field) {
  const message = `Введите «${field.label}»`
  switch (field.type) {
    case 'text':
    case 'textarea': {
      let zod = 'z.string().trim()'
      if (field.required) zod += `.min(1, ${quote(message)})`
      if (field.maxLength)
        zod += `.max(${field.maxLength}, ${quote(
          `Не более ${field.maxLength} символов`
        )})`
      if (!field.required) zod += '.optional()'
      return zod
    }
    case 'number': {
      const zod = `z.number({ message: ${quote(message)} })`
      return field.required ? zod : `${zod}.optional()`
    }
    case 'boolean':
      return 'z.boolean()'
    case 'select': {
      const values = field.options
        .map((option) => quote(option.value))
        .join(', ')
      const zod = `z.enum([${values}])`
      return field.required ? zod : `${zod}.optional()`
    }
  }
}

function buildSchema(preset, fields) {
  const entries = fields.map((field) => `  ${field.name}: ${zodEntry(field)},`)
  const list =
    preset === 'isp-admin'
      ? 'export const itemListSchema = z.array(itemSchema)'
      : `export const itemListSchema = z.object({
  items: z.array(itemSchema),
  total: z.number().int().nonnegative()
})`
  return `import { z } from 'zod'

export const itemInputSchema = z.object({
${entries.join('\n')}
})
export const itemSchema = itemInputSchema.extend({
  id: z.string()
})
${list}

export type ItemInput = z.infer<typeof itemInputSchema>
export type Item = z.infer<typeof itemSchema>
export type ItemList = z.infer<typeof itemListSchema>
`
}

function buildListParams(fields) {
  const search = fields.find((field) => field.search)
  return `import type { ListParams } from './itemsApi'
export function parseListParams(params: URLSearchParams): ListParams {
  const page = Number(params.get('page') || '1')
  return {
${search ? "    search: params.get('search') || '',\n" : ''}    page: Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1,
    pageSize: 10,
    order: params.get('order') === 'desc' ? 'desc' : 'asc'
  }
}
`
}

function buildListParamsInterface(fields) {
  const search = fields.find((field) => field.search)
  return `export interface ListParams {
${search ? '  search: string\n' : ''}  page: number
  pageSize: number
  order: 'asc' | 'desc'
}
`
}

function buildApi(preset, contract) {
  const { name, fields } = contract
  const apiName = name[0].toLowerCase() + name.slice(1) + 'Api'
  const imports = `import {
  itemListSchema,
  itemSchema,
  type Item,
  type ItemInput,
  type ItemList
} from './items.schema'
export type { Item, ItemInput, ItemList } from './items.schema'
import { paths } from './contract'`
  if (preset === 'isp-admin') {
    return `import { createApi } from '@reduxjs/toolkit/query/react'
import { axiosBaseQuery } from 'isp-admin-ui-kit'

${imports}

export const ${apiName} = createApi({
  reducerPath: ${quote(apiName)},
  baseQuery: axiosBaseQuery({
    baseUrl: \`\${import.meta.env.BASE_URL}api/\`
  }),
  catchSchemaFailure: () => ({
    status: 'CUSTOM_ERROR' as const,
    error: 'INVALID_RESPONSE',
    data: { message: 'Сервер вернул данные в неожиданном формате' }
  }),
  tagTypes: [${quote(name)}],
  endpoints: (builder) => ({
    list: builder.query<ItemList, void>({
      query: () => ({ url: paths.list, method: 'post', data: {} }),
      responseSchema: itemListSchema,
      providesTags: [${quote(name)}]
    }),
    create: builder.mutation<Item, ItemInput>({
      query: (data) => ({ url: paths.create, method: 'post', data }),
      responseSchema: itemSchema,
      invalidatesTags: [${quote(name)}]
    }),
    update: builder.mutation<Item, Item>({
      query: (data) => ({ url: paths.update, method: 'post', data }),
      responseSchema: itemSchema,
      invalidatesTags: [${quote(name)}]
    }),
    remove: builder.mutation<void, string>({
      query: (id) => ({ url: paths.remove, method: 'post', data: { id } }),
      invalidatesTags: [${quote(name)}]
    })
  })
})
`
  }
  return `import { baseApi } from '../../services/baseApi'

${imports}

${buildListParamsInterface(fields ?? [])}
export const ${apiName} = baseApi.enhanceEndpoints({
  addTagTypes: [${quote(name)}]
}).injectEndpoints({
  endpoints: (builder) => ({
    list${name}: builder.query<ItemList, ListParams>({
      query: (body) => ({
        url: paths.list,
        method: 'POST',
        body
      }),
      responseSchema: itemListSchema,
      providesTags: [${quote(name)}]
    }),
    create${name}: builder.mutation<Item, ItemInput>({
      query: (body) => ({
        url: paths.create,
        method: 'POST',
        body
      }),
      responseSchema: itemSchema,
      invalidatesTags: [${quote(name)}]
    }),
    update${name}: builder.mutation<Item, Item>({
      query: (body) => ({
        url: paths.update,
        method: 'POST',
        body
      }),
      responseSchema: itemSchema,
      invalidatesTags: [${quote(name)}]
    }),
    remove${name}: builder.mutation<void, string>({
      query: (id) => ({
        url: paths.remove,
        method: 'POST',
        body: { id }
      }),
      invalidatesTags: [${quote(name)}]
    })
  })
})
`
}

function formControls(fields) {
  return fields
    .map((field) => {
      const component = FIELD_COMPONENTS[field.type]
      const props = [
        'control={control}',
        `name=${quote(field.name)}`,
        `label={${quote(field.label)}}`,
        `aria-label={${quote(field.label)}}`,
        'disabled={loading}'
      ]
      if (field.type === 'select')
        props.push(
          `options={[${field.options
            .map(
              (option) =>
                `{ value: ${quote(option.value)}, label: ${quote(
                  option.label
                )} }`
            )
            .join(', ')}]}`
        )
      return `<${component} ${props.join(' ')} />`
    })
    .join('\n        ')
}

function defaultValues(fields) {
  return `{ ${fields
    .map((field) => {
      switch (field.type) {
        case 'text':
        case 'textarea':
          return `${field.name}: item?.${field.name} || ''`
        case 'number':
          return `${field.name}: item?.${field.name} ?? undefined`
        case 'boolean':
          return `${field.name}: item?.${field.name} ?? false`
        case 'select':
          return field.required
            ? `${field.name}: item?.${field.name} || ${quote(
                field.options[0].value
              )}`
            : `${field.name}: item?.${field.name}`
      }
    })
    .join(', ')} }`
}

function buildForm(preset, contract) {
  const { fields } = contract
  const kit = [
    ...new Set(fields.map((field) => FIELD_COMPONENTS[field.type]))
  ].join(', ')
  const controls = formControls(fields)
  const defaults = defaultValues(fields)
  const app = preset === 'isp-app'
  return `${app ? "import { useCallback, useState } from 'react'" : "import { useState } from 'react'"}
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Modal, Space } from 'antd'
import { ${kit} } from 'isp-ui-kit'
${app ? "import { useForm } from 'react-hook-form'\nimport { useBlocker, useBeforeUnload } from 'react-router-dom'\n" : "import { useForm } from 'react-hook-form'\n"}
import { getApiErrorMessage } from '../../utils/apiError'
import type { Item, ItemInput } from './itemsApi'
import { itemInputSchema } from './items.schema'

export function ItemForm({
  item,
  onSave,
  onCancel,
  loading
}: {
  item: Item | undefined
  onSave: (input: ItemInput) => Promise<unknown>
  onCancel: () => void
  loading: boolean
}) {
  const {
    control,
    handleSubmit,
    formState: { isDirty }
  } = useForm<ItemInput>({
    resolver: zodResolver(itemInputSchema),
    defaultValues: ${defaults}
  })
  const [error, setError] = useState('')
${
  app
    ? `  const blocker = useBlocker(isDirty && !loading)
  useBeforeUnload(
    useCallback(
      (event) => {
        if (isDirty && !loading) {
          event.preventDefault()
          event.returnValue = ''
        }
      },
      [isDirty, loading]
    )
  )
`
    : ''
}  const [modal, contextHolder] = Modal.useModal()
  const close = () => {
    if (loading) return
    if (!isDirty) return onCancel()
    modal.confirm({
      title: 'Отменить изменения?',
      content: 'Несохранённые данные будут потеряны.',
      okText: 'Отменить изменения',
      cancelText: 'Продолжить',
      onOk: onCancel
    })
  }
  return (
    <Modal
      title={item ? 'Редактировать запись' : 'Новая запись'}
      open
      onCancel={close}
      footer={null}
      closable={!loading}
      mask={{ closable: !loading }}
      keyboard={!loading}
    >
      {contextHolder}
${
  app
    ? `      <Modal
        open={blocker.state === 'blocked'}
        title="Уйти без сохранения?"
        okText="Уйти"
        cancelText="Продолжить редактирование"
        onOk={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        Изменения будут потеряны.
      </Modal>
`
    : ''
}      <form
        onSubmit={handleSubmit(async (input) => {
          setError('')
          try {
            await onSave(input)
          } catch (cause) {
            setError(getApiErrorMessage(cause))
          }
        })}
      >
        {error && <Alert type="error" title={error} role="alert" />}
        ${controls}
        <Space>
          <Button onClick={close} disabled={loading}>
            Отмена
          </Button>
          <Button type="primary" htmlType="submit" loading={loading}>
            Сохранить
          </Button>
        </Space>
      </form>
    </Modal>
  )
}
`
}

function columnEntries(fields, { admin, searchField }) {
  return fields.map((field) => {
    const lines = [
      `title: ${quote(field.label)}`,
      `dataIndex: ${quote(field.name)}`
    ]
    if (searchField && field.name === searchField.name) {
      if (admin)
        lines.push(
          `sorter: (a, b) => a.${field.name}.localeCompare(b.${field.name})`
        )
      else {
        lines.push('sorter: true')
        lines.push("sortOrder: query.order === 'asc' ? 'ascend' : 'descend'")
        lines.push("sortDirections: ['ascend', 'descend', 'ascend']")
      }
    }
    if (field.type === 'select') {
      const map = field.options
        .map((option) => `${quote(option.value)}: ${quote(option.label)}`)
        .join(', ')
      const valueType = `NonNullable<Item[${quote(field.name)}]>`
      lines.push(
        `render: (value: ${valueType}) => ({ ${map} } as Record<${valueType}, string>)[value]`
      )
    } else if (field.type === 'boolean')
      lines.push(`render: (value: boolean) => (value ? 'Да' : 'Нет')`)
    return `          {
${lines.map((line) => `            ${line}`).join(',\n')}
          }`
  })
}

function buildPage(preset, contract) {
  const { name, fields } = contract
  const admin = preset === 'isp-admin'
  const apiName = name[0].toLowerCase() + name.slice(1) + 'Api'
  const searchField = fields.find((field) => field.search)
  const columns = columnEntries(fields, { admin, searchField }).join(',\n')
  const hooks = admin
    ? {
        list: 'useListQuery',
        create: 'useCreateMutation',
        update: 'useUpdateMutation',
        remove: 'useRemoveMutation'
      }
    : {
        list: `useList${name}Query`,
        create: `useCreate${name}Mutation`,
        update: `useUpdate${name}Mutation`,
        remove: `useRemove${name}Mutation`
      }
  const listCall = admin
    ? `${apiName}.${hooks.list}()`
    : searchField
      ? `${apiName}.${hooks.list}({ ...query, search })`
      : `${apiName}.${hooks.list}(query)`
  const searchBlock = searchField
    ? admin
      ? `        <Input.Search
          aria-label="Поиск: ${attr(searchField.label)}"
          placeholder="Поиск: ${attr(searchField.label)}"
          allowClear
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
`
      : `        <Input.Search
          aria-label="Поиск: ${attr(searchField.label)}"
          placeholder="Поиск: ${attr(searchField.label)}"
          allowClear
          value={query.search}
          onChange={(event) =>
            changeParams({ search: event.target.value, page: '' })
          }
        />
`
    : ''
  const searchState = searchField ? (admin ? 'search' : 'query.search') : null
  const emptyText = searchState
    ? `          emptyText: error
            ? 'Данные недоступны'
            : ${searchState}
              ? 'Ничего не найдено'
              : 'Записей пока нет'`
    : `          emptyText: error ? 'Данные недоступны' : 'Записей пока нет'`
  const actionsColumn = admin
    ? `          {
            title: 'Действия',
            key: 'actions',
            hidden: !canEdit && !canDelete,
            render: (_, item) => (
              <Space wrap>
                {canEdit && (
                  <Button onClick={() => setEditing(item)}>
                    Редактировать
                  </Button>
                )}
                {canDelete && (
                  <Popconfirm
                    title="Удалить запись?"
                    okText="Удалить"
                    cancelText="Отмена"
                    onConfirm={async () => {
                      try {
                        await remove(item.id).unwrap()
                        void message.success('Запись удалена')
                      } catch (cause) {
                        void message.error(getApiErrorMessage(cause))
                      }
                    }}
                  >
                    <Button danger loading={removeState.isLoading}>
                      Удалить
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            )
          }`
    : `          {
            title: 'Действия',
            key: 'actions',
            hidden: !can(permissions.edit) && !can(permissions.remove),
            render: (_, item) => (
              <Space wrap>
                {can(permissions.edit) && (
                  <Button onClick={() => setEditing(item)}>
                    Редактировать
                  </Button>
                )}
                {can(permissions.remove) && (
                  <Popconfirm
                    title="Удалить запись?"
                    okText="Удалить"
                    cancelText="Отмена"
                    onConfirm={async () => {
                      try {
                        await remove(item.id).unwrap()
                        if (currentData?.items.length === 1 && query.page > 1)
                          changeParams({ page: String(query.page - 1) })
                        void message.success('Запись удалена')
                      } catch (cause) {
                        void message.error(getApiErrorMessage(cause))
                      }
                    }}
                  >
                    <Button danger loading={removeState.isLoading}>
                      Удалить
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            )
          }`
  if (admin) {
    const rows = searchField
      ? `  const rows = data?.filter((item) =>
    item.${searchField.name}
      .toLocaleLowerCase()
      .includes(search.toLocaleLowerCase())
  )`
      : '  const rows = data'
    return `import {
  Alert,
  App,
  Button,
  Input,
  Popconfirm,
  Space,
  Table,
  Typography
} from 'antd'
import { useRole } from 'isp-admin-ui-kit'
import { useState } from 'react'

import { getApiErrorMessage } from '../../utils/apiError'
import { permissions, sectionTitle } from './contract'
import { ${apiName}, type Item } from './itemsApi'
import { ItemForm } from './ItemForm'

export default function ${name}Page() {
  const { message } = App.useApp()
  const { hasPermission } = useRole()
  const { data, isLoading, isFetching, error, refetch } = ${listCall}
  const [create, createState] = ${apiName}.${hooks.create}()
  const [update, updateState] = ${apiName}.${hooks.update}()
  const [remove, removeState] = ${apiName}.${hooks.remove}()
${searchField ? "  const [search, setSearch] = useState('')\n" : ''}  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const canCreate = hasPermission(permissions.create)
  const canEdit = hasPermission(permissions.edit)
  const canDelete = hasPermission(permissions.remove)
${rows}
  return (
    <main className="items-page">
      <Typography.Title level={2}>{sectionTitle}</Typography.Title>
      <Typography.Paragraph type="secondary">
        Раздел приложения: таблица, формы и права действий.
      </Typography.Paragraph>
      <Space className="items-toolbar" wrap>
${searchBlock}        <Button onClick={() => void refetch()} loading={isFetching}>
          Обновить
        </Button>
        {canCreate && (
          <Button type="primary" onClick={() => setEditing('new')}>
            Создать запись
          </Button>
        )}
      </Space>
      {Boolean(error) && (
        <Alert
          type="error"
          title={
            data
              ? 'Не удалось обновить данные'
              : 'Не удалось загрузить данные раздела'
          }
          description={getApiErrorMessage(error)}
          role="alert"
        />
      )}
      <Table<Item>
        rowKey="id"
        scroll={{ x: 'max-content' }}
        loading={isLoading || isFetching}
        dataSource={rows}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{
${emptyText}
        }}
        columns={[
${columns},
${actionsColumn}
        ]}
      />
      {editing && (
        <ItemForm
          item={editing === 'new' ? undefined : editing}
          loading={createState.isLoading || updateState.isLoading}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await create(input).unwrap()
            else await update({ ...input, id: editing.id }).unwrap()
            setEditing(null)
            void message.success('Запись сохранена')
          }}
        />
      )}
    </main>
  )
}
`
  }
  return `import {
  Alert,
  App,
  Button,
  Input,
  Popconfirm,
  Space,
  Table,
  Typography
} from 'antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

${searchField ? "import { useDebouncedValue } from '../../hooks/useDebouncedValue'\n" : ''}import { useProfile } from '../../hooks/useProfile'
import { getApiErrorMessage } from '../../utils/apiError'
import { permissions, sectionTitle } from './contract'
import { ${apiName}, type Item } from './itemsApi'
import { ItemForm } from './ItemForm'
import { parseListParams } from './listParams'

export default function ${name}Page() {
  const { message } = App.useApp()
  const { can } = useProfile()
  const [params, setParams] = useSearchParams()
  const query = parseListParams(params)
${searchField ? '  const search = useDebouncedValue(query.search)\n' : ''}  const { currentData, isLoading, isFetching, error, refetch } =
    ${listCall}
  const [create, createState] = ${apiName}.${hooks.create}()
  const [update, updateState] = ${apiName}.${hooks.update}()
  const [remove, removeState] = ${apiName}.${hooks.remove}()
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const changeParams = (changes: Record<string, string>) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        Object.entries(changes).forEach(([key, value]) =>
          value ? next.set(key, value) : next.delete(key)
        )
        return next
      },
      { replace: true }
    )
  return (
    <main className="page">
      <Typography.Title level={2}>{sectionTitle}</Typography.Title>
      <Typography.Paragraph type="secondary">
        Раздел приложения: данные, фильтры и права действий.
      </Typography.Paragraph>
      <Space className="items-toolbar" wrap>
${searchBlock}        <Button onClick={() => void refetch()} loading={isFetching}>
          Обновить
        </Button>
        {can(permissions.create) && (
          <Button type="primary" onClick={() => setEditing('new')}>
            Создать запись
          </Button>
        )}
      </Space>
      {Boolean(error) && (
        <Alert
          type="error"
          title={
            currentData
              ? 'Не удалось обновить данные'
              : 'Не удалось загрузить данные раздела'
          }
          description={getApiErrorMessage(error)}
          role="alert"
        />
      )}
      <Table<Item>
        rowKey="id"
        scroll={{ x: 'max-content' }}
        loading={isLoading || isFetching}
        dataSource={currentData?.items}
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total: currentData?.total || 0,
          showSizeChanger: false,
          hideOnSinglePage: true
        }}
        locale={{
${emptyText}
        }}
        onChange={(pagination, _filters, sorter) => {
          const order =
            !Array.isArray(sorter) && sorter.order === 'descend'
              ? 'desc'
              : 'asc'
          changeParams({
            page: order !== query.order ? '' : String(pagination.current || 1),
            order
          })
        }}
        columns={[
${columns},
${actionsColumn}
        ]}
      />
      {editing && (
        <ItemForm
          item={editing === 'new' ? undefined : editing}
          loading={createState.isLoading || updateState.isLoading}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await create(input).unwrap()
            else await update({ ...input, id: editing.id }).unwrap()
            setEditing(null)
            void message.success('Запись сохранена')
          }}
        />
      )}
    </main>
  )
}
`
}

function buildContractFile(contract) {
  return [
    'export const sectionTitle = ' + quote(contract.title),
    'export const permissions = ' +
      JSON.stringify(contract.permissions, null, 2) +
      ' as const',
    'export const paths = ' +
      JSON.stringify(contract.paths, null, 2) +
      ' as const'
  ].join('\n')
}

// ---------- legacy (no fields): preset copy with replacements ----------

async function buildLegacyFiles(template, contract, admin) {
  const { name } = contract
  const apiName = name[0].toLowerCase() + name.slice(1) + 'Api'
  const read = (file) => readFile(path.join(template, file), 'utf8')
  const files = new Map()
  const page = 'modules/Items/'
  for (const file of ['index.tsx', 'ItemForm.tsx', 'ItemsRoute.tsx']) {
    const source = (await read(page + file))
      .replaceAll('../../services/itemsApi', './itemsApi')
      .replaceAll('../../services/items.schema', './items.schema')
      .replaceAll('../../constants/permissions', './contract')
      .replaceAll('../../utils/listParams', './listParams')
      .replaceAll('ItemsRoute', name + 'Route')
      .replaceAll('ItemsPage', name + 'Page')
      .replaceAll('itemsApi, type Item', apiName + ' as itemsApi, type Item')
      .replace('>Справочник<', '>{sectionTitle}<')
    files.set(
      file === 'ItemsRoute.tsx' ? name + 'Route.tsx' : file,
      source.replace(
        "import { permissions } from './contract'",
        "import { permissions, sectionTitle } from './contract'"
      )
    )
  }
  files.set('contract.ts', buildContractFile(contract))
  files.set('items.schema.ts', await read('services/items.schema.ts'))
  let api = await read('services/itemsApi.ts')
  api = api
    .replace(/^\/\/ Учебный контракт.*$/m, '')
    .replace('export const itemsApi =', 'export const ' + apiName + ' =')
    .replaceAll("'Items'", quote(name))
  if (admin) {
    api = api
      .replace("'itemsApi'", quote(apiName))
      .replace('api/example/items`', 'api/`')
  } else {
    files.set(
      'listParams.ts',
      (await read('utils/listParams.ts')).replace(
        '../services/itemsApi',
        './itemsApi'
      )
    )
    api = api
      .replace("import { apiPaths } from '../constants/apiPaths'", '')
      .replace("from './baseApi'", "from '../../services/baseApi'")
      .replace(
        'baseApi.injectEndpoints',
        'baseApi.enhanceEndpoints({addTagTypes: [' +
          quote(name) +
          ']}).injectEndpoints'
      )
  }
  for (const verb of VERBS) {
    const suffix = verb === 'remove' ? 'delete' : verb
    const url = admin
      ? quote('/' + suffix)
      : '`' + '${apiPaths.items}/' + suffix + '`'
    if (!api.includes(url))
      throw new Error('Check the preset endpoint for ' + verb)
    api = api.replace(url, 'paths.' + verb)
    if (!admin) {
      const capital = verb[0].toUpperCase() + verb.slice(1)
      api = api.replace(verb + ': builder.', verb + name + ': builder.')
      files.set(
        'index.tsx',
        files.get('index.tsx').replace('use' + capital, 'use' + capital + name)
      )
    }
  }
  if (
    api.includes('api/example/') ||
    api.includes('apiPaths.items') ||
    !api.includes('export const ' + apiName + ' =')
  ) {
    throw new Error(
      'Preset service layout changed. Review the section template before generating code.'
    )
  }
  files.set('itemsApi.ts', "import { paths } from './contract'\n" + api)
  return files
}

// ---------- registration ----------

async function editFile(root, relative, transform, snapshots) {
  const file = path.join(root, relative)
  const contents = await readFile(file, 'utf8')
  const next = transform(contents)
  snapshots.push({ relative, contents })
  await writeFile(file, next)
  return file
}

function insertOnce(contents, anchor, replacement, what) {
  if (!contents.includes(anchor))
    throw new Error(
      `Preset layout changed: missing ${what} anchor in the project. Review the file and register the section manually.`
    )
  return contents.replace(anchor, replacement)
}

async function registerSection(preset, root, contract) {
  const { name, title, routePath } = contract
  const routeComponent = name + 'Route'
  const apiName = name[0].toLowerCase() + name.slice(1) + 'Api'
  const moduleImport = `import { ${routeComponent} } from '../modules/${name}/${name}Route'
`
  const snapshots = []
  try {
    if (preset === 'isp-app') {
      const routesFile = 'src/routes/index.tsx'
      await editFile(
        root,
        routesFile,
        (contents) => {
          if (contents.includes(`path: '${routePath}'`))
            throw new Error(
              `Route ${routePath} already exists in ${routesFile}`
            )
          const next = insertOnce(
            contents,
            "import { ItemsRoute } from '../modules/Items/ItemsRoute'\n",
            "import { ItemsRoute } from '../modules/Items/ItemsRoute'\n" +
              moduleImport,
            'route imports'
          )
          return insertOnce(
            next,
            "            {\n              path: '*',",
            `            {
              path: ${quote(routePath)},
              element: (
                <PageAccessGuard permission={permissions.view}>
                  <${routeComponent} />
                </PageAccessGuard>
              )
            },
            {
              path: '*',`,
            'route children'
          )
        },
        snapshots
      )
      const navigationFile = 'src/layouts/navigation.tsx'
      await editFile(
        root,
        navigationFile,
        (contents) => {
          if (contents.includes(`route: '${routePath}'`))
            throw new Error(
              `Menu route ${routePath} already exists in ${navigationFile}`
            )
          return insertOnce(
            contents,
            '    icon: <DatabaseOutlined />\n  }\n]',
            `    icon: <DatabaseOutlined />
  },
  {
    key: ${quote(kebabCase(name))},
    label: ${quote(title)},
    route: ${quote(routePath)},
    permissions: [permissions.view],
    icon: <DatabaseOutlined />
  }
]`,
            'navigation items'
          )
        },
        snapshots
      )
      return [routesFile, navigationFile]
    }
    const routesFile = 'src/routes/index.tsx'
    await editFile(
      root,
      routesFile,
      (contents) => {
        if (contents.includes(`route: '${routePath}'`))
          throw new Error(`Route ${routePath} already exists in ${routesFile}`)
        const next = insertOnce(
          contents,
          "import { ItemsRoute } from '../modules/Items/ItemsRoute'\n",
          "import { ItemsRoute } from '../modules/Items/ItemsRoute'\n" +
            moduleImport,
          'route imports'
        )
        return insertOnce(
          next,
          '  }\n]',
          `  },
  {
    key: ${quote(kebabCase(name))},
    label: ${quote(title)},
    route: ${quote(routePath)},
    permissions: [permissions.view],
    icon: <DatabaseOutlined />,
    element: (
      <PageAccessGuard permission={permissions.view}>
        <${routeComponent} />
      </PageAccessGuard>
    )
  }
]`,
          'customRouters'
        )
      },
      snapshots
    )
    const storeFile = 'src/stores/index.ts'
    await editFile(
      root,
      storeFile,
      (contents) => {
        if (contents.includes(apiName))
          throw new Error(`${apiName} already exists in ${storeFile}`)
        const next = insertOnce(
          contents,
          "import { itemsApi } from '../services/itemsApi'\n",
          "import { itemsApi } from '../services/itemsApi'\n" +
            `import { ${apiName} } from '../modules/${name}/itemsApi'\n`,
          'store imports'
        )
        return insertOnce(
          next,
          'baseSetupStore({ itemsApi })',
          `baseSetupStore({ itemsApi, ${apiName} })`,
          'baseSetupStore call'
        )
      },
      snapshots
    )
    return [routesFile, storeFile]
  } catch (error) {
    for (const { relative, contents } of snapshots)
      await writeFile(path.join(root, relative), contents)
    throw error
  }
}

// ---------- main ----------

async function exists(file) {
  try {
    await realpath(file)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

export async function generateSection({ directory, contract }) {
  const root = await realpath(directory)
  const pkg = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8')
  )
  const admin = Boolean(pkg.dependencies?.['isp-admin-ui-kit'])
  const preset = admin ? 'isp-admin' : 'isp-app'
  if (!pkg.dependencies?.['isp-ui-kit'] || contract.preset !== preset)
    throw new Error('Project and contract must target the same ISP preset')
  const { name, fields } = contract
  const template = fileURLToPath(
    new URL('../presets/' + preset + '/src/', import.meta.url)
  )
  const files = fields
    ? new Map([
        ['contract.ts', buildContractFile(contract)],
        ['items.schema.ts', buildSchema(preset, fields)],
        ['itemsApi.ts', buildApi(preset, contract)],
        ['ItemForm.tsx', buildForm(preset, contract)],
        ['index.tsx', buildPage(preset, contract)],
        ...(preset === 'isp-app'
          ? [['listParams.ts', buildListParams(fields)]]
          : [])
      ])
    : await buildLegacyFiles(template, contract, admin)
  if (fields) {
    let route = (
      await readFile(
        path.join(template, 'modules/Items/ItemsRoute.tsx'),
        'utf8'
      )
    )
      .replaceAll('ItemsRoute', name + 'Route')
      .replaceAll('ItemsPage', name + 'Page')
      .replaceAll('справочник', 'раздел')
    files.set(name + 'Route.tsx', route)
  }
  const modules = path.join(root, 'src', 'modules')
  if ((await realpath(path.join(root, 'src'))) !== path.join(root, 'src'))
    throw new Error('Unexpected src symlink')
  await mkdir(modules, { recursive: true })
  if ((await realpath(modules)) !== modules)
    throw new Error('Unexpected modules symlink')
  const target = path.join(modules, name)
  if (await exists(target))
    throw new Error(
      `Section ${name} already exists: ${target}. Choose a unique name.`
    )
  await mkdir(target)
  try {
    for (const [file, contents] of files)
      await writeFile(path.join(target, file), contents, { flag: 'wx' })
    const edited = await registerSection(preset, root, contract)
    const formatter = fileURLToPath(
      new URL('../node_modules/oxfmt/bin/oxfmt', import.meta.url)
    )
    execFileSync(
      process.execPath,
      [
        formatter,
        '--write',
        target,
        ...edited.map((file) => path.join(root, file))
      ],
      { cwd: root, stdio: 'inherit' }
    )
  } catch (error) {
    await rm(target, { recursive: true, force: true })
    throw error
  }
  return {
    target,
    preset,
    route: contract.routePath,
    apiName: name[0].toLowerCase() + name.slice(1) + 'Api',
    routeComponent: name + 'Route'
  }
}

// ---------- CLI ----------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [directory, contractPath] = process.argv.slice(2)
  if (!directory || !contractPath)
    throw new Error(
      'Usage: npm run generate:section -- <project> <contract.json>'
    )
  let raw
  try {
    raw = JSON.parse(await readFile(contractPath, 'utf8'))
  } catch (error) {
    throw new Error(`Contract file is not readable JSON: ${error.message}`)
  }
  const contract = parseContract(raw)
  const result = await generateSection({ directory, contract })
  console.log(
    `Created ${result.target}. Review DTOs, paths and permissions against the backend.`
  )
  console.log(
    `Registered route ${result.route} in src/routes/index.tsx` +
      (result.preset === 'isp-app'
        ? ' and the menu item in src/layouts/navigation.tsx.'
        : ' and baseSetupStore in src/stores/index.ts.')
  )
}
