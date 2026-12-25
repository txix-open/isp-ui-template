import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { test, afterEach } from 'vitest'

import { createProject } from '../generator/create-project.mjs'
import { generateSection, parseContract } from '../generator/create-section.mjs'

const cleanups = []
afterEach(async () => {
  const pending = cleanups.splice(0)
  await Promise.all(pending.map((run) => run()))
})

async function workspace() {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'isp-section-'))
  cleanups.push(() => rm(folder, { recursive: true, force: true }))
  return folder
}

const baseContract = {
  name: 'Products',
  title: 'Товары',
  preset: 'isp-app',
  paths: {
    list: 'products/list',
    create: 'products/create',
    update: 'products/update',
    remove: 'products/delete'
  },
  permissions: {
    view: 'products_view',
    create: 'products_create',
    edit: 'products_edit',
    remove: 'products_delete'
  }
}

const textFields = [
  {
    name: 'title',
    label: 'Название',
    type: 'text',
    required: true,
    maxLength: 100,
    search: true
  },
  { name: 'note', label: 'Заметка', type: 'textarea' },
  { name: 'price', label: 'Цена', type: 'number', required: true },
  { name: 'active', label: 'Активен', type: 'boolean' },
  {
    name: 'status',
    label: 'Статус',
    type: 'select',
    required: true,
    options: [
      { value: 'active', label: 'Активен' },
      { value: 'archived', label: 'В архиве' }
    ]
  }
]

async function project(preset) {
  const cwd = await workspace()
  const result = await createProject({
    directory: 'app',
    cwd,
    preset,
    name: 'section-test'
  })
  return result.directory
}

test('parseContract accepts a minimal valid contract and defaults the route', () => {
  const contract = parseContract(structuredClone(baseContract))
  assert.equal(contract.routePath, '/products')
  assert.equal(contract.fields, undefined)
})

test('parseContract rejects invalid names, titles, presets, paths and permissions', () => {
  for (const override of [
    { name: 'products' },
    { name: 'Items' },
    { name: 'Products!' },
    { title: '' },
    { title: 'two\nlines' },
    { preset: 'minimal' },
    { preset: undefined },
    { paths: { ...baseContract.paths, list: '/absolute' } },
    { paths: { ...baseContract.paths, remove: undefined } },
    { permissions: { ...baseContract.permissions, view: '' } },
    { route: 'Products' },
    { route: '/Products' }
  ]) {
    assert.throws(
      () => parseContract({ ...structuredClone(baseContract), ...override }),
      undefined,
      JSON.stringify(override)
    )
  }
})

test('parseContract validates fields', () => {
  const withFields = (fields) =>
    parseContract({ ...structuredClone(baseContract), fields })
  for (const fields of [
    [],
    [{ ...textFields[0], type: 'date' }],
    [{ ...textFields[0], name: 'Title' }],
    [{ ...textFields[0], name: 'id' }],
    [textFields[0], { ...textFields[1], name: 'title' }],
    [{ ...textFields[0], required: 'yes' }],
    [{ ...textFields[0], maxLength: 0 }],
    [{ ...textFields[0], maxLength: 1.5 }],
    [{ ...textFields[2], maxLength: 10 }],
    [{ ...textFields[2], search: true }],
    [textFields[0], { ...textFields[1], search: true }],
    [{ ...textFields[4], options: undefined }],
    [{ ...textFields[4], options: [] }],
    [
      {
        ...textFields[4],
        options: [
          { value: 'a', label: 'A' },
          { value: 'a', label: 'B' }
        ]
      }
    ],
    [{ ...textFields[0], options: [{ value: 'a', label: 'A' }] }]
  ]) {
    assert.throws(() => withFields(fields), undefined, JSON.stringify(fields))
  }
  const contract = withFields(textFields)
  assert.equal(contract.fields.length, 5)
  assert.equal(contract.fields[0].search, true)
  assert.equal(contract.fields[4].options.length, 2)
})

test('isp-app: field-driven section builds schema, form, api and page', async () => {
  const directory = await project('isp-app')
  const contract = parseContract({
    ...structuredClone(baseContract),
    fields: textFields
  })
  const result = await generateSection({ directory, contract })
  assert.equal(result.route, '/products')
  assert.equal(result.apiName, 'productsApi')
  const read = (file) =>
    readFile(path.join(directory, 'src/modules/Products', file), 'utf8')
  const schema = await read('items.schema.ts')
  assert.match(schema, /title: z[\s\S]*?\.string\(\)[\s\S]*?\.trim\(\)/)
  assert.ok(schema.includes(".min(1, 'Введите «Название»')"))
  assert.ok(schema.includes('.max(100,'))
  assert.ok(schema.includes('note: z.string().trim().optional()'))
  assert.ok(schema.includes("price: z.number({ message: 'Введите «Цена»' })"))
  assert.ok(schema.includes('active: z.boolean()'))
  assert.ok(schema.includes("status: z.enum(['active', 'archived'])"))
  assert.ok(schema.includes('total: z.number().int().nonnegative()'))
  const api = await read('itemsApi.ts')
  assert.ok(api.includes('listProducts: builder.query<ItemList, ListParams>'))
  assert.ok(api.includes("addTagTypes: ['Products']"))
  assert.ok(api.includes('search: string'))
  const form = await read('ItemForm.tsx')
  for (const component of [
    'FormInput',
    'FormTextArea',
    'FormInputNumber',
    'FormSwitch',
    'FormSelect'
  ])
    assert.ok(form.includes(component), component)
  assert.ok(form.includes("{ value: 'active', label: 'Активен' }"))
  assert.ok(form.includes("status: item?.status || 'active'"))
  assert.ok(form.includes('price: item?.price ?? undefined'))
  const page = await read('index.tsx')
  assert.ok(page.includes('useListProductsQuery({ ...query, search })'))
  assert.ok(page.includes('Поиск: Название'))
  assert.ok(page.includes("title: 'Статус'"))
  assert.ok(page.includes('as Record<'))
  assert.ok(page.includes('Активен'))
  const listParams = await read('listParams.ts')
  assert.ok(listParams.includes("search: params.get('search') || ''"))
})

