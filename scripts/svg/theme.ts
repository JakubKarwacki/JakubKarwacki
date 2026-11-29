export type Token = "blue" | "purple" | "green" | "yellow" | "red" | "cyan"

export interface Theme {
  id: "dark" | "light"
  /** Page background of GitHub in this mode. Used only for text on inverted badges and contrast maths, never painted. */
  bg: string
  fg: string
  muted: string
  subtle: string
  border: string
  faint: string
  /** Contribution ramp, level 0..4. */
  ramp: string[]
  tok: Record<Token, string>
  minor: string
  major: string
}

export const DARK: Theme = {
  id: "dark",
  bg: "#0d1117",
  fg: "#f0f6fc",
  muted: "#9198a1",
  subtle: "#6e7681",
  border: "#3d444d",
  faint: "#262c36",
  ramp: ["#1a2029", "#1b3048", "#24507d", "#3a80c4", "#61afef"],
  tok: {
    blue: "#61afef",
    purple: "#c678dd",
    green: "#98c379",
    yellow: "#e5c07b",
    red: "#e06c75",
    cyan: "#56b6c2",
  },
  minor: "#3b4a5e",
  major: "#8b98a9",
}

export const LIGHT: Theme = {
  id: "light",
  bg: "#ffffff",
  fg: "#1f2328",
  muted: "#59636e",
  subtle: "#818b98",
  border: "#d1d9e0",
  faint: "#e6eaef",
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
