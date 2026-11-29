export type Token = "blue" | "purple" | "green" | "yellow" | "red" | "cyan"

export interface Theme {
  id: "dark" | "light"
  /** Page background of GitHub in this mode. Used only for contrast maths, never painted. */
  bg: string
  /** Text on top of `fg`-coloured shapes (inverted badges, root node). */
  ink: string
  fg: string
  muted: string
  subtle: string
  border: string
  faint: string
  line2: string
  line3: string
  /** Panel surface gradient, top and bottom. */
  panelTop: string
  panelBot: string
  /** Surface steps of the mockup: bg-2 (group headers), bg-3 (nodes), bg-4 (label segments). */
  bg2: string
  bg3: string
  bg4: string
  /** Header canvas and the faint Nx glyph layer. */
  hdr: string
  word: string
  /** Contribution ramp, level 0..4. */
  ramp: string[]
  tok: Record<Token, string>
  minor: string
  major: string
}

export const DARK: Theme = {
  id: "dark",
  bg: "#0d1117",
  ink: "#0A0A0B",
  fg: "#EDEDED",
  muted: "#8E8E93",
  subtle: "#6E6E73",
  border: "#222225",
  faint: "#1C1C1E",
  line2: "#2E2E31",
  line3: "#3A3A3D",
  panelTop: "#141416",
  panelBot: "#0B0B0C",
  bg2: "#0F0F10",
  bg3: "#141415",
  bg4: "#18181A",
  hdr: "#0A0A0B",
  word: "#18181A",
  ramp: ["#18181B", "#1b3048", "#24507d", "#3a80c4", "#61afef"],
  tok: {
    blue: "#61afef",
    purple: "#c678dd",
    green: "#98c379",
    yellow: "#e5c07b",
    red: "#e06c75",
    cyan: "#56b6c2",
  },
  minor: "#46464C",
  major: "#A1A1A6",
}

export const LIGHT: Theme = {
  id: "light",
  bg: "#ffffff",
  ink: "#ffffff",
  fg: "#1f2328",
  muted: "#59636e",
  subtle: "#818b98",
  border: "#d1d9e0",
  faint: "#e6eaef",
  line2: "#d1d9e0",
  line3: "#d1d9e0",
  panelTop: "#ffffff",
  panelBot: "#f6f8fa",
  bg2: "#f6f8fa",
  bg3: "#f6f8fa",
  bg4: "#eaeef2",
  hdr: "#f6f8fa",
  word: "#e6eaef",
  ramp: ["#e9edf1", "#b6d9f5", "#79b9ee", "#3a8fe0", "#0969da"],
  tok: {
    blue: "#0969da",
    purple: "#8250df",
    green: "#1a7f37",
    yellow: "#9a6700",
    red: "#cf222e",
    cyan: "#1b7c83",
  },
  minor: "#c3cbd3",
  major: "#6e7781",
}

export const THEMES: readonly Theme[] = [DARK, LIGHT]

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function toHex(c: number[]): string {
  return "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((x) => {
    const s = x / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Nudges a brand colour (towards black on light, white on dark) until it reaches `min` contrast on the page. */
export function ensureContrast(hex: string, theme: Theme, min = 3): string {
  const target = theme.id === "light" ? [0, 0, 0] : [255, 255, 255]
  const base = rgb(hex)
  let out = hex
  for (let k = 0; k <= 20 && contrast(out, theme.bg) < min; k++) {
    out = toHex(base.map((x, i) => x + (target[i]! - x) * (k + 1) * 0.05))
  }
  return out
}
