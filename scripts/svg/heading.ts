import { esc, n, WIDTH, svgDoc, delay } from "./common.ts"
import type { Theme, Token } from "./theme.ts"

export const HEADING_H = 34

export interface HeadingSpec {
  id: string
  num: string
  title: string
  token: Token
}

export const HEADINGS: HeadingSpec[] = [
  { id: "activity", num: "01", title: "Activity", token: "blue" },
  { id: "deploy", num: "02", title: "Deploy map", token: "purple" },
  { id: "index", num: "03", title: "Index", token: "green" },
  { id: "stack", num: "04", title: "Stack", token: "yellow" },
]

/** Section label of the mockup: coloured number, uppercase mono title and a hairline to the right edge. */
export function buildHeading(t: Theme, h: HeadingSpec): string {
  const title = h.title.toUpperCase()
  const y = 22
  const adv = 11 * 0.6 + 11 * 0.08
  const numW = h.num.length * adv
  const tx = numW + 12
  const titleW = title.length * adv
  const body =
    `<g class="rise" ${delay(0)}>` +
    `<text x="0" y="${y}" font-size="11" letter-spacing=".08em" fill="${t.tok[h.token]}" textLength="${n(numW - 0.9)}" lengthAdjust="spacing">${h.num}</text>` +
    `<text x="${n(tx)}" y="${y}" font-size="11" letter-spacing=".08em" fill="${t.muted}" textLength="${n(titleW - 0.9)}" lengthAdjust="spacing">${esc(title)}</text>` +
    `<line x1="${n(tx + titleW + 12)}" y1="${y - 4.5}" x2="${WIDTH}" y2="${y - 4.5}" stroke="${t.faint}"/>` +
    `</g>`
  return svgDoc({
    height: HEADING_H,
    label: `${h.num} ${h.title}`,
    css: "",
    body,
  })
}
