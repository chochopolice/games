// 人物: 提供された3Dモデルに骨と表情を入れたもの（models/*.glb）を動かす。正面は -z、右手は +x
import { T, canvas, clamp, lerp, bin } from './lib.js';
import { GLTFLoader, cloneSkinned } from '../vendor/three.min.js';
const DOWN = new T.Vector3(0, -1, 0), I = new T.Quaternion(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), SRC = {};
const DEF = { // 表情の素顔を少しずらして性格を出す
  girl: { smile: .22, sad: .12 }, thug: { angry: .55, frown: .35 }, uncle: { smile: .55, sad: .75, wide: .1 }, aunt: { angry: .1 }
};
const EYES = { n: {}, w: { wide: 1, sad: .45 }, x: { blink: 1, angry: .75, wide: -.2 }, a: { angry: 1, wide: .25 }, '^': { blink: .8, smile: .35 }, '@': { wide: .7, blink: .35, sad: .5 } };
const MOUTH = { s: { smile: .5 }, h: { smile: .55, jaw: .42 }, o: { jaw: .34, smile: -.35 }, O: { jaw: 1, smile: -.1 }, g: { frown: .85, jaw: .1 }, f: { frown: .9 } };
const MORPH = ['jaw', 'smile', 'frown', 'blink', 'wide', 'angry', 'sad'];

