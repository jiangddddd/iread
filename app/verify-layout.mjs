import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = 'http://127.0.0.1:7100'
const outputDir = fileURLToPath(new URL('./.verification/layout/', import.meta.url))
await mkdir(outputDir, { recursive: true })
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
} catch {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
}

const routes = [
  ['discover', '/'],
  ['book', '/book/sunk-cost'],
  ['shelf', '/shelf'],
  ['reader', '/reader/sunk-cost?chapter=1'],
  ['map', '/map/sunk-cost'],
  ['lesson', '/lesson/awakening'],
  ['insights', '/insights/sunk-cost?point=2'],
  ['challenges', '/challenges'],
  ['challenge', '/challenge/sunk-cost'],
  ['profile', '/profile'],
  ['notes', '/notes'],
  ['not-found', '/this-page-does-not-exist'],
]
const widths = [375, 768, 1024, 1440]
const errors = []
const layouts = []
const interactions = []
let maxResources = 0
let maxEncodedBytes = 0

function watch(page, label) {
  page.on('pageerror', error => errors.push(`${label} pageerror: ${error.message}`))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${label} console: ${message.text()}`)
  })
  page.on('response', response => {
    if (response.status() === 404 || response.status() >= 500) errors.push(`${label} HTTP ${response.status()}: ${response.url()}`)
  })
}

try {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  watch(page, '布局')

  for (const [name, route] of routes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
      await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' })
      await page.locator('#root').waitFor()
      await page.locator('#root main h1, #root main h2').first().waitFor()
      await page.waitForTimeout(250)
      const metrics = await page.evaluate(() => ({
        viewport: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        resources: performance.getEntriesByType('resource').length,
        encodedBytes: performance.getEntriesByType('resource').reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0),
        text: document.body.innerText.length,
      }))
      layouts.push({ name, width, ...metrics })
      maxResources = Math.max(maxResources, metrics.resources)
      maxEncodedBytes = Math.max(maxEncodedBytes, metrics.encodedBytes)
      if (metrics.documentWidth > width + 1 || metrics.bodyWidth > width + 1 || metrics.text < 10) {
        throw new Error(`布局异常 ${name} ${width}: ${JSON.stringify(metrics)}`)
      }
      if (width === 375 || width === 1440) {
        await page.screenshot({ path: join(outputDir, `${name}-${width}.png`), fullPage: false })
      }
    }
  }

  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(`${base}/profile`)
  await page.getByRole('button', { name: '登录 / 注册并同步' }).click()
  await page.getByRole('button', { name: '登录并同步', exact: true }).click()
  await page.getByText('用户名需为 3–32 位字母、数字、下划线或连字符').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  interactions.push('登录弹窗校验空输入并支持 Escape 关闭')

  await page.goto(`${base}/notes`)
  await page.getByRole('button', { name: '写一条笔记', exact: true }).click()
  await page.getByRole('button', { name: '保存笔记', exact: true }).click()
  await page.getByText('写下一点想法再保存吧').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  interactions.push('笔记弹窗校验空内容并支持 Escape 关闭')

  await page.goto(`${base}/reader/sunk-cost?chapter=1`)
  await page.getByRole('button', { name: '阅读设置', exact: true }).click()
  await page.getByRole('dialog', { name: '阅读设置' }).waitFor()
  await page.getByRole('button', { name: '护眼', exact: true }).click()
  await page.getByRole('button', { name: '关闭设置', exact: true }).click()
  await page.getByRole('button', { name: '查看原页', exact: true }).click()
  await page.getByRole('dialog', { name: '核对 PDF 原页' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: '核对 PDF 原页' }).waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: '打开目录', exact: true }).click()
  await page.getByRole('dialog', { name: '章节目录' }).waitFor()
  await page.getByRole('button', { name: '关闭目录', exact: true }).click()
  await page.getByRole('dialog', { name: '章节目录' }).waitFor({ state: 'hidden' })
  interactions.push('移动端阅读设置、原页预览与目录均可操作并关闭')

  await page.goto(`${base}/`)
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('search').getByRole('textbox', { name: '搜索书名或作者' }).fill('花了钱')
  await page.getByRole('search').getByRole('button', { name: '搜索', exact: true }).click()
  await page.waitForURL(/\/\?search=/)
  interactions.push('移动端搜索可展开、输入并提交')

  if (errors.length) throw new Error(errors.join('\n'))
  const result = {
    ok: true,
    routes: routes.length,
    widths,
    layoutChecks: layouts.length,
    screenshots: routes.length * 2,
    interactions,
    consoleAndNetworkErrors: errors,
    maxResourcesPerPage: maxResources,
    maxEncodedBytesPerPage: maxEncodedBytes,
  }
  await writeFile(join(outputDir, 'layout-result.json'), JSON.stringify({ ...result, layouts }, null, 2))
  console.log(JSON.stringify(result, null, 2))
  await context.close()
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message, errors }, null, 2))
  process.exitCode = 1
} finally {
  await browser?.close()
}
