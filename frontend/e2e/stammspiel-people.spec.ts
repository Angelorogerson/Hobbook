import { test, expect } from '@playwright/test'
import { ORGANIZER, PLAYER, loginFromStart } from './helpers'

// The seeded demo Stammspiel (backend/scripts/seed.js): invite code "uniplatz",
// organized by ORGANIZER, PLAYER is a member.

test('a newcomer joins from an invite link with name and email only', async ({ page, request }) => {
  await page.goto('/s/uniplatz')
  await expect(page.getByRole('heading', { name: 'Basketball am Uni-Platz' })).toBeVisible()

  // No password, no extra steps. Throwaway test account in the in-memory E2E database.
  const email = `neu-${Date.now()}@hobbook.test`
  await expect(page.getByLabel(/Passwort/)).toHaveCount(0)
  await page.getByLabel('Dein Name').fill('Nora Neu')
  await page.getByLabel('E-Mail').fill(email)
  await page.getByLabel(/mindestens 16 Jahre/).check()
  await page.getByRole('button', { name: 'Mitmachen' }).click()

  // Still on the Stammspiel, signed in, a member, and one tap from answering
  await expect(page.getByText('Willkommen! Du bist jetzt beim Stammspiel.')).toBeVisible()
  await expect(page).toHaveURL(/\/s\/uniplatz$/)
  await expect(page.getByRole('button', { name: 'Ich bin dabei' })).toBeVisible()

  // City and sport came from the Stammspiel; the profile offers to set a password.
  await page.goto('/profil')
  await expect(page.getByLabel('Stadt')).toHaveValue('Kaiserslautern')
  await expect(page.getByRole('checkbox', { name: /Basketball/ })).toBeChecked()
  await page.goto('/profil/konto')
  await expect(page.getByRole('heading', { name: 'Passwort festlegen' })).toBeVisible()

  // Later visits: sign in with a link from an email instead of a password.
  await page.evaluate(() => localStorage.clear())
  await page.goto('/login')
  await page.getByLabel('E-Mail').fill(email)
  await page.getByRole('button', { name: /Ohne Passwort: Link per E-Mail/ }).click()
  await expect(page.getByText(/Anmelde-Link geschickt/)).toBeVisible()
  let link: string | undefined
  await expect
    .poll(async () => {
      const { messages } = await (await request.get('http://localhost:5055/__e2e/outbox')).json()
      const mail = [...messages].reverse().find((m: { to: string; text: string }) => m.to === email && /Jetzt anmelden: /.test(m.text))
      link = mail?.text.match(/Jetzt anmelden: (\S+)/)?.[1]
      return !!link
    })
    .toBe(true)
  const url = new URL(link!)
  await page.goto(url.pathname + url.search)
  await expect(page.getByRole('heading', { level: 2, name: 'Als Nächstes' })).toBeVisible()
})

test('someone with an account who uses the short form gets a link that finishes the join', async ({ page, request }) => {
  // A fresh account that is not a member yet
  const email = `konto-${Date.now()}@hobbook.test`
  const res = await request.post('http://localhost:5055/api/auth/register', {
    data: { name: 'Karl Konto', email, password: 'test-password-8', ageConfirmed: true },
  })
  expect(res.status()).toBe(201)

  await page.goto('/s/uniplatz')
  await page.getByLabel('Dein Name').fill('Karl Konto')
  await page.getByLabel('E-Mail').fill(email)
  await page.getByLabel(/mindestens 16 Jahre/).check()
  await page.getByRole('button', { name: 'Mitmachen' }).click()
  await expect(page.getByText('Schau in dein Postfach.')).toBeVisible()

  let link: string | undefined
  await expect
    .poll(async () => {
      const { messages } = await (await request.get('http://localhost:5055/__e2e/outbox')).json()
      const mail = [...messages].reverse().find((m: { to: string; text: string }) => m.to === email && /Jetzt anmelden: /.test(m.text))
      link = mail?.text.match(/Jetzt anmelden: (\S+)/)?.[1]
      return !!link
    })
    .toBe(true)
  const url = new URL(link!)
  await page.goto(url.pathname + url.search)
  await expect(page).toHaveURL(/\/s\/uniplatz$/)
  await expect(page.getByText('Willkommen! Du bist jetzt beim Stammspiel.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ich bin dabei' })).toBeVisible()
})

test('a host removes and blocks a member, who then cannot rejoin', async ({ page, browser }) => {
  await loginFromStart(page, ORGANIZER)
  await page.goto('/s/uniplatz')
  await page.getByRole('button', { name: 'Paul S. entfernen' }).click()
  await page.getByLabel(/Auch sperren/).check()
  await page.getByRole('button', { name: 'Entfernen und sperren' }).click()
  await expect(page.getByText('Entfernt und gesperrt')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Gesperrt/ })).toBeVisible()

  const ctx = await browser.newContext()
  const player = await ctx.newPage()
  await loginFromStart(player, PLAYER)
  await player.goto('/s/uniplatz')
  await expect(player.getByText('Du kannst diesem Stammspiel nicht beitreten.')).toBeVisible()
  await expect(player.getByRole('button', { name: /mitmachen/i })).toHaveCount(0)
  await ctx.close()

  // Lifting the block works too.
  await page.getByRole('button', { name: 'Sperre aufheben' }).click()
  await expect(page.getByText('Sperre aufgehoben')).toBeVisible()
})
