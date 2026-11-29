import type { Token } from "./theme.ts"

export interface Chip {
  name: string
  color: string
  viewBox: string
  paths: string[]
}

export interface StackGroup {
  label: string
  token: Token
  chips: Chip[]
}

export interface DeployNode {
  id: string
  label: string
  kind: "root" | "domain" | "product"
  token?: Token
  /** Percent of the map area. */
  left: number
  width: number
  top: number
  note?: string
}

export interface DeployEdge {
  /** Cubic Bézier in map percent: x0 y0 c1x c1y c2x c2y x1 y1. */
  curve: number[]
  token: Token
}

export interface ProfileData {
  start: string
  end: string
  days: number[]
  stats: { total: number; peak: number; peakLabel: string; streakDays: number; streakLabel: string }
  cumulative: { points: [number, number][]; markerX: number; endLabel: string }
  deploy: { caption: [string, string]; nodes: DeployNode[]; edges: DeployEdge[] }
  stack: StackGroup[]
}
