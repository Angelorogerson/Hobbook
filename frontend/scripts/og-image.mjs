// Renders public/og.png (1200×630), the picture shown when somebody shares a link.
// Run after changing the text or colours: node scripts/og-image.mjs
import { chromium } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'

const font = (pkg, pick) => {
  const dir = new URL(`../node_modules/@fontsource-variable/${pkg}/files/`, import.meta.url)
  const file = readdirSync(dir).find((f) => pick.test(f))
  return `data:font/woff2;base64,${readFileSync(new URL(file, dir)).toString('base64')}`
}
const logo = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Display; src: url(${font('bricolage-grotesque', /latin-wght-normal/)}); font-weight: 200 800 }
@font-face { font-family: Ui; src: url(${font('inter', /latin-wght-normal/)}); font-weight: 100 900 }
* { box-sizing: border-box; margin: 0 }
body { width: 1200px; height: 630px; padding: 72px 80px; background: #101218; color: #f6f6f2; font-family: Ui; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; position: relative }
.brand { display: flex; align-items: center; gap: 20px; font: 700 40px Display }
.brand svg { width: 64px }
.brand, h1, p { position: relative; z-index: 1 }
h1 { font: 700 116px/1.02 Display; letter-spacing: -0.03em }
h1 b { color: #101218; background: #d4ff3a; border-radius: 20px; padding: 0 22px 8px; font-weight: 700 }
p { font-size: 34px; color: #b9bdc9 }
.field { position: absolute; right: -170px; top: -120px; width: 620px; height: 620px; border: 5px solid rgba(246,246,242,.13); border-radius: 50% }
.field::after { content: ''; position: absolute; inset: 0 auto 0 50%; border-left: 5px solid rgba(246,246,242,.13) }
</style><div class="field"></div>
<div class="brand">${logo} Hobbook</div>
<h1>Finde dein<br>nächstes <b>Spiel.</b></h1>
<p>Kostenloser Sport in deiner Nähe. Einfach mitmachen.</p>`

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: new URL('../public/og.png', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') })
await browser.close()
