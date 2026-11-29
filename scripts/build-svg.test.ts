import { DOMParser } from "@xmldom/xmldom"
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { buildAll, loadProfile } from "./build-svg.ts"
import { buildReadme } from "./readme.ts"
import { contrast, DARK, ensureContrast, LIGHT } from "./svg/theme.ts"

const files = buildAll()
const data = loadProfile()
const SECTIONS = [
  "header",
  "activity",
  "deploy",
  "stack",
  ...["activity", "deploy", "index", "stack"].map((h) => `heading-${h}`),
  ...["website", "linkedin", "mail", "contributions", "best-day", "streak", "award"].map(
    (p) => `pill-${p}`,
  ),
  "index-g0",
  "index-g1",
  ...data.index.flatMap((g) => g.rows.map((r) => `index-r${r.n}`)),
]
const isPill = (name: string) => name.startsWith("pill-")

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
    ])
      expect(readme).toContain(`<a href="${href}">`)
  })

  describe.each([...files])("%s", (name, svg) => {
    it("is well-formed XML with an 830-wide viewBox (pills: shrink-wrapped)", () => {
      const root = parse(svg).documentElement
      expect(root.tagName).toBe("svg")
      expect(root.getAttribute("viewBox")).toMatch(isPill(name) ? /^0 0 \d+ \d+$/ : /^0 0 830 \d+$/)
      expect(root.getAttribute("role")).toBe("img")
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

    it("stays under 250 KB", () => {
      expect(Buffer.byteLength(svg)).toBeLessThanOrEqual(250 * 1024)
    })

    it("animates and honours prefers-reduced-motion", () => {
      expect(svg).toContain("@keyframes")
      expect(svg).toContain("@media (prefers-reduced-motion:reduce)")
    })

    it("does not load external resources", () => {
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/)
      expect(svg).not.toMatch(/@import|<image|<script|<foreignObject/)
    })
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
    const deploy = files.get("deploy-dark.svg")!
    for (const node of data.deploy.nodes) expect(deploy).toContain(`>${node.label}</text>`)
  })
})
