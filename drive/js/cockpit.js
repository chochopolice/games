// 運転席: コンパクトミニバンの内装（オリジナルデザイン）。車体座標 x右 y上 -z前。別シーンとして前景に描く
import { T, Geo, noise, normalFrom, tex, pixels, canvas, clamp, lerp, FONT } from './lib.js';
import * as TT from '../vendor/three.min.js';
export const EYE = new T.Vector3(.36, 1.36, -.02);
// root 以下の動かない部品を素材ごとに1つへまとめる（skip 以下は触らない）
export function mergeStatic(root, skip = []) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), B = new Map(), walk = o => { for (const c of o.children) { if (skip.includes(c)) continue; if (c.isMesh && !c.isSkinnedMesh && !c.isInstancedMesh && c.visible) { const k = c.material.uuid + c.castShadow + c.receiveShadow; let l = B.get(k); if (!l) B.set(k, l = []); l.push(c); } walk(c); } }; walk(root);
  for (const l of B.values()) { if (l.length < 2) continue; const G = l.map(m => { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld)); return g; }), g = TT.mergeGeometries(G); if (!g) continue; const q = new T.Mesh(g, l[0].material); q.castShadow = l[0].castShadow; q.receiveShadow = l[0].receiveShadow; for (const m of l) m.children.length ? (m.geometry = new T.BufferGeometry()) && (m.visible = m.children.length > 0) : m.removeFromParent(); root.add(q); }
}
export function buildCockpit(small) {
  const cab = new T.Scene(), add = (g, m, p, o = cab) => { const q = new T.Mesh(g, m); if (p) q.position.set(...p); q.castShadow = q.receiveShadow = true; o.add(q); return q; };
  const N = 256, gr = noise(N, 40, 5, 3), grain = normalFrom(gr, N, 3.2); grain.repeat.set(9, 9);
  const weave = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x >> 3) + (y >> 3) & 1, u = (x % 8) / 8, v = (y % 8) / 8; weave[y * N + x] = (a ? Math.sin(u * 3.14) : Math.sin(v * 3.14)) * .8 + gr[y * N + x] * .3; }
  const fabN = normalFrom(weave, N, 2.2), fabC = tex(pixels(N, (x, y, i) => { const k = .72 + weave[i] * .34 + (gr[i] - .5) * .2; return [178 * k, 168 * k, 152 * k]; })); fabN.repeat.set(7, 7); fabC.repeat.set(7, 7);
  const S = o => new T.MeshStandardMaterial(o), soft = c => S({ color: c, roughness: .74, normalMap: grain, normalScale: new T.Vector2(.5, .5), side: T.DoubleSide });
  const mTop = soft(0x46474a), mLow = soft(0x57504a), mPil = soft(0xb9b2a6), mFab = S({ map: fabC, normalMap: fabN, roughness: .95, side: T.DoubleSide }), mBlk = S({ color: 0x101113, roughness: .16, metalness: .1 }), mMat = S({ color: 0x2a2b2e, roughness: .55 }), mChr = S({ color: 0xb9bcc0, roughness: .24, metalness: .92 }), mLea = S({ color: 0x2c2c2f, roughness: .5, normalMap: grain, normalScale: new T.Vector2(.7, .7) }), mSat = S({ color: 0x6d7074, roughness: .38, metalness: .7 });

  // 断面を横に掃引した滑らかな面
  const sweep = (f, nx, m, uvk = 3, ny) => { const p = [], u = [], id = []; for (let i = 0; i <= nx; i++) { const r = f(i / nx); let L = 0; r.forEach((q, j) => { if (j) L += Math.hypot(q[0] - r[j - 1][0], q[1] - r[j - 1][1], q[2] - r[j - 1][2]); p.push(...q); u.push(i / nx * 1.6 * uvk, L * uvk); }); } const w = f(0).length; for (let i = 0; i < nx; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; id.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(id); g.computeVertexNormals(); return add(g, m); };
  const curve = (pts, n) => new T.CatmullRomCurve3(pts.map(p => new T.Vector3(0, p[1], p[0])), false, 'centripetal').getPoints(n).map(v => [v.z, v.y]);
  const top = curve([[-1.52, .995], [-1.34, 1.028], [-1.14, 1.045], [-1.0, 1.044], [-.945, 1.026], [-.918, .99], [-.922, .955], [-.945, .938]], 26), mid = curve([[-.945, .938], [-.94, .9], [-.93, .855], [-.918, .815]], 8), low = curve([[-.918, .815], [-.885, .808], [-.842, .79], [-.826, .75], [-.836, .66], [-.88, .5]], 14);
  const sh = (P, hood) => t => { const x = lerp(-.83, .83, t), e = Math.pow(Math.abs(x) / .83, 2.4); return P.map(([z, y]) => { const h = hood ? Math.exp(-Math.pow((x - .36) / .2, 4)) * clamp((z + 1.3) / .22, 0, 1) * clamp((-z - .9) / .03, 0, 1) : 0; return [x, y + h * .05 - e * .012, z + e * (z < -1.1 ? .17 : .06) + h * .035]; }); };
  sweep(sh(top), 96, mTop); sweep(sh(mid), 60, mFab, 4); sweep(sh(low), 60, mLow);
  { const p = []; for (let i = 0; i <= 60; i++) { const q = sh([[-.944, .938]])(i / 60)[0]; p.push(new T.Vector3(q[0], q[1] - .001, q[2] + .004)); } add(new T.TubeGeometry(new T.CatmullRomCurve3(p), 80, .0032, 6), mChr); const p2 = p.map((v, i) => { const q = sh([[-.918, .815]])(i / 60)[0]; return new T.Vector3(q[0], q[1], q[2] + .003); }); add(new T.TubeGeometry(new T.CatmullRomCurve3(p2), 80, .0025, 6), mSat); }

  const RB = (w, h, d, r, s = 4) => new TT.RoundedBoxGeometry(w, h, d, s, r);
  // メーター
  const mk = (w, h) => { const k = small ? .67 : 1, c = canvas(w * k | 0, h * k | 0, q => q.scale(k, k)), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t]; };
  const [meterCtx, meterT] = mk(768, 240), [navCtx, navT] = mk(768, 448);
  const mScreen = t => { const m = new T.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1, roughness: .22 }); return m; };
  const mm = mScreen(meterT), nm = mScreen(navT);
  { const g = new T.Group(); g.position.set(.36, 1.018, -.893); g.rotation.x = -.26; cab.add(g); add(RB(.372, .138, .07, .02, 6), mTop, [0, .002, -.037], g); add(RB(.352, .122, .02, .012), mBlk, [0, 0, -.0085], g); const v = add(RB(.384, .014, .085, .0068, 5), mTop, [0, .072, -.022], g); v.rotation.x = .1; const q = add(new T.PlaneGeometry(.33, .1031), mm, [0, 0, .0022], g); q.castShadow = q.receiveShadow = false; }
  { const g = new T.Group(); g.position.set(-.045, 1.079, -.93); g.rotation.set(-.1, .16, 0); g.scale.setScalar(1.24); cab.add(g); add(RB(.262, .162, .022, .012), mBlk, [0, 0, -.0115], g); const q = add(new T.PlaneGeometry(.244, .1423), nm, [0, 0, .0006], g); q.castShadow = false; add(RB(.09, .05, .05, .01), mMat, [0, -.09, -.03], g); }
  // 送風口
  const vent = (x, y, z, w, h, ry) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; cab.add(g); add(RB(w + .014, h + .014, .03, .012), mSat, [0, 0, -.012], g); add(RB(w, h, .03, .009), mBlk, [0, 0, -.0095], g); for (let i = 0; i < 4; i++) { const s = add(new T.BoxGeometry(w - .012, .0035, .02), mMat, [0, (i - 1.5) * h / 4.4, .004], g); s.rotation.x = .35; } add(new T.BoxGeometry(.005, h * .8, .012), mChr, [.0, 0, .012], g); };
  vent(-.115, .962, -.912, .125, .04, .05); vent(.085, .962, -.912, .125, .04, .05); vent(.725, .955, -.885, .1, .06, -.25); vent(-.725, .955, -.885, .1, .06, .25);
  // 空調パネルとシフト
  { const g = new T.Group(); g.position.set(-.015, .893, -.927); g.rotation.x = -.12; cab.add(g); add(RB(.3, .06, .02, .01), mBlk, [0, 0, 0], g); for (const x of [-.105, 0, .105]) { const k = add(new T.CylinderGeometry(.0215, .0235, .022, 32), mMat, [x, 0, .016], g); k.rotation.x = 1.571; const r = add(new T.TorusGeometry(.0225, .0016, 8, 40), mChr, [x, 0, .026], g); add(new T.BoxGeometry(.0025, .012, .002), S({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .5 }), [x, .013, .0275], g); } }
  const lever = new T.Group(), gate = canvas(128, 384, () => { }), gateT = new T.CanvasTexture(gate); gateT.colorSpace = T.SRGBColorSpace;
  { const g = new T.Group(); g.position.set(.075, .825, -.862); g.rotation.x = -.52; cab.add(g); add(RB(.12, .17, .05, .016), mBlk, [0, 0, -.022], g); add(new T.PlaneGeometry(.036, .125), new T.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: gateT, emissiveIntensity: .9, roughness: .4 }), [.036, 0, .0042], g); add(RB(.018, .135, .004, .002), S({ color: 0x020202, roughness: .9 }), [-.018, 0, .003], g); g.add(lever); const st = add(new T.CylinderGeometry(.0055, .007, .075, 14), mChr, [-.018, .008, .036], lever); st.rotation.x = 1.35; const kn = add(new T.SphereGeometry(.024, 28, 20), mLea, [-.018, .018, .082], lever); kn.scale.set(.86, 1.15, 1); const cp = add(new T.SphereGeometry(.0242, 28, 10, 0, 6.3, 0, .8), mSat, [-.018, .018, .082], lever); cp.scale.set(.87, 1.17, 1.01); }
  const drawGate = s => { const g = gate.getContext('2d'); g.fillStyle = '#060708'; g.fillRect(0, 0, 128, 384); g.textAlign = 'center'; g.textBaseline = 'middle'; 'PRNDB'.split('').forEach((c, i) => { g.font = `800 54px Arial,sans-serif`; g.fillStyle = c === s ? (c === 'R' ? '#ff5a3c' : '#9fe8ff') : '#7d8488'; g.fillText(c, 64, 42 + i * 75); }); gateT.needsUpdate = true; };
  add(RB(.022, .022, .012, .006), S({ color: 0xc02a20, roughness: .4 }), [-.165, .893, -.914]); // ハザード

  // ハンドル
  const column = new T.Group(); column.position.set(.36, 1.01, -.62); column.rotation.x = -.4; cab.add(column); const wheel = new T.Group(); column.add(wheel);
  { const rim = add(new T.TorusGeometry(.184, .0152, 18, 96), mLea, [0, 0, 0], wheel); rim.scale.y = .97; for (const a of [.12, 2.15]) { const q = add(new T.TorusGeometry(.184, .0172, 16, 28, .87), mLea, [0, 0, 0], wheel); q.rotation.z = a; q.scale.set(1, .97, 1); }
    const seg = add(new T.TorusGeometry(.184, .0158, 16, 24, .5), mBlk, [0, 0, 0], wheel); seg.rotation.z = -1.82;
    const hs = (w1, w2, h, r) => { const q = new T.Shape(), a = w1 / 2, b = w2 / 2, k = h / 2; q.moveTo(-a + r, k); q.lineTo(a - r, k); q.quadraticCurveTo(a, k, a - .002, k - r); q.lineTo(b, -k + r); q.quadraticCurveTo(b - .004, -k, b - r, -k); q.lineTo(-b + r, -k); q.quadraticCurveTo(-b + .004, -k, -b, -k + r); q.lineTo(-a + .002, k - r); q.quadraticCurveTo(-a, k, -a + r, k); return q; }, ex = (q, d, bv) => { const g = new T.ExtrudeGeometry(q, { depth: d, bevelThickness: bv, bevelSize: bv, bevelSegments: 5, curveSegments: 10 }); return g; };
    add(ex(hs(.148, .098, .108, .03), .012, .012), mTop, [0, -.006, -.006], wheel); add(ex(hs(.134, .086, .094, .028), .012, .008), mLea, [0, -.006, .006], wheel); add(new T.SphereGeometry(.05, 32, 16), mLea, [0, -.003, .0], wheel).scale.set(1.05, .74, .58); const e = add(new T.TorusGeometry(.0165, .0019, 8, 40), mChr, [0, .002, .0302], wheel); e.scale.x = 1.35;
    for (const s of [-1, 1]) { const sp = add(RB(.118, .036, .02, .009), mMat, [s * .123, .004, -.003], wheel); sp.rotation.z = s * -.05; add(RB(.05, .03, .012, .006), mBlk, [s * .105, .006, .008], wheel); for (const y of [-.007, .008]) add(RB(.018, .008, .004, .002), mSat, [s * .105, .006 + y, .0145], wheel); const lo = add(RB(.024, .1, .016, .007), mSat, [s * .038, -.108, -.004], wheel); lo.rotation.z = s * .22; }
    const cv = add(new T.CylinderGeometry(.052, .066, .16, 28), mMat, [0, -.005, -.105], column); cv.rotation.x = 1.571; for (const s of [-1, 1]) { const g = new T.Group(); g.position.set(s * .055, .0, -.06); g.rotation.z = s * -1.32; column.add(g); add(new T.CapsuleGeometry(.0072, .09, 6, 12), mMat, [0, .06, 0], g); add(new T.CapsuleGeometry(.0098, .026, 6, 12), mMat, [0, .122, 0], g); add(new T.CylinderGeometry(.0101, .0101, .003, 14), mChr, [0, .108, 0], g); if (s > 0) column.userData.stalk = g; } }

  // ピラー・ドア・屋根
  const tube = (P, r, m) => add(new T.TubeGeometry(new T.CatmullRomCurve3(P.map(p => new T.Vector3(...p))), 28, r, 12), m);
  for (const s of [-1, 1]) {
    tube([[s * .835, .96, -1.36], [s * .79, 1.2, -1.02], [s * .725, 1.42, -.67], [s * .64, 1.6, -.36]], .036, mPil);
    const D = curve([[0, 1.0], [.045, .995], [.066, .965], [.072, .88], [.08, .82], [.135, .8], [.15, .775], [.14, .74], [.08, .72], [.075, .5]], 26), D1 = D.slice(0, 9), D2 = D.slice(8, 13), D3 = D.slice(12);
    for (const [P, m] of [[D1, mTop], [D2, mFab], [D3, mLow]]) sweep(t => { const z = lerp(-1.32, .7, t); return P.map(([o, y]) => [s * (.885 - o), y - .02 * clamp((-z - .9) / .4, 0, 1), z]); }, 24, m, 4);
    add(RB(.05, .012, .15, .005), mBlk, [s * .752, .803, -.5]); for (let i = 0; i < 2; i++) add(RB(.016, .01, .03, .003), mSat, [s * .752, .81, -.53 + i * .06]);
    tube([[s * .77, 1.0, .1], [s * .75, 1.3, .08], [s * .68, 1.6, .04]], .05, mPil);
  }
  { const r = add(new T.PlaneGeometry(1.4, 3), mPil, [0, 1.635, 1.12]); r.rotation.x = Math.PI / 2; add(RB(1.36, .04, .1, .015), mPil, [0, 1.615, -.38]); const fl = add(new T.PlaneGeometry(2, 3), mMat, [0, .35, .2]); fl.rotation.x = -Math.PI / 2; const bk = add(new T.PlaneGeometry(1.8, 1.3), mMat, [0, 1, 2.4]); }
  // 窓の黒縁とワイパー
  { const fr = sweep(t => { const x = lerp(-.86, .86, t), e = Math.pow(Math.abs(x) / .83, 2.4); return [[x, .99 - e * .01, -1.525 + e * .17], [x, 1.022 - e * .01, -1.5 + e * .17]]; }, 40, S({ color: 0x030303, roughness: .3, side: T.DoubleSide })); fr.castShadow = false; for (const [x0, x1] of [[.62, -.02], [-.12, -.66]]) { const w = tube([[x0, 1.012, -1.515], [(x0 + x1) / 2, 1.03, -1.535], [x1, 1.026, -1.5]], .0055, mMat); w.castShadow = false; } add(RB(.07, .05, .06, .012), mMat, [0, 1.6, -.5]); }

  // ミラー
  const mirMat = (rt, kind) => new T.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: kind }, amb: { value: new T.Color(.2, .2, .2) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D t;uniform int k;uniform vec3 amb;
   float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
   void main(){vec3 c=texture2D(t,vec2(1.-u.x,u.y)).rgb*.86;
    if(k==0){vec2 p=(u-.5)*vec2(3.6,1.);float w=rb(p-vec2(0.,.04),vec2(1.56,.42),.16);float hs=min(rb(p-vec2(-.78,-.50),vec2(.25,.30),.12),rb(p-vec2(.78,-.50),vec2(.25,.30),.12));hs=min(hs,rb(p-vec2(0.,-.6),vec2(.2,.3),.1));float a=max(smoothstep(-.012,.012,w),smoothstep(.012,-.012,hs));c=mix(c*.8,amb*(.045+.05*u.y),a);}
    else{float x=k==1?u.x:1.-u.x;float e=.13+.05*(1.-u.y);float a=smoothstep(e,e-.012,x);vec3 b=amb*mix(.35,1.5,smoothstep(.1,.75,u.y))*(u.y>.62&&u.y<.9?.18:1.);c=mix(c,b,a);c*=vec3(.95,1.,1.02);}
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }` });
  const RT = (w, h) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 0, generateMipmaps: false });
  const mirrors = [], cam = (fov, asp) => new T.PerspectiveCamera(fov, asp, .3, 420);
  { const rt = RT(640, 180), g = new T.Group(); g.position.set(-.02, 1.488, -.6); g.rotation.set(.04, .42, 0); cab.add(g); add(RB(.262, .078, .026, .012), mMat, [0, 0, -.0145], g); const q = add(RB(.25, .067, .004, .0019), mirMat(rt, 0), [0, 0, 0], g); q.geometry = new T.ShapeGeometry(rr(.25, .067, .014), 8); uvFit(q.geometry, .25, .067); q.position.z = .0001; add(new T.CylinderGeometry(.008, .008, .16, 10), mMat, [0, .08, -.03], g); mirrors.push({ rt, cam: cam(10.4, 640 / 180), pos: [0, 1.3, 1.9], yaw: 0, pitch: -.012, mat: q.material }); }
  for (const s of [1, -1]) { const rt = RT(400, 280), g = new T.Group(), k = s > 0 ? 1.12 : 1.42; g.position.set(s > 0 ? .925 : -.985, s > 0 ? 1.13 : 1.15, s > 0 ? -.9 : -1.24); g.rotation.y = s > 0 ? -.5 : .72; g.scale.setScalar(k); cab.add(g); const h = add(RB(.198, .142, .075, .03, 6), S({ color: 0xc9cdd0, roughness: .3, metalness: .3 }), [0, 0, -.045], g); add(RB(.186, .13, .02, .016), mMat, [0, 0, -.012], g); const q = add(new T.ShapeGeometry(rr(.17, .116, .026), 10), mirMat(rt, s > 0 ? 1 : 2), [0, 0, .0001], g); uvFit(q.geometry, .17, .116); g.traverse(m => m.castShadow = false); add(RB(.07, .04, .05, .014), mMat, [-s * .085, -.045, -.05], g); mirrors.push({ rt, cam: cam(25, 400 / 280), pos: [s * .98, 1.08, -.8], yaw: s * .155, pitch: -.055, mat: q.material }); }

  // 照明
  const sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: .1, far: 8 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .012; sun.target.position.set(0, 1, -.6); cab.add(sun, sun.target);
  const hemi = new T.HemisphereLight(0xcfe0f0, 0x4a4640, .8); cab.add(hemi); const glow = new T.PointLight(0x9fd0ff, 0, 1.4); glow.position.set(.2, 1.1, -.75); cab.add(glow);
  { const st = column.userData.stalk; mergeStatic(wheel); mergeStatic(lever); mergeStatic(st); mergeStatic(column, [wheel, st]); mergeStatic(cab, [column, lever]); }
  const v = new T.Vector3();
  return {
    cab, meterCtx, meterT, navCtx, navT, mirrors, wheel, lever, drawGate, sun, hemi, glow, mm, nm, column,
    light(dir, yaw, col, I, env, envI, amb, night) { v.copy(dir).applyAxisAngle(T.Object3D.DEFAULT_UP, -yaw); sun.position.copy(sun.target.position).addScaledVector(v, 4); sun.color.copy(col); sun.intensity = I * .9; cab.environment = env; cab.environmentIntensity = envI; hemi.intensity = envI * 1.5; glow.intensity = night * .1; mm.emissiveIntensity = lerp(1.5, .85, night); nm.emissiveIntensity = lerp(1.35, .7, night); for (const m of mirrors) m.mat.uniforms.amb.value.copy(amb); }
  };
}
function rr(w, h, r) { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function uvFit(g, w, h) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); }
