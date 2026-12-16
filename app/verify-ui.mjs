import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const frontend = 'http://127.0.0.1:7100'
const backend = 'http://127.0.0.1:8100'
const username = `e2e_${Date.now()}`
const password = 'UiReader2026'
const marker = `联调-${Date.now()}`
const evidenceDir = fileURLToPath(new URL('./.verification/', import.meta.url))
await mkdir(evidenceDir, { recursive: true })

let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
} catch (edgeError) {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
}

const checks = []
const errors = []
const check = (condition, message, detail) => {
  if (!condition) throw new Error(`${message}${detail ? `: ${JSON.stringify(detail)}` : ''}`)
  checks.push(message)
}

async function api(page, path, expected) {
  const result = await page.evaluate(async ({ backend, path }) => {
    const session = JSON.parse(localStorage.getItem('iread-api-session-v1') || 'null')
    const response = await fetch(`${backend}${path}`, {
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    })
    const text = await response.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = text }
    return { status: response.status, data }
  }, { backend, path })
  if (expected !== undefined && result.status !== expected) throw new Error(`${path}: HTTP ${result.status} ${JSON.stringify(result.data)}`)
  return result.data
}

function observe(page, name) {
  page.on('pageerror', error => errors.push(`${name} pageerror: ${error.message}`))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${name} console: ${message.text()}`)
  })
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${name} HTTP ${response.status()}: ${response.url()}`)
  })
}

async function login(page) {
  await page.goto(`${frontend}/profile`)
  await page.getByRole('button', { name: '登录 / 注册并同步' }).click()
  await page.getByLabel('用户名', { exact: true }).fill(username)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST' && response.status() === 200),
    page.getByRole('button', { name: '登录并同步', exact: true }).click(),
  ])
  await page.getByText('账号数据已同步', { exact: true }).first().waitFor({ timeout: 15000 })
}

async function localAccountState(page) {
  return page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('iread-api-session-v1'))
    const suffix = `:account:${session.user.id}`
    const read = key => JSON.parse(localStorage.getItem(`${key}${suffix}`) || 'null')
    return {
      user: session.user,
      reading: read('iread-reading-positions-v2'),
      insights: read('iread-insight-positions-v2'),
      shelf: read('iread-shelf'),
      notes: read('iread-notes'),
      outbox: read('iread-sync-outbox-v1'),
    }
  })
}