test('isp-app: section registers the route and the menu item', async () => {
  const directory = await project('isp-app')
  await generateSection({
    directory,
    contract: parseContract({
      ...structuredClone(baseContract),
      fields: textFields
    })
  })
  const routes = await readFile(
    path.join(directory, 'src/routes/index.tsx'),
    'utf8'
  )
  assert.ok(
    routes.includes(
      "import { ProductsRoute } from '../modules/Products/ProductsRoute'"
    )
  )
  assert.ok(routes.includes("path: '/products'"))
  assert.ok(routes.includes('<ProductsRoute />'))
  const navigation = await readFile(
    path.join(directory, 'src/layouts/navigation.tsx'),
    'utf8'
  )
  assert.ok(navigation.includes("key: 'products'"))
  assert.ok(navigation.includes("route: '/products'"))
  assert.ok(navigation.includes("label: 'Товары'"))
})

test('isp-admin: field-driven section builds api, page and registers store', async () => {
  const directory = await project('isp-admin')
  const contract = parseContract({
    ...structuredClone(baseContract),
    name: 'Orders',
    title: 'Заявки',
    preset: 'isp-admin',
    route: '/orders',
    paths: {
      list: 'orders/list',
      create: 'orders/create',
      update: 'orders/update',
      remove: 'orders/delete'
    },
    permissions: {
      view: 'orders_view',
      create: 'orders_create',
      edit: 'orders_edit',
      remove: 'orders_delete'
    },
    fields: [
      {
        name: 'number',
        label: 'Номер',
        type: 'text',
        required: true,
        search: true
      },
      { name: 'total', label: 'Сумма', type: 'number' },
      {
        name: 'state',
        label: 'Состояние',
        type: 'select',
        options: [{ value: 'new', label: 'Новая' }]
      }
    ]
  })
  const result = await generateSection({ directory, contract })
  assert.equal(result.route, '/orders')
  const read = (file) =>
    readFile(path.join(directory, 'src/modules/Orders', file), 'utf8')
  const api = await read('itemsApi.ts')
  assert.ok(api.includes("reducerPath: 'ordersApi'"))
  assert.ok(api.includes('list: builder.query<ItemList, void>'))
  const schema = await read('items.schema.ts')
  assert.ok(
    schema.includes('export const itemListSchema = z.array(itemSchema)')
  )
  const page = await read('index.tsx')
  assert.ok(page.includes('ordersApi.useListQuery()'))
  assert.ok(page.includes('item.number'))
  assert.ok(page.includes('localeCompare'))
  const routes = await readFile(
    path.join(directory, 'src/routes/index.tsx'),
    'utf8'
  )
  assert.ok(routes.includes("route: '/orders'"))
  assert.ok(routes.includes("key: 'orders'"))
  assert.ok(routes.includes('<OrdersRoute />'))
  const store = await readFile(
    path.join(directory, 'src/stores/index.ts'),
    'utf8'
  )
  assert.ok(
    store.includes("import { ordersApi } from '../modules/Orders/itemsApi'")
  )
  assert.ok(store.includes('baseSetupStore({ itemsApi, ordersApi })'))
})

test('section without fields keeps the legacy preset-based output', async () => {
  const directory = await project('isp-app')
  await generateSection({
    directory,
    contract: parseContract(structuredClone(baseContract))
  })
  const schema = await readFile(
    path.join(directory, 'src/modules/Products/items.schema.ts'),
    'utf8'
  )
  assert.ok(schema.includes('itemStatusSchema'))
  const page = await readFile(
    path.join(directory, 'src/modules/Products/index.tsx'),
    'utf8'
  )
  assert.ok(page.includes('Фильтр статуса'))
  const routes = await readFile(
    path.join(directory, 'src/routes/index.tsx'),
    'utf8'
  )
  assert.ok(routes.includes("path: '/products'"))
})

test('section refuses duplicate names, preset mismatches and duplicate routes', async () => {
  const directory = await project('isp-app')
  const contract = parseContract({
    ...structuredClone(baseContract),
    fields: textFields
  })
  await generateSection({ directory, contract })
  await assert.rejects(
    generateSection({ directory, contract }),
    /already exists/
  )
  const adminContract = parseContract({
    ...structuredClone(baseContract),
    preset: 'isp-admin'
  })
  await assert.rejects(
    generateSection({ directory, contract: adminContract }),
    /same ISP preset/
  )
  const routesBefore = await readFile(
    path.join(directory, 'src/routes/index.tsx'),
    'utf8'
  )
  await assert.rejects(
    generateSection({
      directory,
      contract: parseContract({
        ...structuredClone(baseContract),
        name: 'Dictionaries',
        route: '/products',
        fields: textFields
      })
    }),
    /already exists/
  )
  const routesAfter = await readFile(
    path.join(directory, 'src/routes/index.tsx'),
    'utf8'
  )
  assert.equal(routesAfter, routesBefore)
  const entries = await import('node:fs/promises').then((fs) =>
    fs.readdir(path.join(directory, 'src/modules'))
  )
  assert.deepEqual(entries.sort(), ['Items', 'Products'])
})
