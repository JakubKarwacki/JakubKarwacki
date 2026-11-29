import { esc, n, delay, panel, panelDefs, sec, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"
import type { ProfileData } from "./types.ts"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const WEEKS = 53
const PAD = 18

function level(count: number): number {
  return count === 0 ? 0 : count < 30 ? 1 : count < 90 ? 2 : count < 205 ? 3 : 4
}

function fmt(count: number): string {
  return count.toLocaleString("en-US")
}

function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  return `${MONTHS[d.getUTCMonth()]!.toUpperCase()} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}

function heatmap(t: Theme, d: ProfileData, h: number): string {
  const gx = PAD + 30
  const gy = 62
  const pitch = (WIDTH - PAD - gx) / WEEKS
  const cell = pitch - 3
  const t0 = Date.UTC(+d.start.slice(0, 4), +d.start.slice(5, 7) - 1, +d.start.slice(8, 10))
  const peakIndex = d.days.indexOf(d.stats.peak)
  const lastIndex = d.days.length - 1
  let out = panel(t, 0, 0, WIDTH, h)
  out += `<text x="${PAD}" y="30" fill="${t.muted}">ACTIVITY MAP · 53 WEEKS</text>`
  out += `<text x="${WIDTH - PAD}" y="30" text-anchor="end" fill="${t.muted}"><tspan fill="${t.fg}">${fmt(d.stats.total)}</tspan> · ${longDate(d.start)} → ${longDate(d.end)}</text>`
  // month labels at the first column of each month that spans at least 3 weeks
  let prev = -1
  let startCol = 0
  const spans: [string, number, number][] = []
  for (let w = 0; w < WEEKS; w++) {
    const m = new Date(t0 + w * 7 * 86400000).getUTCMonth()
    if (m !== prev) {
      if (prev !== -1) spans.push([MONTHS[prev]!, startCol, w - startCol])
      prev = m
      startCol = w
    }
  }
  spans.push([MONTHS[prev]!, startCol, WEEKS - startCol])
  for (const [label, col, len] of spans) {
    if (len >= 3)
      out += `<text x="${n(gx + col * pitch)}" y="52" font-size="9" fill="${t.subtle}">${label}</text>`
  }
  for (const [row, label] of [
    [1, "M"],
    [3, "W"],
    [5, "F"],
  ] as const) {
    out += `<text x="${PAD}" y="${n(gy + row * pitch + cell - 1.5)}" font-size="9" fill="${t.subtle}">${label}</text>`
  }
  for (let w = 0; w < WEEKS; w++) {
    let col = ""
    for (let r = 0; r < 7; r++) {
      const i = w * 7 + r
      const count = d.days[i]
      if (count === undefined) continue
      const cls = i === lastIndex ? ` class="blink" style="--p:${sec(1.8)}"` : ""
      col += `<rect${cls} x="${n(gx + w * pitch)}" y="${n(gy + r * pitch)}" width="${n(cell)}" height="${n(cell)}" rx="3" fill="${t.ramp[level(count)]}"/>`
    }
    out += `<g class="fade" ${delay(0.05 + w * 0.03)}>${col}</g>`
  }
  if (peakIndex >= 0) {
    const cx = gx + Math.floor(peakIndex / 7) * pitch + cell / 2
    const cy = gy + (peakIndex % 7) * pitch + cell / 2
    out += `<g class="fade" ${delay(1.2)}><rect x="${n(cx - cell / 2 - 1.5)}" y="${n(cy - cell / 2 - 1.5)}" width="${n(cell + 3)}" height="${n(cell + 3)}" rx="4" fill="none" stroke="${t.fg}" stroke-opacity=".9"/>`
    out += `<rect class="halo" style="--p:1.2s;transform-origin:${n(cx)}px ${n(cy)}px" x="${n(cx - cell / 2 - 1.5)}" y="${n(cy - cell / 2 - 1.5)}" width="${n(cell + 3)}" height="${n(cell + 3)}" rx="4" fill="none" stroke="${t.fg}" stroke-width="1.5"/></g>`
  }
  const ly = h - 18
  out += `<text x="${PAD}" y="${ly}" fill="${t.muted}">PEAK <tspan fill="${t.fg}">${d.stats.peak}</tspan> · ${d.stats.peakLabel.toUpperCase()}   ·   STREAK <tspan fill="${t.fg}">${d.stats.streakDays} d</tspan> · ${d.stats.streakLabel.toUpperCase()}</text>`
  const legendEnd = WIDTH - PAD
  out += `<text x="${legendEnd - 5 * 14 - 34}" y="${ly}" text-anchor="end" fill="${t.muted}">LESS</text>`
  t.ramp.forEach((c, k) => {
    out += `<rect x="${legendEnd - 34 - (5 - k) * 14 + 4}" y="${ly - 9}" width="10" height="10" rx="3" fill="${c}"/>`
  })
  out += `<text x="${legendEnd}" y="${ly}" text-anchor="end" fill="${t.muted}">MORE</text>`
  return `<g class="rise" ${delay(0)}>${out}</g>`
}

function cumulative(
  t: Theme,
  d: ProfileData,
  x0: number,
  y0: number,
  w: number,
  h: number,
): string {
  const cx0 = x0 + PAD
  const cw = w - 2 * PAD
  const top = y0 + 48
  const ch = 110
  const px = (x: number) => cx0 + (x / 100) * cw
  const py = (y: number) => top + (y / 100) * ch
  const pts = d.cumulative.points
  const line = pts.map(([x, y], k) => `${k ? "L" : "M"}${n(px(x))} ${n(py(y))}`).join("")
  const first = pts[0]!
  const last = pts[pts.length - 1]!
  const area = `${line}L${n(px(last[0]))} ${n(top + ch)}L${n(px(first[0]))} ${n(top + ch)}Z`
  const ex = px(last[0])
  const ey = py(last[1])
  const badgeW = 47
  const badgeX = cx0 + cw * 0.9 - badgeW
  const badgeY = top + ch * 0.26
  let out = panel(t, x0, y0, w, h)
  out += `<text x="${x0 + PAD}" y="${y0 + 30}" fill="${t.muted}">CUMULATIVE · 12 MO</text>`
  out += `<text x="${x0 + w - PAD}" y="${y0 + 30}" text-anchor="end" fill="${t.muted}">${longDate(d.end)}</text>`
  out += `<line x1="${n(px(d.cumulative.markerX))}" y1="${top}" x2="${n(px(d.cumulative.markerX))}" y2="${top + ch}" stroke="${t.line2}" stroke-dasharray="3 3"/>`
  out += `<line x1="${cx0}" y1="${top + ch}" x2="${cx0 + cw}" y2="${top + ch}" stroke="${t.faint}"/>`
  out += `<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.tok.blue}" stop-opacity=".22"/><stop offset="1" stop-color="${t.tok.blue}" stop-opacity="0"/></linearGradient></defs>`
  out += `<path class="fade" style="--d:1.6s" d="${area}" fill="url(#a)"/>`
  out += `<path class="draw" pathLength="1" d="${line}" fill="none" stroke="${t.fg}" stroke-width="1.5" stroke-linejoin="round"/>`
  out += `<g class="fade" style="--d:2.4s"><circle class="ring" style="--p:2.4s;transform-origin:${n(ex)}px ${n(ey)}px" cx="${n(ex)}" cy="${n(ey)}" r="7" fill="none" stroke="${t.fg}"/>`
  out += `<circle cx="${n(ex)}" cy="${n(ey)}" r="4" fill="${t.ink}" stroke="${t.fg}" stroke-width="2"/>`
  out += `<rect x="${n(badgeX)}" y="${n(badgeY)}" width="${badgeW}" height="18" rx="3" fill="${t.fg}"/><text x="${n(badgeX + badgeW / 2)}" y="${n(badgeY + 12.5)}" text-anchor="middle" font-size="11" letter-spacing="0" fill="${t.ink}">${esc(d.cumulative.endLabel)}</text></g>`
  out += `<text class="sans" x="${x0 + PAD}" y="${y0 + h - 18}" font-size="13" fill="${t.fg}">Busiest day ${d.stats.peak} · longest streak ${d.stats.streakDays} days</text>`
  return `<g class="rise" ${delay(0.1)}>${out}</g>`
}