try {
  const contextA = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await contextA.newPage()
  page.setDefaultTimeout(15000)
  observe(page, '会话 A')
  page.on('dialog', dialog => dialog.accept())

  await page.goto(`${frontend}/profile`)
  await page.getByRole('button', { name: '登录 / 注册并同步' }).click()
  await page.getByRole('tab', { name: '注册', exact: true }).click()
  await page.getByLabel('昵称', { exact: true }).fill('自动联调读者')
  await page.getByLabel('用户名', { exact: true }).fill(username)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/auth/register') && response.request().method() === 'POST' && response.status() === 201),
    page.getByRole('button', { name: '注册并开始', exact: true }).click(),
  ])
  await page.getByText('账号数据已同步', { exact: true }).first().waitFor()
  check(true, '通过真实界面注册账号并完成首次同步')

  await page.goto(`${frontend}/notes`)
  await page.getByRole('button', { name: '写一条笔记', exact: true }).click()
  await page.locator('#note-content').fill(`${marker} 原始内容`)
  const [createdResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/me/notes') && response.request().method() === 'POST'),
    page.getByRole('button', { name: '保存笔记', exact: true }).click(),
  ])
  check(createdResponse.status() === 201, '新增笔记返回 201')
  const created = await createdResponse.json()
  let state = await localAccountState(page)
  const localCreated = state.notes.find(note => note.serverId === created.id)
  check(created.client_note_id === localCreated?.id && localCreated?.clientNoteId === created.client_note_id, '新增笔记的 client_note_id 与服务端一致')
  check(created.version === 1, '新增笔记服务端版本为 1')

  await page.getByRole('button', { name: '编辑笔记', exact: true }).click()
  await page.getByRole('textbox', { name: '笔记内容', exact: true }).fill(`${marker} 修改后内容`)
  const [updatedResponse] = await Promise.all([
    page.waitForResponse(response => response.url().includes(`/api/v1/me/notes/${created.id}`) && response.request().method() === 'PATCH'),
    page.getByRole('button', { name: '保存修改', exact: true }).click(),
  ])
  check(updatedResponse.status() === 200, '编辑笔记返回 200')
  const updated = await updatedResponse.json()
  check(updated.version === 2 && updated.content.endsWith('修改后内容'), '编辑后服务端内容更新且版本递增到 2', { version: updated.version })

  const [deleteResponse] = await Promise.all([
    page.waitForResponse(response => response.url().includes(`/api/v1/me/notes/${created.id}`) && response.request().method() === 'DELETE'),
    page.getByRole('button', { name: '删除笔记', exact: true }).click(),
  ])
  check([200, 204].includes(deleteResponse.status()), '删除笔记请求成功')
  const notesAfterDelete = await api(page, '/api/v1/me/notes?page=1&page_size=100', 200)
  check(!notesAfterDelete.items.some(note => note.id === created.id), '服务端回读确认笔记已删除')

  await page.goto(`${frontend}/book/sunk-cost`)
  const [shelfResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/me/shelf/sunk-cost') && response.request().method() === 'PUT'),
    page.getByRole('button', { name: '加入书架', exact: true }).click(),
  ])
  check(shelfResponse.status() === 200, '通过界面加入样书书架')
  const shelf = await api(page, '/api/v1/me/shelf', 200)
  check(shelf.items.filter(item => item.book_id === 'sunk-cost').length === 1, '服务端回读确认书架书目')

  await page.goto(`${frontend}/reader/sunk-cost?chapter=0`)
  const [readingResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/me/progress/reading') && response.request().method() === 'PUT'),
    page.getByRole('button', { name: '下一章', exact: true }).click(),
  ])
  check(readingResponse.status() === 200, '切换章节同步原文位置')
  const savedReading = await readingResponse.json()
  let progress = await api(page, '/api/v1/me/progress', 200)
  let serverReading = progress.reading.find(row => row.book_id === 'sunk-cost')
  check(serverReading?.anchor?.block_id === savedReading.anchor?.block_id && serverReading?.anchor?.chapter_version_id === savedReading.anchor?.chapter_version_id, '原文锚点已写入服务端')

  await page.goto(`${frontend}/insights/sunk-cost?point=1`)
  const [insightResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/me/progress/insights') && response.request().method() === 'PUT'),
    page.getByRole('button').filter({ hasText: '下一个观点' }).click(),
  ])
  check(insightResponse.status() === 200, '切换观点同步精读位置')
  const savedInsight = await insightResponse.json()
  const publicInsights = await api(page, '/api/v1/books/sunk-cost/insights', 200)
  const secondInsight = publicInsights.items.find(item => item.order === 2)
  check(savedInsight.insight_id === secondInsight.id, '精读使用真实服务端观点 UUID')
  progress = await api(page, '/api/v1/me/progress', 200)
  check(progress.insights.find(row => row.book_id === 'sunk-cost')?.insight_id === secondInsight.id, '服务端回读确认第二个精读观点')
  check(progress.reading.find(row => row.book_id === 'sunk-cost')?.version === serverReading.version, '保存精读不会改变原文版本')

  await page.getByRole('button').filter({ hasText: '看原文' }).click()
  await page.waitForURL(/\/reader\/sunk-cost\?.*mode=lookup/)
  const beforeLookupWrites = await api(page, '/api/v1/me/progress', 200)
  const readingBeforeLookup = beforeLookupWrites.reading.find(row => row.book_id === 'sunk-cost')
  await page.getByRole('button', { name: '下一章', exact: true }).click()
  await page.waitForTimeout(500)
  const afterLookupNavigation = await api(page, '/api/v1/me/progress', 200)
  check(afterLookupNavigation.reading.find(row => row.book_id === 'sunk-cost')?.version === readingBeforeLookup.version, '临时查证切换章节不会写入原文位置')

  if (await page.getByRole('button', { name: '查看原页', exact: true }).count()) {
    await page.getByRole('button', { name: '查看原页', exact: true }).click()
    await page.getByRole('dialog', { name: '核对 PDF 原页' }).waitFor()
    await page.getByRole('button', { name: '下一原页', exact: true }).click()
    await page.getByRole('button', { name: '回到原段', exact: true }).click()
    check(true, '查证模式可查看跨页来源并返回')
  }

  const lookupUrl = new URL(page.url())
  const lookupChapter = Number(lookupUrl.searchParams.get('chapter'))
  const lookupBlock = lookupUrl.searchParams.get('block') || await page.locator('[data-block-id]').first().getAttribute('data-block-id')
  const [continueResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/v1/me/progress/reading') && response.request().method() === 'PUT'),
    page.getByRole('button', { name: '从这里继续读', exact: true }).click(),
  ])
  check(continueResponse.status() === 200, '从这里继续读只提交原文续读操作')
  const continuedReading = await continueResponse.json()
  progress = await api(page, '/api/v1/me/progress', 200)
  check(progress.insights.find(row => row.book_id === 'sunk-cost')?.insight_id === secondInsight.id, '从这里继续读保持精读观点不变')
  check(progress.reading.find(row => row.book_id === 'sunk-cost')?.version === readingBeforeLookup.version + 1, '继续读只让原文版本递增一次')
  check(continueResponse.request().postDataJSON().intent === 'continue_here', '继续读请求明确携带 continue_here')
  check(continuedReading.anchor?.block_id === lookupBlock, '继续读锚点与当前可见段一致', { expected: lookupBlock, actual: continuedReading.anchor })
  const expectedReading = await localAccountState(page)
  check(expectedReading.reading['sunk-cost'].anchor.chapterIndex === lookupChapter, '本机原文章节与查证段一致')
  await page.screenshot({ path: join(evidenceDir, 'reading-lookup.png'), fullPage: true })

  const contextB = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const secondPage = await contextB.newPage()
  secondPage.setDefaultTimeout(15000)
  observe(secondPage, '会话 B')
  await login(secondPage)
  const restored = await localAccountState(secondPage)
  check(restored.user.id === expectedReading.user.id, '第二个独立浏览器会话登录同一账号')
  check(restored.shelf['sunk-cost'] === 'want', '第二会话恢复书架')
  check(restored.reading['sunk-cost'].anchor.chapterIndex === expectedReading.reading['sunk-cost'].anchor.chapterIndex, '第二会话恢复原文章节')
  check(restored.reading['sunk-cost'].anchor.blockId === expectedReading.reading['sunk-cost'].anchor.blockId, '第二会话恢复原文段落锚点')
  check(restored.insights['sunk-cost'].index === 1, '第二会话独立恢复第二个精读观点')
  check(restored.outbox.length === 0, '第二会话恢复后没有重复写入待同步操作')
  await secondPage.goto(`${frontend}/book/sunk-cost`)
  await secondPage.getByRole('button', { name: '继续读原文', exact: true }).waitFor()
  await secondPage.getByRole('button', { name: '继续精读', exact: true }).waitFor()
  check(true, '第二会话的书籍详情同时显示原文与精读续读入口')
  await secondPage.screenshot({ path: join(evidenceDir, 'second-context-book.png'), fullPage: true })
  await contextB.close()
  await contextA.close()

  check(errors.length === 0, '完整联调过程无控制台错误或失败请求', errors)
  const output = { ok: true, checks: checks.length, messages: checks, errors, screenshots: ['reading-lookup.png', 'second-context-book.png'] }
  await writeFile(join(evidenceDir, 'ui-flow-result.json'), JSON.stringify(output, null, 2))
  console.log(JSON.stringify(output, null, 2))
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message, checks, errors }, null, 2))
  process.exitCode = 1
} finally {
  await browser?.close()
}
