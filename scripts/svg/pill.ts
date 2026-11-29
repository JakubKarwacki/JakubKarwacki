import { delay, esc, n, svgDoc } from "./common.ts"
import type { Token, Theme } from "./theme.ts"
import type { ProfileData } from "./types.ts"

export const PILL_H = 28
/** Transparent margin around the pill so inline neighbours get the mockup's 8px gap. */
const MX = 2
const MY = 4
const FONT = "Verdana, Geneva, 'DejaVu Sans', sans-serif"
const PAD = 10
/** Extra transparent height under the last pill row: 8 px gap to the mockup's paragraph below, minus the p margin GitHub adds. */
const ROW_TAIL = 12
const SPACING = 1

/**
 * Noto Sans Bold advance widths in 1/1000 em (the face a Linux browser substitutes for the mockup's Verdana).
 * Only used to size the pill; `textLength` makes every viewer's font fit the same box.
 */
const ADV: Record<string, number> = {
  A: 692,
  B: 665,
  C: 642,
  D: 732,
  E: 560,
  F: 549,
  G: 724,
  H: 765,
  I: 389,
  J: 331,
  K: 664,
  L: 559,
  M: 943,
  N: 813,
  O: 791,
  P: 621,
  Q: 791,
  R: 656,
  S: 551,
  T: 577,
  U: 756,
  V: 650,
  W: 967,
  X: 670,
  Y: 626,
  Z: 579,
  " ": 260,
  ".": 281,
  "-": 320,
  "@": 898,
  "/": 415,
  ",": 285,
  "·": 281,
  _: 411,
  ":": 281,
  "+": 572,
  "&": 750,
}

function textWidth(text: string, size = 10): number {
  let w = 0
  for (const ch of text) w += ((ADV[ch] ?? (/\d/.test(ch) ? 572 : 600)) / 1000) * size + SPACING
  return w
}

export interface PillSpec {
  id: string
  label: string
  value: string
  href?: string
  tone?: Token
  /** Pill row in the README: 0 = links, 1 = stats (the last row carries the gap to the paragraph below). */
  row: 0 | 1
}

export function pillSpecs(d: ProfileData): PillSpec[] {
  const s = d.stats
  return [
    ...d.links.map((l) => ({
      id: l.id,
      label: l.label,
      value: l.value,
      href: l.href,
      row: 0 as const,
    })),
    {
      id: "contributions",
      label: "Contributions",
      value: `${s.total.toLocaleString("en-US")} / yr`,
      tone: "blue" as const,
      row: 1 as const,
    },
    {
      id: "best-day",
      label: "Best day",
      value: String(s.peak),
      tone: "purple" as const,
      row: 1 as const,
    },
    {
      id: "streak",
      label: "Longest streak",
      value: `${s.streakDays} days`,
      tone: "green" as const,
      row: 1 as const,
    },
    {
      id: "award",
      label: d.award.label,
      value: d.award.value,
      href: d.award.href,
      tone: "yellow" as const,
      row: 1 as const,
    },
  ]
}

function seg(x: number, w: number, text: string, fill: string, color: string, extra = "") {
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
    valueSeg = seg(MX + w1, w2, value, c, c, ` fill-opacity=".15"`).replace(
      /(<rect[^>]*\/>)/,
      `$1<rect x="${n(MX + w1 + 0.5)}" y="${MY + 0.5}" width="${n(w2 - 1)}" height="${PILL_H - 1}" fill="none" stroke="${c}" stroke-opacity=".33"/>`,
    )
  } else valueSeg = seg(MX + w1, w2, value, t.fg, t.ink)
  const body =
    `<defs><clipPath id="c"><rect x="${MX}" y="${MY}" width="${w}" height="${PILL_H}" rx="8"/></clipPath></defs>` +
    `<g class="rise" ${delay(0.25 + index * 0.05)}><g clip-path="url(#c)">` +
    seg(MX, w1, label, t.bg4, t.fg) +
    valueSeg +
    `</g></g>`
  return svgDoc({
    width,
    height: PILL_H + 2 * MY + (p.row === 1 ? ROW_TAIL : 0),
    label: `${p.label}: ${p.value}`,
    css: `.pl{font-family:${FONT};font-size:10px;font-weight:700;letter-spacing:0}\n`,
    body,
  })
}
