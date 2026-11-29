import { esc, n, sec, svgDoc } from "./common.ts"
import type { Token, Theme } from "./theme.ts"
import type { ProfileData } from "./types.ts"

export const PILL_H = 28
/** Transparent margin around the pill so inline neighbours get the mockup's 8px gap. */
const MX = 2
const MY = 4
const FONT = "Verdana, Geneva, 'DejaVu Sans', sans-serif"
const PAD = 10
const SPACING = 1

/** Verdana Bold advance widths in 1/1000 em; used only to size the pill, `textLength` fixes the rest. */
const ADV: Record<string, number> = {
  A: 776,
  B: 762,
  C: 724,
  D: 830,
  E: 683,
  F: 683,
  G: 821,
  H: 837,
  I: 546,
  J: 545,
  K: 777,
  L: 637,
  M: 947,
  N: 846,
  O: 850,
  P: 732,
  Q: 850,
  R: 782,
  S: 710,
  T: 682,
  U: 812,
  V: 763,
  W: 1128,
  X: 764,
  Y: 737,
  Z: 692,
  " ": 342,
  ".": 380,
  "-": 480,
  "@": 1011,
  "/": 592,
  ",": 380,
  "·": 380,
  _: 500,
}

function textWidth(text: string, size = 10): number {
  let w = 0
  for (const ch of text) w += ((ADV[ch] ?? (/\d/.test(ch) ? 716 : 700)) / 1000) * size + SPACING
  return w
}

export interface PillSpec {
  id: string
  label: string
  value: string
  href?: string
  tone?: Token
}

export function pillSpecs(d: ProfileData): PillSpec[] {
  const s = d.stats
  return [
    ...d.links.map((l) => ({ id: l.id, label: l.label, value: l.value, href: l.href })),
    {
      id: "contributions",
      label: "Contributions",
      value: `${s.total.toLocaleString("en-US")} / yr`,
      tone: "blue" as const,
    },
    { id: "best-day", label: "Best day", value: String(s.peak), tone: "purple" as const },
    {
      id: "streak",
      label: "Longest streak",
      value: `${s.streakDays} days`,
      tone: "green" as const,
    },
    {
      id: "award",
      label: d.award.label,
      value: d.award.value,
      href: d.award.href,
      tone: "yellow" as const,
    },
  ]
}

function seg(
  t: Theme,
  x: number,
  w: number,
  text: string,
  fill: string,
  color: string,
  extra = "",
) {
  const tw = textWidth(text)
  return (
    `<rect x="${n(x)}" y="${MY}" width="${n(w)}" height="${PILL_H}" fill="${fill}"${extra}/>` +
    `<text class="pl" x="${n(x + PAD)}" y="${MY + 17.5}" fill="${color}" textLength="${n(tw - SPACING)}" lengthAdjust="spacing">${esc(text)}</text>`
  )
}

export function buildPill(t: Theme, p: PillSpec, index: number): string {
  const label = p.label.toUpperCase()
  const value = p.value.toUpperCase()
  const w1 = Math.ceil(textWidth(label) - SPACING) + 2 * PAD
  const w2 = Math.ceil(textWidth(value) - SPACING) + 2 * PAD
  const w = w1 + w2
  const width = w + 2 * MX
  let valueSeg: string
  if (p.tone) {
    const c = t.tok[p.tone]
    valueSeg = seg(t, MX + w1, w2, value, c, c, ` fill-opacity=".15"`).replace(
      /(<rect[^>]*\/>)/,
      `$1<rect x="${n(MX + w1 + 0.5)}" y="${MY + 0.5}" width="${n(w2 - 1)}" height="${PILL_H - 1}" fill="none" stroke="${c}" stroke-opacity=".33"/>`,
    )
  } else valueSeg = seg(t, MX + w1, w2, value, t.fg, t.ink)
  const body =
    `<defs><clipPath id="c"><rect x="${MX}" y="${MY}" width="${w}" height="${PILL_H}" rx="8"/></clipPath></defs>` +
    `<g class="rise" style="--d:${sec(0.25 + index * 0.05)}"><g clip-path="url(#c)">` +
    seg(t, MX, w1, label, t.bg4, t.fg) +
    valueSeg +
    `</g></g>`
  return svgDoc({
    width,
    height: PILL_H + 2 * MY,
    label: `${p.label}: ${p.value}`,
    css: `.pl{font-family:${FONT};font-size:10px;font-weight:700;letter-spacing:0}\n`,
    body,
  })
}
