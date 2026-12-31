// 車: 提供モデル10台の読み込みと、距離に応じた3段階の細かさでの一括描画
import { T, clamp, lerp, canvas, ANISO, bin } from './lib.js';
// W/L は当たり判定・停車間隔に使う実寸(ミラーを除く)
export const SPECS = {
  fit: { L: 4.0, W: 1.7 }, alphard: { L: 5.0, W: 1.86 }, kei_truck: { L: 3.4, W: 1.48 }, hiace: { L: 4.7, W: 1.72 }, jimny: { L: 3.42, W: 1.62 }, go_taxi: { L: 4.4, W: 1.72 }, roadster: { L: 3.92, W: 1.75 }, ambulance: { L: 5.26, W: 1.9, beacon: 2.02 }, heavy_truck: { L: 12.2, W: 2.5 }, police: { L: 4.9, W: 1.82, beacon: 1.52 }
};
export const TYPES = Object.keys(SPECS);
const C = h => new T.Color(h), PAINT = {
  fit: [null, null, C(0xf1f2f0), C(0xc9ccce), C(0x8e1720), C(0x20242a), C(0xd8b84a), C(0x6f8f86), C(0xbfb4a4)], jimny: [null, null, C(0xe9e9e4), C(0x1d1f22), C(0x59636a), C(0x2f5674), C(0x5b6a4a), C(0xb8a98c)], roadster: [null, null, C(0xeceeee), C(0x5a5f64), C(0x1c2a44)], hiace: [null, null, null, C(0xa9adb0), C(0x23262b)]
};
export const paintFor = (t, r) => { const P = PAINT[t]; return P ? P[r() * P.length | 0] : null; };
const PARK = [['fit', .3], ['alphard', .18], ['kei_truck', .15], ['hiace', .13], ['jimny', .13], ['go_taxi', .05], ['roadster', .06]];
export const parkType = r => { let t = r(); for (const [k, w] of PARK) if ((t -= w) < 0) return k; return 'fit'; };
export const FLOW = ['fit', 'alphard', 'hiace', 'kei_truck', 'jimny', 'go_taxi', 'fit', 'heavy_truck', 'roadster', 'alphard', 'fit', 'kei_truck', 'ambulance', 'hiace', 'jimny', 'fit', 'go_taxi', 'alphard'];