function bars(t: Theme, d: ProfileData, x0: number, y0: number, w: number, h: number): string {
  const cx0 = x0 + PAD
  const cw = w - 2 * PAD
  const top = y0 + 48
  const ch = 110
  const last30 = d.days.slice(-30)
  const gap = 3
  const bw = (cw - gap * (last30.length - 1)) / last30.length
  let out = panel(t, x0, y0, w, h)
  out += `<text x="${x0 + PAD}" y="${y0 + 30}" fill="${t.muted}">LAST 30 DAYS</text>`
  out += `<text x="${x0 + w - PAD}" y="${y0 + 30}" text-anchor="end" fill="${t.muted}">${longDate(d.end)}</text>`
  last30.forEach((count, i) => {
    const bh = Math.max(2, Math.round((count / d.stats.peak) * 100)) * (ch / 100)
    const fill = count >= 205 ? t.fg : count >= 65 ? t.subtle : t.line3
    const extra =
      i === last30.length - 1
        ? `;animation:grow .8s cubic-bezier(.2,.7,.2,1) ${sec(0.4 + i * 0.025)} both,blink 1.6s ease-in-out 1.8s infinite`
        : ""
    out += `<rect class="grow" style="--d:${sec(0.3 + i * 0.025)}${extra}" x="${n(cx0 + i * (bw + gap))}" y="${n(top + ch - bh)}" width="${n(bw)}" height="${n(bh)}" fill="${fill}"/>`
  })
  out += `<line x1="${cx0}" y1="${top + ch}" x2="${cx0 + cw}" y2="${top + ch}" stroke="${t.line2}"/>`
  out += `<text class="sans" x="${x0 + PAD}" y="${y0 + h - 18}" font-size="13" fill="${t.fg}">Peak ${d.stats.peak} · ${d.stats.peakLabel}</text>`
  return `<g class="rise" ${delay(0.2)}>${out}</g>`
}

export function buildActivity(t: Theme, d: ProfileData): string {
  const h1 = 206
  const gap = 12
  const h2 = 196
  const w2 = (WIDTH - gap) / 2
  const y2 = h1 + gap
  const css = `.draw{stroke-dasharray:1;animation:draw 2.4s ease-out .3s both}\n`
  const body = [
    panelDefs(t),
    heatmap(t, d, h1),
    cumulative(t, d, 0, y2, w2, h2),
    bars(t, d, w2 + gap, y2, w2, h2),
  ].join("\n")
  return svgDoc({
    height: y2 + h2,
    label: `Activity: ${fmt(d.stats.total)} contributions between Nov 23, 2025 and Nov 26, 2026; busiest day ${d.stats.peakLabel} with ${d.stats.peak}; longest streak ${d.stats.streakDays} days (${d.stats.streakLabel}); cumulative chart and last 30 days`,
    css,
    body,
  })
}
