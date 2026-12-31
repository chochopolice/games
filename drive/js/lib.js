// 共通部品: 乱数・頂点ビルダー・手続きテクスチャ
import * as T from '../vendor/three.min.js';
export { T };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 位置・法線・UV・頂点色をためて1つのメッシュにまとめる
export class Geo {
  constructor(gamma = 1) { this.gm = gamma; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get size() { return this.i.length; }
  v(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
  // a=左下 b=右下 c=右上 d=左上（外側から見て反時計回り）
  quad(a, b, c, d, uv, col) {
    const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = this.v(...a, nx, ny, nz, uv[0], uv[1], col); this.v(...b, nx, ny, nz, uv[2], uv[1], col); this.v(...c, nx, ny, nz, uv[2], uv[3], col); this.v(...d, nx, ny, nz, uv[0], uv[3], col);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, uv, col) {
    const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = Math.hypot(nx, ny, nz) || 1;
    const k = this.v(...a, nx / l, ny / l, nz / l, uv[0], uv[1], col); this.v(...b, nx / l, ny / l, nz / l, uv[2], uv[3], col); this.v(...c, nx / l, ny / l, nz / l, uv[4], uv[5], col);
    this.i.push(k, k + 1, k + 2);
  }
  // 底面中心(x,y,z) 幅w 高さh 奥行d 回転a
  box(x, y, z, w, h, d, a, col, s = 1, bottom = false) {
    const co = Math.cos(a), si = Math.sin(a), L = (lx, ly, lz) => [x + lx * co - lz * si, y + ly, z + lx * si + lz * co], W = w / 2, D = d / 2;
    this.quad(L(-W, 0, D), L(W, 0, D), L(W, h, D), L(-W, h, D), [0, 0, w * s, h * s], col);
    this.quad(L(W, 0, D), L(W, 0, -D), L(W, h, -D), L(W, h, D), [0, 0, d * s, h * s], col);
    this.quad(L(-W, 0, -D), L(-W, 0, D), L(-W, h, D), L(-W, h, -D), [0, 0, d * s, h * s], col);
    this.quad(L(W, 0, -D), L(-W, 0, -D), L(-W, h, -D), L(W, h, -D), [0, 0, w * s, h * s], col);
    this.quad(L(-W, h, D), L(W, h, D), L(W, h, -D), L(-W, h, -D), [0, 0, w * s, d * s], col);
    if (bottom) this.quad(L(-W, 0, -D), L(W, 0, -D), L(W, 0, D), L(-W, 0, D), [0, 0, w * s, d * s], col);
  }
  cyl(x, y, z, r0, r1, h, seg, col, cap = true) {
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const q = this.v(x + cb * r0, y, z + sb * r0, cb, 0, sb, (k + 1) / seg, 0, col); this.v(x + ca * r0, y, z + sa * r0, ca, 0, sa, k / seg, 0, col);
      this.v(x + ca * r1, y + h, z + sa * r1, ca, 0, sa, k / seg, h, col); this.v(x + cb * r1, y + h, z + sb * r1, cb, 0, sb, (k + 1) / seg, h, col);
      this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
      if (cap) this.tri([x, y + h, z], [x + cb * r1, y + h, z + sb * r1], [x + ca * r1, y + h, z + sa * r1], [0, 0, 0, 0, 0, 0], col);
    }
  }
  // 2点を結ぶ角棒
  bar(a, b, t, col) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new T.Vector3(0, 1, 0); if (Math.abs(d.y) > .95) s.set(1, 0, 0);
    const u = new T.Vector3().crossVectors(d, s).normalize().multiplyScalar(t / 2), w = new T.Vector3().crossVectors(u, d).normalize().multiplyScalar(t / 2);
    const P = (q, i, j) => [q[0] + u.x * i + w.x * j, q[1] + u.y * i + w.y * j, q[2] + u.z * i + w.z * j], U = [0, 0, 1, 1];
    for (const [i, j, k, l] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) this.quad(P(a, i, j), P(a, k, l), P(b, k, l), P(b, i, j), U, col);
  }
  build() {
    const g = new T.BufferGeometry(), n = this.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { N[k * 4 + j] = this.n[k * 3 + j] * 127; C[k * 4 + j] = Math.pow(clamp(this.c[k * 3 + j], 0, 1), this.gm) * 255; }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3));
    const nb = new T.InterleavedBuffer(N, 4), cb = new T.InterleavedBuffer(C, 4);
    g.setAttribute('normal', new T.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('color', new T.InterleavedBufferAttribute(cb, 3, 0, true));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(n > 65535 ? new T.BufferAttribute(new Uint32Array(this.i), 1) : new T.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingSphere(); this.p = this.n = this.u = this.c = this.i = null; return g;
  }
}

