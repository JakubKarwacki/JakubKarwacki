import { DOMParser } from "@xmldom/xmldom"
import { describe, expect, it } from "vitest"
import { buildAll, loadProfile } from "./build-svg.ts"
import { contrast, DARK, ensureContrast, LIGHT } from "./svg/theme.ts"

const files = buildAll()
const SECTIONS = ["header", "activity", "deploy", "stack"]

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

  describe.each([...files])("%s", (name, svg) => {
    it("is well-formed XML with an 830-wide viewBox", () => {
      const root = parse(svg).documentElement
      expect(root.tagName).toBe("svg")
      expect(root.getAttribute("viewBox")).toMatch(/^0 0 830 \d+$/)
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
      for (const rect of Array.from(doc.getElementsByTagName("rect"))) {
        const rw = Number(rect.getAttribute("width"))
        const rh = Number(rect.getAttribute("height"))
        if (rw >= w * 0.9 && rh >= h * 0.9) {
          // allowed only as an outline or as a mask/gradient carrier
          const inMask = rect.parentNode && (rect.parentNode as Element).tagName === "mask"
          expect(inMask || rect.getAttribute("fill") === "none", name).toBe(true)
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
    const data = loadProfile()
    const doc = parse(files.get("activity-dark.svg")!)
    const cells = Array.from(doc.getElementsByTagName("rect")).filter(
      (r) => r.getAttribute("rx") === "2.5" && r.getAttribute("width") === r.getAttribute("height"),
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
    const data = loadProfile()
    const stack = files.get("stack-dark.svg")!
    for (const chip of data.stack.flatMap((g) => g.chips))
      expect(stack).toContain(`>${chip.name.replace(/&/g, "&amp;")}</text>`)
    const deploy = files.get("deploy-dark.svg")!
    for (const node of data.deploy.nodes) expect(deploy).toContain(`>${node.label}</text>`)
  })
})
