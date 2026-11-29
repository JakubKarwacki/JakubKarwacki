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
/** 16 s: the longer the loop, the rarer the seam (lossless WebP stays under the 2 MB budget per variant). */
export const FRAMES = 128
/**
 * The field has no short period (p repeats after 20 pi, about 571 s), so the end of the loop cannot meet
 * its start. Over the last TAIL frames (3 s) the height field is morphed towards the field of the start,
 * so the lines drift into the first frame (blending the field, not the images: no loss of brightness).
 */
export const TAIL = 24
export const WIDTH = 830
export const HEIGHT = 302

export interface FrameSpec {
  index: number
  /** Mockup time of this frame in seconds. */
  t: number
  /**
   * Seam frames only: the height field is `(1 - weight) * Z(t) + weight * Z(blend.t)` before the contours
   * are traced. `blend.t` is `t` minus the loop length, so weight 1 is exactly frame 0.
   */
  blend?: { t: number; weight: number }
}

export function smoothstep(u: number): number {
  const x = Math.min(1, Math.max(0, u))
  return x * x * (3 - 2 * x)
}

/** Weight of the j-th seam frame (0-based) of `tail`: 0 just before the window, 1 on the frame after it. */
export function seamWeight(j: number, tail = TAIL): number {
  return smoothstep((j + 1) / (tail + 1))
}

export function frameSpecs(frames = FRAMES, tail = TAIL): FrameSpec[] {
  if (!Number.isInteger(frames) || frames < 1)
    throw new RangeError("frames must be a positive integer")
  if (!Number.isInteger(tail) || tail < 0 || tail > frames)
    throw new RangeError("tail must be an integer between 0 and frames")
  const loop = frames / FPS
  return Array.from({ length: frames }, (_, index) => {
    const spec: FrameSpec = { index, t: index / FPS }
    const j = index - (frames - tail)
    if (j >= 0) spec.blend = { t: spec.t - loop, weight: seamWeight(j, tail) }
    return spec
  })
}

/**
 * The frame that would follow the last one. With a seam it is frame 0 again (weight 1, target time 0);
 * the build records it only to check that the loop closes. Without a seam (tail 0) there is none.
 */
export function closureSpec(frames = FRAMES, tail = TAIL): FrameSpec | undefined {
  if (tail === 0) return undefined
  const t = frames / FPS
  return { index: frames, t, blend: { t: t - frames / FPS, weight: 1 } }
}
