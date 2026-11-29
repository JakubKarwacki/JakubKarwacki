import { n, delay, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"

export const HEADER_HEIGHT = 250

const COLS = 166
const ROWS = 50
const LEVELS = 20
/** Domain of the height field, as in the mockup (SX * SXS by SY * SYS). */
const DX = (380 * 0.3) / 34
const DY = (152 * 0.25) / 34

/** Height field from the mockup at phase 0, scaled so that integer values are contour levels. */
function field(x: number, y: number): number {
  const { sin, cos, exp } = Math
  let s = 0.42
  s += 0.11 * sin(x * 2.3) * cos(y * 3.4)
  s += 0.07 * sin(x * 3.0) * cos(y * 3.0)
  s += 0.07 * cos(x * 3.0) * sin(y * 3.0)
  s += 0.03 * sin(x * 6.1) * cos(y * 4.7)
  s += -0.03 * cos(x * 6.1) * sin(y * 4.7)
  const bumps: [number, number, number, number][] = [
    [0.6, 0.5, 0.34, 4.5],
    [1.55, 1.0, 0.26, 5],
    [2.35, 0.4, 0.3, 4],
    [3.0, 0.95, 0.24, 5.5],
    [1.1, 1.05, -0.18, 6],
    [2.7, 0.12, -0.16, 6],
  ]
  for (const [cx, cy, h, w] of bumps) s += h * exp(-((x - cx) ** 2) * w) * exp(-((y - cy) ** 2) * w)
  return s * LEVELS
}

type Pt = [number, number]

/** Marching squares for one level; returns polylines (edges are chained by their grid-edge id). */
export function contourLines(z: Float64Array, level: number, cw: number, ch: number): Pt[][] {
  const W = COLS + 1
  const at = (i: number, j: number) => z[j * W + i]!
  // grid edge ids: horizontal edge (i,j)-(i+1,j) => 2*(j*W+i), vertical (i,j)-(i,j+1) => 2*(j*W+i)+1
  const pos = new Map<number, Pt>()
  const edgePoint = (id: number, i: number, j: number, vertical: boolean): number => {
    if (!pos.has(id)) {
      const a = at(i, j)
      const b = vertical ? at(i, j + 1) : at(i + 1, j)
      const t = (level - a) / (b - a)
      pos.set(id, vertical ? [i * cw, (j + t) * ch] : [(i + t) * cw, j * ch])
    }
    return id
  }
  const adj = new Map<number, number[]>()
  const link = (a: number, b: number) => {
    adj.set(a, [...(adj.get(a) ?? []), b])
    adj.set(b, [...(adj.get(b) ?? []), a])
  }
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const tl = at(i, j) >= level
      const tr = at(i + 1, j) >= level
      const br = at(i + 1, j + 1) >= level
      const bl = at(i, j + 1) >= level
      const code = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0)
      if (code === 0 || code === 15) continue
      const top = () => edgePoint(2 * (j * W + i), i, j, false)
      const bottom = () => edgePoint(2 * ((j + 1) * W + i), i, j + 1, false)
      const left = () => edgePoint(2 * (j * W + i) + 1, i, j, true)
      const right = () => edgePoint(2 * (j * W + i + 1) + 1, i + 1, j, true)
      switch (code) {
        case 1:
        case 14:
          link(left(), bottom())
          break
        case 2:
        case 13:
          link(bottom(), right())
          break
        case 3:
        case 12:
          link(left(), right())
          break
        case 4:
        case 11:
          link(top(), right())
          break
        case 6:
        case 9:
          link(top(), bottom())
          break
        case 7:
        case 8:
          link(left(), top())
          break
        case 5:
          link(left(), top())
          link(bottom(), right())
          break
        case 10:
          link(top(), right())
          link(left(), bottom())
          break
      }
    }
  }
  const seen = new Set<number>()
  const lines: Pt[][] = []
  const walk = (start: number) => {
    const ids = [start]
    seen.add(start)
    let cur = start
    for (;;) {
      const next = (adj.get(cur) ?? []).find((x) => !seen.has(x))
      if (next === undefined) break
      seen.add(next)
      ids.push(next)
      cur = next
    }
    return ids
  }
  // open lines first (nodes with a single neighbour), then closed loops
  const keys = [...adj.keys()]
  for (const k of keys)
    if (!seen.has(k) && adj.get(k)!.length === 1) lines.push(walk(k).map((id) => pos.get(id)!))
  for (const k of keys) {
    if (seen.has(k)) continue
    const l = walk(k).map((id) => pos.get(id)!)
    l.push(l[0]!)
    lines.push(l)
  }
  return lines
}