// ---- テクスチャ
export function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
// 繰り返し可能なノイズ (0..1)
export function noise(n, cells, seed, oct = 4) {
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const c = cells << o, r = rng(seed + o * 97), g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < n; y++) { const fy = y / n * c, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = y0 * c, b = (y0 + 1) % c * c;
      for (let x = 0; x < n; x++) { const fx = x / n * c, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % c;
        out[y * n + x] += amp * lerp(lerp(g[a + x0], g[a + x1], sx), lerp(g[b + x0], g[b + x1], sx), sy); } }
    tot += amp; amp *= .55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
export let ANISO = 8; export const setAniso = v => ANISO = v;
export function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = ANISO; return t;
}
export function pixels(n, f) { return canvas(n, n, (g) => { const im = g.createImageData(n, n), d = im.data; for (let i = 0; i < n * n; i++) { const q = f(i % n, i / n | 0, i); d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = q[3] === undefined ? 255 : q[3]; } g.putImageData(im, 0, 0); }); }
export function normalFrom(h, n, s) { return tex(pixels(n, (x, y) => { const X = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], Y = h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x], a = -X * s, b = Y * s, l = Math.hypot(a, b, 1); return [(a / l * .5 + .5) * 255, (b / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255]; }), { srgb: false }); }
export function lum(c) { const n = c.width, d = c.getContext('2d').getImageData(0, 0, n, n).data, o = new Float32Array(n * n); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255; return o; }
export const FONT = '"Noto Sans JP","Noto Sans CJK JP","Hiragino Sans","Yu Gothic",sans-serif';

