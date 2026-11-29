/**
 * Records the README header from the mockup and encodes it as animated lossless WebP.
 *
 * Seam frames are not image cross-fades: the mockup's contour code runs on a blend of two moments of its
 * height field (scripts/header/contours.ts), so the lines morph into the first frame at constant brightness.
 *
 *   pnpm build:header
 *
 * Needs a browser and ffmpeg, so it is not part of `build:svg` or CI; the WebP files are committed.
 * Environment:
 *   MOCKUP_URL  URL of SkyReadme.dc.html (default http://localhost:4319/SkyReadme.dc.html; serve it with
 *               `node tools/serve.mjs 4319` in the site-design repo)
 *   PW_MODULE   path of the `playwright` package (default: resolved from node_modules)
 *   OUT_DIR     output directory (default assets/header)
 */
import { execFileSync, spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { mixedContours } from "./header/contours.ts"
import { closureSpec, FPS, frameSpecs, HEIGHT, TAIL, WIDTH, type FrameSpec } from "./header/plan.ts"

interface Page {
  goto(url: string, opts: { waitUntil: string }): Promise<unknown>
  addStyleTag(opts: { content: string }): Promise<unknown>
  evaluate(fn: (arg: never) => unknown, arg?: unknown): Promise<unknown>
  locator(sel: string): {
    screenshot(opts: { path: string; omitBackground: boolean }): Promise<unknown>
  }
}
interface Browser {
  newPage(opts: Record<string, unknown>): Promise<Page>
  close(): Promise<void>
}
interface Playwright {
  chromium: { launch(): Promise<Browser> }
}

const root = new URL("../", import.meta.url)
const mockup = process.env.MOCKUP_URL ?? "http://localhost:4319/SkyReadme.dc.html"
const outDir = process.env.OUT_DIR ?? fileURLToPath(new URL("assets/header/", root))
const HEADER = '[role=img][aria-label^="Header image"]'

/** Light variant of the mockup's colours (the mockup has only a dark theme); same values as scripts/svg/theme.ts. */
const LIGHT = {
  hdr: "#f6f8fa",
  border: "#d1d9e0",
  minor: "#c3cbd3",
  major: "#6e7781",
  word: "#e6eaef",
}

async function loadPlaywright(): Promise<Playwright> {
  const dir = process.env.PW_MODULE
  const spec = dir ? pathToFileURL(join(dir, "index.mjs")).href : "playwright"
  try {
    return (await import(spec)) as Playwright
  } catch (err) {
    throw new Error(
      `cannot load playwright from ${dir ?? "node_modules"}: install it or set PW_MODULE to its directory (${String(err)})`,
    )
  }
}

function ffmpeg(args: string[]): void {
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" })
  } catch (err) {
    throw new Error(`ffmpeg failed: ${String(err)}`)
  }
}

function requireFfmpeg(): void {
  const r = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" })
  if (r.error || r.status !== 0)
    throw new Error("ffmpeg not found in PATH: install ffmpeg (with libwebp) to build the header")
}

const frameFile = (index: number) => `f${String(index).padStart(3, "0")}.png`

