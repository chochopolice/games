// 演出: 助手席の彼女 / 事故の相手 / 警察の追跡
import { T, clamp, lerp, rng, canvas, Geo } from './lib.js';
import { CAST, makeFist } from './people.js';
import { mergeStatic } from './cockpit.js';
import { mergeGeometries } from '../vendor/three.min.js';
const pick = a => a[Math.random() * a.length | 0], ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LINE = {
  chat: ['いい天気だね〜', '大網のケーキ屋さん、寄りたいな', 'この曲好き！', '次どこ行く？', 'お腹すいてきちゃった', 'ドライブ楽しいね', '窓開けてもいい？'], curve: ['きゃっ、曲がりすぎ！', 'うわわわっ', '頭ぶつけるってば！', 'スピード出しすぎ〜！'],
  brake: ['わっ！', 'もう、びっくりした！', 'ブレーキ荒いよ〜'], bag: ['ぶふっ！？', 'か、顔が……！'], bagAfter: ['メイク全部とれたんだけど！？', 'エアバッグの味がする……'], hit: ['きゃあっ！', 'いったぁ〜い！', 'ちょっと、前見てる！？'], fly: ['えっ、うそ、ちょ――'],
  fast: ['は、速い速い！', 'ねえ、メーター見て！？'], back: ['……走って戻ってきたんだけど？', 'ただいま。二度と飛ばさないで'], horn: ['クラクションびっくりするよ'], police: ['うしろ、パトカー来てるよ！？', '止まったほうがよくない……？'], ram: ['ぶつけてきた！？', 'もう降ろして〜！'], safe: ['に、逃げちゃった……', 'これ、まずくない……？']
};
export const FOES = {
  あんちゃん: { name: 'ガラの悪いあんちゃん', pitch: .55, face: ['a', 'g', 'v'], lines: ['おいコラァ！ どこ見て運転してんだ！', '降りてこいや！ なあ！', '……出てこねえなら、こっちから行くぞ'], flee: '待てやコラァァ！！', wait: 6.2 },
  おばさん: { name: 'うるさいおばさん', pitch: 1.35, face: ['a', 'O', 'v'], lines: ['ちょっとアンタ！ どうしてくれるのよ！', 'この車、先週買ったばっかりなのよ！？', 'もう警察呼びますからね！ け・い・さ・つ！'], flee: '逃げたわ！ 誰かあの車つかまえて〜！', wait: 7.6 },
  おじさん: { name: '優しいおじさん', pitch: .85, face: ['n', 's', ''], lines: ['大丈夫かい？ けがはないかい？', '車はなおせばいいからねぇ。気にしなさんな', 'お互い気をつけて帰ろうね。それじゃあ'], flee: 'おーい、急がなくていいんだよ〜', wait: 8.2 }
};
export class Drama {
  constructor(c) {
    this.c = c; const { cab, scene } = c; this.t = 0; this.look = 0; this.shake = 0; this.trail = []; this.R = rng(7);
    // ---- 助手席まわり
    const std = (col, r = .85) => new T.MeshStandardMaterial({ color: col, roughness: r }), add = (g, m, p, o = cab) => { const q = new T.Mesh(g, m); if (p) q.position.set(...p); q.castShadow = q.receiveShadow = true; o.add(q); return q; };
    for (const x of [-.36, .36]) { const s = std(0x8b8375), g = new T.Group(); g.position.set(x, 0, 0); cab.add(g); const pad = (w, h, d, p, rx) => { const q = add(new T.SphereGeometry(.5, 26, 20), s, p, g); const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) for (const k of ['X', 'Y', 'Z']) { const v = a['get' + k](i) * 2; a['set' + k](i, Math.sign(v) * Math.pow(Math.abs(v), .45) * .5); } q.geometry.computeVertexNormals(); q.scale.set(w, h, d); q.rotation.x = rx; }; pad(.5, .74, .16, [0, .93, .34], .16); pad(.27, .19, .11, [0, 1.4, .4], .1); pad(.5, .16, .52, [0, .55, .06], .06); if (x > 0) g.traverse(q => q.castShadow = false); mergeStatic(g); }
    this.girl = CAST.彼女(); this.seat = new T.Group(); this.seat.position.set(-.36, -.255, .13); this.seat.add(this.girl.root); cab.add(this.seat); this.girl.sit();
    this.flyer = CAST.彼女(); this.flyer.root.visible = false; scene.add(this.flyer.root); this.flyer.face('w', 'O');
    this.p = { on: true, x: 0, y: 0, z: 0, pit: 0, rol: 0, vx: 0, vy: 0, vz: 0, vp: 0, vr: 0, mood: null, moodT: 0, talkT: 0, bandage: '', away: 0, bagT: -1, brakeV: 0, brakeT: 0, cool: 0, hair: 0, hv: 0 };
    { const g = new T.SphereGeometry(1, 32, 24), p = g.attributes.position, r = rng(4); for (let i = 0; i < p.count; i++) { const k = 1 + .02 * Math.sin(p.getX(i) * 9) * Math.sin(p.getY(i) * 11); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); this.bag = add(g, std(0xf1efe9, .95), [-.38, 1.06, -.92]); this.bag.visible = false; this.flap = add(new T.BoxGeometry(.3, .006, .12), std(0x3a3b3e), [-.38, 1.075, -1.0]); this.flap.rotation.x = 1; this.flap.visible = false; }
    // ひび割れたフロントガラス
    const ck = canvas(1024, 512, (g, w, h) => { const r = rng(21), cx = 300, cy = 250, hole = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, d = 105 + r() * 48; hole.push([cx + Math.cos(a) * d * .95, cy + Math.sin(a) * d]); } g.strokeStyle = 'rgba(235,245,250,.75)'; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + r() * .1; let x = cx + Math.cos(a) * 118, y = cy + Math.sin(a) * 118; g.lineWidth = .8 + r() * 1.8; g.beginPath(); g.moveTo(x, y); const L = 60 + r() * r() * 520; for (let d = 0; d < L; d += 26) { x += Math.cos(a + (r() - .5) * .5) * 26; y += Math.sin(a + (r() - .5) * .5) * 26; g.lineTo(x, y); } g.stroke(); } for (let k = 0; k < 5; k++) { const d = 140 + k * 34; g.lineWidth = 1.1; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, q = d + (r() - .5) * 20; if (r() < .25) g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); else g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.stroke(); } const p = new Path2D(); hole.forEach((q, i) => i ? p.lineTo(...q) : p.moveTo(...q)); p.closePath(); g.lineWidth = 34; g.strokeStyle = 'rgba(214,230,236,.5)'; g.stroke(p); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(p); g.globalCompositeOperation = 'destination-out'; g.fill(p); });
    { const t = new T.CanvasTexture(ck); t.colorSpace = T.SRGBColorSpace; const g = new T.PlaneGeometry(1.5, 1.24, 1, 1), p = g.attributes.position; p.setXYZ(0, -.66, 1.6, -.42); p.setXYZ(1, .66, 1.6, -.42); p.setXYZ(2, -.8, 1.02, -1.44); p.setXYZ(3, .8, 1.02, -1.44); this.crack = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: T.DoubleSide })); this.crack.visible = false; cab.add(this.crack); }
    this.sh = new T.InstancedMesh(new T.TetrahedronGeometry(.018), new T.MeshStandardMaterial({ color: 0xdff0f4, roughness: .08, metalness: .3 }), 70); this.sh.frustumCulled = false; this.sh.visible = false; cab.add(this.sh); this.shard = []; this.O = new T.Object3D();
    this.fist = makeFist(); this.fist.visible = false; cab.add(this.fist);
    // 車内カメラ
    this.pip = new T.PerspectiveCamera(27, 1, .05, 12); this.pip.position.set(-.1, 1.42, -1.02); this.pipT = new T.Vector3(-.36, 1.2, .05); this.hv = new T.Vector3();
    // ---- 相手とパトカー
    this.foes = {}; this.enc = null; this.lastFoe = '';
    this.cop = { visible: false };
    this.police = null; this.ramN = 0; this.reset();
  }
  // ---- 共通
  toWorld(x, z) { const c = this.c.car, f = [-Math.sin(c.h), -Math.cos(c.h)], d = 1.4 - z; return [c.x + f[0] * d - f[1] * x, c.z + f[1] * d + f[0] * x]; }
  reset() { this.endFoe(); if (this.police) this.police = null; this.cop.visible = false; this.c.sfx.siren(0); this.trail.length = 0; this.ramN = 0; this.lostT = 0; this.busy = null; this.look = this.shake = 0; this.fist.visible = false; this.crack.visible = this.bag.visible = this.flap.visible = this.sh.visible = false; this.flyer.root.visible = false; Object.assign(this.p, { on: true, x: 0, y: 0, z: 0, pit: 0, rol: 0, vx: 0, vy: 0, vz: 0, vp: 0, vr: 0, mood: null, moodT: 0, bandage: '', away: 0, bagT: -1, cool: 0, chat: 9, fly: 0, gone: 0, told: 0, f: null }); this.girl.root.rotation.x = 0; this.seat.visible = true; this.c.fx('', 0); this.c.veil(0); }
  girlSay(k, force) { if (!this.p.on) return; if (!force && this.p.talkT > 0) return; const s = Array.isArray(LINE[k]) ? pick(LINE[k]) : k; this.p.talkT = 2.6; this.c.bubble(s); this.c.say(s, 1.6); }
  mood(e, m, x, t) { Object.assign(this.p, { mood: [e, m, x], moodT: t }); }
  // ---- 事故の入口。kmh=衝突前の速度 im=衝突の強さ(m/s) q=相手の車
  crash(kmh, im, q) {
    const p = this.p; if (this.busy) return; if (im > 2) this.c.fx(im > 6 ? 'ガシャーン!!' : 'ガンッ!', .9);
    if (p.on) { if (kmh >= 60 && im > 3) this.eject(kmh); else if (kmh >= 45 && im > 3) this.airbag(true); else if (im > 1.4) { p.vz -= Math.min(7, im * 1.3); p.vp -= Math.min(16, im * 3); this.mood('x', 'O', '', 1.6); this.girlSay('hit', true); setTimeout(() => this.p.on && !this.p.bandage && this.mood('a', 'f', 'v', 3), 1700); } }
    if (q && !this.enc) this.startFoe(q);
  }
  airbag(hit) { const p = this.p; if (p.bagT >= 0 && p.bagT < 5) return; p.bagT = 0; p.cool = 5; p.brakeHold = 1.1; this.bag.visible = this.flap.visible = true; this.mood('x', 'O', '', 2.2); this.girlSay('bag', true); this.c.fx('ボフッ!!', 1); this.c.sfx.pop(); this.shake = Math.max(this.shake, .5); setTimeout(() => { if (this.p.on && this.p.bagT > 1) { this.p.bandage = 'b'; this.mood('a', 'f', 'v', 5); this.girlSay('bagAfter', true); } }, 2600); }
  eject(kmh) {
    const p = this.p, c = this.c; this.girlSay('fly', true); p.on = false; p.gone = 0; p.fly = .0001; p.away = 0; this.mood('w', 'O', '', 9); this.girl.face('w', 'O'); this.crack.visible = true; c.fx('ガシャーン!!', 1.1); c.sfx.glass(); this.shake = 1; navigator.vibrate?.([80, 40, 160]);
    this.flyV = 7 + kmh * .045; this.sh.visible = true; this.shard = Array.from({ length: 70 }, () => ({ p: [-.38 + (Math.random() - .5) * .5, 1.28 + (Math.random() - .5) * .3, -1.0 + (Math.random() - .5) * .3], v: [(Math.random() - .5) * 3, Math.random() * 2.2, -Math.random() * 5 + (Math.random() < .3 ? 3 : 0)], r: Math.random() * 6, s: .4 + Math.random() * 1.3 }));
  }
  // ---- 事故の相手
  startFoe(q, kind) {
    const L = Object.keys(FOES), k = kind || this.force || pick(L.filter(n => n !== this.lastFoe)); this.lastFoe = k; const m = this.foes[k] || (this.foes[k] = CAST[k]()); if (!m.root.parent) this.c.scene.add(m.root);
    q.held = true; q.v = 0; this.enc = { k, m, q, F: FOES[k], st: 'wait', t: 0, i: -1, ph: 0, x: 0, z: 0, h: 0, sp: 0 }; m.root.visible = false; if (m.phone) m.phone.visible = false;
  }
  endFoe() { const e = this.enc; if (e) { e.m.root.visible = false; e.q.held = false; e.q.ghost = 4; this.enc = null; this.c.talk(null); } }
  foe(dt) {
    const e = this.enc; if (!e) return; const c = this.c, car = c.car, m = e.m, F = e.F; e.t += dt; const speak = (s, d) => { c.talk(F.name, s, e.k === 'おじさん' ? 'ok' : 'bad'); c.say(s, F.pitch); e.mt = d || 2.2; };
    if (e.st === 'wait') { if (e.t < 1.1) return; const q = e.q, W = c.W.CG[q.type].W / 2 + .42, cx = Math.cos(q.h), sz = Math.sin(q.h); e.x = q.x + cx * W - Math.sin(q.h) * .2; e.z = q.z - sz * W - Math.cos(q.h) * .2; e.h = q.h - 1.57; m.root.visible = true; e.st = 'walk'; e.t = 0; c.sfx.door(); speak(F.lines[0], 2.4); c.toast(e.k === 'おじさん' ? '前の車から人が降りてきた' : '人が降りてきた！　逃げるなら今のうち', e.k === 'おじさん' ? '' : 'bad'); }
    const dP = Math.hypot(e.x - car.x - -Math.sin(car.h) * 1.4, e.z - car.z - -Math.cos(car.h) * 1.4), v = Math.abs(car.v); let tx, tz, sp = 0;
    if (e.st === 'beat') { this.beat(dt, e); return; }
    if (e.st === 'leave') { [tx, tz] = [e.lx, e.lz]; sp = 1.5; if (e.t > 5) { this.endFoe(); return; } }
    else { // 運転席の窓の前へ回り込む
      const f = [-Math.sin(car.h), -Math.cos(car.h)], dx = e.x - car.x - f[0] * 1.4, dz = e.z - car.z - f[1] * 1.4, lx = -dx * f[1] + dz * f[0], lz = -(dx * f[0] + dz * f[1]); const [gx, gz] = lx < .95 && lz > -3.1 ? this.toWorld(lx < -1 && lz > -2.4 ? -1.7 : lx, -3.5) : lx < .7 ? this.toWorld(1.5, -4.1) : this.toWorld(1.22, -3.0); tx = gx; tz = gz; sp = e.k === 'あんちゃん' ? (e.st === 'chase' ? 6.6 : 2.6) : e.k === 'おばさん' ? 2.1 : 1.7; }
    let ddx = tx - e.x, ddz = tz - e.z, d = Math.hypot(ddx, ddz); const near = e.st !== 'leave' && d < .35 && v < 1.2; e.sp = lerp(e.sp, near || d < .15 ? 0 : sp, Math.min(1, dt * 6)); if (d > .02) { const s = Math.min(d, e.sp * dt); e.x += ddx / d * s; e.z += ddz / d * s; }
    const eye = this.toWorld(.36, 0), th = e.sp > .4 ? Math.atan2(-ddx, -ddz) : Math.atan2(-(eye[0] - e.x), -(eye[1] - e.z)); e.h += Math.atan2(Math.sin(th - e.h), Math.cos(th - e.h)) * Math.min(1, dt * 7);
    if (e.st === 'walk' && near) { e.st = 'talk'; e.t = 0; e.i = 0; }
    if (e.st === 'talk') { const n = Math.min(2, 1 + (e.t > F.wait * .45 ? 1 : 0)); if (n !== e.i) { e.i = n; speak(F.lines[n], 2.6); if (n === 2 && m.phone) m.phone.visible = true; }
      if (e.t > F.wait) { if (e.k === 'あんちゃん') { e.st = 'beat'; e.t = 0; this.busy = 'beat'; e.n = 0; c.talk(F.name, 'オラァ！！', 'bad'); return; } if (e.k === 'おばさん') { if (!e.call) { e.call = 1; this.busy = 'arrest'; c.sfx.siren(.5); c.toast('サイレンが近づいてくる……', 'bad'); } if (e.t > F.wait + 2.8) { this.over('警察を呼ばれた', 'うるさいおばさんの通報で、その場で事情聴取になりました。'); return; } } else { e.st = 'leave'; e.t = 0; const q = e.q; e.lx = q.x + Math.cos(q.h) * 1.4; e.lz = q.z - Math.sin(q.h) * 1.4; c.toast('話し合いで解決しました', 'ok'); this.girlSay('いい人でよかったね……', true); return; } } }
    if (!this.busy && e.st !== 'leave') { if (v > 2.5 && dP > 6 && e.st !== 'chase' && e.st !== 'wait') { e.st = 'chase'; e.t = 0; speak(F.flee, 3); } if (e.st === 'chase') { if (v < .8 && dP < 5) { e.st = 'talk'; e.t = F.wait * .45; e.i = 1; } if (e.k === 'おじさん' || e.t > 9) e.sp = Math.min(e.sp, .2); }
      if (dP > 38) { c.toast('逃げ切った！　スコア −50', 'bad'); c.lose('逃走', 50); this.girlSay('safe', true); this.endFoe(); return; } }
    // 動き
    const t = this.t; e.ph += e.sp * dt * 4.2; e.mt = (e.mt || 0) - dt; const talkM = e.mt > 0 && Math.sin(t * 19) > -.1; m.face(e.k === 'おじさん' && !talkM ? '^' : F.face[0], talkM ? (e.k === 'おじさん' ? 'o' : 'O') : F.face[1], F.face[2]); m.walk(e.ph, clamp(e.sp / 1.6, 0, 1.25));
    if (e.sp < .5) { const a = m.arm, s = Math.sin(t * 7); if (e.k === 'あんちゃん') { m.torso.rotation.x = -.22 + s * .03; a[1].sh.rotation.x = 1.25 + s * .18; a[1].el.rotation.x = .35; a[0].sh.rotation.x = .1; a[0].sh.rotation.z = -.55; a[0].el.rotation.x = 1.5; m.neck.rotation.z = .16; } else if (e.k === 'おばさん') { if (m.phone.visible) { a[1].sh.rotation.set(1.2, 0, .55); a[1].el.rotation.set(2.2, 0, -.5); } else { a[1].sh.rotation.x = 1.0 + s * .5; a[1].el.rotation.x = .9; } a[0].sh.rotation.x = .25; a[0].el.rotation.x = 1.2; m.torso.rotation.z = Math.sin(t * 5) * .05; } else { a[1].sh.rotation.set(.9, 0, .35); a[1].el.rotation.set(1.2 + Math.sin(t * 3) * .15, 0, -.1); m.neck.rotation.x = -.06 + Math.sin(t * 2.2) * .06; } }
    m.root.position.set(e.x, c.W.surf(e.x, e.z) === 3 ? .14 : 0, e.z); m.root.rotation.y = e.h;
  }
  beat(dt, e) { // ボコボコ（星と擬音の演出）
    const c = this.c, m = e.m, H = [.75, 1.3, 1.78, 2.2, 2.55, 2.85]; c.car.v = 0; this.look = lerp(this.look, -.34, Math.min(1, dt * 5)); const [tx, tz] = this.toWorld(1.12, -1.42), k = Math.min(1, dt * 5); e.x = lerp(e.x, tx, k); e.z = lerp(e.z, tz, k); const eye = this.toWorld(.36, 0); e.h = Math.atan2(-(eye[0] - e.x), -(eye[1] - e.z)); m.stand(); m.face('a', 'O', 'v'); m.torso.rotation.x = -.3; const w = Math.sin(e.t * 13); m.arm[1].sh.rotation.x = 1.4 + w * .5; m.arm[1].el.rotation.x = .9 - w * .7; m.arm[0].sh.rotation.x = 1.4 - w * .5; m.arm[0].el.rotation.x = .9 + w * .7; m.root.position.set(e.x, m.root.position.y, e.z); m.root.rotation.y = e.h;
    const n = H.findIndex(t => e.t < t + .22), t0 = H[n < 0 ? H.length - 1 : n], q = clamp((e.t - t0 + .2) / .2, 0, 1), side = n % 2 ? -1 : 1; this.fist.visible = n >= 0 && e.t > t0 - .2; if (this.fist.visible) { const s = q < 1 ? q * q : 1 - (e.t - t0) / .22 * .8; this.fist.position.set(lerp(.95, .43 + side * .03, s), lerp(1.12, 1.33 + side * .02, s), lerp(-.95, -.27, s)); this.fist.lookAt(.36 + side * .01, 1.36, .1); this.fist.rotation.z += side * .5; }
    if (e.n < H.length && e.t > H[e.n]) { e.n++; this.shake = 1.1; this.hitRoll = (e.n % 2 ? 1 : -1) * .16; c.fx(pick(['ボコッ!', 'バキッ!', 'ドカッ!', 'ボゴォ!']), .35, true); c.sfx.punch(); navigator.vibrate?.(70); c.veil(.1 * e.n); if (this.p.on) { this.mood('w', 'O', 't', 3); if (e.n === 2) this.girlSay('やめて〜！ 誰か〜！', true); } }
    if (e.t > 3.6) { this.fist.visible = false; this.over('ボコボコにされた', 'ガラの悪いあんちゃんを怒らせてしまいました。'); }
  }
  draw(F) { const P = this.police; if (P && this.cop.visible) F.add('police', { x: P.x, y: 0, z: P.z, h: P.h, spin: P.spin, steer: P.st2, head: this.c.night() > .3 ? 5 : 1.6, brake: P.v < 2 ? 4.5 : .8, beacon: 1, move: true }); }
  over(t, r) { this.busy = 'over'; this.c.sfx.siren(0); this.c.talk(null); this.c.gameOver(t, r); }
  // ---- 警察
  spawnPolice() {
    const { car, G } = this.c; let tr = this.trail; let L = 0; for (let i = tr.length - 1; i > 0; i--) { L += Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][1] - tr[i - 1][1]); if (L > 75) { tr.splice(0, i); break; } }
    if (L < 45) { const nr = G.nearest(car.x, car.z); if (!nr) return; let best = null; for (const id in G.nodes) { const n = G.nodes[id], d = Math.hypot(n[0] - car.x, n[1] - car.z); if (d < 70 || d > 230 || !G.adj[id]) continue; const s = Math.abs(d - 110) - ((n[0] - car.x) * Math.sin(car.h) + (n[1] - car.z) * Math.cos(car.h)) * .5; if (!best || s < best[0]) best = [s, id, n]; } if (!best) return; const e = G.adj[best[1]][0], r = G.route({ e, s: e.a == best[1] ? 0 : e.L, x: best[2][0], z: best[2][1], dx: 0, dz: 0 }, nr.e.a); if (!r) return; const P = []; for (let s = 0, i = 0; s < r.L; s += 2) { while (i < r.S.length - 2 && r.S[i + 1] < s) i++; const t = (s - r.S[i]) / (r.S[i + 1] - r.S[i] || 1); P.push([lerp(r.pts[i][0], r.pts[i + 1][0], t), lerp(r.pts[i][1], r.pts[i + 1][1], t)]); } let k = 1e9, ki = P.length; P.forEach((p, i) => { const d = Math.hypot(p[0] - car.x, p[1] - car.z); if (d < k) { k = d; ki = i; } }); this.trail = tr = P.slice(0, Math.max(1, ki - 2)).concat(tr); if (tr.length < 6) return; }
    const a = tr[0], b = tr[1] || a; this.police = { x: a[0], z: a[1], h: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), v: 17, i: 1, st: 'chase', t: 0, stopT: 0, back: 0 }; this.cop.visible = true; this.c.toast('スコア50点未満　警察が追ってきた！', 'bad'); setTimeout(() => this.girlSay('police', true), 1500);
  }
  chase(dt) {
    const c = this.c, car = c.car, S = c.score, f = [-Math.sin(car.h), -Math.cos(car.h)], cx = car.x + f[0] * 1.4, cz = car.z + f[1] * 1.4, tr = this.trail, l = tr[tr.length - 1]; if (!l || Math.hypot(l[0] - cx, l[1] - cz) > 2) { tr.push([cx, cz]); if (tr.length > 400) { tr.shift(); if (this.police) this.police.i = Math.max(1, this.police.i - 1); } }
    const P = this.police; if (!P) { this.cop.visible = false; if (S.pts < 50 && !this.enc && !this.busy) { this.lostT -= dt; if (this.lostT <= 0) { this.spawnPolice(); this.lostT = 3; } } return; }
    const ram = S.pts <= 0; if (ram && P.st !== 'ram') { P.st = 'ram'; c.toast('スコア0点　警察が車を止めに来る！', 'bad'); } P.t += dt; const dx = cx - P.x, dz = cz - P.z, D = Math.hypot(dx, dz), pf = [-Math.sin(P.h), -Math.cos(P.h)]; let tx, tz, sp;
    if (P.back > 0) { P.back -= dt; P.v = lerp(P.v, -4.5, Math.min(1, dt * 5)); P.x += pf[0] * P.v * dt; P.z += pf[1] * P.v * dt; }
    else { const direct = ram && D < 20 || D < 9 || P.i >= tr.length - 1; if (direct) { tx = cx; tz = cz; } else { while (P.i < tr.length - 1 && Math.hypot(tr[P.i][0] - P.x, tr[P.i][1] - P.z) < 5) P.i++; tx = tr[P.i][0]; tz = tr[P.i][1]; }
      const gap = Math.max(D, direct ? 0 : (tr.length - P.i) * 2), v = Math.abs(car.v); sp = ram ? Math.min(40, Math.max(9, v + 4 + gap * .12)) : clamp(v + (gap - 11) * .3, 0, 23); if (!ram && D < 8.5) sp = Math.min(sp, Math.max(0, v - 1)); const h = Math.atan2(-(tx - P.x), -(tz - P.z)), dh = Math.atan2(Math.sin(h - P.h), Math.cos(h - P.h)); P.h += clamp(dh, -2.2 * dt, 2.2 * dt) * (Math.abs(P.v) > .5 ? 1 : 0); if (Math.abs(dh) > .8) sp = Math.min(sp, 7); P.v += clamp(sp - P.v, -9 * dt, (ram ? 8 : 5) * dt); P.x -= Math.sin(P.h) * P.v * dt; P.z -= Math.cos(P.h) * P.v * dt; }
    if (!this.busy) { if (Math.abs(car.v) < .8 && D < 13 && !this.enc) { P.stopT += dt; if (P.stopT > 1 && !P.warn) { P.warn = 1; c.talk('警察', '前の車、エンジンを切って止まりなさい！', 'bad'); c.say('前の車、止まりなさい', .8); } if (P.stopT > 4) return this.over('検挙されました', 'パトカーの前で止まり、そのまま取り調べになりました。'); } else { P.stopT = Math.max(0, P.stopT - dt); if (P.warn && Math.abs(car.v) > 3) { P.warn = 0; c.talk(null); } } if (D > 210) { this.police = null; this.cop.visible = false; this.lostT = 25; c.sfx.siren(0); c.toast('パトカーを振り切った！　でもまた来る……', 'ok'); return; } }
P.dh = clamp((Math.atan2(Math.sin(P.h - (P.ph ?? P.h)), Math.cos(P.h - (P.ph ?? P.h)))) / Math.max(dt, .004) * 2.9 / Math.max(3, Math.abs(P.v)), -.55, .55); P.ph = P.h; P.st2 = lerp(P.st2 || 0, P.dh, Math.min(1, dt * 7)); P.spin = ((P.spin || 0) + P.v * dt / .315) % 6.2832; c.sfx.siren(clamp(1.1 - D / 130, .06, 1));
  }
  // 自車の円とパトカーの接触。main の collide から呼ぶ
  hitPolice(x, z, r) { const P = this.police; if (!P) return null; const dx = x - P.x, dz = z - P.z; if (dx * dx + dz * dz > 25) return null; const s = Math.sin(P.h), k = Math.cos(P.h), lx = dx * k - dz * s, lz = dx * s + dz * k, ex = lx - clamp(lx, -.9, .9), ez = lz - clamp(lz, -2.42, 2.42), d = Math.hypot(ex, ez); if (d >= r || d < 1e-4) return null; return { p: r - d, nx: (ex * k + ez * s) / d, nz: (-ex * s + ez * k) / d, tag: 'police' }; }
  rammed(c0) { const P = this.police, c = this.c, car = c.car; if (!P || P.back > 0) return; const rv = Math.abs(P.v - car.v * (-Math.sin(P.h) * -Math.sin(car.h) + Math.cos(P.h) * Math.cos(car.h))); if (c.score.pts > 0 || P.st !== 'ram') { P.back = .5; P.v = 0; return; } P.back = 1.6; P.v = -2; this.ramN++; car.v *= .45; car.yr += (Math.random() < .5 ? -1 : 1) * 1.3; this.shake = 1; c.fx('ドガッ!!', .8); c.sfx.thud(6); navigator.vibrate?.(160); if (this.p.on) { this.p.vz -= 4; this.p.vr += (Math.random() - .5) * 14; this.mood('@', 'O', 't', 2); this.girlSay('ram', true); } c.toast(`車体ダメージ ${this.ramN} / 3`, 'bad'); if (this.ramN >= 3) this.over('警察に止められた', '体当たりで走行不能になりました。'); }
  // ---- 助手席
  passenger(dt) {
    const p = this.p, c = this.c, car = c.car, g = this.girl, kmh = Math.abs(car.v) * 3.6; p.cool -= dt; p.talkT -= dt; if (p.talkT < -.2 && p.talkT > -.2 - dt) c.bubble('');
    if (p.fly > 0) this.flight(dt);
    if (!p.on) { p.away += dt; if (p.away > 9 && Math.abs(car.v) < .6 && !this.enc && !this.busy) { Object.assign(p, { on: true, bandage: 'b', x: 0, y: 0, z: 0, pit: 0, rol: 0 }); this.seat.visible = true; c.sfx.door(); this.girlSay('back', true); this.mood('a', 'f', 'v', 6); } if (p.away > 9 && !p.told && !this.enc && !this.busy) { p.told = 1; c.toast('止まると、彼女が戻ってきます'); } }
    else p.told = 0;
    // 急ブレーキの判定
    if (car.brk > .7 && car.v > 2 && car.gear !== 'R') { if (!p.brakeT) p.brakeV = kmh; p.brakeT += dt; if (p.on && p.brakeT > .22 && car.lon < -5 && p.cool < 0) { if (p.brakeV >= 50) this.airbag(); else if (p.brakeV >= 22) { p.cool = 3; this.mood('w', 'o', '', 1.4); this.girlSay('brake', true); } } } else p.brakeT = 0;
    // エアバッグ
    if (p.bagT >= 0) { p.bagT += dt; const t = p.bagT, inf = Math.min(1, t / .09), d = ss(1.1, 3.6, t), j = Math.exp(-t * 6) * Math.sin(t * 60) * .08; this.bag.scale.set(.25 * inf * (1 - d * .1) + j * .2, .2 * inf * (1 - d * .72) + .01, .19 * inf * (1 - d * .55)); this.bag.position.y = 1.075 - d * .05; if (t > 9) { p.bagT = -1; } }
    if (this.sh.visible) { let live = 0; this.shard.forEach((q, i) => { q.v[1] -= 9 * dt; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt; if (q.p[1] > .4) live++; this.O.position.set(...q.p); this.O.rotation.set(q.r + this.t * 9, q.r * 2 + this.t * 7, 0); this.O.scale.setScalar(q.s); this.O.updateMatrix(); this.sh.setMatrixAt(i, this.O.matrix); }); this.sh.instanceMatrix.needsUpdate = true; if (!live) this.sh.visible = false; }
    if (!p.on) return;
    const lat = car.lat, L = ss(2.5, 5.2, Math.abs(lat)) * (kmh > 22 ? 1 : 0), left = lat > 0; p.brakeHold = Math.max(0, (p.brakeHold || 0) - dt); const br = Math.max(ss(3, 7, -car.lon) * (kmh > 8 ? .55 : .15), p.brakeHold > 0 ? 1 : 0);
    // 目標姿勢（左カーブでは運転席側へ、右カーブでは前のめりに）
    let tx = left ? L * .02 : L * .06, ty = L * .07 + br * .1, tz = -(left ? L * .5 : L * .7) - br * .57, tp = -(left ? L * .36 : L * .5) - br * .62, tr = left ? -L * .4 : L * .16; const th = clamp(car.lon * .012, -.02, .05); tp += th; tr += -clamp(lat, -2.5, 2.5) * .03; if (L > .5 && p.cool < 0) { p.cool = 4; this.mood('w', 'O', '', 1.8); this.girlSay('curve'); }
    const K = 95, C = 13, sp = (k, v, t) => { p[v] += ((t - p[k]) * K - p[v] * C) * dt; p[k] += p[v] * dt; }; sp('x', 'vx', tx); sp('y', 'vy', ty); sp('z', 'vz', tz); sp('pit', 'vp', tp); sp('rol', 'vr', tr); p.z = clamp(p.z, -.8, .06); p.pit = clamp(p.pit, -1.1, .15); if (p.x > .2) p.x = .2;
    p.hv += ((clamp(lat * .05 + p.vx * .1, -.6, .6) - p.hair) * 40 - p.hv * 5) * dt; p.hair += p.hv * dt; if (g.back) { g.back.rotation.z = p.hair * .7; g.back.rotation.x = clamp(-car.lon * .02, -.12, .3); }
    // 会話と表情
    p.moodT -= dt; if (p.on && !this.enc && !this.busy) { p.chat -= dt; if (p.chat < 0) { p.chat = 16 + Math.random() * 16; if (p.talkT < 0) { if (this.police) this.girlSay('police'); else if (kmh > 78) { this.mood('w', 'o', '', 2.6); this.girlSay('fast'); } else this.girlSay('chat'); } } }
    const talk = p.talkT > .7 && Math.sin(this.t * 17) > 0, m = p.moodT > 0 ? p.mood : this.police || this.enc ? ['w', 'f', 't'] : p.talkT > .7 ? ['n', 's', ''] : (this.t % 4.3 < .13 ? ['^', 's', ''] : ['n', 's', '']); g.face(m[0], talk && m[1] !== 'O' ? 'h' : m[1], p.bandage + (m[2] || ''));
    g.sit(); const s = this.seat; s.position.set(-.36 + p.x, -.255 + p.y, .13 + p.z); g.torso.rotation.x = .1 + p.pit; g.torso.rotation.z = p.rol; g.neck.rotation.x = -.08 - p.pit * (br > .5 ? -.1 : .55); g.neck.rotation.z = -p.rol * .15 + Math.sin(this.t * .7) * .03; const ny = Math.max(L * .95, br * .55, this.enc || p.talkT > .5 ? .38 : .1 + Math.sin(this.t * .37) * .12); p.ny = lerp(p.ny || 0, ny, Math.min(1, dt * 9)); g.neck.rotation.y = -p.ny; g.torso.scale.z = 1 + Math.sin(this.t * 1.6) * .008; const u = Math.max(L, br); g.arm.forEach(a => { a.sh.rotation.x = lerp(.55, 1.75, u); a.el.rotation.x = lerp(.85, .5, u); a.sh.rotation.z = a.s * lerp(.1, .35, u); });
    g.head.updateWorldMatrix(true, false); this.hv.setFromMatrixPosition(g.head.matrixWorld); this.hv.y -= .045; this.pipT.lerp(this.hv, Math.min(1, dt * 7)); this.pip.lookAt(this.pipT);
  }
  flight(dt) { // 車内 → ガラスを抜けて空へ
    const p = this.p, c = this.c, car = c.car; p.fly += dt; const t = p.fly; if (t < .34) { const k = t / .34; this.girl.stand(); this.seat.position.set(-.36, lerp(-.2, .62, k), lerp(-.3, -1.15, k)); this.girl.root.rotation.x = lerp(-.6, -1.35, k); this.girl.arm.forEach(a => { a.sh.rotation.x = 2.9; a.el.rotation.x = .1; }); this.girl.face('w', 'O'); this.flyHold = true; return; }
    const F = this.flyer.root; if (!F.visible && !p.gone) { this.seat.visible = false; this.girl.root.rotation.x = 0; this.flyHold = false; F.visible = true; const [x, z] = this.toWorld(-.36, -2.4); p.f = { x, y: 1.5, z, vx: -Math.sin(car.h) * this.flyV, vz: -Math.cos(car.h) * this.flyV, h: car.h }; this.flyer.stand(); this.flyer.arm.forEach(a => { a.sh.rotation.set(2.8, 0, a.s * .3); a.el.rotation.x = .1; }); p.gone = 1; }
    const f = p.f, u = t - .34; f.x += f.vx * dt; f.z += f.vz * dt; f.y += (2.6 + u * 5.5) * dt; F.position.set(f.x, f.y, f.z); F.rotation.set(-1.25 - u * 4.6, f.h, Math.sin(u * 5) * .5, 'YXZ'); this.flyer.leg.forEach((l, i) => { l.h.rotation.x = Math.sin(u * 16 + i * 3.1) * .7; l.k.rotation.x = -.5; }); if (u > 2.6) F.scale.setScalar(Math.max(.001, 1 * (1 - (u - 2.6) / .5))); if (u > 3.1) { F.visible = false; F.scale.setScalar(1); p.fly = 0; p.gone = 0; c.fx('キラーン☆', 1.3, false, true); c.sfx.twinkle(); }
  }
  update(dt, active) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2.2); this.hitRoll = (this.hitRoll || 0) * Math.exp(-dt * 6); if (this.busy !== 'beat') this.look *= Math.exp(-dt * 4); if (!active) return; if (this.busy === 'over') return; this.passenger(dt); if (this.busy !== 'over') this.foe(dt); if (this.busy !== 'over') this.chase(dt); if (this.seat.visible) this.girl.apply(dt); if (this.flyer.root.visible) this.flyer.apply(dt); if (this.enc && this.enc.m.root.visible) this.enc.m.apply(dt);
  }
}