export function makeTextures() {
  const X = {}, N = 512;
  { // アスファルト
    const big = noise(N, 4, 11, 4), fine = noise(N, 128, 5, 2), r = rng(3), h = new Float32Array(N * N);
    for (let i = 0; i < h.length; i++) h[i] = fine[i] * .75 + (r() < .055 ? .5 : 0) + r() * .22;
    const c = pixels(N, (x, y, i) => { const v = 70 + (big[i] - .5) * 34 + (h[i] - .45) * 52; return [v, v * .995, v * .985]; });
    const g = c.getContext('2d'); g.strokeStyle = 'rgba(22,22,24,.5)'; g.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) { let x = r() * N, y = r() * N; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 22; j++) { x += (r() - .5) * 26; y += r() * 13; g.lineTo(x, y); } g.stroke(); }
    X.road = tex(c); X.roadN = normalFrom(h, N, 1.1);
  }
  { // 歩道のインターロッキング
    const n = noise(N, 32, 21, 3), c = canvas(N, N, g => { const r = rng(8); g.fillStyle = '#77736c'; g.fillRect(0, 0, N, N); const w = 64, h = 32; for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const v = 146 + r() * 26 | 0; g.fillStyle = `rgb(${v},${v * .965 | 0},${v * .92 | 0})`; g.fillRect(x * w + (y % 2) * 32 + 1.5, y * h + 1.5, w - 3, h - 3); } const im = g.getImageData(0, 0, N, N); for (let i = 0; i < n.length; i++) { const k = .84 + n[i] * .32; for (let j = 0; j < 3; j++) im.data[i * 4 + j] *= k; } g.putImageData(im, 0, 0); });
    X.walk = tex(c); X.walkN = normalFrom(lum(c), N, 1.6);
  }
  { // 草地・土
    const a = noise(N, 6, 31, 5), b = noise(N, 64, 33, 3), r = rng(9);
    X.land = tex(pixels(N, (x, y, i) => { const m = clamp((a[i] - .42) * 5, 0, 1), k = .68 + b[i] * .6 + (r() - .5) * .22; return [lerp(104, 134, m) * k, lerp(116, 122, m) * k, lerp(62, 92, m) * k]; }));
    X.lawn = tex(pixels(N, (x, y, i) => { const k = .62 + b[i] * .62 + (r() - .5) * .3 + (a[i] - .5) * .4; return [92 * k, 128 * k, 54 * k]; }));
    X.gravel = tex(pixels(N, (x, y, i) => { const k = .7 + b[i] * .5 + (r() - .5) * .3 + (a[i] - .5) * .3; return [160 * k, 154 * k, 144 * k]; }));
    X.paddy = tex(canvas(N, N, g => { const q = pixels(N, (x, y, i) => { const row = Math.pow(Math.abs(Math.sin(y / N * Math.PI * 16)), .7), k = (.5 + row * .55) * (.72 + b[i] * .5) * (.85 + a[i] * .3); return [142 * k, 148 * k, 58 * k]; }); g.drawImage(q, 0, 0); g.globalAlpha = .5; const rr = rng(4); for (let k = 0; k < 9000; k++) { const y = ((rr() * 16 | 0) + .5 + (rr() - .5) * .8) / 16 * N, x = rr() * N; g.strokeStyle = rr() < .5 ? '#c0b455' : '#6f7f2e'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rr() - .5) * 6, y - 5 * rr()); g.stroke(); } }));
  }
  { // 外壁サイディング・ブロック塀・屋根瓦
    const n = noise(N, 8, 41, 5), f = noise(N, 128, 44, 2);
    const wall = pixels(N, (x, y, i) => { const b = y % 64, k = (b < 3 ? .72 : b < 6 ? 1.05 : 1) * (.93 + n[i] * .1) * (.95 + f[i] * .1); return [238 * k, 238 * k, 238 * k]; });
    X.wall = tex(wall); X.wallN = normalFrom(lum(wall), N, 2);
    const block = pixels(N, (x, y, i) => { const r = y / 64 | 0, b = y % 64, q = (x + (r % 2) * 64) % 128, k = (b < 4 || q < 4 ? .74 : 1) * (.72 + n[i] * .4) * (.86 + f[i] * .28); return [214 * k, 212 * k, 205 * k]; });
    X.block = tex(block); X.blockN = normalFrom(lum(block), N, 2.2);
    const bt = pixels(N, (x, y, i) => { const k = (.8 + n[i] * .26 + (f[i] - .5) * .1) * (x % 256 < 2 || y % 256 < 2 ? .82 : 1); return [226 * k, 224 * k, 217 * k]; }); X.beton = tex(bt); X.betonN = normalFrom(lum(bt), N, 1.2);
    const h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = Math.pow(Math.abs(Math.sin(x / N * Math.PI * 8)), .6) * .55 + (y % 64) / 64 * .45;
    X.roof = tex(pixels(N, (x, y, i) => { const k = (.52 + h[i] * .5) * (y % 64 < 4 ? .55 : 1) * (.84 + n[i] * .34); return [230 * k, 230 * k, 230 * k]; })); X.roofN = normalFrom(h, N, 5);
  }
  { // 窓・扉アトラス 4x4
    const S = 256, lit = [4, 5, 7, 11, 13];
    const draw = (g, em) => { const r = rng(77); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
      for (let k = 0; k < 16; k++) { const x = k % 4 * S, y = (k / 4 | 0) * S, L = lit.includes(k); g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, S, S); g.clip();
        if (em) { if (!L) { g.restore(); continue; } }
        const glass = (a, b, w, h) => { const q = g.createLinearGradient(a, b, a + w * .3, b + h); if (L) { q.addColorStop(0, em ? '#ffd79a' : '#8c8270'); q.addColorStop(1, em ? '#e8a758' : '#6a604e'); } else { q.addColorStop(0, '#6d7f8b'); q.addColorStop(1, '#2c363d'); } g.fillStyle = q; g.fillRect(a, b, w, h); };
        const frame = c => { g.strokeStyle = em ? '#000' : c; };
        if (k < 3 || (k >= 4 && k < 7)) { // 引違い窓
          glass(0, 0, S, S); for (let j = 0; j < (k % 4 === 1 ? 9 : 26); j++) { const cx = j < 13 ? j * 7 : S - (j - 12) * 7; g.fillStyle = em ? `rgba(255,190,110,${.2 + r() * .3})` : `rgba(${L ? '222,205,176' : '205,208,205'},${.38 + r() * .4})`; g.fillRect(cx, 0, 7, S); }
          if (k % 4 === 2 && !em) { for (let j = 0; j < 24; j++) { g.fillStyle = `rgba(214,214,208,${j % 2 ? .75 : .5})`; g.fillRect(0, j * 6, S, 5); } }
          frame(k % 2 ? '#3a3633' : '#c9cbc9'); g.lineWidth = 15; g.strokeRect(7, 7, S - 14, S - 14); g.lineWidth = 11; g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.stroke();
        } else if (k === 3 || k === 7) { g.fillStyle = L ? (em ? '#d9a868' : '#a89c86') : '#8d9a9c'; g.fillRect(0, 0, S, S); if (!em) for (let j = 0; j < 500; j++) { g.fillStyle = `rgba(255,255,255,${r() * .16})`; g.fillRect(r() * S, r() * S, 8, 8); } frame('#d5d6d3'); g.lineWidth = 24; g.strokeRect(12, 12, S - 24, S - 24); }
        else if (k === 8 || k === 9) { g.fillStyle = k === 8 ? '#6b4528' : '#33302f'; g.fillRect(0, 0, S, S); for (let j = 0; j < 40; j++) { g.fillStyle = `rgba(${k === 8 ? '30,16,8' : '120,115,110'},${r() * .25})`; g.fillRect(j * 6.4, 0, 2 + r() * 3, S); } g.fillStyle = '#9fb0b5'; g.fillRect(168, 24, 26, 190); g.fillStyle = '#c9c9c5'; g.fillRect(40, 96, 12, 74); g.strokeStyle = '#1e1a18'; g.lineWidth = 12; g.strokeRect(6, 6, S - 12, S - 12); }
        else if (k === 10 || k === 11) { glass(0, 0, S, S); if (!em || L) for (let j = 0; j < 16; j++) { g.fillStyle = em ? `rgba(255,240,215,.7)` : `rgba(${150 + r() * 100 | 0},${130 + r() * 90 | 0},${110 + r() * 80 | 0},.38)`; g.fillRect(8 + r() * 220, 110 + r() * 100, 16 + r() * 26, 20 + r() * 34); } if (em) { g.fillStyle = 'rgba(255,246,225,.85)'; g.fillRect(0, 0, S, 26); } frame('#aeb3b5'); g.lineWidth = 9; g.strokeRect(4, 4, S - 8, S - 8); }
        else if (k === 12 || k === 13) { glass(0, 0, S, S); frame('#d9dad6'); g.lineWidth = 10; for (let j = 0; j <= 4; j++) { g.beginPath(); g.moveTo(j * 64, 0); g.lineTo(j * 64, S); g.stroke(); } g.strokeRect(0, 0, S, S); }
        else if (k === 14) { for (let j = 0; j < 22; j++) { g.fillStyle = j % 2 ? '#b9bab6' : '#a3a4a1'; g.fillRect(0, j * 12, S, 12); } }
        else { g.fillStyle = '#d8d7d2'; g.fillRect(0, 0, S, S); for (let j = 0; j < 20; j++) { g.fillStyle = 'rgba(60,60,60,.35)'; g.fillRect(j * 13, 18, 3, S - 30); } }
        g.restore(); } };
    X.win = tex(canvas(1024, 1024, g => draw(g, false)), { repeat: false }); X.winE = tex(canvas(1024, 1024, g => draw(g, true)), { repeat: false });
  }
  { // 葉
    const leaf = (cols, seed, S = 256) => { const t = tex(canvas(S, S, g => { const r = rng(seed); for (let k = 0; k < 620; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * S * .45, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, s = 5 + r() * 9; g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = cols[r() * cols.length | 0]; g.beginPath(); g.ellipse(0, 0, s, s * .45, 0, 0, 6.3); g.fill(); g.restore(); } }), { repeat: false }); return t; };
    X.leaf = leaf(['#3f5f24', '#4d702b', '#5a7d33', '#345020', '#6c8d3c'], 5); X.needle = leaf(['#23421f', '#2c4d25', '#1c381b', '#365a2c'], 6); X.broad = leaf(['#567a2c', '#668c35', '#779b40', '#44661f', '#8aa349'], 7);
    X.tuft = tex(canvas(256, 128, g => { const r = rng(14), cs = ['#66752f', '#7d8a3c', '#8f8f4b', '#55682a', '#a59a5b']; for (let k = 0; k < 230; k++) { const x = 14 + r() * 228, h = 24 + r() * 92, b = (r() - .5) * 40; g.strokeStyle = cs[r() * 5 | 0]; g.lineWidth = 1.4 + r() * 2.2; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x, 128 - h * .6, x + b, 128 - h); g.stroke(); } }), { repeat: false });
  }
  { // 白線（かすれ）
    const n = noise(256, 24, 61, 3), f = noise(256, 100, 62, 2);
    X.paint = tex(pixels(256, (x, y, i) => { const a = clamp((n[i] * .6 + f[i] * .4 - .3) * 9, .12, 1); return [235, 235, 230, a * 255]; }));
  }
  { const h = noise(256, 6, 71, 4); X.waterN = normalFrom(h, 256, 9); }
  return X;
}