const img = u => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error(u)); i.src = u; });
export async function loadCars(prog, small) {
  const buf = await bin('models/cars.json'), n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, out = {}; let k = 0;
  const geo = ([o, vc, ic]) => { const g = new T.BufferGeometry(), q = new Int16Array(buf, base + o, vc * 3), p = new Float32Array(vc * 3); for (let i = 0; i < p.length; i++) p[i] = q[i] / 5000; o += Math.ceil(vc * 6 / 4) * 4; const N = new T.InterleavedBuffer(new Int16Array(buf, base + o, vc * 4), 4); o += vc * 8; g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.InterleavedBufferAttribute(N, 3, 0, true)); g.setAttribute('kind', new T.InterleavedBufferAttribute(N, 1, 3, false)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(buf, base + o, vc * 2), 2, true)); o += vc * 4; g.setIndex(new T.BufferAttribute(new Uint16Array(buf, base + o, ic), 1)); return g; };
  await Promise.all(TYPES.map(async t => {
    const [a, b] = await Promise.all([img(`models/car_${t}.webp`), img(`models/car_${t}_m.webp`)]), tx = (i, srgb) => { let s = i; if (small) s = canvas(i.width >> 1, i.height >> 1, (g, w, h) => { g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); }); const q = new T.Texture(s); q.flipY = false; if (srgb) q.colorSpace = T.SRGBColorSpace; q.anisotropy = ANISO; q.needsUpdate = true; return q; }, j = J[t];
    out[t] = { ...j, map: tx(a, true), mask: tx(b, false), lod: j.lod.map(l => ({ b: geo(l.b), w: (l.w || []).map(geo) })), glass: j.glass ? geo(j.glass) : null }; prog?.(++k / TYPES.length);
  })); return out;
}
// 共通の描き方: マスク R=塗装 G=粗さ B=灯火
const U = { night: { value: 0 }, t: { value: 0 } };
function material(d, spec, near) {
  const m = near ? new T.MeshPhysicalMaterial({ map: d.map, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.05 }) : new T.MeshStandardMaterial({ map: d.map, envMapIntensity: 1.05 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tM: { value: d.mask }, uRef: { value: d.ref }, uB: { value: spec.beacon || 99 }, uN: U.night, uT: U.t });
    s.vertexShader = 'attribute vec4 iC,iL;attribute float kind;varying vec4 vC,vL;varying vec4 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=iC;vL=iL;vO=vec4(position,kind);');
    s.fragmentShader = 'varying vec4 vC,vL;varying vec4 vO;uniform sampler2D tM;uniform float uRef,uB,uN,uT;vec3 mk;float gls;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
       mk=texture2D(tM,vMapUv).rgb; mk.b=smoothstep(.12,.5,mk.b); float lc=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)); gls=(1.-smoothstep(.06,.2,mk.g))*(1.-step(.5,vO.w)*step(vO.w,1.5));
       if(vC.a>.5){ float q=lc/max(uRef,.02); vec3 rp=vC.rgb*min(q,1.7)+vec3(.05)*max(q-1.7,0.); diffuseColor.rgb=mix(diffuseColor.rgb,rp,mk.r); }
       diffuseColor.rgb*=mix(1.,.42,gls*(1.-mk.b));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mk.g,.03,1.);')
      .replace('#include <emissivemap_fragment>', `
       { float fr=step(vO.z,0.), bc=max(smoothstep(uB,uB+.05,vO.y),step(1.5,vO.w)), red=smoothstep(.02,.12,diffuseColor.r-diffuseColor.g*1.6);
         float fl=step(.5,fract(uT*1.9+step(0.,vO.x)*.5));
         totalEmissiveRadiance+=mk.b*(1.-bc)*fr*vL.y*vec3(1.,.93,.8)*(.6+lc*5.)
           +mk.b*(1.-bc)*(1.-fr)*vL.x*vec3(1.,.035,.02)*(.35+red)
           +max(mk.b*step(uB,vO.y),step(1.5,vO.w))*bc*red*vL.w*mix(.2,5.,fl)*vec3(1.,.04,.03); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
       ${near ? 'material.clearcoat=(1.-smoothstep(.36,.52,mk.g))*(1.-gls)*(1.-step(.5,vO.w)*step(vO.w,1.5));' : ''}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=vL.z;');
  };
  m.customProgramCacheKey = () => 'car' + near; return m;
}
export class Fleet {
  constructor(cars, scene, small) {
    this.cars = cars; this.small = small; this.scene = scene; this.M = {}; this.O = new T.Object3D(); this.O2 = new T.Matrix4(); this.X = new T.Matrix4(); this.q = 1; this.E = new T.Euler(); this.cx = this.cz = 0; this.fx = 0; this.fz = -1; const cap = [14, 44, 110];
    for (const t of TYPES) {
      const d = cars[t], mk = (g, m, n, sh = true) => { const gg = g.clone(), iC = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), iL = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); iC.usage = iL.usage = T.DynamicDrawUsage; gg.setAttribute('iC', iC); gg.setAttribute('iL', iL); const q = new T.InstancedMesh(gg, m, n); q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.frustumCulled = false; q.count = 0; q.castShadow = sh; q.receiveShadow = true; q.userData = { iC, iL, n }; scene.add(q); return q; };
      const near = material(d, SPECS[t], true), far = material(d, SPECS[t], false);
      this.M[t] = { l: [mk(d.lod[0].b, near, cap[0]), mk(d.lod[1].b, far, cap[1]), mk(d.lod[2].b, far, cap[2], false)], w: d.lod[0].w.map((g, i) => mk(g, near, cap[0] * d.wheels.filter(w => w[0] === i).length)), wh: d.wheels };
      if (d.glass) { const g = new T.MeshPhysicalMaterial({ color: 0x0c1012, transparent: true, opacity: .28, roughness: .03, envMapIntensity: 1.4, side: T.DoubleSide, depthWrite: false }); const q = mk(d.glass, g, cap[0], false); q.renderOrder = 4; this.M[t].g = q; }
    }
    // 接地影と、遠くの灯火
    const sh = new T.CanvasTexture(canvas(128, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.max(0, Math.abs(x / w * 2 - 1) - .62) / .38, v = Math.max(0, Math.abs(y / h * 2 - 1) - .82) / .18, a = Math.max(0, 1 - Math.hypot(u, v)); im.data[(y * w + x) * 4 + 3] = 235 * a * a * (3 - 2 * a); } g.putImageData(im, 0, 0); }));
    this.blob = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, color: 0, opacity: .82, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 260); this.blob.frustumCulled = false; this.blob.renderOrder = 3; this.blob.count = 0; scene.add(this.blob);
    const gl = new T.InstancedBufferGeometry(); gl.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gl.setIndex([0, 1, 2, 0, 2, 3]); this.gp = new T.InstancedBufferAttribute(new Float32Array(400 * 4), 4); this.gc = new T.InstancedBufferAttribute(new Float32Array(400 * 3), 3); gl.setAttribute('iP', this.gp); gl.setAttribute('iK', this.gc); gl.instanceCount = 0;
    this.glow = new T.Mesh(gl, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute vec4 iP;attribute vec3 iK;varying vec2 u;varying vec3 k;void main(){u=position.xy;k=iK;vec4 v=viewMatrix*vec4(iP.xyz,1.);float d=-v.z;v.xy+=position.xy*(iP.w*(.6+min(d,160.)*.02));v.z+=.35;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 u;varying vec3 k;void main(){float r=length(u),a=pow(max(0.,1.-r),2.6);gl_FragColor=vec4(k*a,0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.glow.frustumCulled = false; this.glow.renderOrder = 6; scene.add(this.glow);
  }
  begin(P) { this.cx = P.x; this.cz = P.z; this.fx = P.fx; this.fz = P.fz; for (const t of TYPES) { const m = this.M[t]; m.l.forEach(q => q.count = 0); m.w.forEach(q => q.count = 0); if (m.g) m.g.count = 0; } this.nb = this.ng = 0; this.b0 = this.small ? 3 : 6; this.b1 = this.small ? 14 : 30; }
  // o: {x,y,z,h,pitch,roll,spin,steer,col,brake,head,beacon,move}
  add(t, o) {
    const m = this.M[t], dx = o.x - this.cx, dz = o.z - this.cz, d = Math.hypot(dx, dz) - SPECS[t].L * .4, back = dx * this.fx + dz * this.fz < -3, far = this.small ? 1 : 1.5; let l = d < (back ? 9 : 17) * far * this.q ? 0 : d < (back ? 32 : 60) * far * this.q ? 1 : 2; if (back && d > 75 || d > 150 && this.q < 1) return; if (o.move === undefined) { if (l === 0 && --this.b0 < 0) l = 1; if (l === 1 && --this.b1 < 0) l = 2; } while (l < 2 && m.l[l].count >= m.l[l].userData.n) l++; const q = m.l[l]; if (q.count >= q.userData.n) return;
    const O = this.O; O.position.set(o.x, o.y || 0, o.z); O.rotation.set(o.pitch || 0, o.h, o.roll || 0, 'YXZ'); O.updateMatrix(); const c = o.col, set = (q, M) => { const i = q.count++; q.setMatrixAt(i, M); if (c) q.userData.iC.setXYZW(i, c.r, c.g, c.b, 1); else q.userData.iC.setXYZW(i, 0, 0, 0, 0); q.userData.iL.setXYZW(i, o.brake || 0, o.head || 0, o.move ? .12 : 1, o.beacon || 0); };
    set(q, O.matrix); if (l === 0) { for (const [k, x, y, z, rt, fr] of m.wh) { this.E.set((o.spin || 0) * (rt ? 1 : -1), (rt ? Math.PI : 0) + (fr ? o.steer || 0 : 0), 0, 'YXZ'); this.X.makeRotationFromEuler(this.E).setPosition(x, y - (o.pitch || 0) * z * .8, z); this.O2.multiplyMatrices(O.matrix, this.X); set(m.w[k], this.O2); } if (m.g) set(m.g, O.matrix); }
    const s = SPECS[t]; if (this.nb < 260 && d < 90) { O.scale.set(s.W * 1.36, 1, s.L * 1.12); O.rotation.set(0, o.h, 0, 'YXZ'); O.position.y = (o.y || 0) + .02; O.updateMatrix(); this.blob.setMatrixAt(this.nb++, O.matrix); O.scale.set(1, 1, 1); }
    // 遠くからでも見える灯火
    const J = this.cars[t], G = (z, bx, k, r, g, b) => { if (this.ng > 398) return; const hx = (bx[0] + bx[1]) / 2, y = (bx[2] + bx[3]) / 2, sn = Math.sin(o.h), cs = Math.cos(o.h); for (const e of [-1, 1]) { const X = hx * e; this.gp.setXYZW(this.ng, o.x + X * cs + z * sn, (o.y || 0) + y, o.z - X * sn + z * cs, k); this.gc.setXYZ(this.ng++, r, g, b); } };
    const nt = U.night.value, vx = -dx, vz = -dz, vl = Math.hypot(vx, vz) || 1, face = (-Math.sin(o.h) * vx - Math.cos(o.h) * vz) / vl; if (o.head > .1 && nt > .2 && face > .15) G(J.bb[0][2], J.head, .5 * nt, 5 * face * nt, 4.6 * face * nt, 3.7 * face * nt); if (o.brake > .1 && face < -.15 && (nt > .2 || o.brake > 1)) G(J.bb[1][2], J.tail, .26, -o.brake * face * (.16 + nt * .5), 0, 0);
    if (o.beacon && s.beacon) { const f = (U.t.value * 1.9) % 1 < .5 ? 1 : -1, y = J.bb[1][1] - .12, sn = Math.sin(o.h), cs = Math.cos(o.h), X = .42 * f; if (this.ng < 399) { this.gp.setXYZW(this.ng, o.x + X * cs, y, o.z - X * sn, .9); this.gc.setXYZ(this.ng++, 5, .16, .1); } }
  }
  end() { const up = q => { q.visible = q.count > 0; if (q.count) { const { iC, iL } = q.userData, M = q.instanceMatrix; for (const [a, k] of [[M, 16], [iC, 4], [iL, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, q.count * k); a.needsUpdate = true; } } }; for (const t of TYPES) { const m = this.M[t]; m.l.forEach(up); m.w.forEach(up); if (m.g) up(m.g); } this.blob.count = this.nb; this.blob.instanceMatrix.clearUpdateRanges(); this.blob.instanceMatrix.addUpdateRange(0, Math.max(1, this.nb) * 16); this.blob.instanceMatrix.needsUpdate = true; this.glow.geometry.instanceCount = this.ng; this.gp.needsUpdate = this.gc.needsUpdate = true; }
  tick(t, night) { U.t.value = t; U.night.value = night; }
}
