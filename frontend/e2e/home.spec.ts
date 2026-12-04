import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { login } from './helpers'

/**
 * The signed-in start page ("Sport-Cockpit"): an open Stammspiel answer shows
 * under "Jetzt dran"; answering moves it into your schedule.
 */
const API = `http://localhost:${process.env.E2E_API_PORT || 5055}`

async function seriousViolations(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
      .every((a) => a.playState !== 'running')
  )
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.any[0]?.message || v.help}`))
}

test('answer from "Jetzt dran" → the game moves into "Als Nächstes" and the week strip', async ({ page, request }) => {
  // A fresh member of the seeded Stammspiel who has not answered yet
  const email = `cockpit-${Date.now()}@hobbook.test`
  const password = 'cockpit-password-1'
  const reg = await request.post(`${API}/api/auth/register`, { data: { name: 'Clara Cockpit', email, password, ageConfirmed: true } })
  expect(reg.status()).toBe(201)
  const { token } = await reg.json()
  const { group } = await (await request.get(`${API}/api/groups/uniplatz`)).json()
  const joined = await request.post(`${API}/api/groups/${group._id}/join`, { headers: { Authorization: `Bearer ${token}` } })
  expect(joined.status()).toBe(200)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  await login(page, { email, password })
  await expect(page.getByRole('heading', { level: 1, name: /Clara$/ })).toBeVisible()

  const now = page.locator('section', { has: page.getByRole('heading', { level: 2, name: 'Jetzt dran' }) })
  const next = page.locator('section', { has: page.getByRole('heading', { level: 2, name: 'Als Nächstes' }) })
  await expect(now.getByRole('link', { name: 'Basketball am Uni-Platz' })).toBeVisible()
  await expect(now.getByText(/Antwort bis/)).toBeVisible()
  await expect(next.getByRole('heading', { name: 'Noch nichts geplant.' })).toBeVisible()

  // The signed-in start page passes the automated accessibility checks
  expect(await seriousViolations(page)).toEqual([])

  await now.getByRole('button', { name: 'Ich bin dabei' }).click()
  // The card confirms, then leaves "Jetzt dran" …
  await expect(now.getByRole('link', { name: 'Basketball am Uni-Platz' })).toHaveCount(0)
  // … and the game is now your next one, also in the week strip
  await expect(next.getByRole('link', { name: 'Basketball am Uni-Platz' }).first()).toBeVisible()
  const strip = next.getByRole('tablist', { name: 'Deine nächsten sieben Tage' })
  await expect(strip.getByRole('tab', { selected: true })).toHaveAccessibleName(/1 Termin/)
  await expect(next.getByRole('tabpanel')).toContainText('Basketball am Uni-Platz')

  // Keyboard: arrow keys move between the days
  await strip.getByRole('tab', { selected: true }).focus()
  await page.keyboard.press('Home')
  await expect(strip.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true')
  await expect(strip.getByRole('tab').first()).toBeFocused()
})
