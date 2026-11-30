import { DOMParser } from "@xmldom/xmldom"
import { describe, expect, it } from "vitest"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { buildAll, loadProfile } from "./build-svg.ts"
import { HEIGHT, WIDTH } from "./header/plan.ts"
import { buildReadme } from "./readme.ts"
import { deployTiles, MIN_TILE_ROW, packetPhase } from "./svg/deploy.ts"
import { sansWidth, wrap } from "./svg/index.ts"
import { contrast, DARK, ensureContrast, LIGHT } from "./svg/theme.ts"

const files = buildAll()
const data = loadProfile()
const TILES = deployTiles(data)
const SECTIONS = [
  "activity",
  ...TILES.flat().map((t) => t.key),
  "stack",
  ...["activity", "deploy", "index", "stack"].map((h) => `heading-${h}`),
  ...["website", "linkedin", "mail", "contributions", "best-day", "streak", "award"].map(
    (p) => `pill-${p}`,
  ),
  "index-g0",
  "index-g1",
  ...data.index.flatMap((g) => g.rows.map((r) => `index-r${r.n}`)),
]
const isPill = (name: string) => name.startsWith("pill-") || name.startsWith("deploy-")
const budgetKB = () => 250
const cssOf = (svg: string) => svg.match(/<style>([\s\S]*?)<\/style>/)![1]!

function parse(svg: string): Document {
  const errors: string[] = []
  const doc = new DOMParser({ onError: (_level, msg) => errors.push(msg) }).parseFromString(
    svg,
    "image/svg+xml",
  )
  expect(errors).toEqual([])
  return doc as unknown as Document
}