export async function loadPeople(progress, small) {
  const L = new T.TextureLoader(), names = ['girl', 'thug', 'uncle', 'aunt'], loader = new GLTFLoader(); let done = 0; const tick = () => progress(++done / 28);
  const tx = async (f, srgb) => { const t = await L.loadAsync(`models/${f}.webp`); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = small ? 4 : 8; if (srgb) t.colorSpace = T.SRGBColorSpace; tick(); return t; };
  await Promise.all(names.map(async n => {
    const buf = await bin(`models/${n}.json`), g = await loader.parseAsync(buf, ''); tick();
    const [bc, bn, br, fc, fn, fr] = await Promise.all([tx(n + '_bc', 1), tx(n + '_bn'), tx(n + '_br'), tx(n + '_fc', 1), tx(n + '_fn'), tx(n + '_fr')]);
    const flip = new T.Vector2(1, -1), body = new T.MeshStandardMaterial({ map: bc, normalMap: bn, normalScale: flip, roughnessMap: br, metalnessMap: br, roughness: 1, metalness: 1 }), face = skin(new T.MeshStandardMaterial({ map: fc, normalMap: fn, normalScale: flip, roughnessMap: fr, roughness: 1, metalness: 0 })), mouth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, side: T.DoubleSide });
    g.scene.traverse(o => { if (o.isMesh) { o.material = { face, mouth }[o.name] || body; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } }); SRC[n] = { scene: g.scene, body };
  }));
}
// 肌: 光の回り込みと、明暗の境目の赤み（簡易な表面下散乱）
function skin(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float wr = saturate((dot(geometryNormal, directLight.direction) + .28) / 1.28); vec3 irradiance = mix(vec3(dotNL), vec3(pow(wr, 1.15), wr * wr, wr * wr * wr), vec3(.55, .4, .35)) * directLight.color;')); }; return m; }

class Joint { constructor() { this.rotation = new T.Euler(); this.position = new T.Vector3(); this.scale = new T.Vector3(1, 1, 1); } q() { return new T.Quaternion().setFromEuler(this.rotation); } }
export class Actor {
  constructor(kind) {
    this.kind = kind; const sc = cloneSkinned(SRC[kind].scene); this.root = new T.Group(); this.root.add(sc); this.model = sc; this.b = {}; this.meshes = [];
    sc.traverse(o => { if (o.isBone) this.b[o.name] = o; if (o.isSkinnedMesh) this.meshes.push(o); }); this.morphs = this.meshes.filter(m => m.morphTargetInfluences);
    this.hipY = this.b.hips.position.y; this.s0 = 1; const rd = n => { const d = this.b[n].userData.d; return new T.Quaternion().setFromUnitVectors(new T.Vector3(...d).normalize(), DOWN); };
    this.hips = new Joint(); this.torso = new Joint(); this.neck = new Joint(); this.head = this.b.head; this.back = this.b.pony ? new Joint() : null;
    this.arm = [-1, 1].map(s => { const S = s > 0 ? 'R' : 'L', R = {}; for (const n of ['arm', 'fore', 'hand', 'fa', 'fb', 'thumb']) R[n] = rd(n + S); return { s, S, R, sh: new Joint(), el: new Joint(), ha: new Joint(), curl: .3 }; });
    this.leg = [-1, 1].map(s => { const S = s > 0 ? 'R' : 'L'; return { s, S, R: { thigh: rd('thigh' + S), shin: rd('shin' + S) }, h: new Joint(), k: new Joint() }; });
    this.w = {}; this.t = {}; for (const k of MORPH) this.w[k] = this.t[k] = DEF[kind][k] || 0; this.bt = 1 + Math.random() * 3; this.stand(); this.apply(1);
  }
  stand() { this.hips.position.set(0, .9, 0); this.torso.rotation.set(0, 0, 0); for (const l of this.leg) { l.h.rotation.set(0, 0, l.s * .05); l.k.rotation.set(0, 0, 0); } for (const a of this.arm) { a.sh.rotation.set(0, 0, a.s * (this.kind === 'aunt' ? .3 : this.kind === 'thug' ? .24 : .14)); a.el.rotation.set(.18, 0, 0); a.curl = .3; } this.neck.rotation.set(0, 0, 0); }
  walk(t, k) { this.stand(); const s = Math.sin(t); this.leg.forEach((l, i) => { const q = i ? s : -s, c = i ? Math.cos(t) : -Math.cos(t); l.h.rotation.x = (q * .5 + .06) * k; l.k.rotation.x = -(.12 + Math.max(0, c) * .85) * k; }); this.arm.forEach((a, i) => { a.sh.rotation.x = (i ? -s : s) * .5 * k; a.el.rotation.x = .25 + .4 * k; }); this.hips.position.y = .9 - .012 * k + Math.abs(Math.cos(t)) * .022 * k; this.torso.rotation.set(-.07 * k, s * .09 * k, 0); this.neck.rotation.y = -s * .05 * k; }
  sit() { this.hips.position.set(0, .9, 0); this.torso.rotation.set(.1, 0, 0); this.leg.forEach(l => { l.h.rotation.set(1.42, 0, l.s * .06); l.k.rotation.set(-1.25, 0, 0); }); this.arm.forEach(a => { a.sh.rotation.set(.5, 0, a.s * .12); a.el.rotation.set(.75, 0, -a.s * .4); a.curl = .35; }); this.neck.rotation.set(-.08, 0, 0); }
  // 旧インターフェース互換の表情指定。eyes, mouth, 付加(b絆創膏 t涙)
  face(e, m, x = '') { const k = e + m + x; if (k === this.fk) return; this.fk = k; for (const n of MORPH) this.t[n] = (DEF[this.kind][n] || 0) + (EYES[e][n] || 0) + (MOUTH[m][n] || 0); if (m === 'O' || m === 'g' || m === 'f') this.t.smile = Math.min(this.t.smile, .1); if (e === 'a') this.t.sad = 0; if (x.includes('b')) this.extra('band'); if (this.band) this.band.visible = x.includes('b'); if (x.includes('t')) this.extra('tear'); if (this.tear) this.tear.visible = x.includes('t'); }
  extra(k) { // 顔に貼るもの
    if (this[k] || !this.b.head) return; const h = this.b.head, H = 1.6, put = (m, x, y, z) => { m.position.set(-x * H, y * H, -z * H).sub(this.headAt()); h.add(m); };
    if (k === 'band') { const c = canvas(256, 96, g => { g.fillStyle = '#d9b48c'; g.beginPath(); g.roundRect(2, 2, 252, 92, 44); g.fill(); g.fillStyle = '#e9cfae'; g.fillRect(88, 6, 80, 84); g.fillStyle = 'rgba(120,80,50,.35)'; for (let i = 0; i < 60; i++) { const x = i % 12 * 7 + (i % 12 > 5 ? 172 : 14), y = (i / 12 | 0) * 14 + 18; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); } }), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const g = new T.PlaneGeometry(.034, .0128, 12, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -9 * p.getX(i) * p.getX(i)); g.computeVertexNormals(); const m = this.band = new T.Mesh(g, new T.MeshStandardMaterial({ map: t, alphaTest: .4, roughness: .7 })); put(m, .008, .957, .0608); m.rotation.set(-.32, Math.PI + .12, .35, 'YXZ'); }
    else { const c = canvas(32, 256, g => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'rgba(255,255,255,.1)'); q.addColorStop(.8, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,.0)'); g.fillStyle = q; g.beginPath(); g.roundRect(8, 0, 16, 250, 8); g.fill(); }), t = new T.CanvasTexture(c), mt = new T.MeshStandardMaterial({ color: 0xe8f4ff, alphaMap: t, transparent: true, roughness: .02, metalness: 0, depthWrite: false, envMapIntensity: 2.5, map: t }); this.tear = new T.Group(); h.add(this.tear); for (const s of [-1, 1]) { const g = new T.PlaneGeometry(.0052, .05, 1, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = (.025 - p.getY(i)) / .05; p.setZ(i, .0035 * Math.sin(v * 3.1) - .004 * v * v); p.setX(i, p.getX(i) + s * -.002 * v); } g.computeVertexNormals(); const m = new T.Mesh(g, mt); m.position.set(s * .0205 * H, .914 * H, -.0498 * H).sub(this.headAt()); m.rotation.set(0, Math.PI - s * .42, 0); this.tear.add(m); } }
  }
  headAt() { const v = new T.Vector3(); for (let o = this.b.head; o && o.isBone; o = o.parent) v.add(o.position); return this._ha || (this._ha = v.clone()); }
  apply(dt) { // 指示された関節角を、モデルの初期姿勢に合わせて骨へ反映
    const b = this.b, sl = (e, k) => new T.Quaternion().setFromEuler(new T.Euler(e.x * k, e.y * k, e.z * k, e.order)); b.hips.position.y = this.hipY + (this.hips.position.y - .9) * 1; b.spine.quaternion.copy(sl(this.torso.rotation, .45)); b.chest.quaternion.copy(sl(this.torso.rotation, .55)); b.chest.scale.z = this.torso.scale.z; b.neck.quaternion.copy(sl(this.neck.rotation, .4)); b.head.quaternion.copy(sl(this.neck.rotation, .6)); if (this.back) b.pony.rotation.set(this.back.rotation.x, 0, this.back.rotation.z * 1.6);
    for (const a of this.arm) { const R = a.R, S = a.S, inv = q => q.clone().invert(), C1 = a.sh.q(), up = clamp(a.sh.rotation.x - 1.2, 0, 1.6) * .22; b['clav' + S].rotation.set(0, 0, a.s * up); b['arm' + S].quaternion.copy(C1).multiply(R.arm); b['fore' + S].quaternion.copy(inv(R.arm)).multiply(a.el.q()).multiply(R.fore); b['hand' + S].quaternion.copy(inv(R.fore)).multiply(a.ha.q()).multiply(R.hand); const c = a.curl, f = (z, r0, r1, x = 0) => inv(r0).multiply(new T.Quaternion().setFromEuler(new T.Euler(x, 0, -a.s * z))).multiply(r1); b['fa' + S].quaternion.copy(f(c * 1.05, R.hand, R.fa)); b['fb' + S].quaternion.copy(f(c * 1.2, R.fa, R.fb)); b['thumb' + S].quaternion.copy(inv(R.hand)).multiply(new T.Quaternion().setFromEuler(new T.Euler(-c * (a.th ?? .35), 0, -a.s * c * .75))).multiply(R.hand); }
    for (const l of this.leg) { const S = l.S, k = 1; q1.copy(I).slerp(l.R.thigh, k); q2.copy(I).slerp(l.R.shin, k); b['thigh' + S].quaternion.setFromEuler(l.h.rotation).multiply(q1); b['shin' + S].quaternion.copy(q1).invert().multiply(new T.Quaternion().setFromEuler(l.k.rotation)).multiply(q2); const fl = clamp(-(l.h.rotation.x + l.k.rotation.x), -.5, .5) * .6; b['foot' + S].quaternion.copy(q2).invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(fl, 0, 0))); }
    this.bt -= dt; let bl = 0; if (this.bt < .16) { bl = 1 - Math.abs(this.bt - .08) / .08; if (this.bt < 0) this.bt = 1.6 + Math.random() * 3.4; } const k = Math.min(1, dt * 16);
    for (const n of MORPH) this.w[n] = lerp(this.w[n], this.t[n], k); for (const m of this.morphs) MORPH.forEach((n, i) => m.morphTargetInfluences[i] = n === 'blink' ? clamp(Math.max(this.w.blink, bl), 0, 1) : this.w[n]);
  }
  hold(o, side, pos, rot) { this.b['hand' + (side > 0 ? 'R' : 'L')].add(o); o.position.copy(pos); if (rot) o.rotation.copy(rot); }
}
const mat = (c, r = .5, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
export const CAST = {
  彼女: () => new Actor('girl'), あんちゃん: () => new Actor('thug'), おじさん: () => new Actor('uncle'),
  おばさん: () => { const a = new Actor('aunt'), g = new T.Group(), d = a.arm[1].R.hand.clone().invert(); const b = new T.Mesh(new T.BoxGeometry(.071, .148, .008), mat(0x15161a, .25, .3)), s = new T.Mesh(new T.PlaneGeometry(.065, .14), new T.MeshStandardMaterial({ color: 0, emissive: 0x6fa8ff, emissiveIntensity: .7 })); s.position.z = .0045; g.add(b, s); g.quaternion.copy(d).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, -1.57, 0))); a.b.handR.add(g); g.position.copy(new T.Vector3(-.025, -.085, -.02).applyQuaternion(d)); g.visible = false; a.phone = g; return a; }
};
// 運転席に飛んでくる腕: こわもてモデルの右腕だけを取り出す。+z が拳の向き
export function makeFist(cu = 2.35, th = .9) {
  const a = new Actor('thug'), R = a.arm[1]; a.stand(); a.arm.forEach(q => { q.sh.rotation.set(0, 0, 0); q.el.rotation.set(0, 0, 0); q.curl = cu; q.th = th; }); a.apply(1); const out = new T.Group(), inner = new T.Group(); out.add(inner); inner.add(a.root); a.root.updateMatrixWorld(true);
  for (const m of a.meshes) { const s = m.skeleton, ok = new Set(s.bones.map((b, i) => /^(arm|fore|hand|fa|fb|thumb)R$/.test(b.name) ? i : -1).filter(i => i >= 0)), g = m.geometry, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ix = g.index, idx = []; const on = i => { let w = 0; for (let k = 0; k < 4; k++) if (ok.has(J.getComponent(i, k))) w += W.getComponent(i, k); return w > .6; }; for (let i = 0; i < ix.count; i += 3) { const p = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (p.every(on)) idx.push(...p); } if (!idx.length) { m.visible = false; continue; } const h = g.clone(); h.setIndex(idx); m.geometry = h; }
  const p = new T.Vector3().setFromMatrixPosition(a.b.faR.matrixWorld); a.root.position.sub(p); inner.rotation.x = -Math.PI / 2; return out;
}
