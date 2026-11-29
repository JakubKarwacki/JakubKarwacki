/**
 * The mockup's `contours(t)` (SkyReadme.dc.html), extended with a blend of two moments of the field.
 *
 * Self-contained on purpose: the build script injects this function's source into the page, so it must
 * not reference anything outside its body. With `w = 0` it is the mockup's code and output, unchanged.
 * With `w > 0` the height field Z is mixed (not the rendered images) before the contour lines are traced:
 *
 *   Z = (1 - w) * Z(t) + w * Z(t2)
 *
 * so lines move and deform towards the other state instead of fading in brightness.
 */
export function mixedContours(t: number, t2: number, w: number): { minor: string; major: string } {
  const COLS = 190,
    ROWS = 38,
    SX = COLS * 2,
    SY = ROWS * 4,
    N = 20
  const W = SX + 1,
    H = SY + 1
  const axis = (n: number, step: number, fn: (v: number) => number) => {
    const a = new Float64Array(n)
    for (let i = 0; i < n; i++) a[i] = fn(i * step)
    return a
  }
  const SXS = 0.3 / 34,
    SYS = 0.25 / 34,
    sin = Math.sin,
    cos = Math.cos
  const field = (time: number): Float32Array => {
    const p = time * 0.11
    const BUMPS = [
      [0.6 + 0.05 * sin(p), 0.5, 0.34, 4.5],
      [1.55, 1.0 + 0.05 * cos(p), 0.26, 5],
      [2.35 - 0.05 * sin(p * 0.8), 0.4, 0.3, 4],
      [3.0, 0.95, 0.24, 5.5],
      [1.1, 1.05, -0.18, 6],
      [2.7, 0.12, -0.16, 6],
    ]
    const TERMS: [number, Float64Array, Float64Array][] = [
      [
        0.11,
        axis(SX + 1, SXS, (x) => sin(x * 2.3 + p)),
        axis(SY + 1, SYS, (y) => cos(y * 3.4 - p * 0.7)),
      ],
      [
        0.07,
        axis(SX + 1, SXS, (x) => sin(x * 3.0 - p * 0.5)),
        axis(SY + 1, SYS, (y) => cos(y * 3.0)),
      ],
      [
        0.07,
        axis(SX + 1, SXS, (x) => cos(x * 3.0 - p * 0.5)),
        axis(SY + 1, SYS, (y) => sin(y * 3.0)),
      ],
      [
        0.03,
        axis(SX + 1, SXS, (x) => sin(x * 6.1 + p * 0.8)),
        axis(SY + 1, SYS, (y) => cos(y * 4.7)),
      ],
      [
        -0.03,
        axis(SX + 1, SXS, (x) => cos(x * 6.1 + p * 0.8)),
        axis(SY + 1, SYS, (y) => sin(y * 4.7)),
      ],
    ]
    const bumps = BUMPS.map(
      ([cx, cy, h, bw]) =>
        [
          h,
          axis(W, SXS, (x) => Math.exp(-(x - cx!) * (x - cx!) * bw!)),
          axis(H, SYS, (y) => Math.exp(-(y - cy!) * (y - cy!) * bw!)),
        ] as [number, Float64Array, Float64Array],
    )
    const terms = TERMS.concat(bumps),
      K = terms.length,
      Z = new Float32Array(W * H),
      yv = new Float64Array(K)
    for (let y = 0; y < H; y++) {
      for (let k = 0; k < K; k++) yv[k] = terms[k]![0] * terms[k]![2][y]!
      const row = y * W
      for (let x = 0; x < W; x++) {
        let s = 0.42
        for (let k = 0; k < K; k++) s += terms[k]![1][x]! * yv[k]!
        Z[row + x] = s * N
      }
    }
    return Z
  }
  const Z = field(t)
  if (w > 0) {
    const Z2 = field(t2)
    for (let i = 0; i < Z.length; i++) Z[i] = (1 - w) * Z[i]! + w * Z2[i]!
  }
  const BIT = [
    [0x01, 0x08],
    [0x02, 0x10],
    [0x04, 0x20],
    [0x40, 0x80],
  ]
  const minor: string[] = [],
    major: string[] = []
  for (let r = 0; r < ROWS; r++) {
    let a = "",
      b = ""
    for (let c = 0; c < COLS; c++) {
      let m1 = 0,
        m2 = 0
      for (let dy = 0; dy < 4; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const i = (r * 4 + dy) * W + c * 2 + dx
          const l = Math.floor(Z[i]!),
            lr = Math.floor(Z[i + 1]!),
            ld = Math.floor(Z[i + W]!)
          if (l !== lr || l !== ld) {
            if (Math.max(l, lr, ld) % 5 === 0) m2 |= BIT[dy]![dx]!
            else m1 |= BIT[dy]![dx]!
          }
        }
      a += String.fromCharCode(0x2800 + m1)
      b += String.fromCharCode(0x2800 + m2)
    }
    minor.push(a)
    major.push(b)
  }
  return { minor: minor.join("\n"), major: major.join("\n") }
}