// 文字アトラス: add(文字,背景,文字色,縦横比) → uv
export class SignAtlas {
  constructor(S = 4096, H = 2048) { this.c = canvas(S, H, () => { }); this.g = this.c.getContext('2d'); this.S = S; this.H = H; this.y = 0; this.rows = []; this.map = new Map(); }
  put(key, w, h, f) {
    if (this.map.has(key)) return this.map.get(key); const S = this.S, H = this.H;
    let r = this.rows.filter(q => q.h >= h && q.h <= h * 2.2 && q.x + w <= S).sort((a, b) => a.h - b.h)[0]; // 高さの近い段に詰める
    if (!r) { if (this.y + h > H) { console.error('sign atlas full', key); return [0, 0, .001, .001]; } r = { y: this.y, h, x: 0 }; this.rows.push(r); this.y += h + 2; }
    const g = this.g, x = r.x, y = r.y; r.x += w + 2; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(g, w, h); g.restore();
    const uv = [(x + .5) / S, 1 - (y + h - .5) / H, (x + w - .5) / S, 1 - (y + .5) / H]; this.map.set(key, uv); return uv;
  }
  text(s, bg, fg, w = 512, h = 128, size = .62, vertical = false) {
    return this.put([s, bg, fg, w, h].join(), w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (vertical) { const n = [...s].length, fs = Math.min(w * .74, h / n * .86); g.font = `900 ${fs}px ${FONT}`;[...s].forEach((ch, i) => g.fillText(ch, w / 2, h * (i + .5) / n + 2)); }
      else { let fs = h * size; g.font = `900 ${fs}px ${FONT}`; const m = g.measureText(s).width; if (m > w * .9) { fs *= w * .9 / m; g.font = `900 ${fs}px ${FONT}`; } g.fillText(s, w / 2, h / 2 + fs * .04); } });
  }
  texture() { return tex(this.c, { repeat: false }); }
}
