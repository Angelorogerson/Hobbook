import { expect, test } from '@playwright/test'

test('"Demo ansehen" leads into a filled start page without any input', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Demo ansehen' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Demo')
  const bar = page.getByRole('complementary', { name: 'Demo' })
  await expect(bar).toContainText('keine echten Termine')
  await expect(page.getByRole('link', { name: 'Basketball am Uni-Platz' }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Feierabendrunde' }).first()).toBeVisible()

  // Answer the open question, as a member would every week
  await page.getByRole('button', { name: 'Bin dabei' }).first().click()
  await expect(page.getByText(/5\s*(von|\/)\s*12/).first()).toBeVisible()
})

test('the demo starts from the login page and hides what it cannot do', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /Demo ansehen/ }).click()
  await page.getByRole('link', { name: 'Feierabendrunde' }).first().click()
  await expect(page.getByText('Beispiel', { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Eigenes Konto erstellen' }).click()
  await expect(page).toHaveURL(/registrieren/)
})
