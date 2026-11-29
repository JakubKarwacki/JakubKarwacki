import { describe, expect, it } from "vitest"
import { FPS, FRAME_MS, FRAMES, frameSpecs, PHASE_RATE, TAIL } from "./plan.ts"

describe("header frame plan", () => {
  const specs = frameSpecs()

  it("plays the mockup's frames: frame i is contours(i * 0.125) at 8 fps", () => {
    expect(FPS).toBe(8)
    expect(FRAME_MS).toBe(125)
    expect(PHASE_RATE).toBe(0.11)
    expect(specs).toHaveLength(FRAMES)
    specs.forEach((s, i) => expect(s.t).toBe(i * 0.125))
  })

  it("loops for at least ten seconds", () => {
    expect((FRAMES * FRAME_MS) / 1000).toBeGreaterThanOrEqual(10)
  })

  it("moves only forward", () => {
    for (let i = 1; i < specs.length; i++) expect(specs[i]!.t).toBeGreaterThan(specs[i - 1]!.t)
    const blended = specs.filter((s) => s.blend)
    for (let i = 1; i < blended.length; i++)
      expect(blended[i]!.blend!.t).toBeGreaterThan(blended[i - 1]!.blend!.t)
  })

  it("leaves everything before the tail exactly as the mockup draws it", () => {
    expect(specs.slice(0, FRAMES - TAIL).every((s) => s.blend === undefined)).toBe(true)
    expect(specs.slice(FRAMES - TAIL).every((s) => s.blend !== undefined)).toBe(true)
  })

  it("hides the seam by dissolving the tail into the frames that precede frame 0", () => {
    const tail = specs.slice(FRAMES - TAIL)
    const weights = tail.map((s) => s.blend!.weight)
    expect(weights[0]).toBeGreaterThan(0)
    expect(weights.at(-1)).toBeLessThan(1)
    for (let i = 1; i < weights.length; i++) expect(weights[i]!).toBeGreaterThan(weights[i - 1]!)
    // the field keeps running into frame 0: the blend target of frame i is the mockup at (i - FRAMES) / FPS
    tail.forEach((s) => expect(s.blend!.t).toBe((s.index - FRAMES) / FPS))
    // one more step lands on frame 0 itself
    expect((FRAMES - FRAMES) / FPS).toBe(0)
  })
})

describe("recorded times", () => {
  it("lists every frame time and every dissolve target once", async () => {
    const { recordedTimes } = await import("./plan.ts")
    const ts = recordedTimes(frameSpecs())
    expect(ts).toHaveLength(FRAMES + TAIL)
    expect(ts[0]).toBe(-TAIL / FPS)
    expect(new Set(ts).size).toBe(ts.length)
  })
})
