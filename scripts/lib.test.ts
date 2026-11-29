import { describe, expect, it } from "vitest"
import {
  DEFAULT_MOCKUP_URL,
  normalizeMockupUrl,
  pngSize,
  SECTIONS,
  shouldOverwrite,
  unionClip,
  validateShot,
} from "./lib.ts"

function png(width: number, height: number, size = 10_000): Buffer {
  const buf = Buffer.alloc(size)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf)
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}

describe("mockup url", () => {
  it("defaults when empty", () => {
    expect(normalizeMockupUrl(undefined)).toBe(DEFAULT_MOCKUP_URL)
    expect(normalizeMockupUrl("  ")).toBe(DEFAULT_MOCKUP_URL)
  })
  it("uses the override trimmed", () => {
    expect(normalizeMockupUrl(" http://x.test/a.html ")).toBe("http://x.test/a.html")
  })
})

describe("sections", () => {
  it("has unique png files", () => {
    const files = SECTIONS.map((s) => s.file)
    expect(new Set(files).size).toBe(files.length)
    expect(files.every((f) => f.endsWith(".png"))).toBe(true)
  })
})

describe("unionClip", () => {
  it("covers both boxes", () => {
    const first = { x: 10, y: 20, width: 100, height: 11 }
    const last = { x: 10, y: 300, width: 120, height: 50 }
    expect(unionClip(first, last)).toEqual({ x: 10, y: 20, width: 120, height: 330 })
  })
})

describe("validateShot", () => {
  it("accepts a good PNG", () => expect(validateShot(png(1960, 900))).toBeNull())
  it("rejects tiny files", () => expect(validateShot(png(1960, 900, 100))).toMatch(/too small/))
  it("rejects non-PNG", () => expect(validateShot(Buffer.alloc(10_000))).toBe("not a PNG"))
  it("rejects small dimensions", () => expect(validateShot(png(100, 100))).toMatch(/dimensions/))
  it("reads size", () => expect(pngSize(png(3, 4))).toEqual({ width: 3, height: 4 }))
})

describe("shouldOverwrite", () => {
  it("writes when none exists", () => expect(shouldOverwrite(png(1960, 900), null)).toBe(true))
  it("skips identical", () => {
    const a = png(1960, 900)
    expect(shouldOverwrite(a, Buffer.from(a))).toBe(false)
  })
  it("writes when different", () => {
    expect(shouldOverwrite(png(1960, 900), png(1960, 901))).toBe(true)
  })
  it("never overwrites with a bad shot", () => {
    expect(shouldOverwrite(png(10, 10), png(1960, 900))).toBe(false)
  })
})
