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

/** One piece of the map. Tiles with a `node` are links; the rest only carry lines and surface. */
export interface DeployTile {
  key: string
  x: number
  y: number
  w: number
  h: number
  node?: DeployNode
  label: string
}

const TILE_PAD_X = 6
const TILE_PAD_Y = 3
/**
 * A row of images is a line box, which is never shorter than the line height (24 px on GitHub), so thinner rows
 * would open a gap. Rows must stay at least this tall (the Index group rows are the same 32 px).
 */
export const MIN_TILE_ROW = 32

/**
 * Cuts the map into rows of tiles on whole pixels so that the images stack without seams. Every node gets a tile
 * just around it (its hit area); the space between and around them is plain, unlinked tiles. Rows are listed
 * top to bottom, tiles left to right. GitHub strips `<map>` and ignores links inside an `<img>`, so each tile
 * is its own image wrapped in its own `<a>`.
 */
export function deployTiles(d: ProfileData): DeployTile[][] {
  const boxes = d.deploy.nodes
    .map((nd) => {
      const x = px(nd.left)
      const cy = py(nd.top)
      return {
        nd,
        x0: Math.max(0, Math.floor(x) - TILE_PAD_X),
        x1: Math.min(WIDTH, Math.ceil(x + (nd.width / 100) * mapW) + TILE_PAD_X),
        y0: Math.max(0, Math.floor(cy - NODE_H / 2) - TILE_PAD_Y),
        y1: Math.min(DEPLOY_HEIGHT, Math.ceil(cy + NODE_H / 2) + TILE_PAD_Y),
      }
    })
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
  const clusters: { y0: number; y1: number; items: typeof boxes }[] = []
  for (const b of boxes) {
    const last = clusters.at(-1)
    if (last && b.y0 < last.y1) {
      last.y1 = Math.max(last.y1, b.y1)
      last.items.push(b)
    } else clusters.push({ y0: b.y0, y1: b.y1, items: [b] })
  }
  // a gap between two linked rows that would make a too-thin plain row is shared by its neighbours instead
  for (const [i, c] of clusters.entries()) {
    const next = clusters[i + 1]
    if (next && next.y0 - c.y1 > 0 && next.y0 - c.y1 < MIN_TILE_ROW) {
      const mid = Math.floor((c.y1 + next.y0) / 2)
      c.y1 = mid
      next.y0 = mid
    }
  }
  const summary = deployLabel(d)
  const rows: DeployTile[][] = []
  const addRow = (y: number, h: number, items: typeof boxes) => {
    const r = rows.length
    const tiles: DeployTile[] = []
    let x = 0
    const plain = (x1: number) => {
      if (x1 > x)
        tiles.push({
          key: `deploy-${r}-${tiles.length}`,
          x,
          y,
          w: x1 - x,
          h,
          label: rows.length === 0 && tiles.length === 0 ? summary : "Deploy map: route lines",
        })
      x = Math.max(x, x1)
    }
    for (const it of [...items].sort((a, b) => a.x0 - b.x0)) {
      if (it.x0 < x) throw new Error(`deploy tiles overlap at ${it.nd.id}`)
      plain(it.x0)
      tiles.push({
        key: `deploy-${r}-${tiles.length}`,
        x,
        y,
        w: it.x1 - it.x0,
        h,
        node: it.nd,
        label: it.nd.href
          ? `${it.nd.label}: ${it.nd.href.replace(/^https?:\/\//, "")}`
          : it.nd.label,
      })
      x = it.x1
    }
    plain(WIDTH)
    rows.push(tiles)
  }
  let y = 0
  for (const c of clusters) {
    if (c.y0 > y) addRow(y, c.y0 - y, [])
    addRow(c.y0, c.y1 - c.y0, c.items)
    y = c.y1
  }
  if (y < DEPLOY_HEIGHT) addRow(y, DEPLOY_HEIGHT - y, [])
  return rows
}

function scene(t: Theme, d: ProfileData): string {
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
  return `<g class="rise" ${delay(0.1, 0.7)}>${out}</g>`
}

/**
 * One SVG per tile, each showing its window of the same scene (so stacked they equal the whole map and the
 * packets, which start together, travel across the joints).
 */
export function buildDeploy(t: Theme, d: ProfileData): [string, string][] {
  const css = `.edge{stroke-dasharray:3 3;animation:flow 1.4s linear infinite}\n`
  const body = scene(t, d)
  return deployTiles(d)
    .flat()
    .map((tile) => [
      tile.key,
      svgDoc({
        height: tile.h,
        width: tile.w,
        label: tile.label,
        css,
        body: `<g transform="translate(${-tile.x} ${-tile.y})">${body}</g>`,
      }),
    ])
}
