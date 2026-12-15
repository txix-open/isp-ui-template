import { execFileSync } from 'node:child_process'
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [directory, contractPath] = process.argv.slice(2)
if (!directory || !contractPath) {
  throw new Error(
    'Usage: npm run generate:section -- <project> <contract.json>'
  )
}
const root = await realpath(directory)
const contract = JSON.parse(await readFile(contractPath, 'utf8'))
const { name, title } = contract
// Copy only public contract fields into the generated client.
const paths = {}
const permissions = {}
if (
  typeof name !== 'string' ||
  !/^[A-Z][A-Za-z0-9]{1,48}$/.test(name) ||
  ['Items', 'Base', 'Create', 'Auth', 'Profile'].includes(name)
) {
  throw new Error(
    'Use a unique PascalCase name. Items, Base, Create, Auth and Profile are reserved.'
  )
}
if (typeof title !== 'string' || !title.trim() || /[\r\n]/.test(title)) {
  throw new Error('Provide a section title')
}
for (const key of ['list', 'create', 'update', 'remove']) {
  const value = contract.paths?.[key]
  paths[key] = value
  if (typeof value !== 'string' || !/^[\w-]+(?:\/[\w-]+)*$/.test(value)) {
    throw new Error('Provide a relative POST path under api/ for ' + key)
  }
}
for (const key of ['view', 'create', 'edit', 'remove']) {
  permissions[key] = contract.permissions?.[key]
  if (typeof permissions[key] !== 'string' || !permissions[key].trim()) {
    throw new Error('Missing permission for ' + key)
  }
}
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const admin = Boolean(pkg.dependencies?.['isp-admin-ui-kit'])
const preset = admin ? 'isp-admin' : 'isp-app'
if (!pkg.dependencies?.['isp-ui-kit'] || contract.preset !== preset) {
  throw new Error('Project and contract must target the same ISP preset')
}
const template = fileURLToPath(
  new URL('../presets/' + preset + '/src/', import.meta.url)
)
const read = (file) => readFile(path.join(template, file), 'utf8')
const apiName = name[0].toLowerCase() + name.slice(1) + 'Api'
const files = new Map()
const page = 'pages/ItemsPage/'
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
    file,
    source.replace(
      "import { permissions } from './contract'",
      "import { permissions, sectionTitle } from './contract'"
    )
  )
}
files.set(
  'contract.ts',
  [
    'export const sectionTitle = ' + JSON.stringify(title),
    'export const permissions = ' + JSON.stringify(permissions) + ' as const',
    'export const paths = ' + JSON.stringify(paths) + ' as const'
  ].join('\n')
)
files.set('items.schema.ts', await read('services/items.schema.ts'))
let api = (await read('services/itemsApi.ts'))
  .replace(/^\/\/ Учебный контракт.*$/m, '')
  .replace('export const itemsApi =', 'export const ' + apiName + ' =')
  .replaceAll("'Items'", JSON.stringify(name))
if (admin) {
  api = api
    .replace("'itemsApi'", JSON.stringify(apiName))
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
        JSON.stringify(name) +
        ']}).injectEndpoints'
    )
}
for (const verb of ['list', 'create', 'update', 'remove']) {
  const suffix = verb === 'remove' ? 'delete' : verb
  const url = admin
    ? "'/" + suffix + "'"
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
const modules = path.join(root, 'src', 'modules')
if ((await realpath(path.join(root, 'src'))) !== path.join(root, 'src'))
  throw new Error('Unexpected src symlink')
await mkdir(modules, { recursive: true })
if ((await realpath(modules)) !== modules)
  throw new Error('Unexpected modules symlink')
const target = path.join(modules, name)
await mkdir(target)
try {
  for (const [file, contents] of files) {
    await writeFile(path.join(target, file), contents, { flag: 'wx' })
  }
  const formatter = fileURLToPath(
    new URL('../node_modules/oxfmt/bin/oxfmt', import.meta.url)
  )
  execFileSync(process.execPath, [formatter, '--write', target], {
    cwd: root,
    stdio: 'inherit'
  })
} catch (error) {
  await rm(target, { recursive: true, force: true })
  throw error
}
console.log(
  'Created ' +
    target +
    '. Review DTOs and register ' +
    name +
    'Route behind PageAccessGuard with permissions.view.'
)
if (admin)
  console.log(
    'Register ' + apiName + ' in baseSetupStore before opening the route.'
  )
else console.log('Add the menu item in src/layouts/navigation.tsx.')
