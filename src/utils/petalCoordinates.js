// Invisible positioning guides for the lily. Nothing here is ever rendered:
// every surface below only tells sentences where to stand.
import * as THREE from 'three'
import { v3, COMP, rng32, Picker, lerpColor, layLine, pushWord, pack } from './typographyPlacement'

const DEG = Math.PI / 180
const GOLDEN = 137.50776 * DEG
const clamp = THREE.MathUtils.clamp
const smooth = THREE.MathUtils.smoothstep

const PAL = {
  // Stargazer lily: deep magenta -> hot pink -> pink -> pale pink -> white
  petal: [[0, '#4a0a2c'], [0.2, '#a3114c'], [0.42, '#d92a7a'], [0.62, '#f08cb4'], [0.82, '#fbcadc'], [1, '#fff0f4']],
  innerPetal: [[0, '#4a0a2c'], [0.2, '#a3114c'], [0.42, '#d92a7a'], [0.62, '#f08cb4'], [0.82, '#fbcadc'], [1, '#fff0f4']],
  edge: [[0, '#fbc3d6'], [0.55, '#fde0ea'], [1, '#fff1f5']],
  filament: [[0, '#e1ec9c'], [1, '#f4f1c0']],
  anther: [[0, '#ff7a24'], [1, '#d9480f']],
  pistil: [[0, '#c9e096'], [1, '#f3b6c4']],
  stigma: [[0, '#f2e08a'], [1, '#f6c27a']],
  stem: [[0, '#0d3524'], [0.5, '#1d6a45'], [1, '#4f9d6e']],
  leaf: [[0, '#13492f'], [0.45, '#2f8f5c'], [1, '#a8d8b0']],
  sepal: [[0, '#164a31'], [1, '#86c196']],
}

/** Stem guide: a gently S-curved cubic from the mirror floor up to the receptacle. */
export const STEM = {
  P0: v3(0, 0, 0),
  P1: v3(0.75, 2.2, -0.4),
  P2: v3(-0.6, 4.25, 0.4),
  P3: v3(0.05, 6.0, 0.12),
}

