import type { Theme } from "./theme.ts"

export const WIDTH = 830

export const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
export const SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif"

/** Mono advance width as a fraction of the font size; used to size chips and pin labels with textLength. */
export const MONO_ADV = 0.6

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Rounds to `digits` decimals (default one), drops trailing zeros. */
export function n(x: number, digits = 1): string {
  const k = 10 ** digits
  return String(Math.round(x * k) / k)
}

export function sec(x: number): string {
  return `${Math.round(x * 1000) / 1000}s`
}

/** Keyframes and utility classes shared by every section. Final state is always the element's natural state. */
export const BASE_CSS = `
@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes flow{to{stroke-dashoffset:-12}}
@keyframes pulse{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes ring{0%{transform:scale(.7);opacity:.6}100%{transform:scale(2.4);opacity:0}}
@keyframes blink{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes halo{0%{transform:scale(1);opacity:.9}100%{transform:scale(2.2);opacity:0}}
@keyframes reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes line{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes packet{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}
.rise{animation:rise var(--r,.6s) cubic-bezier(.2,.7,.2,1) var(--d,0s) both}
.fade{animation:fade var(--r,.6s) ease-out var(--d,0s) both}
.line{transform-box:fill-box;transform-origin:0 50%;animation:line 1.1s cubic-bezier(.2,.7,.2,1) var(--d,0s) both}
.reveal{animation:reveal 2.4s ease-out .3s both}
.packet{animation:packet 2.6s ease-in-out var(--p,0s) infinite}
.grow{transform-box:fill-box;transform-origin:50% 100%;animation:grow .8s cubic-bezier(.2,.7,.2,1) var(--d,0s) both}
.pulse{animation:pulse 2.6s ease-in-out var(--p,0s) infinite}
.blink{animation:blink 1.6s ease-in-out var(--p,0s) infinite}
.ring{animation:ring 2.8s linear var(--p,0s) infinite}
.halo{animation:halo 2.4s linear var(--p,0s) infinite}
.sans{font-family:${SANS};letter-spacing:0}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`

/** Inline custom properties read by `.rise`, `.fade` and `.line`: start delay and (optionally) duration. */
export function delay(s: number, duration?: number): string {
  return `style="--d:${sec(s)}${duration === undefined ? "" : `;--r:${sec(duration)}`}"`
}

export function svgDoc(opts: {
  height: number
  label: string
  css: string
  body: string
  width?: number
  /** Replaces the shared stylesheet, for files that use only a few of its rules. */
  base?: string
}): string {
  const { height, label, css, body, width = WIDTH, base = BASE_CSS } = opts
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="${MONO}" font-size="10" letter-spacing=".06em" ${label ? `role="img" aria-label="${esc(label)}"` : `aria-hidden="true"`}>\n` +
    `${label ? `<title>${esc(label)}</title>\n` : ""}<style>${base}${css}</style>\n${body}\n</svg>\n`
  )
}

/** Surface gradient shared by every panel of a file (bounding-box units, so one definition fits all). */
export function panelDefs(t: Theme): string {
  return `<defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.panelTop}"/><stop offset="1" stop-color="${t.panelBot}"/></linearGradient></defs>`
}

/** Mockup surface: vertical gradient, 1px line, 14px radius and a faint top highlight in dark mode. Needs `panelDefs`. */
export function panel(t: Theme, x: number, y: number, w: number, h: number): string {
  let out = `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(w - 1)}" height="${n(h - 1)}" rx="14" fill="url(#pg)" stroke="${t.border}"/>`
  if (t.id === "dark")
    out += `<line x1="${n(x + 14)}" y1="${n(y + 1.5)}" x2="${n(x + w - 14)}" y2="${n(y + 1.5)}" stroke="#fff" stroke-opacity=".05"/>`
  return out
}