/** Polyline to a smoothed quadratic path through segment midpoints. */
export function smoothPath(line: Pt[]): string {
  if (line.length < 3)
    return line.length < 2
      ? ""
      : `M${n(line[0]![0])} ${n(line[0]![1])}L${n(line[1]![0])} ${n(line[1]![1])}`
  let d = `M${n(line[0]![0])} ${n(line[0]![1])}`
  for (let k = 1; k < line.length - 1; k++) {
    const p = line[k]!
    const q = line[k + 1]!
    const last = k === line.length - 2
    d += `Q${n(p[0])} ${n(p[1])} ${n(last ? q[0] : (p[0] + q[0]) / 2)} ${n(last ? q[1] : (p[1] + q[1]) / 2)}`
  }
  return d
}

// 5x7 bitmaps for "N" and "x" from the mockup's word art
const GLYPHS: Record<string, string> = {
  N: "10001110011010110011100011000110001",
  x: "00000000001000101010001000101010001",
}

function wordmark(t: Theme, word: string): string {
  const cell = 16
  const glyphW = 5 * cell
  const total = word.length * glyphW + (word.length - 1) * cell
  const x0 = (WIDTH - total) / 2
  const y0 = (HEADER_HEIGHT - 7 * cell) / 2
  const dots: string[] = []
  word.split("").forEach((ch, gi) => {
    const bits = GLYPHS[ch]!
    const accent = gi === word.length - 1 ? t.tok.blue : t.fg
    const ox = x0 + gi * (glyphW + cell)
    let g = ""
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (bits[r * 5 + c] !== "1") continue
        const cx = ox + c * cell
        const cy = y0 + r * cell
        const wave = 0.15 + (gi * 5 + c + r) * 0.05
        g += `<g class="px" style="--d:${n(wave)}s;--p:${n(wave * 2 + 1)}s">`
        for (const [dx, dy] of [
          [4, 4],
          [12, 4],
          [4, 12],
          [12, 12],
        ] as const)
          g += `<circle cx="${n(cx + dx)}" cy="${n(cy + dy)}" r="3.4"/>`
        g += "</g>"
      }
    }
    dots.push(`<g fill="${accent}">${g}</g>`)
  })
  return `<g aria-hidden="true">${dots.join("")}</g>`
}

export function buildHeader(t: Theme): string {
  const cw = WIDTH / COLS
  const ch = HEADER_HEIGHT / ROWS
  const W = COLS + 1
  const z = new Float64Array(W * (ROWS + 1))
  let lo = Infinity
  let hi = -Infinity
  for (let j = 0; j <= ROWS; j++) {
    for (let i = 0; i <= COLS; i++) {
      const v = field((i / COLS) * DX, (j / ROWS) * DY)
      z[j * W + i] = v
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
  }
  let minor = ""
  let major = ""
  for (let level = Math.floor(lo) + 1; level <= Math.floor(hi); level++) {
    const d = contourLines(z, level, cw, ch).map(smoothPath).join("")
    if (level % 5 === 0) major += d
    else minor += d
  }
  const css = `
@keyframes drift{from{transform:translate(-7px,-3px)}to{transform:translate(7px,3px)}}
@keyframes breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes shimmer{0%,100%{opacity:.78}50%{opacity:1}}
.drift{animation:drift 18s ease-in-out infinite alternate}
.minor{animation:breathe 7s ease-in-out infinite}
.major{stroke-dasharray:6 6;animation:flow 3s linear infinite}
.px{animation:fade .5s ease-out var(--d) both,shimmer 3.6s ease-in-out var(--p) infinite}
`
  const body = `<defs>
<radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".3" stop-color="#fff"/><stop offset=".62" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${WIDTH}" height="${HEADER_HEIGHT}"><rect width="${WIDTH}" height="${HEADER_HEIGHT}" fill="url(#g)"/></mask>
</defs>
<g mask="url(#m)" class="fade" ${delay(0)}>
<g class="drift" fill="none" stroke-linejoin="round" stroke-linecap="round">
<path class="minor" d="${minor}" stroke="${t.minor}" stroke-width=".8"/>
<path class="major" d="${major}" stroke="${t.major}" stroke-width="1"/>
</g>
</g>
${wordmark(t, "Nx")}`
  return svgDoc({
    height: HEADER_HEIGHT,
    label: "Header: animated topographic contour map with a halftone Nx mark",
    css,
    body,
  })
}
