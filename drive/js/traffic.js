// 道路グラフ・経路探索・他車の走行
import { T, clamp, lerp, rng } from './lib.js';
import { CAR_TYPES, CAR_COLORS } from './cars.js';
export const WID = { sec: 7.6, ter: 7, big: 14.6, res: 5.2, svc: 3.7 }, LIM = { sec: 50, ter: 40, big: 40, res: 30, svc: 20 };
const LANE = { sec: 1.85, ter: 1.7, big: 5.3, res: 1.2, svc: .8 };
export class Graph {
  constructor(D) {
    this.nodes = D.nodes; this.adj = {}; this.grid = new Map();
    this.edges = D.edges.map(([a, b, c, name, p], id) => { const pts = [], S = [0]; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]); for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const e = { id, a, b, c, name, pts, S, L: S[S.length - 1], stop: {} }; (this.adj[a] ||= []).push(e); (this.adj[b] ||= []).push(e); for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], n = Math.ceil((S[i + 1] - S[i]) / 12) || 1; let last = null; for (let k = 0; k <= n; k++) { const key = this.key(lerp(x0, x1, k / n), lerp(z0, z1, k / n)); if (key !== last) { let l = this.grid.get(key); if (!l) this.grid.set(key, l = []); l.push([e, i]); last = key; } } } return e; });
  }
  key(x, z) { return Math.floor(x / 25) * 4096 + Math.floor(z / 25); }
  nearest(x, z, ok) { let b = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [e, k] of this.grid.get((Math.floor(x / 25) + i) * 4096 + Math.floor(z / 25) + j) || []) { if (ok && !ok(e)) continue; const [ax, az] = e.pts[k], [bx, bz] = e.pts[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (!b || d < b.d) { const l = Math.sqrt(l2); b = { e, d, s: e.S[k] + l * t, dx: dx / l, dz: dz / l, x: px, z: pz, side: Math.sign((x - ax) * dz - (z - az) * dx) }; } } return b; }
  at(e, s) { let i = 0; while (i < e.S.length - 2 && e.S[i + 1] < s) i++; const l = e.S[i + 1] - e.S[i] || 1, t = clamp((s - e.S[i]) / l, 0, 1), A = e.pts[i], B = e.pts[i + 1]; return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), (B[0] - A[0]) / l, (B[1] - A[1]) / l]; }
  route(near, goal, hx = 0, hz = 0) { // 現在地の辺 → 目的ノード（後ろ向きの出発とUターンは避ける）
    const fw = near.dx * hx + near.dz * hz;
    const dist = {}, prev = {}, Q = [], W = { sec: 1, ter: 1, big: 1, res: 1.5, svc: 3 }, push = (n, d, p) => { if (d < (dist[n] ?? 1e9)) { dist[n] = d; prev[n] = p; Q.push([d, n]); } }; push(near.e.a, near.s + (fw > .3 ? 400 : 0), null); push(near.e.b, near.e.L - near.s + (fw < -.3 ? 400 : 0), null);
    while (Q.length) { let k = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[k][0]) k = i; const [d, n] = Q.splice(k, 1)[0]; if (d > dist[n]) continue; if (n == goal) break; for (const e of this.adj[n]) if (e !== near.e) push(e.a == n ? e.b : e.a, d + e.L * W[e.c], [n, e]); }
    if (dist[goal] === undefined) return null; const legs = []; let n = goal; while (prev[n]) { const [p, e] = prev[n]; legs.unshift({ e, from: p, to: n }); n = p; }
    const pts = [[near.x, near.z]], add = (e, fwd, s0) => { const q = e.pts.map((p, i) => [p[0], p[1], e.S[i]]); (fwd ? q : q.reverse()).forEach(p => { if (s0 === undefined || (fwd ? p[2] > s0 : p[2] < s0)) pts.push([p[0], p[1]]); }); };
    add(near.e, near.e.b == n, near.s); const turns = []; const len = () => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
    let pe = near.e, pn = n; for (const l of legs) { const o = this.head(pe, pn), q = this.head(l.e, l.from); let a = Math.atan2(q[1], q[0]) - Math.atan2(-o[1], -o[0]); a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > .62 && this.adj[l.from].length > 2) turns.push({ s: len(), a, node: l.from }); add(l.e, l.e.a == l.from); pe = l.e; pn = l.to; }
    const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, S, turns, L: S[S.length - 1] };
  }
  head(e, n) { const q = e.a == n ? this.at(e, Math.min(9, e.L)) : this.at(e, Math.max(0, e.L - 9)), p = this.nodes[n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } // 交差点から離れる向き
}
export class Traffic {
  constructor(G, W, scene, n) {
    this.G = G; this.W = W; this.R = rng(99); this.cars = []; this.dead = {};
    for (const s of W.signals) { const e = G.edges[s.ei], r = G.nearest(s.x, s.z, q => q === e); if (r) e.stop[s.nn] = { s: r.s, sig: s.type ? s : null }; }
    this.mesh = {}; for (const k of CAR_TYPES) { const g = W.CG[k], mk = (q, m) => { const i = new T.InstancedMesh(q, m, n); i.frustumCulled = false; i.count = 0; i.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(i); return i; }; this.mesh[k] = { b: mk(g.body, W.CM.body), d: mk(g.detail, W.CM.detail), r: mk(g.rear, new T.MeshBasicMaterial({ toneMapped: false })), f: mk(g.front, new T.MeshBasicMaterial({ toneMapped: false })) }; this.mesh[k].b.castShadow = this.mesh[k].d.castShadow = true; const c = new T.Color(1, 1, 1); for (let i = 0; i < n; i++) for (const q of 'brf') this.mesh[k][q].setColorAt(i, c); }
    for (let i = 0; i < n; i++) this.cars.push({ type: i % 7 === 3 ? 'truck' : CAR_TYPES[i % 3], col: CAR_COLORS[(i * 5) % CAR_COLORS.length], path: null, off: 0 });
    this.O = new T.Object3D(); this.c = new T.Color();
  }
  lane(e, fwd) { const o = LANE[e.c], r = Math.min(WID[e.c] * .55 + 2.5, e.L * .32), P = [], n = Math.max(2, Math.ceil((e.L - 2 * r) / 4)); for (let i = 0; i <= n; i++) { const s = lerp(r, e.L - r, i / n), q = this.G.at(e, fwd ? s : e.L - s), d = fwd ? 1 : -1, dx = q[2] * d, dz = q[3] * d; P.push([q[0] + dz * o, q[1] - dx * o]); } return P; }
  extend(c) { // 次の道を選んで経路を継ぎ足す
    const G = this.G, L = G.adj[c.to].filter(e => e !== c.e && e.c !== 'svc' && G.adj[e.a == c.to ? e.b : e.a].length > 1); if (!L.length) return false; const w = L.map(e => (e.c === 'res' ? .12 : 1) * (e.L > 12 ? 1 : .6)); let t = this.R() * w.reduce((a, b) => a + b, 0), e = L[0]; for (let i = 0; i < L.length; i++) { t -= w[i]; if (t <= 0) { e = L[i]; break; } }
    const fwd = e.a == c.to, N = this.lane(e, fwd), a = c.path[c.path.length - 1], a0 = c.path[c.path.length - 2], b = N[0], b1 = N[1], D = Math.hypot(b[0] - a[0], b[1] - a[1]), l0 = Math.hypot(a[0] - a0[0], a[1] - a0[1]) || 1, l1 = Math.hypot(b1[0] - b[0], b1[1] - b[1]) || 1, k = D * .4, p1 = [a[0] + (a[0] - a0[0]) / l0 * k, a[1] + (a[1] - a0[1]) / l0 * k], p2 = [b[0] - (b1[0] - b[0]) / l1 * k, b[1] - (b1[1] - b[1]) / l1 * k], n = Math.max(2, Math.ceil(D / 1.6));
    for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t, q = j => u * u * u * a[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * b[j]; this.push(c, [q(0), q(1)]); } N.forEach(p => this.push(c, p)); c.e = e; c.from = c.to; c.to = fwd ? e.b : e.a; this.mark(c); return true;
  }
  push(c, p) { const q = c.path[c.path.length - 1]; c.S.push(q ? c.S[c.S.length - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]) : 0); c.path.push(p); }
  mark(c) { const st = c.e.stop[c.to]; c.v0.push([c.S[c.S.length - 1], LIM[c.e.c] / 3.6 * (c.e.c === 'res' ? .72 : .93)]); if (st) { const back = c.e.b == c.to ? c.e.L - st.s : st.s, r = Math.min(WID[c.e.c] * .55 + 2.5, c.e.L * .32); c.stops.push({ s: c.S[c.S.length - 1] - Math.max(0, back - r) - 1, sig: st.sig, wait: 0 }); } }
  spawn(c, px, pz, first, hx, hz) {
    const G = this.G; for (let k = 0; k < 30; k++) { const e = G.edges[this.R() * G.edges.length | 0]; if (e.c === 'svc' || e.c === 'res' && this.R() < .8 || e.L < 30) continue; const fwd = this.R() < .5, to = fwd ? e.b : e.a; if (G.adj[to].length < 2) continue; const P = this.lane(e, fwd), i = this.R() * (P.length - 2) | 0, p = P[i], dx = p[0] - px, dz = p[1] - pz, d = Math.hypot(dx, dz); if (d > 330 || d < (first ? 28 : 130) || (!first && d < 190 && dx * hx + dz * hz > 0) || Math.abs(p[0]) > 770 || Math.abs(p[1]) > 770) continue; if (this.cars.some(o => o !== c && o.path && Math.hypot(o.x - p[0], o.z - p[1]) < 14)) continue;
      Object.assign(c, { path: [], S: [], v0: [], stops: [], e, to, from: fwd ? e.a : e.b, s: 0, v: 6, stuck: 0, ghost: 0, brake: false }); P.slice(i).forEach(q => this.push(c, q)); if (c.path.length < 2) { c.path = null; continue; } this.mark(c); this.pos(c); return; }
  }
  pos(c) { let i = c.i || 0; if (i >= c.S.length - 1 || c.S[i] > c.s) i = 0; while (i < c.S.length - 2 && c.S[i + 1] < c.s) i++; c.i = i; const a = c.path[i], b = c.path[i + 1], l = c.S[i + 1] - c.S[i] || 1, t = (c.s - c.S[i]) / l; c.x = lerp(a[0], b[0], t); c.z = lerp(a[1], b[1], t); const h = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); if (c.h === undefined || !c.h) c.h = h; const d = Math.atan2(Math.sin(h - c.h), Math.cos(h - c.h)); c.h += Math.abs(d) > 1.2 ? d : d * .2; }
  update(dt, time, P, first) {
    const cnt = {}; for (const k of CAR_TYPES) cnt[k] = 0; const px = P.x, pz = P.z;
    for (const c of this.cars) {
      if (!c.path || Math.hypot(c.x - px, c.z - pz) > 350) { c.path = null; c.h = 0; this.spawn(c, px, pz, first, P.fx, P.fz); if (!c.path) continue; }
      if (c.S[c.S.length - 1] - c.s < 60 && !c.end) if (!this.extend(c)) c.end = true; if (c.end && c.S[c.S.length - 1] - c.s < 3) { c.end = false; c.path = null; continue; }
      while (c.v0.length > 1 && c.v0[0][0] < c.s) c.v0.shift(); let vt = c.v0[0][1]; const fx = -Math.sin(c.h), fz = -Math.cos(c.h);
      let j = c.i; for (let k = 0; k < 9 && j + 2 < c.path.length; k++, j++) { const a = c.path[j], b = c.path[j + 1], d = c.path[j + 2], u = [b[0] - a[0], b[1] - a[1]], w = [d[0] - b[0], d[1] - b[1]], lu = Math.hypot(...u), lw = Math.hypot(...w), an = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])), kap = an / ((lu + lw) / 2 || 1), vc = Math.sqrt(2.3 / Math.max(kap, 1e-3)), ds = Math.max(0, c.S[j] - c.s); vt = Math.min(vt, Math.sqrt(vc * vc + 2 * 1.8 * ds)); }
      let gap = 60, vl = 0; if (c.ghost > 0) c.ghost -= dt; else { const chk = (x, z, h, v, L) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, l = Math.abs(-dx * fz + dz * fx); if (f < 1 || f > 45 || l > 1.75) return; const ch = Math.cos(h - c.h); if (ch < -.3 && f > 7) return; const g = f - L; if (g < gap) { gap = g; vl = Math.max(0, v * ch); } }; for (const o of this.cars) if (o !== c && o.path) chk(o.x, o.z, o.h, o.v, 4.2); chk(px, pz, P.h, P.v, 4.3); }
      while (c.stops.length && c.stops[0].s < c.s - .5) c.stops.shift(); const st = c.stops[0]; let hold = false; if (st) { const d = st.s - c.s; if (d < 45) { if (st.sig) { const q = this.W.sigState(st.sig.set, st.sig.g, time); if (q === 2 || q === 1 && d > c.v * c.v / 5) hold = true; } else { if (st.wait < 1.1) { hold = true; if (d < 2.2 && c.v < .4) st.wait += dt; } } if (hold && d < gap) { gap = Math.max(.1, d + 1.6); vl = 0; } } }
      const want = 2 + c.v * 1.1 + Math.max(0, c.v * (c.v - vl) / 4.6), a = clamp(1.9 * (1 - Math.pow(c.v / Math.max(vt, .5), 4) - Math.pow(want / Math.max(gap, .3), 2)), -7, 1.9); c.v = Math.max(0, c.v + a * dt); c.brake = a < -.7 || c.v < .15; if (c.v < .2 && !hold) { c.stuck += dt; if (c.stuck > 9) { c.stuck = 0; if (Math.hypot(px - c.x, pz - c.z) > 9) c.ghost = 3; } } else c.stuck = 0; c.s += c.v * dt; this.pos(c);
      const M = this.mesh[c.type], i = cnt[c.type]++, O = this.O; O.position.set(c.x, 0, c.z); O.rotation.set(clamp(-a * .006, -.03, .03), c.h, 0, 'YXZ'); O.updateMatrix(); for (const q of 'bdrf') M[q].setMatrixAt(i, O.matrix); M.b.setColorAt(i, c.type === 'truck' ? CAR_COLORS[0] : c.col); M.r.setColorAt(i, this.c.setScalar(0).setRGB(c.brake ? 3.2 : .2 + this.off * .7, c.brake ? .12 : .012, .01)); M.f.setColorAt(i, this.c.setScalar(.35 + this.off * 5));
    }
    for (const k of CAR_TYPES) for (const q of 'bdrf') { const m = this.mesh[k][q]; m.count = cnt[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  off = 0;
}
