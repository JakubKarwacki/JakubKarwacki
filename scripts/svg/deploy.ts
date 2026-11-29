import { esc, MONO_ADV, n, delay, panel, panelDefs, svgDoc, WIDTH } from "./common.ts"
import type { Theme } from "./theme.ts"
import type { DeployNode, ProfileData } from "./types.ts"

const PAD = 19
const MAP_TOP = 44
const MAP_H = 300
const NODE_H = 30
export const DEPLOY_HEIGHT = MAP_TOP + MAP_H + 19

const mapW = WIDTH - 2 * PAD
const px = (pct: number) => PAD + (pct / 100) * mapW
const py = (pct: number) => MAP_TOP + (pct / 100) * MAP_H

function node(t: Theme, nd: DeployNode, i: number): string {
  const x = px(nd.left)
  const w = (nd.width / 100) * mapW
  const cy = py(nd.top)
  const y = cy - NODE_H / 2
  const d = 0.3 + i * 0.07
  const textLen = nd.label.length * 12 * MONO_ADV
  if (nd.kind === "root") {
    return `<g class="fade" ${delay(d)}><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${NODE_H}" rx="10" fill="${t.fg}"/><text x="${n(x + w / 2)}" y="${n(cy + 4)}" text-anchor="middle" font-size="12" letter-spacing="0" fill="${t.ink}" textLength="${n(textLen)}" lengthAdjust="spacingAndGlyphs">${esc(nd.label)}</text></g>`
  }
  const c = t.tok[nd.token ?? "blue"]
  let out = `<g class="fade" ${delay(d)}><rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(w - 1)}" height="${NODE_H - 1}" rx="10" fill="${t.bg3}"/><rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(w - 1)}" height="${NODE_H - 1}" rx="10" fill="${c}" fill-opacity=".07" stroke="${c}" stroke-opacity=".33"/>`
  out += `<circle class="pulse" style="--p:-1.3s" cx="${n(x + 14)}" cy="${n(cy)}" r="3" fill="${c}"/>`
  out += `<text x="${n(x + 26)}" y="${n(cy + 4)}" font-size="12" letter-spacing="0" fill="${t.fg}" textLength="${n(textLen)}" lengthAdjust="spacingAndGlyphs">${esc(nd.label)}</text>`
  if (nd.note) {
    const noteLen = nd.note.length * 11 * MONO_ADV
    out += `<text x="${n(x + w - 11)}" y="${n(cy + 4)}" text-anchor="end" font-size="11" letter-spacing="0" fill="${t.muted}" textLength="${n(noteLen)}" lengthAdjust="spacingAndGlyphs">${esc(nd.note)}</text>`
  }
  return out + "</g>"
}

/** Accessible summary derived from the nodes: products belong to the domain that shares their colour token. */
export function deployLabel(d: ProfileData): string {
  const root = d.deploy.nodes.find((x) => x.kind === "root")?.label ?? ""
  const parts = d.deploy.nodes
    .filter((x) => x.kind === "domain")
    .map((dom) => {
      const kids = d.deploy.nodes
        .filter((x) => x.kind === "product" && x.token === dom.token)
        .map((x) => (x.note ? `${x.label}, ${x.note.replace(" · ", " and ")}` : x.label))
      return `${dom.label} (${kids.join(", ")})`
    })
  return `Deploy map: ${root} routes to ${parts.join(", ")}`
}

/** Mockup phases of the travelling packets: edge 0 starts at 0, the others are spread evenly over the 2.6 s loop. */
export function packetPhase(i: number): number {
  return i === 0 ? 0 : -Math.round((2.23 - 0.37 * (i - 1)) * 100) / 100
}

export function buildDeploy(t: Theme, d: ProfileData): string {
  const css = `.edge{stroke-dasharray:3 3;animation:flow 1.4s linear infinite}\n`
  let edges = ""
  let packets = ""
  for (const [i, e] of d.deploy.edges.entries()) {
    const [x0, y0, a, b, c, dd, x1, y1] = e.curve as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ]
    const p = (x: number, y: number) => `${n(px(x))} ${n(py(y))}`
    const path = `M${p(x0, y0)}C${p(a, b)},${p(c, dd)},${p(x1, y1)}`
    edges += `<path class="edge" d="${path}" fill="none" stroke="${t.tok[e.token]}" stroke-opacity=".7"/>`
    packets += `<path class="packet" style="--p:${packetPhase(i)}s" d="${path}" pathLength="100" fill="none" stroke="${t.tok[e.token]}" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 96"/>`
  }
  let out = panelDefs(t) + panel(t, 0, 0, WIDTH, DEPLOY_HEIGHT)
  out += `<text x="${PAD}" y="30" fill="${t.muted}">${esc(d.deploy.caption[0])}</text>`
  out += `<text x="${WIDTH - PAD}" y="30" text-anchor="end" fill="${t.muted}">${esc(d.deploy.caption[1])}</text>`
  out += `<g class="fade" ${delay(0.2, 1.2)}>${edges}</g>`
  out += packets
  out += d.deploy.nodes.map((nd, i) => node(t, nd, i)).join("")
  return svgDoc({
    height: DEPLOY_HEIGHT,
    label: deployLabel(d),
    css,
    body: `<g class="rise" ${delay(0.1, 0.7)}>${out}</g>`,
  })
}
