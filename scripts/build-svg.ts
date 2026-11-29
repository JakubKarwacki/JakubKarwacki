import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildActivity } from "./svg/activity.ts"
import { buildDeploy } from "./svg/deploy.ts"
import { buildHeader } from "./svg/header.ts"
import { buildStack } from "./svg/stack.ts"
import { THEMES } from "./svg/theme.ts"
import type { ProfileData } from "./svg/types.ts"

const root = new URL("../", import.meta.url)

export function loadProfile(): ProfileData {
  return JSON.parse(readFileSync(new URL("data/profile.json", root), "utf8")) as ProfileData
}

/** Returns file name (without directory) to SVG source for every section and theme. */
export function buildAll(data: ProfileData = loadProfile()): Map<string, string> {
  const out = new Map<string, string>()
  for (const t of THEMES) {
    out.set(`header-${t.id}.svg`, buildHeader(t))
    out.set(`activity-${t.id}.svg`, buildActivity(t, data))
    out.set(`deploy-${t.id}.svg`, buildDeploy(t, data))
    out.set(`stack-${t.id}.svg`, buildStack(t, data))
  }
  return out
}

function main(): void {
  const dir = new URL("assets/readme/", root)
  mkdirSync(dir, { recursive: true })
  for (const [name, svg] of buildAll()) {
    writeFileSync(new URL(name, dir), svg)
    console.log(`${name}  ${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