export function buildFlower(entries, { seed = 11, density = 1 } = {}) {
  const rnd = rng32(seed)
  const ctx = { rnd, picker: new Picker(entries, rnd), out: [] }
  const sp = (x) => x / Math.sqrt(density) // line spacing scales with density

  const stemCurve = new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3)
  const headBase = STEM.P3.clone()
  const axis = STEM.P3.clone().sub(STEM.P2).normalize().lerp(v3(0, 1, 0), 0.55).normalize()
  const headQ = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), axis)
  const headM = new THREE.Matrix4().compose(headBase, headQ, v3(1, 1, 1))
  const toWorld = (p) => p.applyMatrix4(headM)
  const sway = (P) => clamp(P.y / headBase.y, 0, 1.3)

  /* ------------------------------------------------ stem ---- */
  // parallel-transported frames along the *parametric* t, matching bez(t) in the shader
  const SEG = 300
  const frames = { normals: [], binormals: [] }
  {
    let Nn = v3(1, 0, 0)
    for (let i = 0; i <= SEG; i++) {
      const T = stemCurve.getTangent(i / SEG).normalize()
      Nn = Nn.clone().addScaledVector(T, -Nn.dot(T)).normalize()
      frames.normals.push(Nn)
      frames.binormals.push(T.clone().cross(Nn).normalize())
    }
  }
  const stemR = (t) => 0.075 + 0.045 * Math.pow(1 - t, 1.4) + 0.06 * Math.pow(1 - smooth(t, 0, 0.05), 2)
  const stemS = (rScale) => (t, ang) => {
    const tt = clamp(t, 0, 1)
    const C = stemCurve.getPoint(tt)
    const i = Math.round(tt * SEG)
    const r = stemR(tt) * rScale
    return C.addScaledVector(frames.normals[i], Math.cos(ang) * r).addScaledVector(frames.binormals[i], Math.sin(ang) * r)
  }
  for (const L of [{ n: 9, r: 1, tw: 1.7, c: 1 }, { n: 7, r: 0.7, tw: -1.25, c: 0.6 }]) {
    const S = stemS(L.r)
    for (let s = 0; s < L.n; s++) {
      const a0 = (s / L.n) * Math.PI * 2 + rnd() * 0.25
      layLine(ctx, {
        S, line: (t) => [t, a0 + L.tw * Math.PI * 2 * t],
        next: (t) => [t, a0 + (Math.PI * 2) / L.n + L.tw * Math.PI * 2 * t],
        t0: 0.004, t1: 0.995, fill: 1.25, maxH: 0.14,
        decorate: (w) => {
          const c = lerpColor(PAL.stem, w.tc + (rnd() - 0.5) * 0.18).multiplyScalar(L.c * (1 - 0.45 * smooth(w.tc, 0.85, 1)))
          Object.assign(w, { comp: COMP.STEM, color: c, delay: w.tc, hinge: w.pose[1].P.clone(), sway: sway(w.pose[1].P) })
        },
      })
    }
  }

  /* ------------------------------------------------ leaves ---- */
  const leaves = [
    { t: 0.14, az: 205, L: 2.6, W: 0.36, elev: [80, 34], droop: [4, 40], fold: [1.2, 0.3], twist: 0.35 },
    { t: 0.26, az: 20, L: 2.4, W: 0.34, elev: [82, 38], droop: [4, 36], fold: [1.2, 0.3], twist: -0.4 },
    { t: 0.38, az: 120, L: 2.2, W: 0.32, elev: [84, 40], droop: [4, 34], fold: [1.2, 0.3], twist: 0.3 },
    { t: 0.49, az: 290, L: 2.0, W: 0.3, elev: [84, 42], droop: [4, 32], fold: [1.2, 0.3], twist: -0.3 },
    { t: 0.6, az: 200, L: 1.7, W: 0.27, elev: [86, 46], droop: [4, 28], fold: [1.2, 0.3], twist: 0.3 },
    { t: 0.7, az: 65, L: 1.4, W: 0.24, elev: [86, 50], droop: [4, 24], fold: [1.2, 0.3], twist: -0.3 },
  ]
  leaves.forEach((lf, li) => {
    const base = stemCurve.getPoint(lf.t)
    const D = v3(Math.cos(lf.az * DEG), 0, Math.sin(lf.az * DEG))
    base.addScaledVector(D, stemR(lf.t) * 0.8)
    const up = v3(0, 1, 0), Lt = D.clone().cross(up).normalize()
    const N = 72
    const mid = [0, 1].map((pose) => {
      const arr = []
      let x = 0, y = 0
      for (let i = 0; i <= N; i++) {
        const e = (lf.elev[pose] - lf.droop[pose] * Math.pow(i / N, 1.4)) * DEG
        arr.push([x, y, e])
        x += (Math.cos(e) * lf.L) / N
        y += (Math.sin(e) * lf.L) / N
      }
      return arr
    })
    const shape = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.62))), 0.85)
    const S = (u, v, pose) => {
      const f = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i
      const A = mid[pose][i], B = mid[pose][i + 1]
      const x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k, e = A[2] + (B[2] - A[2]) * k
      const nUp = D.clone().multiplyScalar(-Math.sin(e)).addScaledVector(up, Math.cos(e))
      const tw = lf.twist * u
      const lat = Lt.clone().multiplyScalar(Math.cos(tw)).addScaledVector(nUp, Math.sin(tw))
      const nn = Lt.clone().multiplyScalar(-Math.sin(tw)).addScaledVector(nUp, Math.cos(tw))
      const w = lf.W * shape(u) * (pose === 0 ? 0.4 : 1)
      return base.clone().addScaledVector(D, x).addScaledVector(up, y).addScaledVector(lat, v * w)
        .addScaledVector(nn, lf.fold[pose] * Math.abs(v) * w * 0.8 + 0.04 * lf.W * Math.sin(u * 11 + v * 3) * v * v)
    }
    const hinge = S(0, 0, 1)
    const deco = (kind) => (w) => {
      const [u, v] = w.ab
      const tone = kind === 'rib' ? 0.92 : kind === 'edge' ? 0.85 : 0.38 + 0.5 * Math.abs(v)
      const c = lerpColor(PAL.leaf, tone + (rnd() - 0.5) * 0.1)
      if (kind === 'rib') c.multiplyScalar(1.1)
      Object.assign(w, {
        comp: COMP.LEAF, color: c, hinge, sway: sway(hinge),
        delay: clamp(li * 0.09 + u * 0.5 + Math.abs(v) * 0.16 + rnd() * 0.08, 0, 1), open: li * 0.12,
      })
    }
    layLine(ctx, { S, line: (t) => [t, 0], t0: 0.02, t1: 0.97, hScale: (t) => 0.035 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.2)), decorate: deco('rib') })
    const veins = Math.round(30 * Math.sqrt(density)), kk = 0.38, du = 0.98 / veins
    for (const side of [-1, 1]) {
      for (let j = 0; j < veins; j++) {
        const u0 = j * du + 0.02
        layLine(ctx, {
          S, line: (t) => [u0 + kk * t, side * t], next: (t) => [u0 + du + kk * t, side * t],
          t0: 0.07, t1: Math.min(0.93, (0.995 - u0) / kk), fill: 1.6, minH: 0.014, maxH: 0.12, decorate: deco('vein'),
        })
      }
      // the leaf's contour, drawn by one continuous chain of sentences
      layLine(ctx, { S, line: (t) => [t, side * 0.985], t0: 0.03, t1: 0.985, hScale: () => 0.045, gap: 0.12, decorate: deco('edge') })
    }
  })

  /* ------------------------------------------------ head: shared petal guide ---- */
  // Lily tepal outline: narrow claw, widest near 40 %, long pointed tip.
  const lilyShape = (u) => {
    u = clamp(u, 0, 1)
    const t = Math.sin(Math.PI * Math.pow(u, 0.8))
    return Math.pow(Math.max(t, 0), 0.8) * (1 - 0.12 * u) + 0.12 * (1 - u) * (1 - u)
  }

  function petalGuide(P) {
    const N = 64
    const er = v3(Math.cos(P.theta), 0, Math.sin(P.theta))
    const cl = [0, 1].map((pose) => {
      const phi = P.phi[pose] * DEG, bend = P.bend[pose] * DEG
      const arr = []
      let rho = 0, y = 0
      for (let k = 0; k <= N; k++) {
        const a = phi + bend * Math.pow(k / N, 1.8) // curl concentrated toward the tip
        arr.push([rho, y, a])
        rho += (Math.sin(a) * P.L) / N
        y += (Math.cos(a) * P.L) / N
      }
      return arr
    })
    const up = v3(0, 1, 0)
    return (u, v, pose) => {
      const f = clamp(u, 0, 1) * N, k = Math.min(N - 1, Math.floor(f)), q = f - k
      const A = cl[pose][k], B = cl[pose][k + 1]
      const rho = P.r0 + A[0] + (B[0] - A[0]) * q, y = A[1] + (B[1] - A[1]) * q, a = A[2] + (B[2] - A[2]) * q
      const w = P.W * P.shape(u) * (P.wf ? P.wf[pose] : 1) // tepals are narrower while in bud
      const s = v * w
      // wrap the petal around the flower's axis (tight for inner petals = the rose spiral)
      const Rw = Math.max(rho, 0.1) / Math.max(P.wrap[pose], 0.05)
      const al = clamp(s / Rw, -2.6, 2.6)
      const c = er.clone().multiplyScalar(rho - Rw)
      const ea = v3(Math.cos(P.theta + al), 0, Math.sin(P.theta + al))
      const nin = ea.clone().multiplyScalar(-Math.cos(a)).addScaledVector(up, Math.sin(a))
      const cup = P.cup[pose] * w * v * v * (0.4 + 0.6 * u)
      const roll = P.roll[pose] * w * (smooth(u, 0.45, 1) * Math.pow(Math.abs(v), 2.5) + 0.45 * smooth(u, 0.8, 1))
      const ruffle = 0.09 * P.W * Math.sin(u * 11 + v * 4 + P.seed) * v * v * u
      return toWorld(c.addScaledVector(ea, Rw).addScaledVector(up, y + P.lift).addScaledVector(nin, cup - roll + ruffle))
    }
  }

  const TINTS = [new THREE.Color('#d9276f'), new THREE.Color('#f7c8d8'), new THREE.Color('#c2187a'), new THREE.Color('#ffe9f0')]
  const THROAT = new THREE.Color('#d2e48f'), SPECK = new THREE.Color('#6a0d33')
  function drawPetal(P, comp, palette, k, dBase, openDelay) {
    const S = petalGuide(P)
    // each tepal gets its own nuance: hot pink, blush, magenta or near-white
    const tint = TINTS[Math.floor(rnd() * TINTS.length)], tintAmt = 0.1 + rnd() * 0.22
    const hinge = S(0, 0, 1)
    const K = Math.round(clamp((2 * P.W) / sp(0.05), 5, 40))
    const sheets = k > 0.35 || comp === COMP.SEPAL ? [0, 1] : [0]
    for (const sheet of sheets) {
      const off = -0.024 * P.W
      const Ss = sheet
        ? (u, v, pose) => {
            const p = S(u, v, pose)
            const n = S(u + 1e-3, v, pose).sub(S(u - 1e-3, v, pose)).cross(S(u, v + 1e-3, pose).sub(S(u, v - 1e-3, pose))).normalize()
            return p.addScaledVector(n, off)
          }
        : S
      for (let j = 0; j < K; j++) {
        const v0 = -1 + ((j + 0.5 + sheet * 0.5) * 2) / K
        if (v0 >= 0.999) continue
        layLine(ctx, {
          S: Ss, line: (t) => [t, v0], next: (t) => [t, v0 + 2 / K], t0: 0.03, t1: 0.985,
          fill: 1.42, minH: 0.012, maxH: 0.13,
          decorate: (w) => {
            const u = w.tc
            // deep pink along the midrib and toward the throat, pale pink edges
            const depth = (1 - smooth(Math.abs(v0), 0, 0.85)) * (1 - 0.55 * u)
            const tone = 0.84 - 0.62 * depth + 0.1 * smooth(Math.abs(v0), 0.85, 1) + (rnd() - 0.5) * 0.1
            const c = lerpColor(palette, tone)
            c.lerp(tint, tintAmt).lerp(THROAT, 0.65 * (1 - smooth(u, 0, 0.16))).multiplyScalar((0.72 + 0.28 * smooth(u, 0, 0.4)) * (sheet ? 0.6 : 1))
            if (u > 0.14 && u < 0.85 && Math.abs(v0) < 0.8 && rnd() < 0.2) c.lerp(SPECK, 0.7) // speckled sentences
            Object.assign(w, { comp, color: c, hinge, delay: clamp(dBase + u * 0.06 + rnd() * 0.04, 0, 1), open: openDelay, sway: 1, aux: k })
          },
        })
      }
    }
    // the petal's silhouette, traced by a chain of sentences
    for (const side of [-1, 1]) {
      layLine(ctx, {
        S, line: (t) => [t, side * 0.975], t0: 0.04, t1: 0.995, hScale: () => (comp === COMP.SEPAL ? 0.04 : 0.032 + 0.03 * k), gap: 0.1,
        decorate: (w) => {
          const c = comp === COMP.SEPAL ? lerpColor(PAL.sepal, 0.9) : lerpColor(PAL.edge, rnd() * 0.7 + 0.3 * w.tc).lerp(tint, tintAmt).multiplyScalar(0.62 + 0.18 * k)
          Object.assign(w, { comp, color: c, hinge, delay: clamp(dBase + 0.03 + w.tc * 0.05, 0, 1), open: openDelay, sway: 1, aux: k })
        },
      })
    }
  }

  /* ------------------------------------------------ 6 tepals: outer whorl of 3, inner whorl of 3 ---- */
  for (let i = 0; i < 6; i++) {
    const inner = i >= 3
    const jt = () => rnd() - 0.5
    drawPetal({
      theta: (i % 3) * ((Math.PI * 2) / 3) + (inner ? Math.PI / 3 : 0) + jt() * 0.12,
      r0: inner ? 0.15 : 0.22,
      L: (inner ? 3.6 : 3.8) * (0.95 + rnd() * 0.1),
      W: (inner ? 0.58 : 0.46) * (0.92 + rnd() * 0.16),
      lift: 0, seed: rnd() * 6, shape: lilyShape, wf: [0.6, 1],
      phi: [22, (inner ? 30 : 36) + jt() * 10], bend: [-70, inner ? 122 : 142],   // spindle bud -> tips recurve
      wrap: [1, 0.3], cup: [0.9, 0.5], roll: [0, 0.3],
    }, COMP.PETAL, PAL.petal, inner ? 1 : 0.6, inner ? 0.05 : 0, inner ? 0.2 + rnd() * 0.04 : rnd() * 0.04)
  }

  /* ------------------------------------------------ throat: a small spiral disk that fills the flower's heart ---- */
  {
    const R0 = 0.24
    const S = (r, ang) => toWorld(v3(r * Math.cos(ang), 0.1 + 0.08 * Math.max(0, 1 - (r / R0) ** 2), r * Math.sin(ang)))
    for (let a = 0; a < 4; a++) {
      const a0 = (a / 4) * Math.PI * 2
      layLine(ctx, {
        S, line: (t) => [R0 * t, a0 + 2.5 * Math.PI * 2 * t], next: (t) => [R0 * t, a0 + Math.PI / 2 + 2.5 * Math.PI * 2 * t],
        t0: 0.06, t1: 0.99, fill: 1.4, minH: 0.006, maxH: 0.05, hScale: (t) => 0.55 + 0.45 * t,
        decorate: (w) => Object.assign(w, { comp: COMP.CENTRE, color: lerpColor([[0, '#b5cf6e'], [1, '#e9efb0']], w.ab[0] / R0), hinge: w.pose[1].P.clone(), delay: 0.2 + rnd() * 0.05, sway: 1 }),
      })
    }
  }

  /* ------------------------------------------------ 6 stamens + pistil (fan out as the flower opens) ---- */
  const decoLine = (pal, open, d0) => (w) =>
    Object.assign(w, { comp: COMP.PETAL, color: lerpColor(pal, w.tc + (rnd() - 0.5) * 0.15), hinge: w.pose[1].P.clone(), delay: d0 + rnd() * 0.06, open, sway: 1, aux: 1 })
  for (let s6 = 0; s6 < 6; s6++) {
    const th = (s6 / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.3, Ls = 1.9 + rnd() * 0.2, spread = 0.85 + rnd() * 0.3
    const side = v3(-Math.sin(th), 0, Math.cos(th))
    const S = (u, v, pose) => {
      const rad = pose ? 0.12 + 1.7 * Math.pow(u, 1.6) * spread : 0.07 + 0.06 * u
      const y = Ls * (pose ? 0.12 + 0.6 * u - 0.1 * u * u : 0.1 + 0.85 * u)
      return toWorld(v3(Math.cos(th) * rad, y, Math.sin(th) * rad).addScaledVector(side, v * 0.03))
    }
    layLine(ctx, { S, line: (t) => [t, 0], t0: 0.03, t1: 0.64, hScale: () => 0.05, gap: 0.15, decorate: decoLine(PAL.filament, 0.5, 0.3) })
    layLine(ctx, { S, line: (t) => [t, 0], t0: 0.66, t1: 0.995, hScale: () => 0.13, gap: 0.08, decorate: decoLine(PAL.anther, 0.5, 0.32) })
  }
  {
    const th = rnd() * 6.28, Lp = 1.75
    const S = (u, v, pose) => toWorld(v3(pose ? 0.6 * u * u * Math.cos(th) + v * 0.02 : v * 0.02, Lp * (0.1 + 0.9 * u), pose ? 0.6 * u * u * Math.sin(th) : 0))
    layLine(ctx, { S, line: (t) => [t, 0], t0: 0.03, t1: 0.86, hScale: () => 0.04, gap: 0.15, decorate: decoLine(PAL.pistil, 0.5, 0.34) })
    layLine(ctx, { S, line: (t) => [t, 0], t0: 0.88, t1: 0.995, hScale: () => 0.055, gap: 0.1, decorate: decoLine(PAL.stigma, 0.5, 0.36) })
  }

  const attributes = pack(ctx.out, rnd)
  const langs = new Set(ctx.out.map((w) => w.ph.lang))
  return { attributes, count: ctx.out.length, languages: langs.size, headBase }
}
