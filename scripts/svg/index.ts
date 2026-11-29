import { esc, n, delay, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"
import type { IndexGroup, IndexRow, ProfileData } from "./types.ts"

const GROUP_H = 32
const ROW_H = 65
const PAD = 19
const X_NUM = PAD
const X_NAME = 61
const X_DESC = 275
const X_STACK = 633

/** Noto Sans Regular advances in 1/1000 em for U+0020..U+007E (the sans face the mockup renders with). */
const SANS_ADV = [
  260, 269, 408, 646, 572, 831, 732, 225, 300, 300, 551, 572, 268, 322, 268, 372, 572, 572, 572,
  572, 572, 572, 572, 572, 572, 572, 268, 268, 572, 572, 572, 434, 899, 639, 650, 632, 730, 556,
  519, 728, 741, 339, 273, 619, 524, 907, 760, 781, 605, 781, 622, 549, 556, 731, 600, 930, 586,
  566, 572, 329, 372, 329, 572, 444, 281, 561, 615, 480, 615, 564, 344, 615, 618, 258, 258, 534,
  258, 935, 618, 605, 615, 615, 413, 479, 361, 618, 508, 786, 529, 510, 470, 380, 551, 380, 572,
]

/** Width of `text` in px at `size`; characters outside ASCII count as one em-dash-ish 0.9 em. */
export function sansWidth(text: string, size = 13): number {
  let w = 0
  for (const ch of text) {
    const c = ch.charCodeAt(0)
    w += (c >= 32 && c <= 126 ? SANS_ADV[c - 32]! : 900) / 1000
  }
  return w * size
}

/** Width of the mockup's description column (343.8 px). */
const DESC_W = 344

/** Greedy word wrap on measured width; the column is sized like the mockup's description column. */
export function wrap(text: string, max = DESC_W): string[] {
  const lines: string[] = []
  let cur = ""
  for (const word of text.split(" ")) {
    if (cur && sansWidth(`${cur} ${word}`) > max) {
      lines.push(cur)
      cur = word
    } else cur = cur ? `${cur} ${word}` : word
  }
  if (cur) lines.push(cur)
  return lines
}

/** Mockup `jk-rise` delays of the index rows, in row order (the group headers are static). */
const ROW_RISE = [0.15, 0.19, 0.23, 0.31, 0.27, 0.35]

type Slice = {
  key: string
  y: number
  h: number
  inner: string
  label: string
  /** Set for row slices only: the data row it renders and its position among all rows. */
  row?: IndexRow
  rise?: number
}

function slices(t: Theme, groups: IndexGroup[]): Slice[] {
  const out: Slice[] = []
  let y = 0
  let ri = 0
  for (const [gi, g] of groups.entries()) {
    out.push({
      key: `g${gi}`,
      y,
      h: GROUP_H,
      label: g.group,
      inner:
        `<rect x="0" y="0" width="${WIDTH}" height="${GROUP_H}" fill="${t.bg2}"/>` +
        `<line x1="0" y1="${GROUP_H - 0.5}" x2="${WIDTH}" y2="${GROUP_H - 0.5}" stroke="${t.faint}"/>` +
        `<rect x="${PAD}" y="${GROUP_H / 2 - 3.5}" width="6" height="6" rx="2" fill="${t.tok[g.token]}"/>` +
        `<text x="${PAD + 14}" y="${GROUP_H / 2 + 3.5}" fill="${t.muted}" letter-spacing=".08em">${esc(g.group.toUpperCase())}</text>`,
    })
    y += GROUP_H
    for (const r of g.rows) {
      out.push({
        key: `r${r.n}`,
        y,
        h: ROW_H,
        label: r.name,
        row: r,
        rise: ROW_RISE[ri] ?? 0.15 + ri * 0.04,
        inner: row(t, r),
      })
      ri++
      y += ROW_H
    }
  }
  return out
}

function row(t: Theme, r: IndexRow): string {
  const base = 30
  const desc = wrap(r.desc)
    .map(
      (l, i) =>
        `<text class="sans" x="${X_DESC}" y="${n(base + i * 19)}" font-size="13" fill="${t.muted}">${esc(l)}</text>`,
    )
    .join("")
  return (
    `<line x1="0" y1="${ROW_H - 0.5}" x2="${WIDTH}" y2="${ROW_H - 0.5}" stroke="${t.faint}"/>` +
    `<text x="${X_NUM}" y="${base - 1}" fill="${t.muted}" font-size="11">${r.n}</text>` +
    `<text class="sans" x="${X_NAME}" y="${base}" font-size="14" font-weight="600" fill="${t.fg}">${esc(r.name)}</text>` +
    desc +
    `<text x="${X_STACK}" y="${base - 1}" fill="${t.muted}" font-size="11">${esc(r.stack)}</text>` +
    `<text class="sans" x="797" y="${base}" font-size="13" fill="${t.muted}" aria-hidden="true">↗</text>`
  )
}

/** One SVG per row; stacked they form the mockup's index panel (each slice paints its own part of the border). */
export function buildIndex(t: Theme, d: ProfileData): [string, string][] {
  const list = slices(t, d.index)
  const total = list.reduce((s, x) => s + x.h, 0)
  return list.map((s) => {
    const body =
      `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="${-s.y}" x2="0" y2="${total - s.y}"><stop offset="0" stop-color="${t.panelTop}"/><stop offset="1" stop-color="${t.panelBot}"/></linearGradient>` +
      `<clipPath id="k"><rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14"/></clipPath></defs>` +
      `<g clip-path="url(#k)">` +
      `<rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14" fill="url(#g)"/>` +
      (s.rise === undefined ? s.inner : `<g class="rise" ${delay(s.rise, 0.55)}>${s.inner}</g>`) +
      `</g><rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14" fill="none" stroke="${t.border}"/>`
    return [
      `index-${s.key}`,
      svgDoc({
        height: s.h,
        label: s.row ? `${s.row.name}: ${s.row.desc}` : s.label,
        css: "",
        body,
      }),
    ]
  })
}

export function indexSlices(
  t: Theme,
  d: ProfileData,
): { key: string; href?: string; label: string; row?: IndexRow }[] {
  return slices(t, d.index).map(({ key, row, label }) => ({ key, href: row?.href, label, row }))
}
