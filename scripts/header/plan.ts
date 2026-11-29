/**
 * Frame plan of the README header. The header is not drawn by this repo: it is recorded from the
 * mockup (SkyReadme.dc.html) so that its dots are the real braille glyphs of the mockup's font.
 *
 * The mockup redraws `contours(t)` every 125 ms with t growing monotonically from 0 and never
 * reversing. Frame i of the loop is therefore `contours(i / FPS)`.
 */
export const FPS = 8
export const FRAME_MS = 1000 / FPS
/** Phase advance per second inside the mockup's `contours(t)` (p = t * 0.11); documents the field's speed. */
export const PHASE_RATE = 0.11
/** 12 s: long enough that the dissolve below is a small part of the loop. */
export const FRAMES = 96
/**
 * The field has no short period (p repeats after 20 pi, about 571 s), so the end of the loop cannot meet
 * its start. The last TAIL frames dissolve into the frames that would come before frame 0.
 */
export const TAIL = 8
export const WIDTH = 830
export const HEIGHT = 302

export interface FrameSpec {
  index: number
  /** Mockup time of this frame in seconds. */
  t: number
  /** Tail frames only: cross-dissolve towards the mockup at `t`, `weight` of the way (0..1 exclusive). */
  blend?: { t: number; weight: number }
}

export function frameSpecs(frames = FRAMES, tail = TAIL): FrameSpec[] {
  return Array.from({ length: frames }, (_, index) => {
    const spec: FrameSpec = { index, t: index / FPS }
    const j = index - (frames - tail)
    if (j >= 0) spec.blend = { t: (index - frames) / FPS, weight: (j + 1) / (tail + 1) }
    return spec
  })
}

/** Distinct mockup times that must be recorded for the plan, in ascending order. */
export function recordedTimes(specs: FrameSpec[]): number[] {
  const ts = new Set<number>()
  for (const s of specs) {
    ts.add(s.t)
    if (s.blend) ts.add(s.blend.t)
  }
  return [...ts].sort((a, b) => a - b)
}
