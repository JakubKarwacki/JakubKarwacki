import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import {
  buildUrl,
  DEVICE_SCALE_FACTOR,
  normalizeSiteUrl,
  shouldOverwrite,
  THEMES,
  validateShot,
  VIEWPORT,
} from "./lib.ts"

const NAV_TIMEOUT = 30_000
const READY_TIMEOUT = 30_000
const SHOT_TIMEOUT = 30_000
// OUT_DIR overrides the target directory (local dry runs); defaults to the repo's assets/.
const OUT_DIR = process.env.OUT_DIR ?? fileURLToPath(new URL("../assets/", import.meta.url))
const siteUrl = normalizeSiteUrl(process.env.SITE_URL)

const NO_ANIMATION_CSS = `*, *::before, *::after {
  animation: none !important; transition: none !important; caret-color: transparent !important;
}`

async function readIfExists(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path)
  } catch {
    return null
  }
}

async function main(): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
  const shots = new Map<string, Buffer>()
  try {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: DEVICE_SCALE_FACTOR,
        reducedMotion: "reduce",
        colorScheme: theme,
      })
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(SHOT_TIMEOUT)
        const url = buildUrl(siteUrl, theme)
        const res = await page.goto(url, { waitUntil: "load", timeout: NAV_TIMEOUT })
        if (!res?.ok()) throw new Error(`${url} -> HTTP ${res?.status()}`)
        await page.waitForSelector('html[data-ready="1"]', {
          timeout: READY_TIMEOUT,
          state: "attached",
        })
        await page.addStyleTag({ content: NO_ANIMATION_CSS })
        const buf = await page.locator("section").first().screenshot({
          omitBackground: false,
          animations: "disabled",
          timeout: SHOT_TIMEOUT,
        })
        const problem = validateShot(buf)
        if (problem) throw new Error(`${theme}: suspicious screenshot — ${problem}`)
        shots.set(theme, buf)
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
  // Write only after every theme succeeded. All temp files are written before any rename,
  // so a failed write leaves every old image intact; leftovers are removed on error.
  const pending: { tmp: string; target: string }[] = []
  try {
    for (const [theme, buf] of shots) {
      const target = `${OUT_DIR.replace(/\/?$/, "/")}skyline-${theme}.png`
      if (!shouldOverwrite(buf, await readIfExists(target))) {
        console.log(`unchanged ${target}`)
        continue
      }
      const tmp = `${target}.tmp`
      pending.push({ tmp, target })
      await writeFile(tmp, buf)
    }
    for (const { tmp, target } of pending) {
      await rename(tmp, target)
      console.log(`wrote ${target}`)
    }
  } catch (err) {
    await Promise.all(pending.map(({ tmp }) => rm(tmp, { force: true })))
    throw err
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
