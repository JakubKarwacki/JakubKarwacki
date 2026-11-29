import { describe, expect, it } from "vitest"
import { mixedContours } from "./contours.ts"
import {
  closureSpec,
  FPS,
  FRAME_MS,
  FRAMES,
  frameSpecs,
  PHASE_RATE,
  seamWeight,
  smoothstep,
  TAIL,
} from "./plan.ts"

describe("header frame plan", () => {
  const specs = frameSpecs()

  it("plays the mockup's frames: frame i is contours(i * 0.125) at 8 fps", () => {
    expect(FPS).toBe(8)
    expect(FRAME_MS).toBe(125)
    expect(PHASE_RATE).toBe(0.11)
    expect(specs).toHaveLength(FRAMES)
    specs.forEach((s, i) => {
      expect(s.index).toBe(i)
      expect(s.t).toBe(i * 0.125)
    })
  })

  it("loops for at least ten seconds and keeps the seam window between 2 and 4 seconds", () => {
    expect((FRAMES * FRAME_MS) / 1000).toBeGreaterThanOrEqual(10)
    expect((TAIL * FRAME_MS) / 1000).toBeGreaterThanOrEqual(2)
    expect((TAIL * FRAME_MS) / 1000).toBeLessThanOrEqual(4)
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

  it("targets the field one loop earlier, i.e. the frames that precede frame 0", () => {
    const loop = FRAMES / FPS
    specs.slice(FRAMES - TAIL).forEach((s) => expect(s.blend!.t).toBeCloseTo(s.t - loop, 12))
  })

  it("closes the loop: the frame after the last one is frame 0", () => {
    const c = closureSpec()!
    expect(c.index).toBe(FRAMES)
    expect(c.blend!.weight).toBe(1)
    expect(c.blend!.t).toBe(0)
    // weight 1 takes only the target field, which is the field of frame 0
    expect(mixedContours(c.t, c.blend!.t, 1)).toEqual(mixedContours(0, 0, 0))
  })

  it("has no frames to blend when there is no tail", () => {
    const plain = frameSpecs(10, 0)
    expect(plain).toHaveLength(10)
    expect(plain.every((s) => s.blend === undefined)).toBe(true)
    expect(closureSpec(10, 0)).toBeUndefined()
  })

  it("blends every frame when the tail is the whole loop", () => {
    const all = frameSpecs(6, 6)
    expect(all.every((s) => s.blend !== undefined)).toBe(true)
    expect(all[0]!.blend!.weight).toBeGreaterThan(0)
  })

  it("rejects a tail longer than the loop and degenerate sizes", () => {
    expect(() => frameSpecs(4, 5)).toThrow(RangeError)
    expect(() => frameSpecs(4, -1)).toThrow(RangeError)
    expect(() => frameSpecs(0, 0)).toThrow(RangeError)
    expect(() => frameSpecs(4.5, 1)).toThrow(RangeError)
  })
})

describe("seam weight", () => {
  const weights = frameSpecs()
    .slice(FRAMES - TAIL)
    .map((s) => s.blend!.weight)

  it("is smoothstep: 0 at 0, 1 at 1, symmetric, clamped", () => {
    expect(smoothstep(0)).toBe(0)
    expect(smoothstep(1)).toBe(1)
    expect(smoothstep(0.5)).toBe(0.5)
    expect(smoothstep(-3)).toBe(0)
    expect(smoothstep(3)).toBe(1)
  })

  it("rises strictly through the window and stays inside (0, 1)", () => {
    expect(weights).toHaveLength(TAIL)
    expect(weights[0]).toBeGreaterThan(0)
    expect(weights.at(-1)).toBeLessThan(1)
    for (let i = 1; i < weights.length; i++) expect(weights[i]!).toBeGreaterThan(weights[i - 1]!)
  })

  it("starts at 0 just before the window and reaches 1 on the frame after it", () => {
    expect(seamWeight(-1)).toBe(0)
    expect(seamWeight(TAIL)).toBe(1)
  })
})
