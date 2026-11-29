import { n, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"

export const HEADER_HEIGHT = 302

/** Ported from the mockup's `contours()`: 2x4 braille dots per 8px cell, 190x38 cells, height field on 380x152 samples. */
const COLS = 190
const ROWS = 38
const SX = COLS * 2
const SY = ROWS * 4
const LEVELS = 20
const PITCH_X = 2.4
const PITCH_Y = 2
/** Edge of a dot in px (a braille dot of the mockup's 8 px font is about 1.4 px): a square dash. */
const DOT = 1.4
/** The mockup's grid is 912px wide; the README column shows its centre. */
const OFF_X = (COLS * 4.8 - WIDTH) / 2
const OFF_Y = (ROWS * 8 - HEADER_HEIGHT) / 2

/**
 * Motion: FRAMES phases of the field, visited back and forth (ping-pong) and switched without crossfade.
 * The mockup advances the phase by 0.11 per second (redrawn at ~8 fps); here every slot lasts SLOT_S
 * and moves the phase by the same rate, so the contours drift at the mockup's speed.
 */
export const FRAMES = 16
export const SLOT_S = 0.25
export const PHASE_RATE = 0.11
/** Dots whose mask x vignette visibility is below this are not worth their bytes. */
const MIN_VISIBLE = 0.07

export interface Dots {
  minor: [number, number][]
  major: [number, number][]
}

function lerpStops(stops: [number, number][], u: number): number {
  for (let i = 1; i < stops.length; i++) {
    const [u1, a1] = stops[i]!
    const [u0, a0] = stops[i - 1]!
    if (u <= u1) return a0 + ((a1 - a0) * (u - u0)) / (u1 - u0)
  }
  return stops[stops.length - 1]![1]
}

/** Combined opacity of the dot mask and the edge vignette at a point of the header (0..1). */
export function visibility(px: number, py: number): number {
  const dx = px / WIDTH - 0.5
  const dy = py / HEADER_HEIGHT - 0.5
  const mask = lerpStops(
    [
      [0, 0.55],
      [0.3, 1],
      [0.62, 0.75],
      [1, 0],
    ],
    Math.hypot(dx, dy) * 2,
  )
  const vignette = lerpStops(
    [
      [0, 0],
      [0.55, 0],
      [0.82, 0.6],
      [1, 1],
    ],
    Math.hypot(dx / 0.7, dy / 0.75),
  )
  return mask * (1 - vignette)
}

/** The mockup's height field at animation phase `p`, sampled as integer contour levels. */
export function contours(p: number): Dots {
  const { sin, cos, exp, floor } = Math
  const SXS = 0.3 / 34
  const SYS = 0.25 / 34
  const axis = (len: number, step: number, fn: (v: number) => number) => {
    const a = new Float64Array(len)
    for (let i = 0; i < len; i++) a[i] = fn(i * step)
    return a
  }
  const W = SX + 1
  const H = SY + 1
  const BUMPS: [number, number, number, number][] = [
    [0.6 + 0.05 * sin(p), 0.5, 0.34, 4.5],
    [1.55, 1.0 + 0.05 * cos(p), 0.26, 5],
    [2.35 - 0.05 * sin(p * 0.8), 0.4, 0.3, 4],
    [3.0, 0.95, 0.24, 5.5],
    [1.1, 1.05, -0.18, 6],
    [2.7, 0.12, -0.16, 6],
  ]
  const terms: [number, Float64Array, Float64Array][] = [
    [0.11, axis(W, SXS, (x) => sin(x * 2.3 + p)), axis(H, SYS, (y) => cos(y * 3.4 - p * 0.7))],
    [0.07, axis(W, SXS, (x) => sin(x * 3.0 - p * 0.5)), axis(H, SYS, (y) => cos(y * 3.0))],
    [0.07, axis(W, SXS, (x) => cos(x * 3.0 - p * 0.5)), axis(H, SYS, (y) => sin(y * 3.0))],
    [0.03, axis(W, SXS, (x) => sin(x * 6.1 + p * 0.8)), axis(H, SYS, (y) => cos(y * 4.7))],
    [-0.03, axis(W, SXS, (x) => cos(x * 6.1 + p * 0.8)), axis(H, SYS, (y) => sin(y * 4.7))],
    ...BUMPS.map(
      ([cx, cy, h, w]) =>
        [
          h,
          axis(W, SXS, (x) => exp(-(x - cx) * (x - cx) * w)),
          axis(H, SYS, (y) => exp(-(y - cy) * (y - cy) * w)),
        ] as [number, Float64Array, Float64Array],
    ),
  ]
  const K = terms.length
  const Z = new Float32Array(W * H)
  const yv = new Float64Array(K)
  for (let y = 0; y < H; y++) {
    for (let k = 0; k < K; k++) yv[k] = terms[k]![0] * terms[k]![2][y]!
    for (let x = 0; x < W; x++) {
      let s = 0.42
      for (let k = 0; k < K; k++) s += terms[k]![1][x]! * yv[k]!
      Z[y * W + x] = s * LEVELS
    }
  }
  const minor: [number, number][] = []
  const major: [number, number][] = []
  for (let y = 0; y < SY; y++) {
    for (let x = 0; x < SX; x++) {
      const i = y * W + x
      const l = floor(Z[i]!)
      const lr = floor(Z[i + 1]!)
      const ld = floor(Z[i + W]!)
      if (l === lr && l === ld) continue
      const px = x * PITCH_X + PITCH_X / 2 - OFF_X
      const py = y * PITCH_Y + PITCH_Y / 2 - OFF_Y
      if (px < 0 || px > WIDTH || py < 0 || py > HEADER_HEIGHT) continue
      if (visibility(px, py) < MIN_VISIBLE) continue
      ;(Math.max(l, lr, ld) % 5 === 0 ? major : minor).push([x, y])
    }
  }
  return { minor, major }
}

/**
 * Dots to one path in grid units (one unit = one dot pitch). Every horizontal run of m dots is `h m` drawn
 * with a dash pattern of one dot per unit; the group's `scale(PITCH_X PITCH_Y)` makes each dash a square dot.
 */
export function dotPath(dots: [number, number][]): string {
  const rows = new Map<number, number[]>()
  for (const [x, y] of dots) rows.set(y, [...(rows.get(y) ?? []), x])
  let d = ""
  let cx = 0
  let cy = 0
  for (const [y, xs] of [...rows].sort((a, b) => a[0] - b[0])) {
    let k = 0
    while (k < xs.length) {
      let e = k
      while (e + 1 < xs.length && xs[e + 1]! === xs[e]! + 1) e++
      const x0 = xs[k]!
      d += d === "" ? `M${x0} ${y}` : `m${x0 - cx} ${y - cy}`
      d += `h${e - k + 1}`
      cx = x0 + (e - k + 1)
      cy = y
      k = e + 1
    }
  }
  return d
}

// 5x7 bitmaps for "N" and "x" from the mockup's wordArt
const GLYPHS: Record<string, string> = {
  N: "10001110011010110011100011000110001",
  x: "00000000001000101010001000101010001",
}

/** The mockup's wordArt: every glyph pixel is a 5x3 block of the letter itself in the faintest surface tone. */
function wordArt(t: Theme, word: string): string {
  const pw = 5
  const ph = 3
  const cw = 6
  const lh = 10
  const cols = word.length * 6 - 1
  const x0 = (WIDTH - cols * pw * cw) / 2
  const y0 = (HEADER_HEIGHT - 7 * ph * lh) / 2
  let out = ""
  for (let r = 0; r < 7; r++) {
    for (let k = 0; k < ph; k++) {
      const y = y0 + (r * ph + k) * lh + 8
      word.split("").forEach((ch, gi) => {
        const bits = GLYPHS[ch]!
        let c = 0
        while (c < 5) {
          if (bits[r * 5 + c] !== "1") {
            c++
            continue
          }
          let e = c
          while (e + 1 < 5 && bits[r * 5 + e + 1] === "1") e++
          const cnt = (e - c + 1) * pw
          const x = x0 + (gi * 6 + c) * pw * cw
          out += `<text x="${n(x)}" y="${n(y)}" textLength="${cnt * cw}" lengthAdjust="spacing" letter-spacing="0">${ch.repeat(cnt)}</text>`
          c = e + 1
        }
      })
    }
  }
  return `<g aria-hidden="true" fill="${t.word}">${out}</g>`
}

/** Frame shown in slot `s` of the ping-pong sequence 0,1,..,F-1,..,1. */
function frameAt(s: number): number {
  const slots = 2 * (FRAMES - 1)
  const m = s % slots
  return m < FRAMES ? m : slots - m
}

/** Hard on/off keyframes (paired with `step-end`) for frame `k`. */
function keyframes(k: number): string {
  const slots = 2 * (FRAMES - 1)
  let out = `@keyframes f${k}{`
  let prev = -1
  for (let s = 0; s < slots; s++) {
    const on = frameAt(s) === k ? 1 : 0
    if (on !== prev) out += `${n((s / slots) * 100, 2)}%{opacity:${on}}`
    prev = on
  }
  return out + `100%{opacity:${frameAt(0) === k ? 1 : 0}}}\n`
}

export function buildHeader(t: Theme): string {
  let css = ""
  let frames = ""
  const cycle = 2 * (FRAMES - 1) * SLOT_S
  for (let k = 0; k < FRAMES; k++) {
    const { minor, major } = contours(PHASE_RATE * SLOT_S * k)
    css += keyframes(k)
    frames += `<g class="f${k}"${k === 0 ? "" : ` opacity="0"`}><path d="${dotPath(minor)}" stroke="${t.minor}"/><path d="${dotPath(major)}" stroke="${t.major}"/></g>`
  }
  css += `.dots g{animation-duration:${cycle}s;animation-iteration-count:infinite;animation-timing-function:step-end}\n`
  for (let k = 0; k < FRAMES; k++) css += `.f${k}{animation-name:f${k}}\n`
  css += `.dots{fill:none;stroke-width:${n(DOT / PITCH_Y, 3)};stroke-dasharray:${n(DOT / PITCH_X, 3)} ${n(1 - DOT / PITCH_X, 3)}}\n`
  const box = `x=".5" y=".5" width="${WIDTH - 1}" height="${HEADER_HEIGHT - 1}" rx="14"`
  const body =
    `<defs>` +
    `<radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".3" stop-color="#fff"/><stop offset=".62" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${WIDTH}" height="${HEADER_HEIGHT}"><rect width="${WIDTH}" height="${HEADER_HEIGHT}" fill="url(#g)"/></mask>` +
    `<radialGradient id="v" cx=".5" cy=".5" r="1" gradientTransform="translate(.5 .5) scale(.7 .75) translate(-.5 -.5)"><stop offset=".55" stop-color="${t.hdr}" stop-opacity="0"/><stop offset=".82" stop-color="${t.hdr}" stop-opacity=".6"/><stop offset="1" stop-color="${t.hdr}"/></radialGradient>` +
    `<clipPath id="k"><rect ${box}/></clipPath></defs>` +
    `<g clip-path="url(#k)"><rect ${box} fill="${t.hdr}"/>` +
    wordArt(t, "Nx") +
    `<g mask="url(#m)"><g class="dots" transform="translate(${n(PITCH_X / 2 - DOT / 2 - OFF_X, 3)} ${n(PITCH_Y / 2 - OFF_Y, 3)}) scale(${PITCH_X} ${PITCH_Y})">${frames}</g></g>` +
    `<rect width="${WIDTH}" height="${HEADER_HEIGHT}" fill="url(#v)"/></g>` +
    `<rect ${box} fill="none" stroke="${t.border}"/>`
  return svgDoc({
    height: HEADER_HEIGHT,
    label: "Header: animated topographic contour map made of dots, with a faint Nx mark",
    css,
    body,
  })
}