/** PNG width and height from the IHDR chunk. */
function pngSize(file: string): { width: number; height: number } {
  const b = readFileSync(file)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

/** Draws each frame of the plan in the mockup and saves the header's border box as transparent PNGs. */
async function record(
  pw: Playwright,
  theme: "dark" | "light",
  specs: FrameSpec[],
  dir: string,
): Promise<void> {
  const browser = await pw.chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: "dark",
      reducedMotion: "reduce",
      deviceScaleFactor: 1,
    })
    await page.goto(mockup, { waitUntil: "load" })
    await page.addStyleTag({ content: "*{animation:none!important;transition:none!important}" })
    await page.evaluate(
      ((arg: { theme: string; light: typeof LIGHT; width: number; contours: string }) => {
        const src = document.querySelector("script[data-dc-script]")!.textContent!
        const Component = new Function("DCLogic", `${src}\nreturn Component`)(class {})
        const w = window as unknown as Record<string, unknown>
        const mixed = new Function(`return (${arg.contours})`)() as (
          t: number,
          t2: number,
          w: number,
        ) => { minor: string; major: string }
        // the injected copy must stay the mockup's own code: with no blend it has to draw what the mockup draws
        for (const t of [0, 7.5, 31]) {
          const a = Component.prototype.contours.call({}, t)
          const b = mixed(t, t, 0)
          if (a.minor !== b.minor || a.major !== b.major)
            throw new Error(`contours.ts differs from the mockup's contours(${t}); update it`)
        }
        w.__draw = (t: number, t2: number, weight: number) => {
          const c = mixed(t, t2, weight)
          document.getElementById("jk-bg-minor")!.firstChild!.nodeValue = c.minor
          document.getElementById("jk-bg-major")!.firstChild!.nodeValue = c.major
        }
        const h = document.querySelector<HTMLElement>('[role=img][aria-label^="Header image"]')!
        // pin the header to the README column width (828px + 1px border each side) and transparent surroundings
        Object.assign(h.style, {
          width: `${arg.width - 2}px`,
          position: "fixed",
          left: "20px",
          top: "20px",
          margin: "0",
          zIndex: "99999",
          // keep the mockup's inset top highlight, drop the outer drop shadow (outside the border box anyway)
          boxShadow: arg.theme === "dark" ? "inset 0 1px 0 rgba(255,255,255,0.05)" : "none",
        })
        document.documentElement.style.background = "transparent"
        document.body.style.background = "transparent"
        document.querySelector<HTMLElement>(".theme-gh")!.style.background = "transparent"
        if (arg.theme === "light") {
          h.style.background = arg.light.hdr
          h.style.borderColor = arg.light.border
          document.getElementById("jk-bg-minor")!.style.color = arg.light.minor
          document.getElementById("jk-bg-major")!.style.color = arg.light.major
          h.querySelector<HTMLElement>("pre:not(.jk-contour)")!.style.color = arg.light.word
          h.querySelector<HTMLElement>("span[aria-hidden]")!.style.background =
            `radial-gradient(ellipse 70% 75% at 50% 50%, transparent 55%, ${arg.light.hdr}99 82%, ${arg.light.hdr} 100%)`
        }
      }) as (arg: never) => unknown,
      { theme, light: LIGHT, width: WIDTH, contours: mixedContours.toString() },
    )
    for (const s of specs) {
      await page.evaluate(
        ((a: { t: number; t2: number; w: number }) =>
          (window as unknown as { __draw(t: number, t2: number, w: number): void }).__draw(
            a.t,
            a.t2,
            a.w,
          )) as (a: never) => unknown,
        { t: s.t, t2: s.blend?.t ?? s.t, w: s.blend?.weight ?? 0 },
      )
      const file = join(dir, frameFile(s.index))
      await page.locator(HEADER).screenshot({ path: file, omitBackground: true })
      const { width, height } = pngSize(file)
      if (width !== WIDTH || height !== HEIGHT)
        throw new Error(
          `frame ${s.index} is ${width}x${height}, expected ${WIDTH}x${HEIGHT} (README column)`,
        )
    }
  } finally {
    await browser.close()
  }
}

async function main(): Promise<void> {
  requireFfmpeg()
  const pw = await loadPlaywright()
  mkdirSync(outDir, { recursive: true })
  const specs = frameSpecs()
  const closure = closureSpec()
  // 2x variants are 2.3-2.7 MB each (lossless), over the 2 MB budget, so only 1x is shipped.
  // Both WebPs are encoded into a temp dir and moved into outDir only after both succeeded,
  // so a failed build never deletes or half-replaces the committed images.
  const staging = mkdtempSync(join(tmpdir(), "header-out-"))
  const built: string[] = []
  try {
    for (const theme of ["dark", "light"] as const) {
      const tmp = mkdtempSync(join(tmpdir(), "header-"))
      const name = `header-${theme}.webp`
      const file = join(staging, name)
      try {
        await record(pw, theme, closure ? [...specs, closure] : specs, tmp)
        if (closure) {
          // the morph ends on the field of frame 0: the extra frame must be pixel for pixel frame 0
          const a = readFileSync(join(tmp, frameFile(0)))
          const b = readFileSync(join(tmp, frameFile(closure.index)))
          if (!a.equals(b))
            throw new Error(
              `${theme}: the loop does not close, frame ${closure.index} differs from frame 0`,
            )
          rmSync(join(tmp, frameFile(closure.index)))
        }
        ffmpeg([
          "-framerate",
          String(FPS),
          "-i",
          join(tmp, "f%03d.png"),
          "-c:v",
          "libwebp_anim",
          "-lossless",
          "1",
          "-compression_level",
          "6",
          "-loop",
          "0",
          "-pix_fmt",
          "rgba",
          file,
        ])
        built.push(name)
        console.log(`${name}  ${WIDTH}x${HEIGHT}  ${specs.length} frames, seam ${TAIL} frames`)
      } finally {
        rmSync(tmp, { recursive: true, force: true })
      }
    }
    for (const name of built) copyFileSync(join(staging, name), join(outDir, name))
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

await main()
