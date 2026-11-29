import { esc, n, WIDTH, svgDoc, delay } from "./common.ts"
import type { Theme, Token } from "./theme.ts"

/** Label line box in the mockup is 11 px; the svg is 27 px so that GitHub's h3 margins reproduce the mockup's spacing. */
export const HEADING_H = 27

export interface HeadingSpec {
  id: string
  num: string
  title: string
  token: Token
  /** Mockup timings: the label rises at `rise`, its hairline grows 0.15 s later. */
  rise: number
  /** Extra height above the label: the mockup's 56 px (40 px for the first) section margin minus the 24 px GitHub adds. */
  gap: number
}

export const HEADINGS: HeadingSpec[] = [
  { id: "activity", num: "01", title: "Activity", token: "blue", rise: 0.6, gap: 0 },
  { id: "deploy", num: "02", title: "Deploy map", token: "purple", rise: 0.7, gap: 16 },
  { id: "index", num: "03", title: "Index", token: "green", rise: 0.8, gap: 16 },
  { id: "stack", num: "04", title: "Stack", token: "yellow", rise: 0.9, gap: 16 },
]

/** Section label of the mockup: coloured number, uppercase mono title and a hairline to the right edge. */
export function buildHeading(t: Theme, h: HeadingSpec): string {
  const title = h.title.toUpperCase()
  const y = 26 + h.gap
  const adv = 11 * 0.6 + 11 * 0.08
  const numW = h.num.length * adv
  const tx = numW + 13
  const titleW = title.length * adv
  const body =
    `<g class="rise" ${delay(h.rise)}>` +
    `<text x="1" y="${y}" font-size="11" letter-spacing=".08em" fill="${t.tok[h.token]}" textLength="${n(numW - 0.9)}" lengthAdjust="spacing">${h.num}</text>` +
    `<text x="${n(tx)}" y="${y}" font-size="11" letter-spacing=".08em" fill="${t.muted}" textLength="${n(titleW - 0.9)}" lengthAdjust="spacing">${esc(title)}</text>` +
    `<rect class="line" ${delay(h.rise + 0.15)} x="${n(tx + titleW + 12)}" y="${y - 5}" width="${n(WIDTH - tx - titleW - 12)}" height="1" fill="${t.faint}"/>` +
    `</g>`
  return svgDoc({
    height: HEADING_H + h.gap,
    label: `${h.num} ${h.title}`,
    css: "",
    body,
  })
}
