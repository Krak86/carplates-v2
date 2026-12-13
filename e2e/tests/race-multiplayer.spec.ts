import type { Browser, BrowserContext, Locator, Page } from '@playwright/test'

import { expect, siteCsp, test } from '../fixtures/test.ts'

/**
 * Two real browser contexts play the racer lobby end to end against the built api (docs/race-multiplayer-plan.md "Verification").
 * The server finishes a race at `RACE_FINISH_KM` = 0.1 km (e2e/scripts/start-server.ts), so a race takes seconds, not 10 km.
 * Chromium only and one test at a time: every player is a socket from 127.0.0.1 and the api allows 3 per IP.
 */
test.describe.configure({ mode: 'serial' })
test.skip(({ isMobile }) => isMobile, 'desktop keyboard game; and the 3-sockets-per-IP cap')
test.setTimeout(120_000)
// The CSP injection below answers the document itself, so Chrome no longer sees the page as loopback and its Local Network Access check
// blocks the ws://127.0.0.1 socket (ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS). Production is same-origin on a public host: no such check.
test.use({
  launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] }
})

type Player = {
  context: BrowserContext
  page: Page
  errors: string[]
  cutSocket: () => void
  setBlocked: (b: boolean) => void
}

/** A fresh browser context (own storage = own player) on /race, with the enforced site CSP like the `problems` fixture. */
async function newPlayer(browser: Browser): Promise<Player> {
  const context = await browser.newContext({ locale: 'en-US', baseURL: 'http://127.0.0.1:3217' })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/*', async route => {
    if (route.request().resourceType() !== 'document') return route.continue()
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': siteCsp } })
  })

  // the race socket goes through a proxy, so a test can cut it (a dropped network) or refuse reconnects (a long outage)
  let blocked = false
  const open: { close: () => void }[] = []
  await page.routeWebSocket(/\/api\/race\/ws/, ws => {
    if (blocked) {
      void ws.close({ code: 4000, reason: 'blocked by the test' })
      return
    }
    const server = ws.connectToServer()
    open.push({
      close: () => {
        void ws.close({ code: 4001, reason: 'cut by the test' })
        void server.close()
      }
    })
  })

  await page.goto('/race')
  return {
    context,
    page,
    errors,
    cutSocket: () => open.splice(0).forEach(s => s.close()),
    setBlocked: (b: boolean): void => {
      blocked = b
    }
  }
}

/** Both players open the lobby and see each other. */
async function bothInLobby(browser: Browser): Promise<[Player, Player]> {
  const [a, b] = await Promise.all([newPlayer(browser), newPlayer(browser)])
  for (const p of [a, b]) await p.page.getByRole('button', { name: /Multiplayer/ }).click()
  // "2 / n online" also waits out a player left over from the previous test (the 5 s resume window)
  for (const p of [a, b])
    await expect(p.page.getByText(/^2 \/ \d+ online$/), p.errors.join('\n')).toBeVisible({ timeout: 15_000 })
  return [a, b]
}

/** A challenges the only other player, B accepts: the VS splash and the countdown follow. */
async function challengeAndAccept(a: Player, b: Player): Promise<void> {
  await a.page.getByRole('button', { name: /^Challenge / }).click()
  await b.page.getByRole('button', { name: 'Accept' }).click()
}

/** After the green light: hold the throttle until the race is over. */
async function drive(p: Player): Promise<void> {
  await expect(p.page.getByRole('button', { name: 'Leave the race' })).toBeVisible({ timeout: 30_000 })
  await p.page.keyboard.down('ArrowUp')
}

const resultText = (p: Player): Locator => p.page.getByText(/^(You won!|.+ won)$/)

test('join, challenge, accept, race to the finish, rematch, back to the lobby', async ({ browser }) => {
  const [a, b] = await bothInLobby(browser)
  try {
    await challengeAndAccept(a, b)
    for (const p of [a, b])
      await expect(p.page.getByText('VS', { exact: true }).first()).toBeVisible({ timeout: 15_000 })
    await Promise.all([drive(a), drive(b)])

    for (const p of [a, b]) await expect(resultText(p)).toBeVisible({ timeout: 60_000 })
    const texts = await Promise.all([resultText(a).textContent(), resultText(b).textContent()])
    expect(
      texts.filter(t => t === 'You won!'),
      `one winner, got ${texts.join(' | ')}`
    ).toHaveLength(1)
    for (const p of [a, b]) await expect(p.page.getByText(/^Time: /)).toBeVisible()
    await Promise.all([a.page.keyboard.up('ArrowUp'), b.page.keyboard.up('ArrowUp')])

    // rematch = a normal challenge: A asks, B accepts on their results card, a new race starts
    await a.page.getByRole('button', { name: 'Rematch' }).click()
    await b.page.getByRole('button', { name: 'Accept' }).click()
    await Promise.all([drive(a), drive(b)])
    for (const p of [a, b]) await expect(resultText(p)).toBeVisible({ timeout: 60_000 })
    await Promise.all([a.page.keyboard.up('ArrowUp'), b.page.keyboard.up('ArrowUp')])

    for (const p of [a, b]) {
      await p.page.getByRole('button', { name: 'Back to lobby' }).click()
      await expect(p.page.getByText(/^2 \/ \d+ online$/)).toBeVisible()
    }
    for (const p of [a, b]) expect(p.errors, 'no console or page errors, no CSP violations').toEqual([])
  } finally {
    await Promise.all([a.context.close(), b.context.close()])
  }
})

test('leaving mid-race gives the other player the win', async ({ browser }) => {
  const [a, b] = await bothInLobby(browser)
  try {
    await challengeAndAccept(a, b)
    await Promise.all(
      [a, b].map(p => expect(p.page.getByRole('button', { name: 'Leave the race' })).toBeVisible({ timeout: 30_000 }))
    )
    await b.page.getByRole('button', { name: 'Leave the race' }).click()
    await expect(a.page.getByText('You won!')).toBeVisible()
    await expect(a.page.getByText(/dropped out/)).toBeVisible()
    await expect(b.page.getByText(/won$/)).toBeVisible()
  } finally {
    await Promise.all([a.context.close(), b.context.close()])
  }
})

test('a socket dropped for less than 5 s resumes the race', async ({ browser }) => {
  const [a, b] = await bothInLobby(browser)
  try {
    await challengeAndAccept(a, b)
    await Promise.all(
      [a, b].map(p => expect(p.page.getByRole('button', { name: 'Leave the race' })).toBeVisible({ timeout: 30_000 }))
    )
    b.cutSocket() // the client reconnects after 0.3 s and resumes with its token
    await a.page.waitForTimeout(3000)
    await Promise.all([drive(a), drive(b)]) // both can still drive and finish
    for (const p of [a, b]) await expect(resultText(p)).toBeVisible({ timeout: 60_000 })
    const texts = await Promise.all([resultText(a).textContent(), resultText(b).textContent()])
    expect(texts.filter(t => t === 'You won!')).toHaveLength(1)
    expect(await a.page.getByText(/lost the connection/).count()).toBe(0)
  } finally {
    await Promise.all([a.context.close(), b.context.close()])
  }
})

test('a socket gone for more than 10 s loses the race (DNF)', async ({ browser }) => {
  const [a, b] = await bothInLobby(browser)
  try {
    await challengeAndAccept(a, b)
    await Promise.all(
      [a, b].map(p => expect(p.page.getByRole('button', { name: 'Leave the race' })).toBeVisible({ timeout: 30_000 }))
    )
    b.setBlocked(true) // every reconnect is refused
    b.cutSocket()
    await expect(a.page.getByText('You won!')).toBeVisible({ timeout: 30_000 })
    await expect(a.page.getByText(/lost the connection/)).toBeVisible()
  } finally {
    await Promise.all([a.context.close(), b.context.close()])
  }
})
