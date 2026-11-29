import { esc, MONO_ADV, n, delay, panel, panelDefs, svgDoc, WIDTH } from "./common.ts"
import { ensureContrast, type Theme } from "./theme.ts"
import type { Chip, ProfileData } from "./types.ts"

const PAD = 19
const LABEL_W = 154
const CHIP_H = 32
const GAP = 8
const ROW_PAD = 14
/** Panel padding (6) plus its 1 px border. */
const EDGE = 7
/** Mockup `jk-rise` delays of the 36 chips in document order (the mockup's own, slightly uneven, schedule). */
const CHIP_RISE = [
  0.2, 0.23, 0.26, 0.29, 0.32, 0.35, 0.38, 0.41, 0.47, 0.5, 0.53, 0.56, 0.59, 0.62, 0.65, 0.68,
  0.71, 0.74, 0.77, 0.77, 0.8, 0.83, 0.86, 0.89, 0.92, 0.95, 1.1, 1.13, 1.16, 1.19, 1.22, 0.98,
  1.01, 1.04, 1.07, 1.13,
]

/** Material icons (viewBox in the -960 system) are drawn at 18 px in the mockup, the brand icons at 16 px. */
function iconSize(c: Chip): number {
  return c.viewBox.startsWith("0 -960") ? 18 : 16
}

function chipWidth(c: Chip): number {
  return 1 + 8 + iconSize(c) + 8 + Math.round(c.name.length * 12 * MONO_ADV * 10) / 10 + 12 + 1
}

function chip(t: Theme, c: Chip, x: number, y: number, i: number): string {
  const w = chipWidth(c)
  const color = ensureContrast(c.color, t)
  const textLen = c.name.length * 12 * MONO_ADV
  const icon = c.paths.map((p) => `<path d="${p}"/>`).join("")
  return (
    `<g transform="translate(${n(x)} ${n(y)})"><g class="rise" ${delay(CHIP_RISE[i] ?? 0.2 + i * 0.03, 0.55)}>` +
    `<rect x=".5" y=".5" width="${w - 1}" height="${CHIP_H - 1}" rx="9" fill="${t.panelTop}"/>` +
    `<rect x=".5" y=".5" width="${w - 1}" height="${CHIP_H - 1}" rx="9" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-opacity=".25"/>` +
    `<svg x="9" y="${(CHIP_H - iconSize(c)) / 2}" width="${iconSize(c)}" height="${iconSize(c)}" viewBox="${c.viewBox}" fill="${color}">${icon}</svg>` +
    `<text x="${17 + iconSize(c)}" y="20" font-size="12" font-weight="500" letter-spacing="0" fill="${t.fg}" textLength="${n(textLen)}" lengthAdjust="spacingAndGlyphs">${esc(c.name)}</text>` +
    `</g></g>`
  )
}

export function buildStack(t: Theme, d: ProfileData): string {
  const left = PAD + LABEL_W
  const limit = WIDTH - PAD
  let y = EDGE
  let out = ""
  let count = 0
  d.stack.forEach((g, gi) => {
    y += ROW_PAD
    out += `<rect x="${PAD}" y="${y + 12}" width="6" height="6" rx="2" fill="${t.tok[g.token]}"/>`
    out += `<text x="${PAD + 14}" y="${y + 19}" fill="${t.muted}" letter-spacing=".08em">${esc(g.label.toUpperCase())}</text>`
    let x = left
    for (const c of g.chips) {
      const w = chipWidth(c)
      if (x + w > limit) {
        x = left
        y += CHIP_H + GAP
      }
      out += chip(t, c, x, y, count++)
      x += w + GAP
    }
    y += CHIP_H + ROW_PAD
    if (gi < d.stack.length - 1) {
      out += `<line x1="${PAD - 1}" y1="${y + 0.5}" x2="${WIDTH - PAD + 1}" y2="${y + 0.5}" stroke="${t.faint}"/>`
      y += 1
    }
  })
  const height = y + EDGE
  return svgDoc({
    height,
    label: `Stack. ${d.stack.map((g) => `${g.label}: ${g.chips.map((c) => c.name).join(", ")}`).join(". ")}`,
    css: "",
    body: panelDefs(t) + panel(t, 0, 0, WIDTH, height) + out,
  })
}
