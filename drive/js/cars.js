// 他車（オリジナル形状）: 軽ワゴン / ハッチバック / ミニバン / 軽トラック
import { T, Geo } from './lib.js';
const G = [.018, .022, .026], K = [.02, .02, .022], S = [.42, .43, .45];
// 断面をつないで車体を作る。sec: [z, 半幅, 下端y, 上端y]（前が -z）
function loft(geo, sec, col, round = .1) {
  const ring = ([z, w, y0, y1]) => { const r = Math.min(round, (y1 - y0) * .45); return [[-w + r * .4, y0, z], [-w, y0 + r, z], [-w, y1 - r, z], [-w + r, y1, z], [w - r, y1, z], [w, y1 - r, z], [w, y0 + r, z], [w - r * .4, y0, z]]; };
  const R = sec.map(ring), U = [0, 0, 1, 1];
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 7; j++) geo.quad(R[i][j], R[i + 1][j], R[i + 1][j + 1], R[i][j + 1], U, col);
  const cap = (r, f) => { const c = [0, (r[0][1] + r[3][1]) / 2, r[0][2]]; for (let j = 0; j < 8; j++) { const a = r[j], b = r[(j + 1) % 8]; f ? geo.tri(c, a, b, [0, 0, 0, 0, 0, 0], col) : geo.tri(c, b, a, [0, 0, 0, 0, 0, 0], col); } };
  cap(R[0], true); cap(R[R.length - 1], false);
}
// 同じ位置の頂点どうしで、角度の近い面の法線だけを平均して丸く見せる
function smooth(g, lim = .55) {
  const p = g.attributes.position, n = g.attributes.normal, H = new Map(), N = p.count, o = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let l = H.get(k); if (!l) H.set(k, l = []); l.push(i); }
  for (const l of H.values()) for (const i of l) { const a = [n.getX(i), n.getY(i), n.getZ(i)], s = [0, 0, 0]; for (const j of l) { const b = [n.getX(j), n.getY(j), n.getZ(j)]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > lim) for (let k = 0; k < 3; k++) s[k] += b[k]; } const q = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) o[i * 3 + k] = s[k] / q; }
  g.setAttribute('normal', new T.BufferAttribute(o, 3)); return g;
}
const SPEC = {
  kei: { L: 3.39, W: 1.47, wb: 2.46, r: .29, body: [[-1.69, .58, .30, .66], [-1.64, .67, .24, .8], [-1.5, .715, .2, .9], [-1.1, .733, .2, .98], [1.45, .733, .2, .99], [1.62, .715, .22, .98], [1.69, .67, .3, .93]], top: [[-1.12, .66, .92, 1.0], [-.62, .62, .94, 1.68], [1.45, .62, .94, 1.72], [1.62, .64, .94, 1.0]], roof: [[-.66, .60, 1.66, 1.715], [-.3, .61, 1.68, 1.76], [1.3, .61, 1.68, 1.765], [1.5, .6, 1.66, 1.72]], pillars: [.35, 1.42] },
  hatch: { L: 4.0, W: 1.69, wb: 2.55, r: .31, body: [[-2.0, .6, .3, .6], [-1.95, .72, .24, .7], [-1.8, .8, .2, .77], [-1.4, .835, .19, .86], [-1.0, .845, .19, .92], [0, .848, .19, .945], [1.5, .842, .19, .96], [1.85, .81, .22, .95], [1.97, .74, .3, .88]], top: [[-1.05, .74, .88, .94], [-.2, .62, .9, 1.42], [1.1, .62, .92, 1.46], [1.85, .7, .92, .98]], roof: [[-.26, .6, 1.4, 1.44], [.2, .61, 1.43, 1.5], [1.0, .61, 1.43, 1.51], [1.32, .6, 1.38, 1.44]], pillars: [.45, 1.25] },
  van: { L: 4.6, W: 1.73, wb: 2.8, r: .32, body: [[-2.3, .64, .3, .7], [-2.24, .76, .24, .82], [-2.08, .83, .2, .91], [-1.7, .86, .19, 1.0], [-1.4, .865, .19, 1.04], [.5, .866, .19, 1.06], [2.0, .86, .19, 1.07], [2.2, .83, .22, 1.05], [2.29, .77, .3, .98]], top: [[-1.6, .76, 1.0, 1.06], [-.75, .68, 1.02, 1.78], [2.0, .68, 1.02, 1.8], [2.2, .74, 1.02, 1.08]], roof: [[-.8, .66, 1.76, 1.81], [-.3, .67, 1.78, 1.86], [1.8, .67, 1.78, 1.87], [2.06, .66, 1.75, 1.82]], pillars: [.25, 1.3] },
  truck: { L: 3.39, W: 1.47, wb: 1.9, r: .28, body: [[-1.69, .66, .28, .8], [-1.62, .72, .24, .98], [-.55, .72, .24, .98], [-.5, .72, .24, .98]], top: [[-1.6, .67, .94, 1.0], [-1.25, .62, .96, 1.62], [-.56, .62, .96, 1.66], [-.5, .64, .96, 1.6]], roof: [[-1.28, .6, 1.6, 1.65], [-1.0, .61, 1.62, 1.7], [-.5, .61, 1.62, 1.7]], pillars: [] }
};
export const CAR_TYPES = Object.keys(SPEC);
export function carGeos() {
  const out = {};
  for (const k of CAR_TYPES) {
    const s = SPEC[k], b = new Geo(), d = new Geo(), w = [1, 1, 1], wh = s.W / 2, f = -s.L / 2, r = s.L / 2;
    loft(b, s.body, w, .13); loft(b, s.roof, w, .05); loft(d, s.top, G, .05);
    for (const z of s.pillars) for (const x of [-1, 1]) b.box(x * (s.top[1][1] + .018), s.top[1][2] + .02, z, .03, s.top[1][3] - s.top[1][2] - .06, .09, 0, w);
    if (k === 'truck') { b.box(0, .62, .62, 1.4, .06, 2.0, 0, w); for (const x of [-1, 1]) b.box(x * .7, .66, .62, .04, .3, 2.0, 0, w); b.box(0, .66, 1.62, 1.4, .3, .04, 0, w); d.box(0, .3, .6, .9, .3, 2.0, 0, K); }
    for (const z of [-s.wb / 2 - .05, s.wb / 2 - .05]) for (const x of [-1, 1]) { // 車輪
      const seg = 14, X = x * (wh + .004), Y = s.r;
      for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832, c = (j + 1) / seg * 6.2832, P = (t, R, o) => [X + o, Y + Math.sin(t) * R, z + Math.cos(t) * R];
        const tri = (R, o, col) => x > 0 ? d.tri([X + o, Y, z], P(c, R, o), P(a, R, o), [0, 0, 0, 0, 0, 0], col) : d.tri([X + o, Y, z], P(a, R, o), P(c, R, o), [0, 0, 0, 0, 0, 0], col);
        tri(s.r + .035, x * .002, [.008, .008, .009]); tri(s.r, x * .022, K); tri(s.r * .68, x * .034, j % 2 ? S : [.2, .2, .21]);
        x > 0 ? d.quad(P(a, s.r, .02), P(c, s.r, .02), P(c, s.r, -.18), P(a, s.r, -.18), [0, 0, 1, 1], K) : d.quad(P(c, s.r, -.02), P(a, s.r, -.02), P(a, s.r, .18), P(c, s.r, .18), [0, 0, 1, 1], K); }
    }
    d.box(0, s.body[0][2] + .02, f - .005, s.W * .55, .1, .05, 0, K); d.box(0, .22, f + .1, s.W * .84, .1, .1, 0, K); d.box(0, .24, r - .08, s.W * .84, .1, .1, 0, K);
    const plate = k === 'kei' || k === 'truck' ? [.86, .7, .1] : [.85, .86, .84]; d.box(0, .42, f - .03, .33, .165, .02, 0, plate); d.box(0, .5, r + .005, .33, .165, .02, 0, plate);
    for (const x of [-1, 1]) { d.box(x * (wh + .06), s.top[0][2] + .06, s.top[0][0] + .42, .17, .13, .08, 0, K); d.box(x * (wh - .22), .62, f + .06, .3, .13, .1, 0, [.75, .78, .8]); d.box(x * (wh - .13), .68, r - .06, .17, k === 'hatch' ? .16 : .34, .07, 0, [.34, .012, .012]); }
    const rear = new Geo(), front = new Geo();
    for (const x of [-1, 1]) { rear.box(x * (wh - .13), .69, r - .03, .15, k === 'hatch' ? .14 : .3, .07, 0, w); front.box(x * (wh - .22), .635, f + .035, .22, .095, .08, 0, w); }
    out[k] = { L: s.L, W: s.W, body: smooth(b.build()), detail: smooth(d.build(), .8), rear: rear.build(), front: front.build() };
  }
  return out;
}
export const CAR_COLORS = [0xf2f2ef, 0xf2f2ef, 0xe9e8e3, 0x16171a, 0x16171a, 0x9ea3a8, 0x9ea3a8, 0x5e6468, 0x27364f, 0x6e1b1e, 0x7a8f86, 0xc9b99a, 0x2f5a78, 0x8c4a2b].map(c => new T.Color(c));
export const carMats = () => ({ body: new T.MeshStandardMaterial({ roughness: .28, metalness: .25, envMapIntensity: 1.1 }), detail: new T.MeshStandardMaterial({ vertexColors: true, roughness: .2, metalness: .05 }) });
