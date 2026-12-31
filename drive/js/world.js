// 街の生成: OpenStreetMap由来の map.json から道路・建物・電柱・鉄道などを組み立てる
import { T, Geo, rng, clamp, lerp, tex, SignAtlas, FONT, noise, pixels } from './lib.js';
import { SPECS, parkType, paintFor } from './fleet.js';
export const TS = 200;
const W3 = [1, 1, 1], tick = () => new Promise(r => setTimeout(r));

// 広い面の繰り返し感を消す
function macro(m, k = .23) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
   { float q = texture2D(map, vMapUv * .083).g + texture2D(map, vMapUv * .019 + .37).g; float a = texture2D(map, vec2(.5), 9.).g * 2.; diffuseColor.rgb *= 1. + clamp((q - a) / max(a, .01) * ${(k * 10).toFixed(2)}, -.3, .3); }`); };
  return m;
}
// 壁: 足元の汚れ・雨だれ・色むら
function grime(m, k = 1) {
  m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = 'varying vec3 vWP;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
   { float h=vWP.x+vWP.z,a=texture2D(map,vec2(.5),9.).g,n=texture2D(map,vec2(h*.031,vWP.y*.017)).g/a-1.,r=texture2D(map,vec2(h*.41,vWP.y*.012+.3)).g/a-1.;
     float low=exp(-max(vWP.y,0.)*2.2);diffuseColor.rgb*=1.+clamp(n*.7,-.12,.08)-clamp(-r*.9,0.,.12)*${k.toFixed(1)};diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.6,.54),clamp(low*(.5+n*1.5)*${k.toFixed(1)},0.,.6)); }`); }; m.customProgramCacheKey = () => 'grime' + k; return m;
}
export function makeMaterials(X) {
  { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d', { willReadFrequently: true }), L = v => Math.pow(v / 255, 2.2); for (const k of FLAT) { if (!X[k]?.image) continue; g.drawImage(X[k].image, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data, a = [0, 0, 0]; for (let i = 0; i < 64; i++) for (let j = 0; j < 3; j++) a[j] += L(d[i * 4 + j]) / 64; MEAN[k] = k === 'road' ? a.map(v => v * 1.25) : a; } }
  const S = o => new T.MeshStandardMaterial(o), M = {}, V = (a) => new T.Vector2(a, a);
  M.road = S({ map: X.road, normalMap: X.roadN, normalScale: V(.8), roughness: .9, vertexColors: true });
  M.road.onBeforeCompile = s => { s.uniforms.tMac = { value: X.roadM }; s.fragmentShader = 'uniform sampler2D tMac;vec3 mac;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    { vec2 q=vMapUv*.125;mac=texture2D(tMac,q).rgb;vec3 m2=texture2D(tMac,q*.31+.4).rgb;float far=texture2D(map,vMapUv*.21).g;diffuseColor.rgb*=1.0+far*3.4;
      diffuseColor.rgb*=(mac.r*2.)*(m2.r*.9+.55);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),max(mac.g*.8,mac.b*.88)); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness-(mac.r-.5)*.5-mac.b*.42-(1.-mac.r)*.14,.3,1.);'); };
  M.walk = macro(S({ map: X.walk, normalMap: X.walkN, roughness: .86, vertexColors: true }), .1);
  M.land = macro(S({ map: X.land, normalMap: X.landN, roughness: 1, vertexColors: true }), .17); M.lawn = macro(S({ map: X.lawn, normalMap: X.lawnN, roughness: 1, vertexColors: true }), .15);
  M.gravel = macro(S({ map: X.gravel, normalMap: X.gravelN, roughness: .95, vertexColors: true }), .14); M.paddy = macro(S({ map: X.paddy, normalMap: X.paddyN, roughness: 1, vertexColors: true }), .16);
  M.wall = grime(S({ map: X.wall, normalMap: X.wallN, normalScale: V(.8), roughness: .8, vertexColors: true })); M.wall2 = grime(S({ map: X.wall2, normalMap: X.wall2N, normalScale: V(.9), roughness: .62, vertexColors: true })); M.wall3 = grime(S({ map: X.wall3, normalMap: X.wall3N, normalScale: V(.9), roughness: .9, vertexColors: true }), 1.3); M.conc = grime(S({ map: X.block, normalMap: X.blockN, roughness: .92, vertexColors: true }), 1.2);
  M.beton = grime(S({ map: X.beton, normalMap: X.betonN, roughness: .9, vertexColors: true }), .8);
  M.roof = macro(S({ map: X.roof, normalMap: X.roofN, normalScale: V(1.2), roughness: .55, vertexColors: true }), .08); M.det = S({ vertexColors: true, roughness: .55, metalness: .1 });
  M.win = S({ map: X.win, emissiveMap: X.winE, emissive: 0xffffff, emissiveIntensity: 0, roughness: .13, metalness: .1, envMapIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  M.paint = new T.MeshStandardMaterial({ map: X.paint, vertexColors: true, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  M.paint.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n diffuseColor.a*=1.-smoothstep(45.,130.,vViewPosition.z)*.85;'); }; // 遠くの細い線のちらつき止め
  M.water = S({ color: 0x33433b, roughness: .08, metalness: .1, normalMap: X.waterN, normalScale: new T.Vector2(.35, .35), envMapIntensity: 1.3 });
  M.sign = S({ roughness: .5, alphaTest: .5, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });
  M.flat = S({ vertexColors: true, roughness: .95 }); M.flat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.rgb*vColor.rgb;'); };
  M.wire = new T.LineBasicMaterial({ color: 0x17181a, transparent: true, opacity: .8 });
  const flat = T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
  const leaf = map => S({ map, alphaTest: .36, alphaToCoverage: true, side: T.DoubleSide, roughness: .9, vertexColors: true });
  M.leaf = [leaf(X.leaf), leaf(X.needle), leaf(X.broad), leaf(X.leaf)]; M.tuft = S({ map: X.tuft, alphaTest: .3, alphaToCoverage: true, side: T.DoubleSide, roughness: 1 });
  M.time = { value: 0 };
  for (const m of [...M.leaf, M.tuft]) m.onBeforeCompile = s => { s.uniforms.uT = M.time; s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', flat).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { float th=pow(saturate(dot(-normalize(vViewPosition),directionalLights[0].direction)),3.);reflectedLight.directDiffuse+=diffuseColor.rgb*diffuseColor.rgb*vec3(1.1,1.3,.5)*directionalLights[0].color*(.10+th*.55); }
    #endif`); s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .23; transformed.x += sin(uT * 1.3 + ph + position.y * 4.) * .012 * position.y; transformed.z += cos(uT * 1.1 + ph) * .01 * position.y;
    #endif`); };
  return M;
}

function treeGeo(type, far) {
  const g = new Geo(), r = rng(type * 7 + 3), br = [.0, 1, .03, .97]; // 幹は葉テクスチャ隅の茶色を使う
  const tr = [.33, .25, .18]; const trunk = (h, a, b) => { const n = g.p.length / 3; g.cyl(0, 0, 0, a, b, h, 5, tr, false); for (let k = n; k < g.p.length / 3; k++) { g.u[k * 2] = .012; g.u[k * 2 + 1] = .985; } };
  const shape = [{ y: .62, rx: .36, ry: .36, n: 26, s: .34, t: .5 }, { y: .56, rx: .2, ry: .44, n: 24, s: .26, t: .9 }, { y: .66, rx: .3, ry: .3, n: 24, s: .32, t: .55 }, { y: .5, rx: .42, ry: .45, n: 16, s: .5, t: .3 }][type];
  if (far) { for (let k = 0; k < 3; k++) { const a = k * 1.047, w = shape.rx * 1.25, dx = Math.cos(a) * w, dz = Math.sin(a) * w, y0 = shape.y - shape.ry * 1.05, y1 = shape.y + shape.ry * 1.12, i = g.v(-dx, y0, -dz, 0, 1, 0, 0, 0, [.5, .5, .5]); g.v(dx, y0, dz, 0, 1, 0, 1, 0, [.5, .5, .5]); g.v(dx * (type === 1 ? .25 : 1), y1, dz * (type === 1 ? .25 : 1), 0, 1, 0, type === 1 ? .65 : 1, 1, W3); g.v(-dx * (type === 1 ? .25 : 1), y1, -dz * (type === 1 ? .25 : 1), 0, 1, 0, type === 1 ? .35 : 0, 1, W3); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); } return g.build(); }
  if (type !== 3) trunk(shape.t, .028, .014);
  for (let k = 0; k < shape.n; k++) {
    const u = (k + .5) / shape.n, th = k * 2.399 + r() * .5, cy = 1 - 2 * u, q = Math.sqrt(1 - cy * cy), wd = type === 1 ? (1 - (cy + 1) / 2 * .8) * 1.25 : 1, k2 = .55 + r() * .4;
    const n = new T.Vector3(q * Math.cos(th), cy, q * Math.sin(th)), c = new T.Vector3(n.x * shape.rx * wd * k2, shape.y + n.y * shape.ry * k2, n.z * shape.rx * wd * k2);
    const t1 = new T.Vector3(-Math.sin(th), (r() - .5) * .6, Math.cos(th)).normalize(), t2 = new T.Vector3().crossVectors(n, t1).normalize().applyAxisAngle(t1, (r() - .5) * 1.2), s = shape.s * (type === 1 ? wd * .8 : 1) * (.8 + r() * .4) / 2, sh = .55 + .5 * clamp((c.y - shape.y + shape.ry) / (2 * shape.ry), 0, 1);
    const P = (a, b) => [c.x + t1.x * a * s + t2.x * b * s, c.y + t1.y * a * s + t2.y * b * s, c.z + t1.z * a * s + t2.z * b * s], col = [sh, sh, sh], N = [n.x, n.y * .7 + .45, n.z];
    const i = g.v(...P(-1, -1), ...N, 0, 0, col); g.v(...P(1, -1), ...N, 1, 0, col); g.v(...P(1, 1), ...N, 1, 1, col); g.v(...P(-1, 1), ...N, 0, 1, col); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return g.build();
}

// タイル内の地面・壁・屋根を、テクスチャの平均色を掛けた1つの形にまとめる（色は平方根で保存し、描くときに2乗）
const FLAT = ['land', 'lawn', 'gravel', 'paddy', 'road', 'walk', 'wall', 'wall2', 'wall3', 'beton', 'roof', 'win', 'fp'];
function flatten(G) {
  let n = 0, m = 0; for (const k of FLAT) if (G[k]?.size) { n += G[k].p.length / 3; m += G[k].i.length; } if (!m) return null;
  const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m); let o = 0, q = 0;
  for (const k of FLAT) { const g = G[k]; if (!g?.size) continue; const a = MEAN[k] || [.2, .22, .24], c = g.p.length / 3; P.set(g.p, o * 3); for (let i = 0; i < c; i++) for (let j = 0; j < 3; j++) { N[(o + i) * 4 + j] = g.n[i * 3 + j] * 127; C[(o + i) * 4 + j] = Math.sqrt(Math.min(1, Math.pow(clamp(g.c[i * 3 + j], 0, 1), g.gm) * a[j])) * 255; } for (let i = 0; i < g.i.length; i++) I[q++] = g.i[i] + o; o += c; }
  const r = new T.BufferGeometry(); r.setAttribute('position', new T.BufferAttribute(P, 3)); r.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(N, 4), 3, 0, true)); r.setAttribute('color', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(C, 4), 3, 0, true)); r.setIndex(new T.BufferAttribute(I, 1)); r.computeBoundingSphere(); return r;
}
const MEAN = { fp: [1, 1, 1] };
export async function buildWorld(D, X, M, progress) {
  const scene = new T.Group(), tiles = new Map(), R = rng(42), grid = new Map(), CELL = 16;
  const tile = (x, z) => { const k = Math.floor(clamp(x, -799, 799) / TS) + ',' + Math.floor(clamp(z, -799, 799) / TS); let t = tiles.get(k); if (!t) { const [i, j] = k.split(',').map(Number); t = { x: (i + .5) * TS, z: (j + .5) * TS, near: new T.Group(), mid: new T.Group(), far: new T.Group(), trees: [], cars: [], tufts: [], G: {} }; tiles.set(k, t); scene.add(t.near, t.mid, t.far); } return t; };
  const geo = (t, m) => t.G[m] || (t.G[m] = new Geo(['wall', 'wall2', 'wall3', 'roof', 'det', 'conc', 'beton'].includes(m) ? 2.1 : 1));
  const solid = (x, z, hw, hd, a, tag) => { const o = { x, z, hw, hd, c: Math.cos(a), s: Math.sin(a), tag }, r = Math.hypot(hw, hd); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = i * 4096 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(o); } return o; };
  const hill = new Float32Array(160000); { let i = 0; for (const v of D.hill) if (v < 0) i -= v; else hill[i++] = v / 10; }
  const hAt = (x, z) => { const u = clamp((x + 800) / 4 - .5, 0, 398), v = clamp((z + 800) / 4 - .5, 0, 398), i = u | 0, j = v | 0, a = u - i, b = v - j; return lerp(lerp(hill[j * 400 + i], hill[j * 400 + i + 1], a), lerp(hill[j * 400 + 400 + i], hill[j * 400 + 401 + i], a), b); };

  // ---- 地面と路面種別ラスタ
  const sc = document.createElement('canvas'); sc.width = sc.height = 1600; const sg = sc.getContext('2d', { willReadFrequently: true }); sg.fillStyle = '#000'; sg.fillRect(0, 0, 1600, 1600);
  const LAY = { land: ['land', .25, -.012, '#000000'], res: ['gravel', .3, -.012, '#000028'], wood: ['land', .22, -.012, '#000050'], farm: ['paddy', .16, -.09, '#000078'], park: ['lawn', .28, .0, '#0000a0'], school: ['gravel', .12, -.01, '#0000a0'], lot: ['road', .3, .0, '#0000c8'], plaza: ['walk', .5, .06, '#280000'], water: ['water', .05, -1.7, '#00ff00'], walk: ['walk', .5, .14, '#640000'], road: ['road', .25, 0, '#ff0000'] };
  const tint = { lot: [1.12, 1.12, 1.12], wood: [.62, .62, .55], res: [.92, .9, .86], school: [1.05, .95, .78] };
  let done = 0; const keys = Object.keys(D.tiles);
  for (const [k, [mat, sc2, y, css]] of Object.entries(LAY)) {
    sg.fillStyle = css;
    for (const key of keys) {
      const ps = D.tiles[key][k]; if (!ps) continue; const [ix, iz] = key.split(',').map(Number), ox = ix * TS, oz = iz * TS, t = tile(ox + 1, oz + 1), g = geo(t, mat), col = tint[k] || W3;
      for (const rings of ps) {
        const rr = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new T.Vector2(r[i] / 100 + ox, r[i + 1] / 100 + oz)); return o; });
        sg.beginPath(); for (const r of rr) { r.forEach((p, i) => i ? sg.lineTo(p.x + 800, p.y + 800) : sg.moveTo(p.x + 800, p.y + 800)); sg.closePath(); } sg.fill('evenodd');
        const base = g.p.length / 3, all = rr.flat(); for (const p of all) g.v(p.x, y, p.y, 0, 1, 0, p.x * sc2, p.y * sc2, col);
        for (const f of T.ShapeUtils.triangulateShape(rr[0], rr.slice(1))) { const [a, b, c] = f, A = all[a], B = all[b], C = all[c]; ((B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y)) > 0 ? g.i.push(base + a, base + b, base + c) : g.i.push(base + a, base + c, base + b); }
        if (k === 'water') for (const r of rr) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b.x - a.x, b.y - a.y); const e = v => Math.abs(v / TS - Math.round(v / TS)) < 1e-4; if ((e(a.x) && Math.abs(a.x - b.x) < .01) || (e(a.y) && Math.abs(a.y - b.y) < .01)) continue; const q = geo(t, 'conc'); q.quad([a.x, -2.2, a.y], [b.x, -2.2, b.y], [b.x, .02, b.y], [a.x, .02, a.y], [0, 0, L * .25, .55], [.62, .62, .58]); q.quad([b.x, -2.2, b.y], [a.x, -2.2, a.y], [a.x, .02, a.y], [b.x, .02, b.y], [0, 0, L * .25, .55], [.62, .62, .58]); }
      }
    }
    progress(.05 + .25 * ++done / 11, '道路と土地'); await tick();
  }
  const SF = new Uint8Array(1600 * 1600); { const d = sg.getImageData(0, 0, 1600, 1600).data; for (let i = 0; i < SF.length; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; SF[i] = g > 190 ? 1 : r > 170 ? 6 : r > 70 ? 3 : r > 25 ? 7 : b > 180 ? 2 : b > 140 ? 8 : b > 100 ? 5 : b > 60 ? 4 : b > 25 ? 9 : 0; } }
  // 0空き地 1水 2駐車場 3歩道 4林 5田 6車道 7広場 8公園 9宅地
  const surf = (x, z) => { const i = (x + 800) | 0, j = (z + 800) | 0; return i < 0 || j < 0 || i > 1599 || j > 1599 ? 10 : SF[j * 1600 + i]; };

  const onRoad = (x, z, r) => { if (surf(x, z) === 6) return true; for (let k = 0; k < 8; k++) if (surf(x + Math.cos(k * .785) * r, z + Math.sin(k * .785) * r) === 6) return true; return false; };

  // ---- 縁石
  for (const p of D.curb) for (let i = 0; i < p.length - 2; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
    const nx = -(bz - az) / L, nz = (bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2, s = surf(mx + nx * 1, mz + nz * 1) === 3 ? 1 : surf(mx - nx * 1, mz - nz * 1) === 3 ? -1 : 0; if (!s) continue;
    const g = geo(tile(mx, mz), 'beton'), o = .17 * s, c = [.86, .86, .83], U = [0, .06, L * .25, .1]; const A = [ax, 0, az], B = [bx, 0, bz], At = [ax, .145, az], Bt = [bx, .145, bz], Ai = [ax + nx * o, .145, az + nz * o], Bi = [bx + nx * o, .145, bz + nz * o];
    if (s > 0) { g.quad(B, A, At, Bt, U, c); g.quad(Bt, At, Ai, Bi, U, c); } else { g.quad(A, B, Bt, At, U, c); g.quad(At, Bt, Bi, Ai, U, c); }
  }

  // ---- 路面標示
  const strip = (ax, az, bx, bz, w, col = W3, y = .012) => { const L = Math.hypot(bx - ax, bz - az); if (L < .05) return; const nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2, g = geo(tile((ax + bx) / 2, (az + bz) / 2), 'paint'), u = (ax + az) * .3; g.quad([ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz], [u, 0, u + L * .4, w * .4], col); };
  const YL = [1, .62, .12];
  for (const [t, w, p] of D.lines) {
    if (t !== 'd') { for (let i = 0; i < p.length - 2; i += 2) strip(p[i], p[i + 1], p[i + 2], p[i + 3], w, t === 'y' ? YL : W3); continue; }
    let on = true, left = 5; for (let i = 0; i < p.length - 2; i += 2) { let ax = p[i], az = p[i + 1]; const bx = p[i + 2], bz = p[i + 3]; let L = Math.hypot(bx - ax, bz - az); const dx = (bx - ax) / (L || 1), dz = (bz - az) / (L || 1); while (L > 1e-3) { const s = Math.min(L, left); if (on) strip(ax, az, ax + dx * s, az + dz * s, w); ax += dx * s; az += dz * s; L -= s; left -= s; if (left < 1e-3) { on = !on; left = 5; } } }
  }
  const atlas = new SignAtlas(), decal = (x, z, dx, dz, w, l, uv, y = .013) => { const g = geo(tile(x, z), 'sign'), rx = -dz * w / 2, rz = dx * w / 2, fx = dx * l / 2, fz = dz * l / 2; g.quad([x - rx - fx, y, z - rz - fz], [x + rx - fx, y, z + rz - fz], [x + rx + fx, y, z + rz + fz], [x - rx + fx, y, z - rz + fz], uv, W3); };
  const roadText = (s, col, w = 128, h = 384) => atlas.put('rd' + s, w, h, g => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; const ch = /\d/.test(s) ? [s] : [...s], n = ch.length; ch.forEach((c, i) => { g.save(); g.translate(w / 2, h * (i + .5) / n); g.scale(1, 1); g.font = `800 ${Math.min(w * .95, h / n * .8)}px ${FONT}`; g.scale(1, h / n / Math.min(w * .95, h / n * .8) * (n > 1 ? .82 : 1.02)); g.fillText(c, 0, 0); g.restore(); }); });
  const tomare = roadText('止まれ', '#ecece6'), spd = { 40: roadText('40', '#e79a22', 200, 420), 30: roadText('30', '#e79a22', 200, 420), 50: roadText('50', '#e79a22', 200, 420) };
  const manhole = atlas.put('mh', 128, 128, g => { g.fillStyle = '#4d4c4a'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#2b2a29'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (Math.hypot(i - 4, j - 4) < 4.2) { g.fillStyle = (i + j) % 2 ? '#6b6a67' : '#393837'; g.fillRect(12 + i * 12, 12 + j * 12, 9, 9); } });
  const stopSign = atlas.put('stop', 192, 176, g => { g.beginPath(); g.moveTo(8, 6); g.lineTo(184, 6); g.lineTo(96, 170); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#f4f4f0'; g.fillStyle = '#c8161d'; g.stroke(); g.fill(); g.fillStyle = '#fff'; g.font = `900 40px ${FONT}`; g.textAlign = 'center'; g.fillText('止まれ', 96, 66); });
  const limit = n => atlas.put('lim' + n, 160, 160, g => { g.fillStyle = '#c8161d'; g.beginPath(); g.arc(80, 80, 78, 0, 7); g.fill(); g.fillStyle = '#f5f5f2'; g.beginPath(); g.arc(80, 80, 58, 0, 7); g.fill(); g.fillStyle = '#17408f'; g.font = `900 74px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 80, 85); });
  const back = atlas.text(' ', '#8d9092', '#000', 32, 32);
  // 板（正面が進行方向 d の逆を向く）
  const board = (x, y, z, dx, dz, w, h, uv, hasBack = true) => { const g = geo(tile(x, z), 'sign'), rx = -dz * w / 2, rz = dx * w / 2; g.quad([x - rx, y, z - rz], [x + rx, y, z + rz], [x + rx, y + h, z + rz], [x - rx, y + h, z - rz], uv, W3); if (hasBack) { const e = .02; g.quad([x + rx + dx * e, y, z + rz + dz * e], [x - rx + dx * e, y, z - rz + dz * e], [x - rx + dx * e, y + h, z - rz + dz * e], [x + rx + dx * e, y + h, z + rz + dz * e], uv === stopSign || String(uv).length < 0 ? uv : hasBack === 2 ? uv : back, W3); } };
  const GRAY = [.62, .63, .63], pole = (x, z, h, r = .035, col = GRAY) => { geo(tile(x, z), 'det').cyl(x, 0, z, r, r, h, 6, col); solid(x, z, r + .03, r + .03, 0, 'pole'); };
  const offRoad = (x, z, lx, lz) => { for (let i = 0; i < 12 && [6, 1].includes(surf(x, z)); i++) { x += lx * .6; z += lz * .6; } return [x, z]; };

  for (const [x, z, dx, dz, w, type] of D.stops) { // 停止線・止まれ
    const lx = dz, lz = -dx, h = w / 2 - .35; strip(x + lx * .1, z + lz * .1, x + lx * h, z + lz * h, .45);
    if (!type) { const c = w / 4; if (surf(x - dx * 3, z - dz * 3) === 6) decal(x - dx * 3.4 + lx * c, z - dz * 3.4 + lz * c, dx, dz, Math.min(1.5, w * .33), 4, tomare); const [px, pz] = offRoad(x + lx * (w / 2 + .5), z + lz * (w / 2 + .5), lx, lz); pole(px, pz, 2.7); board(px - dx * .05, 1.95, pz - dz * .05, dx, dz, .8, .73, stopSign, false); geo(tile(px, pz), 'det').box(px, 2.2, pz, .3, .35, .03, Math.atan2(dz, dx) + Math.PI / 2, GRAY); }
  }
  for (const [x, z, dx, dz, w] of D.cross) for (let o = -w / 2 + .5; o < w / 2 - .3; o += .95) { const cx = x + dz * o, cz = z - dx * o; strip(cx - dx * 1.6, cz - dz * 1.6, cx + dx * 1.6, cz + dz * 1.6, .47); }

  // ---- 信号機（日本式の横型）
  const sigNodes = new Map(D.sig.map((n, i) => [n, { i, set: i % 2, axis: null }])), lamps = {}; let nLamp = 0;
  const signals = []; // 停止線ごと
  D.stops.forEach((s, si) => {
    const [x, z, dx, dz, w, type, ei, nn] = s; if (!type) { signals.push({ x, z, dx, dz, w, type, ei, nn }); return; }
    const N = sigNodes.get(nn), P = D.nodes[nn], a = Math.atan2(dz, dx); if (N.axis === null) N.axis = a; const g = Math.abs(Math.sin(a - N.axis)) > .707 ? 1 : 0; signals.push({ x, z, dx, dz, w, type, ei, nn, set: N.set, g });
    const f = Math.hypot(P[0] - x, P[1] - z) * 2 - 2, lx = dz, lz = -dx; let [px, pz] = offRoad(x + dx * f + lx * (w / 2 + .9), z + dz * f + lz * (w / 2 + .9), lx, lz);
    const G = geo(tile(px, pz), 'det'); G.cyl(px, 0, pz, .1, .075, 6.1, 8, GRAY); solid(px, pz, .14, .14, 0, 'pole');
    const q = (px - x) * lx + (pz - z) * lz, inner = Math.max(w / 4, q - 5.5), hx = px - lx * (q - inner), hz = pz - lz * (q - inner); G.bar([px, 5.75, pz], [hx, 5.95, hz], .07, GRAY); G.bar([px, 5.35, pz], [hx, 5.6, hz], .05, GRAY);
    const ang = Math.atan2(dz, dx) + Math.PI / 2; G.box(hx, 5.42, hz, 1.28, .44, .2, ang, [.72, .73, .72], 1, true);
    for (let c = 0; c < 3; c++) { // 左から 青・黄・赤
      const o = (1 - c) * .4, cx = hx + lx * o - dx * .115, cz = hz + lz * o - dz * .115, key = `${N.set}${g}${c}`, Lg = lamps[key] || (lamps[key] = new Geo()), y = 5.64, r = .15;
      for (let k = 0; k < 14; k++) { const a0 = k / 14 * 6.283, a1 = (k + 1) / 14 * 6.283, pt = t => [cx - lx * Math.cos(t) * r, y + Math.sin(t) * r, cz - lz * Math.cos(t) * r]; Lg.tri([cx, y, cz], pt(a0), pt(a1), [0, 0, 0, 0, 0, 0], W3); }
      G.box(cx - dx * .1, y + .15, cz - dz * .1, .34, .025, .24, ang, [.5, .51, .5], 1, true); nLamp++;
    }
    const nm = D.jname[nn]; if (nm) board(hx - lx * 1.75, 5.4, hz - lz * 1.75, dx, dz, 1.9, .46, atlas.text(nm, '#f3f3ef', '#1c3f8f', 420, 100, .74), true);
  });
  const LC = [[0x18ffb0, 0x07251c], [0xffc020, 0x2b2006], [0xff2a18, 0x2c0705]], lampM = {};
  for (const k in lamps) { const m = new T.MeshBasicMaterial({ toneMapped: false }); lampM[k] = m; scene.add(new T.Mesh(lamps[k].build(), m)); }
  const sigState = (set, g, t) => { t = (t + set * 13 + (g ? 26 : 0)) % 52; return t < 21 ? 0 : t < 24 ? 1 : 2; };
  progress(.36, '信号と標識'); await tick();

  // ---- 速度標示・マンホール・ガードパイプ
  D.edges.forEach(([a, b, c, n, p], ei) => {
    let L = 0; const seg = []; for (let i = 0; i < p.length - 2; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); seg.push([L, l, i]); L += l; } const at = s => { for (const [s0, l, i] of seg) if (s <= s0 + l || i === p.length - 4) { const t = (s - s0) / (l || 1); return [lerp(p[i], p[i + 2], t), lerp(p[i + 1], p[i + 3], t), (p[i + 2] - p[i]) / (l || 1), (p[i + 3] - p[i + 1]) / (l || 1)]; } };
    if (c !== 'svc' && L > 26) for (let s = 12 + R() * 10; s < L - 10; s += 34 + R() * 30) { const q = at(s), o = (R() - .5) * 2.6; decal(q[0] + q[3] * o, q[1] - q[2] * o, q[2], q[3], .66, .66, manhole, .008); }
    const wd = { sec: 7.6, ter: 7, big: 14.6, res: 5.2 }[c], lim = c === 'sec' ? 50 : c === 'res' ? 30 : 40;
    if (wd && L > (c === 'res' ? 110 : 70)) for (const d of [1, -1]) { const q = at(L * (d > 0 ? .4 : .6)), dx = q[2] * d, dz = q[3] * d, lx = dz, lz = -dx; decal(q[0] + lx * wd / 4, q[1] + lz * wd / 4, dx, dz, 1.6, 3.6, spd[lim]); if (c !== 'res' && L > 120) { const [px, pz] = offRoad(q[0] + lx * (wd / 2 + .5), q[1] + lz * (wd / 2 + .5), lx, lz); pole(px, pz, 2.9); board(px - dx * .05, 2.2, pz - dz * .05, dx, dz, .62, .62, limit(lim), false); } }
    // 路肩の草
    for (let s = 3; s < L - 2; s += 2.1) for (const d of [1, -1]) { const q = at(s), o = (wd || 3.7) / 2 + .32 + R() * .5, x = q[0] + q[3] * o * d, z = q[1] - q[2] * o * d, sf = surf(x, z); if ((sf === 0 || sf === 5 || sf === 4) && R() < .75) tile(x, z).tufts.push([x, z, .22 + R() * R() * .55]); }
  });
  for (const p of D.guard) { for (let i = 0; i < p.length - 2; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2)), g = geo(tile(ax, az), 'det'), c = [.86, .87, .86]; for (let k = 0; k <= n; k++) g.cyl(lerp(ax, bx, k / n), 0, lerp(az, bz, k / n), .035, .035, .95, 5, c); for (const y of [.45, .85]) g.bar([ax, y, az], [bx, y, bz], .055, c); solid((ax + bx) / 2, (az + bz) / 2, L / 2, .06, Math.atan2(bz - az, bx - ax), 'rail'); } }
  progress(.42, '標示'); await tick();

  // ---- 建物
  const cars = [], WALLS = [[.93, .92, .88], [.96, .96, .95], [.86, .82, .73], [.78, .72, .62], [.7, .71, .71], [.88, .8, .7], [.62, .56, .5], [.9, .88, .8], [.45, .45, .47], [.82, .84, .84]], ROOFS = [[.24, .25, .28], [.3, .31, .33], [.36, .27, .22], [.2, .22, .27], [.42, .3, .24], [.27, .33, .32], [.5, .5, .5], [.18, .18, .19]];
  const cell = (k, x0 = 0, y0 = 0, x1 = 1, y1 = 1) => [(k % 4 + x0) / 4 + .002, 1 - ((k >> 2) + 1 - y0) / 4 + .002, (k % 4 + x1) / 4 - .002, 1 - ((k >> 2) + 1 - y1) / 4 - .002];
  const shopH = new Map(), shopB = new Map(); for (const [n, b, i] of D.shops) (b ? shopB : shopH).set(i, n);
  const SC = { スーパー: ['#c2272d', '#fff'], 家電: ['#e8b400', '#1b1b1b'], ドラッグ: ['#1f4fa3', '#fff'], レストラン: ['#d8382c', '#fff5d8'], 衣料: ['#2b2b2e', '#fff'], コンビニ: ['#1f8a5b', '#fff'], バーガー: ['#a3341f', '#ffd76a'], 薬局: ['#2d8f4e', '#fff'], 銀行: ['#16407a', '#fff'], ガソリン: ['#e4571b', '#fff'], 牛丼: ['#b4231c', '#ffe08a'], 郵便局: ['#c8161d', '#fff'], 居酒屋: ['#7c1f16', '#ffe9bd'], ラーメン: ['#c02418', '#fff'] };
  const face = (F, w, d, k) => { const W = w / 2, D2 = d / 2; return k === 0 ? [F(W, D2), F(W, -D2), d] : k === 1 ? [F(-W, D2), F(W, D2), w] : k === 2 ? [F(-W, -D2), F(-W, D2), d] : [F(W, -D2), F(-W, -D2), w]; };
  const onFace = (g, A, B, s0, s1, y0, y1, uv, out, col = W3) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = -uz * out, nz = ux * out, P = (s, y) => [A[0] + ux * s + nx, y, A[1] + uz * s + nz]; g.quad(P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1), uv, col); };
  const poleSign = (x, z, tx, tz, name) => { const [bg, fg] = SC[name] || ['#f1f0ea', '#22252a'], L = Math.hypot(tx - x, tz - z) || 1, ux = (tx - x) / L, uz = (tz - z) / L; let px = x, pz = z; for (let s = 0; s < L; s += .5) { const X2 = x + ux * s, Z2 = z + uz * s, f = surf(X2, Z2); if (f === 6 || f === 3 || f === 1) break; px = X2; pz = Z2; } px -= ux * .7; pz -= uz * .7; pole(px, pz, 4.2, .1, [.75, .75, .74]); const uv = atlas.text(name, bg, fg, 192, 192, .4); board(px + uz * .0, 4.2, pz, uz, -ux, 2.0, 2.0, uv, 2); };
  const NH = D.houses.length;
  for (let hi = 0; hi < NH; hi++) {
    const [x, z, w, d, a, fl, kind, front, fd] = D.houses[hi], r = rng(hi * 131 + 7), t = tile(x, z), co = Math.cos(a), si = Math.sin(a), F = (lx, lz) => [x + lx * co - lz * si, z + lx * si + lz * co], V = (lx, y, lz) => { const q = F(lx, lz); return [q[0], y, q[1]]; };
    const prev = kind === 1, key = prev ? hi - (hi && D.houses[hi - 1][6] === 1 ? 2 : 1) : hi, rs = rng(key * 977 + 13), wc = WALLS[rs() * WALLS.length | 0], wc2 = rs() < .35 ? WALLS[rs() * WALLS.length | 0] : wc, rc = ROOFS[rs() * ROOFS.length | 0], style = rs(), H = fl * 2.75 + .45, g = geo(t, ['wall', 'wall2', 'wall3', 'wall2'][(key * 2654435761 >>> 8) & 3]), W = geo(t, 'win');
    solid(x, z, w / 2, d / 2, a, 'wall'); const shop = shopH.get(hi);
    for (let k = 0; k < 4; k++) {
      const [A, B, L] = face(F, w, d, k), q = (y0, y1, c, v) => g.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], [0, y0 * .32, L * .32, y1 * .32], c);
      geo(t, 'conc').quad([A[0], -.05, A[1]], [B[0], -.05, B[1]], [B[0], .4, B[1]], [A[0], .4, A[1]], [0, 0, L * .25, .08], [.75, .75, .73]);
      if (wc2 !== wc && fl > 1) { q(.4, 3.1, wc2); q(3.1, H, wc); } else q(.4, H, wc);
      if (shop && k === front) { const n = Math.max(1, Math.round(L / 2.2)); for (let j = 0; j < n; j++) onFace(W, A, B, .2 + j * (L - .4) / n, .15 + (j + 1) * (L - .4) / n, .25, 2.5, cell(r() < .7 ? 11 : 10), .03); const [bg, fg] = SC[shop] || ['#f1f0ea', '#22252a']; onFace(geo(t, 'sign'), A, B, .1, L - .1, 2.65, 3.45, atlas.text(shop, bg, fg, 400, 64, .8), .09); poleSign(...F(front === 0 ? w / 2 + 1 : front === 2 ? -w / 2 - 1 : 0, front === 1 ? d / 2 + 1 : front === 3 ? -d / 2 - 1 : 0), ...F(front === 0 ? 40 : front === 2 ? -40 : 0, front === 1 ? 40 : front === 3 ? -40 : 0), shop); continue; }
      if (w * d < 14) { if (k === front) onFace(W, A, B, L * .15, L * .85, .1, 2.1, cell(14), .03); continue; }
      const n = Math.max(1, Math.floor(L / 2.7)), door = k === front && !prev ? (r() * n | 0) : -1;
      for (let f = 0; f < fl; f++) for (let j = 0; j < n; j++) {
        const cx = (j + .5) * L / n, y = .45 + f * 2.75, u = r();
        if (f === 0 && j === door) { onFace(W, A, B, cx - .48, cx + .48, .42, 2.5, cell(r() < .5 ? 8 : 9), .03); const p = [lerp(A[0], B[0], cx / L), lerp(A[1], B[1], cx / L)], nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L; geo(t, 'conc').box(p[0] + nx * .6, 0, p[1] + nz * .6, 1.7, .38, 1.2, Math.atan2(B[1] - A[1], B[0] - A[0]), [.8, .78, .74], .25); geo(t, 'det').box(p[0] + nx * .55, 2.62, p[1] + nz * .55, 1.9, .1, 1.1, Math.atan2(B[1] - A[1], B[0] - A[0]), [.5, .5, .5], 1, true); continue; }
        if (u < .2) continue; const lit = r() < .36;
        if (u < .42) onFace(W, A, B, cx - .3, cx + .3, y + 1.15, y + 2, cell(lit ? 7 : 3), .025);
        else if (u < .72 || f > 0 && u < .8) onFace(W, A, B, cx - .82, cx + .82, y + .9, y + 2.05, cell((lit ? 4 : 0) + (r() * 3 | 0), 0, .1, 1, .8), .03);
        else onFace(W, A, B, cx - .84, cx + .84, y + .1, y + 2.1, cell((lit ? 4 : 0) + (r() * 3 | 0)), .03);
      }
      if (fl > 1 && !prev && k === (front + (r() < .7 ? 0 : 1)) % 4 && L > 5 && r() < .62) { // ベランダ
        const bw = L * (.4 + r() * .35), s0 = (L - bw) * r(), ang = Math.atan2(B[1] - A[1], B[0] - A[0]), nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L, m = (s0 + bw / 2) / L, cx = lerp(A[0], B[0], m) + nx * .5, cz = lerp(A[1], B[1], m) + nz * .5, bc = r() < .5 ? wc : [.8, .81, .8]; geo(t, 'det').box(cx, 2.95, cz, bw, .14, 1.05, ang, [.7, .7, .68], 1, true); geo(t, 'det').box(cx + nx * .5, 3.05, cz + nz * .5, bw, 1.0, .06, ang, bc, 1); for (const e of [-1, 1]) geo(t, 'det').box(cx + Math.cos(ang) * bw / 2 * e, 3.05, cz + Math.sin(ang) * bw / 2 * e, .06, 1.0, 1.0, ang, bc);
        if (r() < .4) for (let j = 0; j < 4; j++) { const s = (j / 4 - .35) * bw, cc = [[.9, .9, .92], [.35, .45, .65], [.8, .55, .5], [.85, .82, .6]][j]; geo(t, 'det').box(cx + Math.cos(ang) * s, 3.75, cz + Math.sin(ang) * s, .5, .85, .03, ang, cc); }
      }
      if (r() < .45 && L > 3 && k !== front) { const ang = Math.atan2(B[1] - A[1], B[0] - A[0]), nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L, m = .15 + r() * .7; geo(t, 'det').box(lerp(A[0], B[0], m) + nx * .3, .05, lerp(A[1], B[1], m) + nz * .3, .8, .6, .3, ang, [.82, .82, .79]); }
    }
    // 屋根
    const rg = geo(t, 'roof'), RW = (p, q, s, e, u) => rg.quad(p, q, s, e, u, rc), long = w >= d, hl = (long ? w : d) / 2, hs = (long ? d : w) / 2, Q = (l, y, s) => long ? V(l, y, s) : V(-s, y, l), e = prev ? .35 : .55, tk = .14;
    if (style < .14 || (shop && style < .5)) { rg.quad(V(-w / 2, H - .1, d / 2), V(w / 2, H - .1, d / 2), V(w / 2, H - .1, -d / 2), V(-w / 2, H - .1, -d / 2), [0, 0, .01, .01], [.6, .6, .6]); for (let k = 0; k < 4; k++) { const [A, B, L] = face(F, w, d, k); const cx = (A[0] + B[0]) / 2, cz = (A[1] + B[1]) / 2, ang = Math.atan2(B[1] - A[1], B[0] - A[0]); geo(t, 'det').box(cx, H - .05, cz, L + .1, .42, .14, ang, wc.map(v => v * .85)); } }
    else if (style < .3) { // 片流れ
      const y0 = H - .05, y1 = H + hs * .5, E = e * .8; RW(Q(-hl - E, y0 - .1, hs + E), Q(hl + E, y0 - .1, hs + E), Q(hl + E, y1 + .1, -hs - E), Q(-hl - E, y1 + .1, -hs - E), [0, 0, hl * .8, hs * .8]); rg.quad(Q(-hl - E, y1 - .05, -hs - E), Q(hl + E, y1 - .05, -hs - E), Q(hl + E, y0 - .25, hs + E), Q(-hl - E, y0 - .25, hs + E), [0, 0, .01, .01], [.8, .8, .78]);
      g.quad(Q(hl, H, -hs), Q(-hl, H, -hs), Q(-hl, y1, -hs), Q(hl, y1, -hs), [0, 0, hl * .6, .3], wc); g.tri(Q(hl, H, hs), Q(hl, H, -hs), Q(hl, y1, -hs), [0, 0, hs * .6, 0, hs * .6, .3], wc); g.tri(Q(-hl, H, -hs), Q(-hl, H, hs), Q(-hl, y1, -hs), [0, 0, hs * .6, 0, 0, .3], wc);
      for (const [p, q, c1, c2] of [[Q(-hl - E, y0 - .25, hs + E), Q(hl + E, y0 - .25, hs + E), y0 - .1, y0 - .1], [Q(hl + E, y1 - .05, -hs - E), Q(-hl - E, y1 - .05, -hs - E), y1 + .1, y1 + .1], [Q(hl + E, y0 - .25, hs + E), Q(hl + E, y1 - .05, -hs - E), y0 - .1, y1 + .1], [Q(-hl - E, y1 - .05, -hs - E), Q(-hl - E, y0 - .25, hs + E), y1 + .1, y0 - .1]]) geo(t, 'det').quad(p, q, [q[0], c2, q[2]], [p[0], c1, p[2]], [0, 0, 1, 1], [.55, .55, .54]);
    } else {
      const pitch = style < .65 ? .5 : .4, ye = H - e * pitch, yr = H + hs * pitch, hip = style > .62, rl = hip ? Math.max(.05, hl - hs) : hl + (prev ? .3 : .45), eo = hip ? hl + e : rl, sl = Math.hypot(hs + e, yr - ye) * .45, under = [.82, .81, .78];
      RW(Q(-eo, ye, hs + e), Q(eo, ye, hs + e), Q(rl, yr, 0), Q(-rl, yr, 0), [-eo * .45, 0, eo * .45, sl]); RW(Q(eo, ye, -hs - e), Q(-eo, ye, -hs - e), Q(-rl, yr, 0), Q(rl, yr, 0), [-eo * .45, 0, eo * .45, sl]);
      if (hip) { rg.tri(Q(eo, ye, hs + e), Q(eo, ye, -hs - e), Q(rl, yr, 0), [-hs * .45, 0, hs * .45, 0, 0, sl], rc); rg.tri(Q(-eo, ye, -hs - e), Q(-eo, ye, hs + e), Q(-rl, yr, 0), [-hs * .45, 0, hs * .45, 0, 0, sl], rc); rg.box(...V(0, 0, 0).map((v, i) => i === 1 ? yr - .06 : v), long ? rl * 2 : .3, .16, long ? .3 : rl * 2, a, rc.map(v => v * .85), .4); }
      else { g.tri(Q(hl, H, hs), Q(hl, H, -hs), Q(hl, yr - .08, 0), [0, 0, hs * .6, 0, hs * .3, .6], wc); g.tri(Q(-hl, H, -hs), Q(-hl, H, hs), Q(-hl, yr - .08, 0), [0, 0, hs * .6, 0, hs * .3, .6], wc); for (const s of [1, -1]) for (const v of [1, -1]) { const p = Q(rl * s, ye - tk, (hs + e) * v), q = Q(rl * s, yr - tk, 0), P2 = [p[0], ye, p[2]], q2 = [q[0], yr, q[2]]; s * v > 0 ? geo(t, 'det').quad(p, q, q2, P2, [0, 0, 1, 1], [.78, .77, .74]) : geo(t, 'det').quad(q, p, P2, q2, [0, 0, 1, 1], [.78, .77, .74]); } rg.box(...V(0, 0, 0).map((v, i) => i === 1 ? yr - .06 : v), long ? rl * 2 : .3, .16, long ? .3 : rl * 2, a, rc.map(v => v * .85), .4); }
      for (const v of [1, -1]) { const p = Q(-eo * v, ye - tk, (hs + e) * v), q = Q(eo * v, ye - tk, (hs + e) * v); geo(t, 'det').quad(p, q, [q[0], ye, q[2]], [p[0], ye, p[2]], [0, 0, 1, 1], [.72, .71, .69]); const p2 = Q(-eo * v, ye - tk, hs * v * .98), q3 = Q(eo * v, ye - tk, hs * v * .98); geo(t, 'det').quad(p2, q3, q, p, [0, 0, 1, 1], under); }
      if (!prev && r() < .4) { const p = Q(rl * .4, yr, 0); const G = geo(t, 'det'); G.cyl(p[0], yr, p[2], .015, .015, 1.6, 4, GRAY); for (let j = 0; j < 4; j++) G.bar([p[0] - .35, yr + 1.1 + j * .12, p[2]], [p[0] + .35, yr + 1.1 + j * .12, p[2]], .015, GRAY); }
      if (!prev && style > .3 && r() < .16) { const s = r() < .5 ? 1 : -1, m = .45, P = (l, v) => { const q = Q(l, 0, (hs + e) * v * s), y = lerp(yr, ye, v) + .07; return [q[0], y, q[2]]; }, b = [P(-hl * m * s, .85), P(hl * m * s, .85), P(hl * m * s, .2), P(-hl * m * s, .2)]; geo(t, 'win').quad(...b, [.28, .8, .36, .95], W3); }
    }
    // 塀・門・車庫・駐車
    if (!prev && !shop && fd > 1.6 && w * d > 40) {
      const [A, B, L] = face(F, w, d, front), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = -uz, nz = ux, off = Math.min(fd - .35, 7), gate = r() * .5, carW = fd > 4.6 && r() < .8 ? 2.9 : 0, S0 = -1.1, S1 = L + 1.1, fence = rs() < .62, hgt = .75 + rs() * .75, blk = rs() < .6, ang = Math.atan2(uz, ux);
      if (fence) { const seg = (a0, a1) => { if (a1 - a0 < .5) return; const m = (a0 + a1) / 2, cx = A[0] + ux * m + nx * off, cz = A[1] + uz * m + nz * off; for (const e of [a0, m, a1]) { const X2 = A[0] + ux * e + nx * off, Z2 = A[1] + uz * e + nz * off; if (onRoad(X2, Z2, .45) || [3, 1].includes(surf(X2, Z2))) return; } if (blk) geo(t, 'conc').box(cx, 0, cz, a1 - a0, hgt, .13, ang, [.9, .89, .85], .25); else { geo(t, 'conc').box(cx, 0, cz, a1 - a0, .4, .13, ang, [.92, .9, .86], .25); for (let y = .55; y < hgt + .25; y += .14) geo(t, 'det').box(cx, y, cz, a1 - a0, .06, .03, ang, [.25, .22, .2]); } solid(cx, cz, (a1 - a0) / 2, .1, ang, 'wall'); }; const g0 = S0 + (S1 - S0 - 1.3 - carW) * (r() < .5 ? 0 : 1) ; seg(S0, g0); seg(g0 + 1.3 + carW, S1); }
      if (carW && r() < .75) { const m = (r() < .5 ? .25 : .75) * L, cx = A[0] + ux * m + nx * (off / 2 + .2), cz = A[1] + uz * m + nz * (off / 2 + .2); if (off > 4.6 && surf(cx + nx * 2, cz + nz * 2) !== 6) cars.push([cx, cz, Math.atan2(-nx, -nz) + (r() < .5 ? Math.PI : 0)]); else if (L > 4.5) cars.push([A[0] + ux * m + nx * 1.35, A[1] + uz * m + nz * 1.35, Math.atan2(-ux, -uz)]); }
      if (r() < .05) { const cx = A[0] + ux * L * .5 + nx * (off - .5), cz = A[1] + uz * L * .5 + nz * (off - .5); if (![6, 3, 1].includes(surf(cx, cz))) { geo(t, 'det').box(cx, 0, cz, 1.05, 1.83, .7, ang, [.75, .12, .1]); const v = atlas.put('vend', 256, 440, q => { q.fillStyle = '#e9ecee'; q.fillRect(0, 0, 256, 440); for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) { q.fillStyle = `hsl(${(i * 97 + j * 53) % 360} 70% 45%)`; q.fillRect(16 + j * 25, 24 + i * 78, 17, 46); q.fillStyle = '#c33'; q.fillRect(16 + j * 25, 76 + i * 78, 17, 7); } q.fillStyle = '#30343a'; q.fillRect(20, 350, 216, 60); q.fillStyle = '#9aa'; q.fillRect(190, 270, 40, 60); }); board(cx + nx * .37, .05, cz + nz * .37, -nx, -nz, .98, 1.7, v, false); solid(cx, cz, .5, .35, ang, 'wall'); } }
    }
    if (hi % 300 === 299) { progress(.42 + .28 * hi / NH, `建物 ${hi + 1} / ${NH}`); await tick(); }
  }
  // 大きな建物
  D.big.forEach((p, bi) => {
    const n = p.length / 2, P = []; for (let i = 0; i < n; i++) P.push([p[i * 2], p[i * 2 + 1]]); let ar = 0, cx = 0, cz = 0, per = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; cx += a[0] / n; cz += a[1] / n; per += Math.hypot(b[0] - a[0], b[1] - a[1]); } if (ar > 0) P.reverse(); ar = Math.abs(ar / 2);
    const t = tile(cx, cz), r = rng(bi * 57 + 5), shop = shopB.get(bi), thin = ar / (per * per) < .043, school = cx > 640 && cz < -600, apt = !shop && (thin || ar < 700) && !school, fl = school ? 4 : apt ? (ar > 900 ? 5 : 3) : 0, H = fl ? fl * 2.9 + .6 : ar > 5000 ? 13 : ar > 1500 ? 9.5 : 6.2, wc = school ? [.88, .86, .8] : apt ? WALLS[r() * 8 | 0] : [.9, .9, .88], road = D.bigf[bi];
    let best = -1, bs = 0; const seg = P.map((a, i) => { const b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dl = Math.hypot(road[0] - m[0], road[1] - m[1]), s = L * Math.max(0, ((road[0] - m[0]) * nx + (road[1] - m[1]) * nz) / dl); if (s > bs) { bs = s; best = i; } return { a, b, L, nx, nz, m }; });
    seg.forEach(({ a, b, L, nx, nz, m }, i) => {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); geo(t, school || !fl ? 'wall3' : 'wall2').quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], [0, 0, L * .3, H * .3], wc); geo(t, 'det').box(m[0], H - .1, m[1], L + .2, .5, .3, ang, wc.map(v => v * .8)); solid(m[0] - nx * .5, m[1] - nz * .5, L / 2, .5, ang, 'wall');
      const W = geo(t, 'win');
      if (fl) { const k = Math.floor(L / 3); if (L > 5) for (let f = 0; f < fl; f++) for (let j = 0; j < k; j++) onFace(W, a, b, (j + .5) * L / k - 1.15, (j + .5) * L / k + 1.15, f * 2.9 + .9, f * 2.9 + 2.7, cell(school ? (r() < .2 ? 13 : 12) : (r() < .35 ? 4 : 0) + (r() * 3 | 0)), .04); if (apt && i === best) for (let f = 1; f < fl; f++) { geo(t, 'det').box(m[0] + nx * .7, f * 2.9 + .25, m[1] + nz * .7, L - .4, .16, 1.4, ang, [.74, .74, .72], 1, true); geo(t, 'det').box(m[0] + nx * 1.36, f * 2.9 + .4, m[1] + nz * 1.36, L - .4, 1.05, .07, ang, wc.map(v => v * .94)); } }
      else if (i === best) { const w2 = Math.min(L - 1, 34), k = Math.max(1, Math.round(w2 / 2.8)), s0 = (L - w2) / 2; for (let j = 0; j < k; j++) onFace(W, a, b, s0 + j * w2 / k + .05, s0 + (j + 1) * w2 / k - .05, .1, 3.1, cell(r() < .75 ? 11 : 10), .05); const [bg, fg] = SC[shop] || ['#dfe2e3', '#444']; geo(t, 'det').box(m[0] + nx * .9, 3.2, m[1] + nz * .9, w2, .35, 1.8, ang, [.9, .9, .9], 1, true); if (shop) { onFace(geo(t, 'wall'), a, b, .1, L - .1, H - 1.0, H - .3, [0, 0, L, .1], .03, new T.Color(bg).convertLinearToSRGB().toArray()); const sw = Math.min(L * .6, H > 9 ? 13 : 7), sh = sw / 4; onFace(geo(t, 'sign'), a, b, L / 2 - sw / 2, L / 2 + sw / 2, H - 1.4 - sh, H - 1.4, atlas.text(shop, bg, fg, 448, 112, .74), .12); poleSign(m[0] + nx * 3, m[1] + nz * 3, road[0], road[1], shop); } }
    });
    const g = geo(t, 'roof'), base = g.p.length / 3, V2 = P.map(q => new T.Vector2(q[0], q[1])); for (const q of P) g.v(q[0], H, q[1], 0, 1, 0, 0, 0, [.55, .55, .55]); for (const [a, b, c] of T.ShapeUtils.triangulateShape(V2, [])) { const A = V2[a], B = V2[b], C = V2[c]; ((B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y)) > 0 ? g.i.push(base + a, base + b, base + c) : g.i.push(base + a, base + c, base + b); }
    for (let k = 0; k < ar / 400; k++) geo(t, 'det').box(cx + (r() - .5) * 14, H, cz + (r() - .5) * 8, 1.8, 1.3, 1.1, r() * .2, [.78, .79, .78]);
  });
  progress(.72, '電柱と電線'); await tick();

  // ---- 電柱・電線
  const wirePts = new Map(), ph = [];
  D.poles.forEach(([x, z, a, tr, lamp], i) => {
    const g = geo(tile(x, z), 'det'), h = 10.6 + (i % 5) * .35, c = [.6, .59, .56], dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx; ph.push(h); geo(tile(x, z), 'fp').cyl(x, 0, z, .17, .12, h, 3, [.32, .31, .29], false); g.cyl(x, 0, z, .17, .11, h, 8, c); g.cyl(x, .5, z, .178, .175, 1.4, 8, i % 3 ? c : [.75, .62, .1], false); solid(x, z, .2, .2, 0, 'pole');
    for (const y of [h - .5, h - 1.5]) { g.bar([x - sx * .9, y, z - sz * .9], [x + sx * .9, y, z + sz * .9], .08, [.42, .43, .43]); for (const o of [-.8, 0, .8]) g.cyl(x + sx * o, y + .04, z + sz * o, .05, .04, .16, 5, [.85, .86, .85]); }
    if (tr) { g.cyl(x + sx * .48, h - 3.4, z + sz * .48, .27, .27, .85, 9, [.62, .64, .64]); g.cyl(x + sx * .48, h - 2.55, z + sz * .48, .1, .1, .18, 6, [.4, .4, .4]); }
    if (lamp) { const f = surf(x + sx * 2, z + sz * 2) === 6 ? 1 : -1; g.bar([x, 5.0, z], [x + sx * 1.1 * f, 5.35, z + sz * 1.1 * f], .045, GRAY); g.box(x + sx * 1.25 * f, 5.3, z + sz * 1.25 * f, .2, .1, .55, a, [.8, .81, .8], 1, true); lampsAt.push([x + sx * 1.25 * f, 5.28, z + sz * 1.25 * f]); }
  });
  for (const [a, b] of D.wires) { const A = D.poles[a], B = D.poles[b], t = tile((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); let L = wirePts.get(t); if (!L) wirePts.set(t, L = []); const len = Math.hypot(B[0] - A[0], B[1] - A[1]); for (const [o, dy, sag] of [[-.8, .36, .5], [0, .36, .5], [.8, .36, .5], [-.8, 1.36, .6], [.6, 1.36, .6], [.12, 3.8, .8], [.12, 4.3, .95]]) { const f = Math.cos(A[2] - B[2]) < 0 ? -1 : 1, p = [A[0] - Math.sin(A[2]) * o, ph[a] - dy, A[1] + Math.cos(A[2]) * o], q = [B[0] - Math.sin(B[2]) * o * f, ph[b] - dy, B[1] + Math.cos(B[2]) * o * f]; let pv = p; for (let k = 1; k <= 6; k++) { const u = k / 6, c = [lerp(p[0], q[0], u), lerp(p[1], q[1], u) - 4 * sag * u * (1 - u) * Math.min(1, len / 30), lerp(p[2], q[2], u)]; L.push(...pv, ...c); pv = c; } } }
  for (const [t, L] of wirePts) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(L, 3)); t.near.add(new T.LineSegments(g, M.wire)); }

  // ---- 鉄道（高架）と圏央道
  const path = (pts) => { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = Math.round(c.getLength() / 6), o = c.getSpacedPoints(n); return o.map((p, i) => { const a = o[Math.max(0, i - 1)], b = o[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: p.x, z: p.z, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; }); };
  const S = path(D.railS), Tg = path(D.railT), st = D.station;
  S.forEach(p => { p.y = p.z > 380 ? lerp(6.2, .35, clamp((p.z - 380) / 330, 0, 1)) : p.x < -420 ? lerp(6.2, 5.6, clamp((-420 - p.x) / 200, 0, 1)) : 6.2; }); Tg.forEach(p => { p.y = lerp(6.2, .3, clamp((p.x - 330) / 170, 0, 1)); });
  const ribbon = (mat, P, o0, o1, y0, y1, col, k = .25) => { for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], g = geo(tile(a.x, a.z), mat), q = (p, o, y) => [p.x - p.dz * o, p.y + y, p.z + p.dx * o], L = Math.hypot(b.x - a.x, b.z - a.z) * k, u = i * L, U = [u, 0, u + L, (o1 - o0) * k], h = [u, 0, u + L, (y1 - y0) * k];
    g.quad(q(a, o1, y1), q(b, o1, y1), q(b, o0, y1), q(a, o0, y1), U, col); g.quad(q(a, o1, y0), q(b, o1, y0), q(b, o1, y1), q(a, o1, y1), h, col); g.quad(q(b, o0, y0), q(a, o0, y0), q(a, o0, y1), q(b, o0, y1), h, col); g.quad(q(a, o0, y0), q(b, o0, y0), q(b, o1, y0), q(a, o1, y0), U, col); } };
  const CON = [.8, .79, .76];
  const rail = (P, hw, tracks) => { ribbon('beton', P, -hw, hw, -1.0, 0, CON); ribbon('gravel', P, -hw + .4, hw - .4, 0, .22, [.72, .66, .6]); const hi = P.filter(p => p.y > 2); for (const o of [-hw, hw - .16]) ribbon('beton', hi, o, o + .16, 0, .95, CON); for (const c of tracks) for (const o of [-.53, .53]) ribbon('det', P, c + o - .035, c + o + .035, .22, .38, [.36, .3, .27]);
    P.forEach((p, i) => { if (p.y < 1.4) return; if (p.y < 3.2) { const n = P[i + 1]; if (n) { const L = Math.hypot(n.x - p.x, n.z - p.z), a = Math.atan2(p.dz, p.dx), mx = (p.x + n.x) / 2, mz = (p.z + n.z) / 2; if (!onRoad(mx, mz, 3)) { geo(tile(mx, mz), 'beton').box(mx, 0, mz, L + .2, p.y - .9, hw * 2 - .4, a, CON, .25); solid(mx, mz, L / 2, hw - .2, a, 'wall'); } } return; }
      if (i % 2) return; for (const o of [-hw + 1.1, hw - 1.1]) { const x = p.x - p.dz * o, z = p.z + p.dx * o; if (onRoad(x, z, 1.6) || surf(x, z) === 1) continue; geo(tile(x, z), 'beton').box(x, -.1, z, .9, p.y - .85, .9, Math.atan2(p.dz, p.dx), CON, .25); solid(x, z, .5, .5, 0, 'wall'); } geo(tile(p.x, p.z), 'beton').box(p.x, p.y - 1.7, p.z, 1.1, .75, hw * 2 - .6, Math.atan2(p.dz, p.dx), CON, .25, true); });
    P.forEach((p, i) => { if (i % 8 !== 3) return; const g = geo(tile(p.x, p.z), 'det'), c = [.55, .56, .56]; for (const o of [-hw + .3, hw - .3]) g.cyl(p.x - p.dz * o, p.y, p.z + p.dx * o, .11, .09, 7, 6, c); g.bar([p.x + p.dz * hw, p.y + 6.6, p.z - p.dx * hw], [p.x - p.dz * hw, p.y + 6.6, p.z + p.dx * hw], .14, c); });
    const w = []; for (let i = 0; i < P.length - 1; i++) for (const c of tracks) for (const y of [5.3, 6.1]) { const a = P[i], b = P[i + 1]; w.push(a.x - a.dz * c, a.y + y, a.z + a.dx * c, b.x - b.dz * c, b.y + y, b.z + b.dx * c); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(w, 3)); scene.add(new T.LineSegments(g, M.wire)); };
  rail(S, 4.4, [-1.9, 1.9]); rail(Tg, 2.7, [0]);
  const plat = (P, a, b, off) => { const near = q => P.reduce((m, p, i) => { const d = Math.hypot(p.x - q[0], p.z - q[1]); return d < m[0] ? [d, i] : m; }, [1e9, 0])[1], i0 = near(a), i1 = near(b), Q = P.slice(Math.min(i0, i1), Math.max(i0, i1) + 1); for (const [o0, o1] of off) { ribbon('beton', Q, o0, o1, -1, 1.1, [.86, .85, .82]); ribbon('det', Q.slice(2, -3), o0 - .3, o1 + .3, 4.4, 4.62, [.72, .74, .74]); Q.forEach((p, i) => { const c = (o0 + o1) / 2, x = p.x - p.dz * c, z = p.z + p.dx * c, g = geo(tile(x, z), 'det'); if (i > 2 && i < Q.length - 3 && i % 2) g.cyl(x, p.y + 1.1, z, .09, .09, 3.3, 6, [.85, .86, .85]); if (i % 3 === 0 && p.y > 3 && !onRoad(x, z, 1.6) && surf(x, z) !== 7) { geo(tile(x, z), 'beton').box(x, -.1, z, .8, p.y - .9, .8, 0, CON, .25); solid(x, z, .45, .45, 0, 'wall'); } if (i === (Q.length >> 1) || i === 4) for (const s of [1, -1]) board(x, p.y + 2.5, z, -p.dz * s, p.dx * s, 2.4, .8, atlas.put('eki', 480, 160, q => { q.fillStyle = '#f7f7f4'; q.fillRect(0, 0, 480, 160); q.fillStyle = '#b5322b'; q.fillRect(0, 118, 480, 16); q.fillStyle = '#222'; q.textAlign = 'center'; q.font = `900 68px ${FONT}`; q.fillText('大 網', 240, 78); q.font = `700 24px ${FONT}`; q.fillText('Ōami', 240, 110); }), false); }); } };
  plat(S, st[1], st[2], [[-8.4, -4.6], [4.6, 8.4]]); plat(Tg, st[3], st[4], [[2.9, 6.6]]);
  { const [x, z] = st[0], a = Math.atan2(-(D.start[0] - st[0][0]), D.start[1] - 8 - st[0][1]), g = tile(x, z), co = Math.cos(a), si = Math.sin(a); geo(g, 'wall').box(x, 0, z, 20, 8.4, 9, a, [.92, .91, .88], .3); geo(g, 'det').box(x, 8.4, z, 21, .4, 10, a, [.45, .47, .5], 1, true); solid(x, z, 10, 4.5, a, 'wall'); const F = (lx, lz) => [x + lx * co - lz * si, z + lx * si + lz * co], [A, B, L] = face(F, 20, 9, 1); for (let j = 0; j < 8; j++) { onFace(geo(g, 'win'), A, B, .3 + j * 2.45, 2.65 + j * 2.45, .1, 3, cell(11), .05); onFace(geo(g, 'win'), A, B, .3 + j * 2.45, 2.65 + j * 2.45, 4.2, 6.2, cell(10), .05); } const m = F(0, 5.4); geo(g, 'det').box(m[0], 3.2, m[1], 20, .3, 2.4, a, [.9, .9, .9], 1, true); onFace(geo(g, 'sign'), A, B, 6, 14, 6.6, 8.0, atlas.text('大 網 駅', '#f4f4f0', '#26292e', 640, 112, .8), .1); }
  { const [a, b] = D.motor, P = path([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]); P.forEach(p => p.y = 12); ribbon('beton', P, -11, 11, -1.8, 0, CON); for (const o of [-11, 10.7]) ribbon('beton', P, o, o + .3, 0, 1.1, CON); ribbon('det', P, -11, -10.9, 1.1, 3.2, [.6, .7, .72]); P.forEach((p, i) => { if (i % 5 === 2 && !onRoad(p.x, p.z, 4)) { geo(tile(p.x, p.z), 'beton').box(p.x, -.2, p.z, 2.4, 10.6, 6, Math.atan2(p.dz, p.dx), CON, .25); solid(p.x, p.z, 1.3, 3.1, Math.atan2(p.dz, p.dx), 'wall'); geo(tile(p.x, p.z), 'beton').box(p.x, 9, p.z, 2.6, 1.4, 17, Math.atan2(p.dz, p.dx), CON, .25, true); } }); }
  progress(.78, '鉄道'); await tick();

  // ---- 駐車場の区画と車
  for (const key of keys) { const [ix, iz] = key.split(',').map(Number); for (const rings of D.tiles[key].lot || []) {
    const p = rings[0], n = p.length / 2; let bl = 0, a = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], l = dx * dx + dz * dz; if (l > bl) { bl = l; a = Math.atan2(dz, dx); } }
    const co = Math.cos(a), si = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const x = p[i * 2] / 100 + ix * TS, z = p[i * 2 + 1] / 100 + iz * TS, u = x * co + z * si, v = -x * si + z * co; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const Q = (u, v) => [u * co - v * si, u * si + v * co], ok = (u, v) => surf(...Q(u, v)) === 2;
    for (let v = v0 + 2.9, row = 0; v < v1 - 2.3; v += row % 2 ? 11 : 5, row++) for (let u = u0 + 1.6; u < u1 - 1; u += 2.5) { if (!(ok(u - 1.2, v - 2.4) && ok(u + 1.2, v - 2.4) && ok(u - 1.2, v + 2.4) && ok(u + 1.2, v + 2.4) && ok(u, v))) continue; for (const e of [-1.25, 1.25]) { const A = Q(u + e, v - 2.4), B = Q(u + e, v + 2.4); if (e < 0 || !ok(u + 2.5 + 1.2, v)) strip(...A, ...B, .1); } const c = Q(u, v); if (R() < .42) cars.push([c[0], c[1], Math.atan2(si, -co) + (R() < .7 ? 0 : Math.PI) + (R() - .5) * .05]); else if (R() < .5) { const w = Q(u, v + (row % 2 ? 2 : -2)); geo(tile(...w), 'conc').box(w[0], 0, w[1], 1.7, .11, .14, a, [.95, .95, .92], .25); } }
  } }
  const CG = SPECS, parked = [], inst = (g, m, n, par, shadow = true) => { const q = new T.InstancedMesh(g, m, n); q.castShadow = shadow; q.receiveShadow = shadow; par.add(q); return q; };
  for (const c of cars) { const k = parkType(R); if (surf(c[0], c[1]) === 6) continue; parked.push({ type: k, x: c[0], y: 0, z: c[1], h: c[2], col: paintFor(k, R), steer: R() < .2 ? (R() - .5) * .7 : 0 }); solid(c[0], c[1], CG[k].W / 2, CG[k].L / 2, -c[2], 'car'); }
  const O = new T.Object3D(), dummy = new T.Matrix4();
  const TG = [0, 1, 2, 3].map(i => [treeGeo(i, false), treeGeo(i, true)]), tuftG = (() => { const g = new Geo(); for (let k = 0; k < 2; k++) { const a = k * 1.57, dx = Math.cos(a) * .9, dz = Math.sin(a) * .9, i = g.v(-dx, 0, -dz, 0, 1, 0, 0, 0, W3); g.v(dx, 0, dz, 0, 1, 0, 1, 0, W3); g.v(dx, 1, dz, 0, 1, 0, 1, 1, W3); g.v(-dx, 1, -dz, 0, 1, 0, 0, 1, W3); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); } return g.build(); })();
  for (const [x, z, h, ty] of D.trees) { tile(x, z).trees.push([x, z, h, ty]); if (ty === 0 || ty === 1 || ty === 2) solid(x, z, .2, .2, 0, 'pole'); }
  // 里山の地形
  for (let j = 0; j < 399; j++) for (let i = 0; i < 399; i++) { const a = hill[j * 400 + i], b = hill[j * 400 + i + 1], c = hill[j * 400 + 401 + i], d = hill[j * 400 + 400 + i]; if (a + b + c + d < .05) continue; const x = i * 4 - 798, z = j * 4 - 798, g = geo(tile(x, z), 'land'), n = (u, v) => { const X2 = clamp(u, 1, 398), Z2 = clamp(v, 1, 398), dx = hill[Z2 * 400 + X2 - 1] - hill[Z2 * 400 + X2 + 1], dz = hill[(Z2 - 1) * 400 + X2] - hill[(Z2 + 1) * 400 + X2], l = Math.hypot(dx, 8, dz); return [dx / l, 8 / l, dz / l]; }, c0 = [.6, .62, .5]; const k = g.v(x, a - .04, z, ...n(i, j), x * .22, z * .22, c0); g.v(x + 4, b - .04, z, ...n(i + 1, j), x * .22 + .88, z * .22, c0); g.v(x + 4, c - .04, z + 4, ...n(i + 1, j + 1), x * .22 + .88, z * .22 + .88, c0); g.v(x, d - .04, z + 4, ...n(i, j + 1), x * .22, z * .22 + .88, c0); g.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  M.sign.map = atlas.texture(); M.sign.emissiveMap = M.sign.map; M.sign.needsUpdate = true;
  let ti = 0; const farN = [0, 0, 0, 0];
  for (const t of tiles.values()) {
    const flat = flatten(t.G); if (flat) { const m = new T.Mesh(flat, M.flat); m.visible = false; m.matrixAutoUpdate = false; scene.add(m); t.flat = m; }
    for (const [k, g] of Object.entries(t.G)) { if (!g.size || k === 'fp') continue; const m = new T.Mesh(g.build(), M[k]); m.matrixAutoUpdate = false; m.receiveShadow = !['win', 'water'].includes(k); m.castShadow = ['wall', 'wall2', 'wall3', 'roof', 'conc', 'beton', 'det', 'sign'].includes(k); if (k === 'paint') m.renderOrder = 2; (['win', 'det', 'sign', 'paint'].includes(k) ? t.mid : t.far).add(m); }
    t.G = null;
    for (let ty = 0; ty < 4; ty++) { const L = t.trees.filter(q => q[3] === ty); if (!L.length) continue; { const m = inst(TG[ty][0], M.leaf[ty], L.length, scene, true), mats = new Float32Array(L.length * 16); L.forEach(([x, z, h], i) => { O.position.set(x, hAt(x, z) - .05, z); O.rotation.y = x * 3.1 + z; const q = .85 + ((x * 13.7 + z * 7.3) % 1 + 1) % 1 * .35; O.scale.set(h * q, h, h * q); O.updateMatrix(); m.setMatrixAt(i, O.matrix); O.matrix.toArray(mats, i * 16); }); m.computeBoundingSphere(); m.matrixAutoUpdate = false; (t.tree || (t.tree = [])).push(m); (t.farT || (t.farT = [])).push([ty, mats]); farN[ty] += L.length; } }
    O.scale.set(1, 1, 1);
    if (t.tufts.length) { const m = inst(tuftG, M.tuft, t.tufts.length, scene, false); t.tufts.forEach(([x, z, h], i) => { O.position.set(x, surf(x, z) === 5 ? -.1 : -.02, z); O.rotation.y = x * 7; O.scale.set(.6 + h * .5, h, .6 + h * .5); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); O.scale.set(1, 1, 1); m.computeBoundingSphere(); m.receiveShadow = true; t.tuft = m; }
    if (++ti % 8 === 0) { progress(.8 + .15 * ti / tiles.size, '仕上げ'); await tick(); }
  }
  const farT = farN.map((n, ty) => { if (!n) return null; const m = inst(TG[ty][1], M.leaf[ty], n, scene, false); m.frustumCulled = false; m.count = 0; m.receiveShadow = false; return m; });
  { const g = new T.PlaneGeometry(6000, 6000); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x5c6440, roughness: 1 })); m.position.y = -3; scene.add(m); }
  // 遠景の低い山並み
  { const g = new Geo(), n = 96; for (let k = 0; k < n; k++) { const f = i => { const a = i / n * 6.2832, h = 26 + 22 * Math.sin(a * 3 + 1) + 13 * Math.sin(a * 7) + 7 * Math.sin(a * 17); return [Math.cos(a), Math.sin(a), Math.max(6, h * (Math.cos(a) < .2 ? 1.25 : .35))]; }, A = f(k), B = f(k + 1), c = [.2, .27, .17]; g.quad([B[0] * 1500, -3, B[1] * 1500], [A[0] * 1500, -3, A[1] * 1500], [A[0] * 1560, A[2], A[1] * 1560], [B[0] * 1560, B[2], B[1] * 1560], [0, 0, 1, 1], c); } const m = new T.Mesh(g.build(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide })); scene.add(m); }

  // ---- 電車
  const train = []; { const g = new Geo(), b = [.82, .83, .84]; g.box(0, 1.0, 0, 2.86, 2.65, 19.6, 0, b, 1, true); for (const s of [-1, 1]) { g.box(s * 1.435, 1.75, 0, .02, .16, 19.5, 0, [.93, .74, .1]); g.box(s * 1.435, 1.6, 0, .02, .14, 19.5, 0, [.1, .28, .6]); g.box(s * 1.436, 2.1, 0, .02, .85, 18.6, 0, [.03, .035, .04]); } g.box(0, .35, 0, 2.4, .65, 18, 0, [.12, .12, .13]); for (const s of [-1, 1]) g.box(0, 2.0, s * 9.8, 2.3, 1.1, .03, 0, [.03, .035, .04]); const geo2 = g.build(), m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .3 }); for (let i = 0; i < 6; i++) { const q = new T.Mesh(geo2, m); q.castShadow = true; scene.add(q); train.push(q); } }
  const SL = (S.length - 1) * Math.hypot(S[1].x - S[0].x, S[1].z - S[0].z), railAt = s => { const u = clamp(s / SL, 0, .9999) * (S.length - 1), i = u | 0, f = u - i, a = S[i], b = S[i + 1]; return [lerp(a.x, b.x, f) - a.dz * 1.9, lerp(a.y, b.y, f), lerp(a.z, b.z, f) + a.dx * 1.9, Math.atan2(-a.dx, -a.dz)]; };

  // ---- 街灯の光（夜）
  const glow = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lampsAt.flat(), 3)), new T.PointsMaterial({ size: 1.5, map: tex(pixels(64, (x, y) => { const d = Math.hypot(x - 31.5, y - 31.5) / 32, a = clamp(1 - d, 0, 1); return [255, 236, 200, a * a * 255]; }), { repeat: false }), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); glow.visible = false; glow.frustumCulled = false; scene.add(glow);
  const pool = new T.InstancedMesh(new T.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex(pixels(128, (x, y) => { const d = Math.hypot(x - 63.5, y - 63.5) / 64, a = clamp(1 - d, 0, 1); return [255, 222, 170, a * a * 120]; }), { repeat: false }), transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), lampsAt.length); lampsAt.forEach((p, i) => pool.setMatrixAt(i, dummy.makeTranslation(p[0], .03, p[2]))); pool.visible = false; pool.renderOrder = 3; pool.frustumCulled = false; scene.add(pool);

  let lastCull = -1, lastQ = 0, nightV = 0, pkL = [], pkX = 1e9, pkZ = 1e9;
  const W = {
    parkedNear(x, z) { if (Math.hypot(x - pkX, z - pkZ) > 6) { pkX = x; pkZ = z; const R2 = 175 * 175; pkL = parked.filter(q => (q.d = (q.x - x) ** 2 + (q.z - z) ** 2) < R2).sort((a, b) => a.d - b.d); } return pkL; }, parked,
    scene, surf, hAt, M, CG, signals, sigState, train, lampsAt,
    // 円と障害物の押し戻し
    hit(x, z, r) { const l = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); let res = null; const L = l || []; for (const o of L) { const dx = x - o.x, dz = z - o.z, lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c, cx = clamp(lx, -o.hw, o.hw), cz = clamp(lz, -o.hd, o.hd); let ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez); if (d >= r) continue; if (d < 1e-5) { const a = o.hw - Math.abs(lx), b = o.hd - Math.abs(lz); if (a < b) { ex = Math.sign(lx) || 1; ez = 0; d = -a; } else { ex = 0; ez = Math.sign(lz) || 1; d = -b; } } else { ex /= d; ez /= d; } const p = r - d; if (!res || p > res.p) res = { p, nx: ex * o.c - ez * o.s, nz: ex * o.s + ez * o.c, tag: o.tag }; } return res; },
    update(time, dt, cx, cz, q) {
      M.time.value = time; M.water.normalMap.offset.set(time * .012, time * .02);
      for (const k in lampM) { const s = sigState(+k[0], +k[1], time), c = +k[2]; lampM[k].color.setHex(LC[c][s === c ? 0 : 1]); }
      const s0 = (time * 15) % (SL + 700) - 200; train.forEach((m, i) => { const s = s0 - i * 20.2; m.visible = s > 4 && s < SL - 4; if (m.visible) { const p = railAt(s); m.position.set(p[0], p[1] + .1, p[2]); m.rotation.y = p[3]; } });
      if (time - lastCull > .4 || lastCull < 0) {
        lastCull = time; let nf = 0, ch = 0; for (const t of tiles.values()) { const d = Math.max(0, Math.hypot(t.x - cx, t.z - cz) - 120), full = d < (t.full ? 215 : 190) * q; if (full !== t.full) ch = 1; t.full = full; t.near.visible = d < 170 * q; t.mid.visible = full || nightV > .3 && d < 380 * q; t.far.visible = full; if (t.flat) t.flat.visible = !full; const n = d < 60 * q; if (t.tree) { if (n !== t.nt) ch = 1; t.nt = n; t.tree.forEach(m => m.visible = n); } if (t.tuft) t.tuft.visible = d < 40; }
        if (ch || lastQ !== q) { lastQ = q; farT.forEach((m, ty) => { if (!m) return; let k = 0; for (const t of tiles.values()) if (t.farT && !t.nt) for (const [y, a] of t.farT) if (y === ty) { m.instanceMatrix.array.set(a, k * 16); k += a.length / 16; } m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true; }); }
      }
    },
    night(v) { nightV = v; M.win.emissiveIntensity = v * 1.1; lastCull = -1; M.sign.emissiveIntensity = v * .42; glow.visible = pool.visible = v > .3; pool.material.opacity = v * .42; glow.material.opacity = v; }
  };
  return W;
}
const lampsAt = [];