describe("build-svg", () => {
  it("produces a dark and a light file per section", () => {
    expect([...files.keys()].sort()).toEqual(
      SECTIONS.flatMap((s) => [`${s}-dark.svg`, `${s}-light.svg`]).sort(),
    )
  })

  it("keeps the profile data consistent", () => {
    const { days, stats, start, end } = data
    expect(days.reduce((a, b) => a + b, 0)).toBe(stats.total)
    expect(Math.max(...days)).toBe(stats.peak)
    const span = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000
    expect(days.length).toBe(span + 1)
    let run = 0
    let best = 0
    for (const c of days) best = Math.max(best, (run = c > 0 ? run + 1 : 0))
    expect(best).toBe(stats.streakDays)
  })

  it("shows dates and numbers from the data, not hard-coded ones", () => {
    const end = new Date(`${data.end}T00:00:00Z`)
      .toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
      .toUpperCase()
    expect(files.get("activity-dark.svg")).toContain(`>${end}</text>`)
    expect(files.get("pill-best-day-dark.svg")).toContain(`>${data.stats.peak}</text>`)
  })

  it("keeps README.md in sync with the generated assets and uses matching image sizes", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
    expect(readme).toBe(buildReadme(data, files))
    const refs = [...readme.matchAll(/srcset="assets\/readme\/([^"]+)"/g)].map((m) => m[1]!)
    expect(refs.length).toBeGreaterThan(20)
    for (const ref of refs) expect(files.has(ref), ref).toBe(true)
    for (const m of readme.matchAll(
      /<img src="assets\/readme\/([^"]+)"[^>]*? width="(\d+)"(?: height="(\d+)")?/g,
    )) {
      const vb = files.get(m[1]!)!.match(/viewBox="0 0 (\d+) (\d+)"/)!
      expect(Number(m[2]), m[1]).toBe(Number(vb[1]))
      if (m[3]) expect(Number(m[3]), m[1]).toBe(Number(vb[2]))
    }
  })

  it("links every pill and index row that has a destination", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
    for (const href of [
      ...data.links.map((l) => l.href),
      data.award.href,
      ...data.index.flatMap((g) => g.rows.map((r) => r.href)),
      ...data.deploy.nodes.map((nd) => nd.href!),
    ])
      expect(readme).toContain(`<a href="${href}">`)
  })

  it("points the index rows and map nodes at the project pages and product sites", () => {
    const rows = Object.fromEntries(data.index.flatMap((g) => g.rows).map((r) => [r.name, r.href]))
    const nodes = Object.fromEntries(data.deploy.nodes.map((nd) => [nd.label, nd.href]))
    const page = (slug: string) => `https://nxdeploy.com/projects/${slug}/`
    expect(rows["BookingHost"]).toBe(page("bookinghost"))
    expect(rows["YesGen"]).toBe(page("yesgen"))
    expect(rows["FreshSpin"]).toBe(page("freshspin"))
    expect(rows["NoiseMon"]).toBe(page("noisemon"))
    expect(nodes).toEqual({
      Nx_: "https://nxdeploy.com/",
      "nxdeploy.com": "https://nxdeploy.com/",
      "yesopen.com": "https://yesopen.com",
      BookingHost: "https://nxdeploy.com/BookingHost/",
      YesGen: "https://nxdeploy.com/YesGen/",
      FreshSpin: page("freshspin"),
      NoiseMon: page("noisemon"),
      YesOpen: "https://yesopen.com",
    })
  })

  describe("clickable deploy map", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
    const tiles = TILES.flat()
    const node = (id: string) => tiles.find((t) => t.node?.id === id)!

    it("makes one linked tile per node and leaves the rest plain", () => {
      expect(
        tiles
          .filter((t) => t.node)
          .map((t) => t.node!.id)
          .sort(),
      ).toEqual(data.deploy.nodes.map((nd) => nd.id).sort())
      for (const t of tiles) {
        const re = new RegExp(
          `(<a href="([^"]*)">)?<picture><source [^>]*srcset="assets/readme/${t.key}-dark\\.svg">`,
        )
        const m = readme.match(re)!
        expect(m, t.key).not.toBeNull()
        expect(m[2], t.key).toBe(t.node?.href)
      }
    })

    it("tiles the full map exactly, on whole pixels, row by row", () => {
      let y = 0
      for (const row of TILES) {
        let x = 0
        for (const t of row) {
          expect(t.y).toBe(y)
          expect(t.h).toBe(row[0]!.h)
          expect(t.x).toBe(x)
          expect(Number.isInteger(t.x + t.y + t.w + t.h)).toBe(true)
          x += t.w
        }
        expect(x).toBe(830)
        y += row[0]!.h
      }
      expect(y).toBe(363)
    })

    it("keeps every row at least a line box tall so GitHub adds no gaps between rows", () => {
      for (const row of TILES) expect(row[0]!.h).toBeGreaterThanOrEqual(MIN_TILE_ROW)
    })

    it("keeps every node fully inside its own tile", () => {
      for (const t of tiles.filter((x) => x.node)) {
        const svg = files.get(`${t.key}-dark.svg`)!
        expect(svg).toContain(`>${t.node!.label}</text>`)
        expect(svg).toContain(`viewBox="0 0 ${t.w} ${t.h}"`)
        expect(svg).toContain(`translate(${-t.x} ${-t.y})`)
      }
    })

    it("gives every tile a non-empty alt describing it", () => {
      expect(node("p1").label).toBe("BookingHost: nxdeploy.com/BookingHost/")
      expect(node("p4").label).toBe("NoiseMon: nxdeploy.com/projects/noisemon/")
      for (const t of tiles.filter((x) => x.node)) {
        expect(t.label.length).toBeGreaterThan(2)
        const [name, target] = t.label.split(": ")
        expect(name, t.label).not.toBe(target)
      }
      for (const t of tiles.slice(1).filter((x) => !x.node)) {
        expect(t.label).toBe("")
        expect(readme).toContain(`alt="" width="${t.w}"`)
      }
      expect(tiles[0]!.label).toContain("Deploy map: Nx_ routes to nxdeploy.com")
    })

    it("joins the tiles of a row without whitespace and the rows with <br>", () => {
      const after = readme.split("heading-deploy-light.svg")[1]!
      const block = after.split("<p>\n")[1]!.split("\n</p>")[0]!
      const rows = block.split("<br>\n")
      expect(rows.length).toBe(TILES.length)
      rows.forEach((r, i) => {
        expect(r).not.toMatch(/>\s+</)
        expect((r.match(/<picture>/g) ?? []).length).toBe(TILES[i]!.length)
      })
    })
  })

  describe.each([...files])("%s", (name, svg) => {
    it("is well-formed XML with an 830-wide viewBox (pills and map tiles: shrink-wrapped)", () => {
      const root = parse(svg).documentElement
      expect(root.tagName).toBe("svg")
      expect(root.getAttribute("viewBox")).toMatch(isPill(name) ? /^0 0 \d+ \d+$/ : /^0 0 830 \d+$/)
      expect(root.getAttribute("role") ?? root.getAttribute("aria-hidden")).toBe(
        root.getAttribute("aria-label") ? "img" : "true",
      )
    })

    it("has no full-size opaque background rectangle", () => {
      const doc = parse(svg)
      const [, , w, h] = doc.documentElement.getAttribute("viewBox")!.split(" ").map(Number) as [
        number,
        number,
        number,
        number,
      ]
      // outlines, mask carriers, rounded inset panels and anything clipped to such a panel are fine
      const clipped = (el: Element): boolean => {
        for (
          let p = el.parentNode as Element | null;
          p && p.nodeType === 1;
          p = p.parentNode as Element
        ) {
          if (p.tagName === "mask" || p.tagName === "clipPath") return true
          if (p.getAttribute?.("clip-path") || p.getAttribute?.("mask")) return true
        }
        return false
      }
      for (const rect of Array.from(doc.getElementsByTagName("rect"))) {
        const rw = Number(rect.getAttribute("width"))
        const rh = Number(rect.getAttribute("height"))
        if (rw >= w * 0.9 && rh >= h * 0.9) {
          const panelRect =
            Number(rect.getAttribute("rx")) >= 8 && Number(rect.getAttribute("x")) > 0
          expect(clipped(rect) || panelRect || rect.getAttribute("fill") === "none", name).toBe(
            true,
          )
        }
      }
      expect(svg).not.toMatch(/<svg[^>]*\sstyle="[^"]*background/)
    })

    it("stays within its size budget", () => {
      expect(Buffer.byteLength(svg)).toBeLessThanOrEqual(budgetKB() * 1024)
    })

    it("animates only with defined keyframes and switches motion off for prefers-reduced-motion", () => {
      const css = cssOf(svg)
      const defined = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]!))
      expect(defined.size).toBeGreaterThan(0)
      const used = [
        ...css.matchAll(/animation(?:-name)?:\s*([\w-]+)/g),
        ...svg.matchAll(/style="[^"]*animation:\s*([\w-]+)/g),
      ].map((m) => m[1]!)
      for (const u of used.filter((x) => x !== "none"))
        expect(defined.has(u), `${name}: ${u}`).toBe(true)
      expect(css).toMatch(
        /@media \(prefers-reduced-motion:reduce\)\{\*\{animation:none!important\}\}/,
      )
    })

    it("does not load or reference external resources", () => {
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/)
      expect(svg).not.toMatch(/@import|@font-face|<image|<script|<foreignObject|data:/)
      for (const m of svg.matchAll(/(?:xlink:)?href="([^"]*)"/g)) expect(m[1]).toMatch(/^#/)
      for (const m of svg.matchAll(/url\(\s*['"]?([^)'"]*)/g)) expect(m[1]).toMatch(/^#/)
    })

    it("lets text attributes win over the inherited defaults", () => {
      expect(cssOf(svg)).not.toMatch(/(^|[},\s])text\s*\{/)
    })
  })

  it("gives every README image a non-empty alt text", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
    const imgs = [...readme.matchAll(/<img\b[^>]*>/g)].map((m) => m[0])
    expect(imgs.length).toBeGreaterThan(20)
    for (const img of imgs) expect(img).toMatch(/\salt="[^"]*"/)
  })

  it("describes every index row from its own data, even when names repeat", () => {
    const rows = data.index.flatMap((g) => g.rows)
    const dup = {
      ...data,
      index: [{ ...data.index[0]!, rows: [rows[0]!, { ...rows[0]!, n: "99", desc: "Second" }] }],
    }
    const out = buildAll(dup)
    expect(out.get("index-r99-dark.svg")).toContain("Second")
    expect(buildReadme(dup, out)).toContain("99 " + rows[0]!.name + ": Second")
  })

  it("wraps index descriptions into at most two lines that fit the mockup's column", () => {
    for (const r of data.index.flatMap((g) => g.rows)) {
      const lines = wrap(r.desc)
      expect(lines.length, r.name).toBeLessThanOrEqual(2)
      for (const l of lines) expect(sansWidth(l), l).toBeLessThanOrEqual(344)
    }
  })

  it("matches the mockup's section heights so GitHub's margins land on its spacing", () => {
    const h = (name: string) =>
      Number(files.get(`${name}-dark.svg`)!.match(/viewBox="0 0 830 (\d+)"/)![1])
    const mapRows = TILES.map((row) =>
      Number(files.get(`${row[0]!.key}-dark.svg`)!.match(/viewBox="0 0 \d+ (\d+)"/)![1]),
    )
    expect(mapRows.reduce((a, b) => a + b, 0)).toBe(363)
    expect(h("stack")).toBe(459)
    expect(h("activity")).toBe(419)
    expect(h("heading-activity")).toBe(27)
    expect(h("heading-stack")).toBe(43)
    const rows = data.index.flatMap((g) => g.rows).length
    const sum = ["g0", "g1", ...data.index.flatMap((g) => g.rows.map((r) => `r${r.n}`))]
      .map((k) => h(`index-${k}`))
      .reduce((a, b) => a + b, 0)
    expect(sum).toBe(2 * 32 + rows * 65)
  })

  describe("header", () => {
    const readme = buildReadme(data, files)

    it("is the recorded animation, per colour scheme, at the README column size", () => {
      for (const theme of ["dark", "light"]) {
        expect(readme).toContain(`assets/header/header-${theme}.webp`)
        for (const f of [`header-${theme}.webp`])
          expect(existsSync(new URL(`../assets/header/${f}`, import.meta.url)), f).toBe(true)
      }
      expect(readme).toContain(`width="${WIDTH}" height="${HEIGHT}"`)
    })

    it("stays within two megabytes per file", () => {
      for (const f of readdirSync(new URL("../assets/header/", import.meta.url)))
        expect(statSync(new URL(`../assets/header/${f}`, import.meta.url)).size, f).toBeLessThan(
          2 * 1024 * 1024,
        )
    })
  })

  describe("deploy motion", () => {
    const all = TILES.flat().map((t) => files.get(`${t.key}-dark.svg`)!)
    const packetRe = /<path class="packet" style="--p:(-?[\d.]+)s" d="([^"]+)" pathLength="100"/g

    it("sends one packet along every edge with the mockup's phases", () => {
      const byPath = new Map<string, number>()
      for (const svg of all) for (const m of svg.matchAll(packetRe)) byPath.set(m[2]!, Number(m[1]))
      expect(byPath.size).toBe(data.deploy.edges.length)
      expect([...byPath.values()].sort((a, b) => a - b)).toEqual(
        [-2.23, -1.86, -1.49, -1.12, -0.75, -0.38, 0].map((x) => x + 0),
      )
      expect(packetPhase(6)).toBe(-0.38)
    })

    it("keeps the packet, with the same path and phase, in every tile its route crosses", () => {
      for (const svg of all) {
        const packets = [...svg.matchAll(packetRe)].map((m) => [m[1], m[2]])
        const edges = [...svg.matchAll(/<path class="edge" d="([^"]+)"/g)].map((m) => m[1])
        expect(packets.map((p) => p[1])).toEqual(edges)
      }
      // an edge that spans several tiles is animated in all of them
      const tilesOf = new Map<string, number>()
      for (const svg of all)
        for (const m of svg.matchAll(packetRe)) tilesOf.set(m[2]!, (tilesOf.get(m[2]!) ?? 0) + 1)
      expect(Math.max(...tilesOf.values())).toBeGreaterThan(2)
      const phases = new Map<string, Set<string>>()
      for (const svg of all)
        for (const m of svg.matchAll(packetRe))
          phases.set(m[2]!, (phases.get(m[2]!) ?? new Set()).add(m[1]!))
      for (const s of phases.values()) expect(s.size).toBe(1)
    })

    it("keeps the whole map, both themes, within its size budget", () => {
      const bytes = TILES.flat().reduce(
        (sum, t) =>
          sum +
          Buffer.byteLength(files.get(`${t.key}-dark.svg`)!) +
          Buffer.byteLength(files.get(`${t.key}-light.svg`)!),
        0,
      )
      expect(bytes).toBeLessThanOrEqual(120 * 1024)
    })
  })

  it("grows the heading hairline 0.15 s after the label rises", () => {
    const h = files.get("heading-deploy-dark.svg")!
    expect(h).toContain('class="line" style="--d:0.85s"')
    expect(h).toContain('class="rise" style="--d:0.7s"')
  })

  it("renders every day of the activity map", () => {
    const doc = parse(files.get("activity-dark.svg")!)
    const cells = Array.from(doc.getElementsByTagName("rect")).filter(
      (r) => r.getAttribute("rx") === "3" && r.getAttribute("width") === r.getAttribute("height"),
    )
    // days + 5 legend swatches
    expect(cells.length).toBe(data.days.length + 5)
  })

  it("keeps the stack readable in both themes", () => {
    for (const theme of [DARK, LIGHT]) {
      expect(contrast(ensureContrast("#ffca28", theme), theme.bg)).toBeGreaterThanOrEqual(3)
      expect(contrast(ensureContrast("#222222", theme), theme.bg)).toBeGreaterThanOrEqual(3)
    }
  })

  it("lists every stack chip and deploy node label", () => {
    const stack = files.get("stack-dark.svg")!
    for (const chip of data.stack.flatMap((g) => g.chips))
      expect(stack).toContain(`>${chip.name.replace(/&/g, "&amp;")}</text>`)
    const deploy = TILES.flat()
      .map((t) => files.get(`${t.key}-dark.svg`)!)
      .join("")
    for (const node of data.deploy.nodes) expect(deploy).toContain(`>${node.label}</text>`)
  })
})
