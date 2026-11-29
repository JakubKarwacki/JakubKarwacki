/**
 * Records the README header from the mockup and encodes it as animated lossless WebP.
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
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { FPS, frameSpecs, HEIGHT, recordedTimes, WIDTH, type FrameSpec } from "./header/plan.ts"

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
  return (await import(spec)) as Playwright
}

function ffmpeg(args: string[]): void {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" })
}

const frameName = (t: number) =>
  `t${t < 0 ? "m" : "p"}${String(Math.round(Math.abs(t) * FPS)).padStart(4, "0")}.png`

/** Draws the mockup at times `ts` (seconds) and saves the header's border box as transparent PNGs. */
async function record(
  pw: Playwright,
  theme: "dark" | "light",
  scale: number,
  ts: number[],
  dir: string,
): Promise<void> {
  const browser = await pw.chromium.launch()
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    colorScheme: "dark",
    reducedMotion: "reduce",
    deviceScaleFactor: scale,
  })
  await page.goto(mockup, { waitUntil: "load" })
  await page.addStyleTag({ content: "*{animation:none!important;transition:none!important}" })
  await page.evaluate(
    ((arg: { theme: string; light: typeof LIGHT; width: number }) => {
      const src = document.querySelector("script[data-dc-script]")!.textContent!
      const Component = new Function("DCLogic", `${src}\nreturn Component`)(class {})
      const w = window as unknown as Record<string, unknown>
      w.__draw = (t: number) => {
        const c = Component.prototype.contours.call({}, t)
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
    { theme, light: LIGHT, width: WIDTH },
  )
  for (const t of ts) {
    await page.evaluate(
      ((x: number) => (window as unknown as { __draw(t: number): void }).__draw(x)) as (
        a: never,
      ) => unknown,
      t,
    )
    await page.locator(HEADER).screenshot({ path: join(dir, frameName(t)), omitBackground: true })
  }
  await browser.close()
}

/** Writes frame files f000.png.. in `dir`: plain recordings, and cross-dissolves for the tail. */
function compose(specs: FrameSpec[], raw: string, dir: string): void {
  for (const s of specs) {
    const out = join(dir, `f${String(s.index).padStart(3, "0")}.png`)
    if (!s.blend) {
      ffmpeg(["-i", join(raw, frameName(s.t)), "-frames:v", "1", "-update", "1", out])
      continue
    }
    const w = s.blend.weight.toFixed(6)
    ffmpeg([
      "-i",
      join(raw, frameName(s.t)),
      "-i",
      join(raw, frameName(s.blend.t)),
      "-filter_complex",
      `[0:v]format=rgba[a];[1:v]format=rgba[b];[a][b]blend=all_expr='A*(1-${w})+B*${w}'`,
      "-frames:v",
      "1",
      "-update",
      "1",
      out,
    ])
  }
}

async function main(): Promise<void> {
  const pw = await loadPlaywright()
  mkdirSync(outDir, { recursive: true })
  const specs = frameSpecs()
  const ts = recordedTimes(specs)
  for (const theme of ["dark", "light"] as const) {
    // 2x variants are 2.3-2.7 MB each (lossless), over the 2 MB budget, so only 1x is shipped
    for (const scale of [1]) {
      const tmp = mkdtempSync(join(tmpdir(), "header-"))
      try {
        const raw = join(tmp, "raw")
        const frames = join(tmp, "frames")
        mkdirSync(raw)
        mkdirSync(frames)
        await record(pw, theme, scale, ts, raw)
        compose(specs, raw, frames)
        const file = join(outDir, `header-${theme}${scale === 1 ? "" : `@${scale}x`}.webp`)
        ffmpeg([
          "-framerate",
          String(FPS),
          "-i",
          join(frames, "f%03d.png"),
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
        console.log(`${file}  ${WIDTH * scale}x${HEIGHT * scale}  ${specs.length} frames`)
      } finally {
        rmSync(tmp, { recursive: true, force: true })
      }
    }
  }
}

await main()
