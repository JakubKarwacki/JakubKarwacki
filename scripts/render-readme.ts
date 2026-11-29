import { join } from "node:path"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { chromium, type Page } from "playwright"
import {
  type Box,
  DEVICE_SCALE_FACTOR,
  normalizeMockupUrl,
  SECTIONS,
  type Section,
  shouldOverwrite,
  unionClip,
  validateShot,
  VIEWPORT,
} from "./lib.ts"

const NAV_TIMEOUT = 30_000
const SHOT_TIMEOUT = 30_000
const HEADING_PAD = 6
// OUT_DIR overrides the target directory (local dry runs); defaults to the repo's assets/readme/.
const OUT_DIR = process.env.OUT_DIR ?? fileURLToPath(new URL("../assets/readme/", import.meta.url))
const mockupUrl = normalizeMockupUrl(process.env.MOCKUP_URL)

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

/** Page-coordinate box of a section (device-independent px). */
async function sectionBoxes(page: Page, section: Section): Promise<{ first: Box; last: Box }> {
  const boxes = await page.evaluate((target) => {
    const root = document.querySelector("#readme > div")
    if (!root) throw new Error("#readme > div not found")
    const kids = [...root.children]
    let first: Element | undefined
    let last: Element | undefined
    if (target === "hero") {
      first = last = kids[0]
    } else {
      const h3s = kids.filter((k) => k.tagName === "H3")
      first = h3s[target - 1]
      const next = h3s[target]
      last = next ? kids[kids.indexOf(next) - 1] : kids[kids.length - 1]
    }
    if (!first || !last) throw new Error(`section ${String(target)} not found`)
    const abs = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }
    }
    return { first: abs(first), last: abs(last) }
  }, section.target)
  return boxes
}

async function main(): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
  const shots = new Map<string, Buffer>()
  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
      reducedMotion: "reduce",
    })
    try {
      const page = await context.newPage()
      page.setDefaultTimeout(SHOT_TIMEOUT)
      const res = await page.goto(mockupUrl, { waitUntil: "load", timeout: NAV_TIMEOUT })
      if (!res?.ok()) throw new Error(`${mockupUrl} -> HTTP ${res?.status()}`)
      await page.waitForSelector("#readme", { state: "visible" })
      await page.addStyleTag({ content: NO_ANIMATION_CSS })
      await page.evaluate(() => document.fonts.ready)
      // Let the mockup's own JS (contour map, heat grid) settle after fonts are in.
      await page.waitForTimeout(1_000)
      for (const section of SECTIONS) {
        const { first, last } = await sectionBoxes(page, section)
        const base = unionClip(first, last)
        // The mono headings have line-height 1 and overflow their box slightly: pad the top.
        const pad = section.target === "hero" ? 0 : HEADING_PAD
        const clip = { ...base, y: base.y - pad, height: base.height + pad }
        const buf = await page.screenshot({
          fullPage: true,
          clip,
          animations: "disabled",
          timeout: SHOT_TIMEOUT,
        })
        const problem = validateShot(buf)
        if (problem) throw new Error(`${section.file}: ${problem}`)
        shots.set(section.file, buf)
      }
    } finally {
      await context.close()
    }
  } finally {
    await browser.close()
  }

  // Write all temp files first, then rename, so a failure never leaves a half-updated set.
  const written: string[] = []
  try {
    for (const [file, buf] of shots) {
      const target = join(OUT_DIR, file)
      if (!shouldOverwrite(buf, await readIfExists(target))) {
        console.log(`unchanged ${file}`)
        continue
      }
      await writeFile(`${target}.tmp`, buf)
      written.push(file)
    }
    for (const file of written) await rename(join(OUT_DIR, `${file}.tmp`), join(OUT_DIR, file))
    for (const file of written) console.log(`wrote ${file}`)
  } catch (err) {
    await Promise.all(written.map((file) => rm(join(OUT_DIR, `${file}.tmp`), { force: true })))
    throw err
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
