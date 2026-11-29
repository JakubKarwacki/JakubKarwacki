import { esc, n, delay, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"
import type { IndexGroup, IndexRow, ProfileData } from "./types.ts"

const GROUP_H = 34
const ROW_H = 60
const PAD = 18
const X_NUM = PAD
const X_NAME = 60
const X_DESC = 216
const X_STACK = 628
const WRAP = 54

/** Greedy word wrap on a character budget; the description column is sized for it with margin. */
export function wrap(text: string, max = WRAP): string[] {
  const lines: string[] = []
  let cur = ""
  for (const word of text.split(" ")) {
    if (cur && cur.length + 1 + word.length > max) {
      lines.push(cur)
      cur = word
    } else cur = cur ? `${cur} ${word}` : word
  }
  if (cur) lines.push(cur)
  return lines
}

type Slice = { key: string; y: number; h: number; inner: string; label: string; href?: string }

function slices(t: Theme, groups: IndexGroup[]): Slice[] {
  const out: Slice[] = []
  let y = 0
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
      out.push({ key: `r${r.n}`, y, h: ROW_H, label: r.name, href: r.href, inner: row(t, r) })
      y += ROW_H
    }
  }
  return out
}

function row(t: Theme, r: IndexRow): string {
  const base = 25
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
    `<text class="sans" x="${WIDTH - PAD - 10}" y="${base}" font-size="13" fill="${t.muted}" aria-hidden="true">↗</text>`
  )
}

/** One SVG per row; stacked they form the mockup's index panel (each slice paints its own part of the border). */
export function buildIndex(t: Theme, d: ProfileData): [string, string][] {
  const list = slices(t, d.index)
  const total = list.reduce((s, x) => s + x.h, 0)
  return list.map((s, i) => {
    const body =
      `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="${-s.y}" x2="0" y2="${total - s.y}"><stop offset="0" stop-color="${t.panelTop}"/><stop offset="1" stop-color="${t.panelBot}"/></linearGradient>` +
      `<clipPath id="k"><rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14"/></clipPath></defs>` +
      `<g class="fade" ${delay(0.05 + i * 0.04)}><g clip-path="url(#k)">` +
      `<rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14" fill="url(#g)"/>` +
      s.inner +
      `</g><rect x=".5" y="${n(0.5 - s.y)}" width="${WIDTH - 1}" height="${total - 1}" rx="14" fill="none" stroke="${t.border}"/></g>`
    return [
      `index-${s.key}`,
      svgDoc({
        height: s.h,
        label: s.href
          ? `${s.label}: ${d.index.flatMap((g) => g.rows).find((r) => r.name === s.label)?.desc}`
          : s.label,
        css: "",
        body,
      }),
    ]
  })
}

export function indexSlices(
  t: Theme,
  d: ProfileData,
): { key: string; href?: string; label: string }[] {
  return slices(t, d.index).map(({ key, href, label }) => ({ key, href, label }))
}
