export const THEMES = ["dark", "light"] as const
export type Theme = (typeof THEMES)[number]

export const VIEWPORT = { width: 1100, height: 1000 } as const
export const DEVICE_SCALE_FACTOR = 2
export const MIN_PNG_BYTES = 5_000
export const MIN_WIDTH = 600 * DEVICE_SCALE_FACTOR
export const MIN_HEIGHT = 200 * DEVICE_SCALE_FACTOR

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function normalizeSiteUrl(raw: string | undefined): string {
  const url = raw?.trim() || "https://jakubkarwacki.github.io/"
  return url.replace(/\/?$/, "/")
}

export function buildUrl(siteUrl: string, theme: Theme): string {
  return `${normalizeSiteUrl(siteUrl)}?embed=1&theme=${theme}&view=3d`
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
