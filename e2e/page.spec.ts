import { expect, test, type Page } from '@playwright/test'

const status = (page: Page) => page.locator('.status')
const square = (page: Page, name: string) => page.locator(`#board-square-${name}`)
const type = async (page: Page, move: string) => {
  await page.getByLabel('Or type a move').fill(move)
  await page.getByLabel('Or type a move').press('Enter')
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error })
})

test('play by clicking, load the page again, and the game is still there', async ({ page }) => {
  await page.goto('/')
  await square(page, 'e2').click()
  await square(page, 'e4').click()
  await expect(status(page)).toContainText('I played')
  const reply = await status(page).textContent()
  await page.reload()
  await expect(status(page)).toHaveText(reply!)
})

test('a whole game, and then a look at the worst move', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0 })
  await page.goto('/')
  // Any legal move will do. The bot is happy to end it.
  for (let turn = 0; turn < 12; turn++) {
    await expect(status(page)).toContainText('Your move')
    const from = turn % 2 ? ['b1', 'a3'] : ['a3', 'b1']
    await type(page, turn === 0 ? 'f3' : turn === 1 ? 'g4' : from.reverse().join(''))
    await expect(status(page)).not.toHaveText('I am thinking.')
    if (!(await page.getByRole('button', { name: 'Play', exact: true }).isVisible())) break
  }
  const resign = page.getByRole('button', { name: 'Resign' })
  if (await resign.isEnabled()) await resign.click()
  await page.getByRole('button', { name: 'Show it on the board' }).click()
  await expect(page.locator('.past')).toContainText('The orange arrow is')
  await page.getByRole('button', { name: 'To the end' }).click()
  await expect(status(page)).toBeFocused()
})

test('guess my move with the keyboard only', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Guess my move' }).press('Enter')
  for (let i = 0; i < 5; i++) {
    await page.locator('.answers button').first().press('Enter')
    await expect(page.locator('.side .main')).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await expect(page.locator('.score')).toContainText('of 5')
})

test('every first move can be reached without the map', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'I am Black' }).press('Enter')
  await expect(page.getByRole('button', { name: 'I am Black' })).toBeFocused()
  await page.getByRole('button', { name: 'Other first moves' }).press('Enter')
  await page.getByRole('button', { name: /^Show 2 more/ }).press('Enter')
  await page.locator('.line').getByRole('button', { name: /^Nc3/ }).press('Enter')
  await expect(page.locator('.line h3')).toHaveText('1. Nc3')
})

// The parts of the page can arrive in any order, and each one moves the others.
for (const slow of ['none', 'Openings', 'Facts', 'Built']) {
  test(`a link to how it is built goes there, slow part: ${slow}`, async ({ page }) => {
    // On a slow computer the parts are drawn long after they have arrived.
    const chrome = await page.context().newCDPSession(page)
    await chrome.send('Emulation.setCPUThrottlingRate', { rate: 6 })
    await page.route(`**/${slow}-*.js`, async (route) => {
      await new Promise((done) => setTimeout(done, 1000))
      await route.continue()
    })
    await page.goto('/#built')
    await expect(page.locator('.openings svg').first()).toBeAttached()
    await expect(page.locator('.facts')).toBeAttached()
    await expect(page.locator('#built h2')).toBeInViewport()
  })
}

test('a link opened in a background tab goes there when the tab is shown', async ({ page }) => {
  // A tab in the background is not drawn, so nothing is observed until it is shown. Here that is after 11 seconds.
  await page.addInitScript(() => {
    const observe = ResizeObserver.prototype.observe
    ResizeObserver.prototype.observe = function (target, options) {
      if (target === document.body) setTimeout(() => observe.call(this, target, options), 11_000)
      else observe.call(this, target, options)
    }
  })
  await page.goto('/#built')
  await expect(page.locator('#built h2')).toBeInViewport({ timeout: 15_000 })
})

test('the page does not pull you back to the link when you scroll away', async ({ page }) => {
  await page.goto('/#built')
  await expect(page.locator('#built h2')).toBeInViewport()
  await page.keyboard.press('Control+Home')
  await expect(page.locator('h1')).toBeInViewport()
  await page.getByRole('button', { name: 'Guess my move' }).click() // changes the height of the page
  await expect(page.locator('h1')).toBeInViewport()
})

test('nothing is wider than the screen', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#built')).toBeAttached()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
