export const DEFAULT_MOCKUP_URL = "http://127.0.0.1:4318/SkyReadme.dc.html"

/** Viewport chosen so that `<article id="readme">` is ~880 px wide (GitHub's README column is ~830 px). */
export const VIEWPORT = { width: 1229, height: 900 } as const
export const DEVICE_SCALE_FACTOR = 2
export const MIN_PNG_BYTES = 5_000
export const MIN_WIDTH = 600 * DEVICE_SCALE_FACTOR
export const MIN_HEIGHT = 100 * DEVICE_SCALE_FACTOR

export interface Section {
  /** Output file name inside assets/readme/. */
  file: string
  /** `hero` = the header banner; a number = the n-th `<h3>` (1-based) through the last element before the next `<h3>`. */
  target: "hero" | number
}

/** Sections of the mockup rendered as images. 03 Index is a real table in README.md. */
export const SECTIONS: readonly Section[] = [
  { file: "header.png", target: "hero" },
  { file: "activity.png", target: 1 },
  { file: "deploy.png", target: 2 },
  { file: "stack.png", target: 4 },
]

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function normalizeMockupUrl(raw: string | undefined): string {
  return raw?.trim() || DEFAULT_MOCKUP_URL
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Smallest box covering the first element's top-left to the last element's bottom-right. */
export function unionClip(first: Box, last: Box): Box {
  const x = Math.min(first.x, last.x)
  const y = Math.min(first.y, last.y)
  return {
    x,
    y,
    width: Math.max(first.x + first.width, last.x + last.width) - x,
    height: Math.max(first.y + first.height, last.y + last.height) - y,
  }
}

export function pngSize(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length < 24) return null
  if (!PNG_SIGNATURE.every((b, i) => buf[i] === b)) return null
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

/** Returns a reason string when the screenshot looks wrong, otherwise null. */
export function validateShot(buf: Uint8Array): string | null {
  if (buf.length < MIN_PNG_BYTES) return `file too small (${buf.length} B)`
  const size = pngSize(buf)
  if (!size) return "not a PNG"
  if (size.width < MIN_WIDTH || size.height < MIN_HEIGHT) {
    return `dimensions too small (${size.width}x${size.height})`
  }
  return null
}

/** Overwrite only when the new shot is valid and differs from the existing one. */
export function shouldOverwrite(next: Uint8Array, existing: Uint8Array | null): boolean {
  if (validateShot(next) !== null) return false
  if (!existing) return true
  return Buffer.compare(next, existing) !== 0
}
