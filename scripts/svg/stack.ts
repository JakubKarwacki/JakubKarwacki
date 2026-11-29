import { esc, MONO_ADV, n, delay, panel, panelDefs, svgDoc, WIDTH } from "./common.ts"
import { ensureContrast, type Theme } from "./theme.ts"
import type { Chip, ProfileData } from "./types.ts"

const PAD = 18
const LABEL_W = 154
const CHIP_H = 30
const GAP = 8
const ROW_PAD = 14

function chipWidth(c: Chip): number {
  return 8 + 16 + 8 + Math.ceil(c.name.length * 12 * MONO_ADV) + 12
}

function chip(t: Theme, c: Chip, x: number, y: number, i: number): string {
  const w = chipWidth(c)
  const color = ensureContrast(c.color, t)
  const textLen = c.name.length * 12 * MONO_ADV
  const icon = c.paths.map((p) => `<path d="${p}"/>`).join("")
  return (
    `<g transform="translate(${n(x)} ${n(y)})"><g class="rise" ${delay(0.1 + i * 0.035)}>` +
    `<rect x=".5" y=".5" width="${w - 1}" height="${CHIP_H - 1}" rx="9" fill="${t.panelTop}"/>` +
    `<rect x=".5" y=".5" width="${w - 1}" height="${CHIP_H - 1}" rx="9" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-opacity=".25"/>` +
    `<svg x="8" y="7" width="16" height="16" viewBox="${c.viewBox}" fill="${color}">${icon}</svg>` +
    `<text x="32" y="19.5" font-size="12" font-weight="500" letter-spacing="0" fill="${t.fg}" textLength="${n(textLen)}" lengthAdjust="spacingAndGlyphs">${esc(c.name)}</text>` +
    `</g></g>`
  )
}

export function buildStack(t: Theme, d: ProfileData): string {
  const left = PAD + LABEL_W
  const limit = WIDTH - PAD
  let y = 6
  let out = ""
  let count = 0
  d.stack.forEach((g, gi) => {
    const top = y
    y += ROW_PAD
    if (gi > 0)
      out += `<line x1="${PAD}" y1="${top}" x2="${WIDTH - PAD}" y2="${top}" stroke="${t.faint}"/>`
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
  })
  const height = y + 6
  return svgDoc({
    height,
    label: `Stack. ${d.stack.map((g) => `${g.label}: ${g.chips.map((c) => c.name).join(", ")}`).join(". ")}`,
    css: "",
    body: panelDefs(t) + panel(t, 0, 0, WIDTH, height) + out,
  })
}
