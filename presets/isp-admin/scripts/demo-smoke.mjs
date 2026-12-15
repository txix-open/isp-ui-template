import assert from 'node:assert/strict'

import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// Use a private local demo server, never a configured proxy or a live backend.
process.env.PUBLIC_PATH = '/smoke/'
const server = await createServer({
  mode: 'demo',
  server: { host: '127.0.0.1', port: 0, open: false, strictPort: false }
})
let browser
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  assert.equal(new URL(base).pathname, '/smoke/')
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  page.setDefaultTimeout(20000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(base + 'login')
  await page.locator('input:visible').first().fill('editor@example.test')
  await page.locator('input[type=password]').fill('demo')
  await page.locator('input[type=password]').press('Enter')
  await page.waitForURL((url) => !url.pathname.endsWith('/login'))
  await page.goto(base + 'example-items')
  await button('Создать запись').click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('Название', { exact: true }).first()
  await field.fill('   ')
  await button('Сохранить').click()
  await dialog.getByText('Введите название').first().waitFor()
  const name = 'Проверка формы'
  await field.fill('  ' + name + '  ')
  const sent = page.waitForRequest('**/example/items/create')
  await button('Сохранить').click()
  assert.equal((await sent).postDataJSON().name, name)
  await dialog.waitFor({ state: 'hidden' })
  await page.getByPlaceholder('Поиск по названию').fill(name)
  const row = page.getByRole('row').filter({ hasText: name })
  await row.waitFor()
  await row.getByText('Редактировать').click()
  await field.fill(name + ' 2')
  await button('Сохранить').click()
  await dialog.waitFor({ state: 'hidden' })
  await row.getByText(name + ' 2', { exact: true }).waitFor()
  await row.getByText('Удалить').click()
  await page
    .locator('.ant-popconfirm')
    .getByText('Удалить', { exact: true })
    .click()
  await row.waitFor({ state: 'hidden' })
  console.log('Demo CRUD passed')
} finally {
  await browser?.close()
  await server.close()
}
