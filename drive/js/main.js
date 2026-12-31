// 大網白里ドライブ 本体: 車両運動・入力・描画ループ・ナビ・採点
import { T, clamp, lerp, makeTextures, setAniso, FONT } from './lib.js';
import { makeMaterials, buildWorld, TS } from './world.js';
import { buildCockpit, EYE } from './cockpit.js';
import { makeSky, TIMES, sunDir } from './sky.js';
import { Graph, Traffic, LIM, WID } from './traffic.js';
const $ = id => document.getElementById(id), app = $('app'), Q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('oami_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('oami_' + k, JSON.stringify(v)); } catch { } } };
const opt = { time: store.get('time', '昼'), ctl: store.get('ctl', touch ? '傾ける' : 'タッチ'), q: store.get('q', '自動'), sens: store.get('sens', 1), snd: store.get('snd', 'あり'), dst: 0 };
if (Q.get('time')) opt.time = Q.get('time'); if (Q.get('q')) opt.q = Q.get('q');

// ---------- 描画
const renderer = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 2, .3, 2600), cabCam = new T.PerspectiveCamera(58, 2, .04, 12);
const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xffffff, 0x555544, 0); sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target, hemi); scene.fog = new T.FogExp2(0xffffff, .001);
const heads = [-.55, .55].map(x => { const s = new T.SpotLight(0xfff0d8, 0, 75, .52, .75, 1.35); s.userData.x = x; scene.add(s, s.target); return s; });
let W, G, tr, cock, bake, preset, skyT, dirS = new T.Vector3(0, 1, 0), D, scale = 1, w = 2, h = 1, rotated = false, qual = 1;
const VIEW = { yaw: .07, pitch: -.125, hfov: 96 };
function size() {
  const iw = innerWidth, ih = innerHeight; rotated = touch && ih > iw * 1.05; w = rotated ? ih : iw; h = rotated ? iw : ih;
  app.style.width = w + 'px'; app.style.height = h + 'px'; app.style.transform = rotated ? `translateX(${iw}px) rotate(90deg)` : '';
  const a = w / h, vf = clamp(2 * Math.atan(Math.tan(VIEW.hfov * Math.PI / 360) / a) * 180 / Math.PI, 40, 78); for (const c of [cam, cabCam]) { c.fov = vf; c.aspect = a; c.updateProjectionMatrix(); } ratio();
}
function ratio() { const cap = { 高: 2, 中: 1.4, 低: 1, 自動: 1.75 }[opt.q] || 1.5; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * scale); renderer.setSize(w, h, false); }
function quality() { qual = { 高: 1.25, 中: .9, 低: .6, 自動: 1 }[opt.q]; scale = 1; const s = opt.q === '低' ? 1024 : 2048; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } const R = opt.q === '低' ? 42 : 62; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 320 }); sun.shadow.camera.updateProjectionMatrix(); ratio(); }
function setTime(n) {
  opt.time = n; store.set('time', n); preset = TIMES[n]; dirS = sunDir(preset); skyT = bake(preset); scene.background = skyT.bg; scene.environment = skyT.env; scene.environmentIntensity = preset.env; scene.backgroundIntensity = 1; scene.fog.color.copy(preset.fog); scene.fog.density = preset.fd; sun.color.copy(preset.sun); sun.intensity = preset.I; renderer.toneMappingExposure = preset.exp; W?.night(preset.night); if (tr) tr.off = preset.night; if (preset.night > .3 && !car.light) toggleLight(true); if (preset.night === 0 && car.light) toggleLight(false); dirty = true;
}
// ---------- 車両
const WB = 2.75, STEER_MAX = 540, RATIO = 14.6, WR = .31;
const car = { x: 0, z: 0, h: 0, v: 0, yr: 0, gear: 'P', g: 1, rpm: 0, thr: 0, brk: 0, wheel: 0, lat: 0, lon: 0, pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, tilt: 0, bank: 0, blink: 0, light: false, odo: 0, shiftT: 0, bump: 0, on: false };
const GR = [2.9, 1.78, 1.28, .97, .76, .6], FD = 4.35, REV = 3.0;
const input = { gas: 0, brk: 0, kGas: 0, kBrk: 0, kSt: 0, tilt: null, drag: 0, dragging: false, zero: 0 };
const fx = () => -Math.sin(car.h), fz = () => -Math.cos(car.h);
function setGear(g) { if (g === car.gear) return; if (car.gear === 'P' && car.brk < .08) return toast('ブレーキを踏みながらシフトを動かします', 'bad'); if (g === 'P' && Math.abs(car.v) > .6 || g === 'R' && car.v > 1.2 || (g === 'D' || g === 'B') && car.v < -1.2) return toast('止まってから切り替えます', 'bad'); car.gear = g; click(180, .05); drawGear(); if (g === 'D' && !hint.d) { hint.d = 1; toast('ブレーキを離すとゆっくり進みます'); } }
const hint = {};
function torque(r) { return 145 * clamp(.62 + .38 * Math.sin(clamp((r - 700) / 4900, 0, 1.25) * Math.PI * .5), 0, 1) * clamp((6700 - r) / 500, 0, 1); }
function step(dt) {
  const tg = Math.max(input.gas, input.kGas), tb = Math.max(input.brk, input.kBrk); car.thr += (tg - car.thr) * Math.min(1, dt * 9); car.brk += (tb - car.brk) * Math.min(1, dt * 14); if (car.brk < .004) car.brk = 0;
  // ハンドル: 速いほど切れ角を抑える
  const sp = Math.abs(car.v), lim = clamp(1.12 - sp / 23, .2, 1); let target; if (input.dragging) target = input.drag; else if (opt.ctl === '傾ける' && input.tilt !== null) { const a = clamp((input.tilt - input.zero) * opt.sens, -1.1, 1.1), k = Math.abs(a) < .025 ? 0 : a - Math.sign(a) * .025; target = clamp(Math.sign(k) * Math.pow(Math.abs(k) / .82, 1.35), -1, 1) * STEER_MAX * lim; } else target = input.kSt * STEER_MAX * lim * .85;
  if (!input.dragging && !(opt.ctl === '傾ける' && input.tilt !== null)) { const rate = input.kSt ? 420 : 160 + sp * 60; car.wheel += clamp(target - car.wheel, -rate * dt, rate * dt); } else car.wheel += clamp(target - car.wheel, -900 * dt, 900 * dt); car.wheel = clamp(car.wheel, -STEER_MAX, STEER_MAX);
  // 駆動力
  const dg = car.gear, fwd = dg === 'D' || dg === 'B', ratio2 = fwd ? GR[car.g - 1] : dg === 'R' ? REV : 0, rw = sp / WR * ratio2 * FD * 9.549; let F = 0;
  if (car.on) { const want = ratio2 ? Math.max(rw, 760 + car.thr * 1900 * Math.max(0, 1 - sp / 11)) : 760 + car.thr * 4600; car.rpm += (want - car.rpm) * Math.min(1, dt * 7); } else car.rpm += (0 - car.rpm) * Math.min(1, dt * 4);
  if (ratio2 && car.on) { const slip = clamp(1 - rw / Math.max(car.rpm, 1), 0, 1), mul = 1 + .75 * slip; let Te = car.thr * torque(car.rpm); Te += (1 - car.thr) * (sp < 2.1 ? 17 * (1 - sp / 2.1) : -(3 + (car.rpm - 760) / 3000 * 15) * (dg === 'B' ? 2.7 : 1)); F = clamp(Te * mul * ratio2 * FD * .9 / WR, -3600, 5900) * (dg === 'R' ? -1 : 1); if (dg === 'R' && Te < 0) F = -F * -1;
    car.shiftT -= dt; if (fwd && car.shiftT < 0) { const up = lerp(1750, 5300, Math.pow(car.thr, 1.2)) + (dg === 'B' ? 1700 : 0), dn = lerp(1120, 2500, car.thr) + (dg === 'B' ? 900 : 0); if (rw > up && car.g < 6) { car.g++; car.shiftT = .55; car.pv -= .012 * (1 + car.thr); } else if (rw < dn && car.g > 1) { car.g--; car.shiftT = .3; } } if (dg === 'R') car.g = 1; }
  const sf = W.surf(car.x + fx() * 1.4, car.z + fz() * 1.4), soft = [0, 4, 5, 8, 9].includes(sf); const drag = .5 * 1.2 * .78 * car.v * sp + Math.sign(car.v) * 1360 * 9.8 * (soft ? .07 : .012) * Math.min(1, sp * 3); const bf = car.brk * car.brk * 5200 + car.brk * 6400, M = 1360; let a = (F - drag) / M, v0 = car.v; car.v += a * dt; let bd = (bf + (dg === 'P' ? 9000 : 0)) / M * dt; if (Math.abs(car.v) <= bd) { if (bd > 0) car.v = 0; } else car.v -= Math.sign(car.v) * bd;
  const acc = (car.v - v0) / dt; car.lon += (acc - car.lon) * Math.min(1, dt * 10);
  // 操舵 → ヨー（車体中央後輪基準の2輪モデル + アンダーステア）
  const de = car.wheel / RATIO * Math.PI / 180; let yr = -car.v * Math.tan(de) / (WB * (1 + .0021 * sp * sp)); const ml = soft ? 4.2 : 7.2; if (Math.abs(yr * car.v) > ml) yr = Math.sign(yr) * ml / sp; car.yr += (yr - car.yr) * Math.min(1, dt * 9); car.h += car.yr * dt; car.lat += (car.yr * car.v - car.lat) * Math.min(1, dt * 8);
  car.x += fx() * car.v * dt; car.z += fz() * car.v * dt; car.odo += sp * dt;
  // 車体の揺れ
  const sprung = (p, v, t, k, c) => { v += ((t - p) * k - v * c) * dt; return [p + v * dt, v]; };[car.pitch, car.pv] = sprung(car.pitch, car.pv, clamp(-car.lon * .0052, -.05, .05) * -1, 95, 11);[car.roll, car.rv] = sprung(car.roll, car.rv, clamp(car.lat * .0062, -.055, .055), 80, 10);
  const gh = (o, s) => { const x = car.x + fx() * o - fz() * s, z = car.z + fz() * o + fx() * s, q = W.surf(x, z); return q === 3 ? .14 : q === 7 ? .06 : q === 5 ? -.09 : q === 4 ? W.hAt(x, z) : 0; }; const f = (gh(2.75, .7) + gh(2.75, -.7)) / 2, r = (gh(0, .7) + gh(0, -.7)) / 2, l = (gh(1.4, -.7) - gh(1.4, .7)) / 1.4; car.y += ((f + r) / 2 - car.y) * Math.min(1, dt * 11); car.tilt += ((f - r) / WB - car.tilt) * Math.min(1, dt * 11); car.bank += (l - car.bank) * Math.min(1, dt * 11);
  car.bump = (soft ? .012 : .0016) * Math.min(1, sp / 7);
  collide(); if (car.blink && Math.abs(car.wheel) > 100) car.arm = Math.sign(car.wheel); if (car.blink && car.arm === car.blink && Math.abs(car.wheel) < 25) { car.blink = 0; car.arm = 0; drawSig(); }
}
let crashT = 0;
function collide() {
  for (const o of [-.15, 1.35, 2.75]) {
    const x = car.x + fx() * o, z = car.z + fz() * o, r = .84; let c = W.hit(x, z, r); if (!c && W.surf(x, z) === 1) { const dx = fx() * Math.sign(car.v || 1), dz = fz() * Math.sign(car.v || 1); c = { p: .15, nx: -dx, nz: -dz, tag: 'water' }; }
    for (const q of tr.cars) if (q.path) { const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > 25) continue; const s = Math.sin(q.h), k = Math.cos(q.h), g = W.CG[q.type], lx = dx * k - dz * s, lz = dx * s + dz * k, ex = lx - clamp(lx, -g.W / 2, g.W / 2), ez = lz - clamp(lz, -g.L / 2, g.L / 2), d = Math.hypot(ex, ez); if (d < r && d > 1e-4) { c = { p: r - d, nx: (ex * k + ez * s) / d, nz: (-ex * s + ez * k) / d, tag: 'car' }; q.v = 0; } }
    if (!c) continue; car.x += c.nx * c.p; car.z += c.nz * c.p; const vn = (fx() * c.nx + fz() * c.nz) * car.v; if (vn < 0) { const im = -vn; car.v *= im > .4 ? (Math.abs(fx() * c.nx + fz() * c.nz) > .6 ? -.12 : .72) : .6; if (im > .8 && clock - crashT > 1.5) { crashT = clock; thud(im); navigator.vibrate?.(im * 30); car.pv += im * .05; penalty(c.tag === 'car' ? '車と接触' : c.tag === 'water' ? '路外へ逸脱' : '接触', im > 4 ? 30 : 15); } }
  }
}
// ---------- 採点と交通ルール
const score = { pts: 100, log: [], t0: 0, d0: 0, speedT: 0, near: null, last: {} };
function penalty(name, p) { if (!running) return; if (clock - (score.last[name] ?? -99) < 5) return; score.last[name] = clock; score.pts = Math.max(0, score.pts - p); score.log.push(name); toast(`${name}　−${p}点`, 'bad'); }
let clock = 0, prevS = null;
function rules(dt) {
  const nr = G.nearest(car.x + fx() * 1.4, car.z + fz() * 1.4); score.near = nr; if (!nr) return; const lim = LIM[nr.e.c], kmh = Math.abs(car.v) * 3.6; if (kmh > lim + 12) { score.speedT += dt; if (score.speedT > 2.5) { score.speedT = 0; penalty(`速度超過（制限${lim}km/h）`, 5); } } else score.speedT = Math.max(0, score.speedT - dt);
  if (car.v > .3) for (const s of W.signals) { const fxx = car.x + fx() * 3.5, fzz = car.z + fz() * 3.5, dx = fxx - s.x, dz = fzz - s.z; if (dx * dx + dz * dz > 90) continue; const f = dx * s.dx + dz * s.dz, l = Math.abs(dx * -s.dz + dz * s.dx), al = fx() * s.dx + fz() * s.dz; if (al < .7 || l > s.w / 2 + .6) { s.pf = undefined; continue; } if (!s.type && f > -6 && f < .2) s.vm = Math.min(s.vm ?? 99, car.v); if (s.pf !== undefined && s.pf <= .4 && f > .4) { if (s.type) { if (W.sigState(s.set, s.g, clock) === 2) penalty('信号無視', 25); } else if ((s.vm ?? 0) > 1.1) penalty('一時不停止', 10); s.vm = undefined; } s.pf = f; }
}
// ---------- ナビ
let map, route = null, goal = null, reT = 0, spoke = -1;
function drawMap() {
  const S = 1.25, n = 1600 * S, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#dfe3dc'; g.fillRect(0, 0, n, n); const P = v => (v + 800) * S;
  const col = { res: '#e6e4de', wood: '#a9c79a', farm: '#d3dfb4', park: '#b5dba0', lot: '#d2d5d8', plaza: '#e7dccb', school: '#eadfc0', water: '#8fbfe0' };
  for (const [key, t] of Object.entries(D.tiles)) { const [ix, iz] = key.split(',').map(v => v * TS); for (const k in col) for (const rs of t[k] || []) { g.fillStyle = col[k]; g.beginPath(); for (const r of rs) { for (let i = 0; i < r.length; i += 2) { const x = P(r[i] / 100 + ix), y = P(r[i + 1] / 100 + iz); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); } g.fill('evenodd'); } }
  g.fillStyle = '#c3c1bd'; for (const q of D.big) { g.beginPath(); for (let i = 0; i < q.length; i += 2) i ? g.lineTo(P(q[i]), P(q[i + 1])) : g.moveTo(P(q[i]), P(q[i + 1])); g.fill(); } for (const b of D.houses) { g.save(); g.translate(P(b[0]), P(b[1])); g.rotate(b[4]); g.fillRect(-b[2] / 2 * S, -b[3] / 2 * S, b[2] * S, b[3] * S); g.restore(); }
  g.lineJoin = g.lineCap = 'round'; const ln = (e, wd, cc) => { g.strokeStyle = cc; g.lineWidth = wd * S; g.beginPath(); e.pts.forEach((p, i) => i ? g.lineTo(P(p[0]), P(p[1])) : g.moveTo(P(p[0]), P(p[1]))); g.stroke(); }; for (const e of G.edges) ln(e, WID[e.c] + 3.4, '#9aa0a6'); for (const k of ['svc', 'res', 'ter', 'big', 'sec']) for (const e of G.edges) if (e.c === k) ln(e, WID[k] + 1, k === 'sec' ? '#ffc94d' : k === 'ter' || k === 'big' ? '#fff6c9' : '#ffffff');
  for (const q of [D.railS, D.railT]) { g.strokeStyle = '#4d5359'; g.lineWidth = 4 * S; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(P(p[0]), P(p[1])) : g.moveTo(P(p[0]), P(p[1]))); g.stroke(); g.strokeStyle = '#f4f4f4'; g.lineWidth = 2 * S; g.setLineDash([8, 8]); g.stroke(); g.setLineDash([]); }
  return { c, S };
}
function plan() { route = null; if (goal === null) return; const nr = G.nearest(car.x, car.z); if (nr) route = G.route(nr, goal, fx(), fz()); spoke = -1; }
function progressOn() { if (!route) return null; let b = [1e9, 0]; const p = route.pts; for (let i = 0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l2 = dx * dx + dz * dz || 1, t = clamp(((car.x - p[i][0]) * dx + (car.z - p[i][1]) * dz) / l2, 0, 1), d = Math.hypot(car.x - p[i][0] - dx * t, car.z - p[i][1] - dz * t); if (d < b[0]) b = [d, route.S[i] + Math.sqrt(l2) * t]; } return { d: b[0], s: b[1] }; }
function say(t) { if (opt.snd !== 'あり' || !window.speechSynthesis) return; try { const u = new SpeechSynthesisUtterance(t); u.lang = 'ja-JP'; u.rate = 1.05; speechSynthesis.speak(u); } catch { } }
function navigate() {
  if (goal === null) return null; const p = progressOn(); if (!p) { if (clock - reT > 3) { reT = clock; plan(); } return null; } if (p.d > 32 && clock - reT > 4) { reT = clock; plan(); return null; }
  const left = route.L - p.s; if (left < 22 && Math.abs(car.v) < 14) { arrive(); return null; } const i = route.turns.findIndex(t => t.s > p.s + 2), t = route.turns[i]; if (t) { const d = t.s - p.s, side = t.a > 0 ? '右' : '左'; if (d < 45 && spoke < i * 2 + 1) { spoke = i * 2 + 1; say(`まもなく${side}方向です`); } else if (d < 170 && d > 70 && spoke < i * 2) { spoke = i * 2; say(`およそ${Math.round(d / 50) * 50}メートル先、${side}方向です`); } return { left, d, a: t.a, p }; } return { left, d: null, p };
}
let navInfo = null, chipKey = '';
function chip() { // 画面上端の案内（車内ナビが小さい端末向け）
  const n = navInfo, el = $('nav'), k = !n ? '' : n.d === null ? 'g' + Math.round(n.left / 10) : (n.a > 0 ? 'r' : 'l') + Math.round(n.d / 10); if (k === chipKey) return; chipKey = k; el.classList.toggle('hide', !n); if (!n) return;
  $('navA').style.transform = `rotate(${n.d === null ? 0 : clamp(n.a, -2.4, 2.4)}rad)`; $('navD').textContent = n.d === null ? '目的地 ' + Math.round(n.left / 10) * 10 + 'm' : Math.max(10, Math.round(n.d / 10) * 10) + 'm';
}
function drawNav() {
  const g = cock.navCtx, S = 1.9 / map.S * (1 - clamp(Math.abs(car.v) / 40, 0, .35)); g.save(); g.fillStyle = '#dfe3dc'; g.fillRect(0, 0, 768, 448); g.beginPath(); g.rect(0, 0, 768, 392); g.clip(); g.translate(navInfo ? 460 : 384, 268); g.rotate(car.h); g.scale(S, S); const cx = car.x + fx() * 1.4, cz = car.z + fz() * 1.4; g.translate(-(cx + 800) * map.S, -(cz + 800) * map.S); g.drawImage(map.c, 0, 0);
  if (route) { g.strokeStyle = '#1768e0'; g.lineWidth = 8 * map.S; g.lineJoin = g.lineCap = 'round'; g.globalAlpha = .85; g.beginPath(); route.pts.forEach((p, i) => { const x = (p[0] + 800) * map.S, y = (p[1] + 800) * map.S; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.globalAlpha = 1; const e = route.pts[route.pts.length - 1]; g.fillStyle = '#e5402f'; g.beginPath(); g.arc((e[0] + 800) * map.S, (e[1] + 800) * map.S, 9 * map.S, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); } g.restore();
  g.save(); g.translate(navInfo ? 460 : 384, 268); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -30); g.lineTo(23, 24); g.lineTo(0, 12); g.lineTo(-23, 24); g.closePath(); g.fill(); g.fillStyle = '#d5281b'; g.beginPath(); g.moveTo(0, -21); g.lineTo(16, 17); g.lineTo(0, 7); g.lineTo(-16, 17); g.closePath(); g.fill(); g.restore();
  g.fillStyle = '#101722'; g.fillRect(0, 392, 768, 56); g.fillStyle = '#fff'; g.font = `700 31px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; const n = score.near; g.fillText(n && n.d < 14 ? (n.e.name || '市道') : '道路外', 20, 421); g.textAlign = 'right'; const d = new Date(); g.fillText(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 748, 421);
  if (n) { const l = LIM[n.e.c]; g.fillStyle = '#d5281b'; g.beginPath(); g.arc(716, 52, 38, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(716, 52, 29, 0, 7); g.fill(); g.fillStyle = Math.abs(car.v) * 3.6 > l + 5 ? '#d5281b' : '#17408f'; g.font = '800 36px Arial,sans-serif'; g.textAlign = 'center'; g.fillText(l, 716, 54); }
  if (navInfo) { g.fillStyle = '#123f8c'; g.fillRect(0, 0, 210, 392); g.fillStyle = '#fff'; g.textAlign = 'center'; if (navInfo.d !== null) { const a = clamp(navInfo.a, -2.4, 2.4); g.save(); g.translate(105, 130); g.strokeStyle = '#fff'; g.lineWidth = 22; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 74); g.lineTo(0, 0); const ex = Math.sin(a) * 58, ey = -Math.cos(a) * 58; g.lineTo(ex, ey); g.stroke(); g.translate(ex, ey); g.rotate(a); g.beginPath(); g.moveTo(0, -34); g.lineTo(30, 6); g.lineTo(-30, 6); g.closePath(); g.fill(); g.restore(); g.font = '800 58px Arial,sans-serif'; g.fillText(navInfo.d > 95 ? Math.round(navInfo.d / 50) * 50 : Math.max(10, Math.round(navInfo.d / 10) * 10), 92, 262); g.font = '700 30px Arial'; g.fillText('m', 172, 270); } else { g.font = `800 34px ${FONT}`; g.fillText('道なり', 105, 150); } g.font = `700 25px ${FONT}`; g.fillText('目的地まで', 105, 322); g.font = '800 34px Arial,sans-serif'; g.fillText(navInfo.left > 950 ? (navInfo.left / 1000).toFixed(1) + 'km' : Math.round(navInfo.left / 10) * 10 + 'm', 105, 358); }
  if (car.gear === 'R') { g.fillStyle = 'rgba(16,23,34,.85)'; g.fillRect(230, 330, 508, 52); g.fillStyle = '#ffd34d'; g.font = `700 28px ${FONT}`; g.textAlign = 'center'; g.fillText('後退中　周囲を直接確認してください', 484, 357); }
  cock.navT.needsUpdate = true;
}
function drawMeter() {
  const g = cock.meterCtx, k = Math.abs(car.v) * 3.6, bl = blinkOn(); g.fillStyle = '#04060a'; g.fillRect(0, 0, 768, 240); g.textBaseline = 'middle';
  const arc = (cx, v, mx, red, lab) => { g.lineWidth = 13; g.strokeStyle = '#1d2733'; g.beginPath(); g.arc(cx, 132, 88, 2.36, 7.07); g.stroke(); if (red) { g.strokeStyle = '#8a1f18'; g.beginPath(); g.arc(cx, 132, 88, 2.36 + 4.71 * red, 7.07); g.stroke(); } g.strokeStyle = '#46c8ff'; g.beginPath(); g.arc(cx, 132, 88, 2.36, 2.36 + 4.71 * clamp(v / mx, 0.002, 1)); g.stroke(); g.fillStyle = '#c4d2de'; g.font = '700 21px Arial'; g.textAlign = 'center'; for (let i = 0; i <= lab; i++) { const a = 2.36 + 4.71 * i / lab; g.fillText(Math.round(mx / (mx > 200 ? 1000 : 1) * i / lab), cx + Math.cos(a) * 64, 132 + Math.sin(a) * 64); } };
  arc(126, car.rpm, 8000, .81, 8); g.fillStyle = '#fff'; g.font = '800 34px Arial'; g.fillText(car.gear === 'D' || car.gear === 'B' ? car.gear + car.g : car.gear, 126, 134); g.fillStyle = '#7f90a0'; g.font = '600 15px Arial'; g.fillText('x1000r/min', 126, 196);
  g.fillStyle = '#fff'; g.font = '800 118px Arial'; g.fillText(Math.round(k), 384, 122); g.fillStyle = '#9fb0be'; g.font = '700 24px Arial'; g.fillText('km/h', 384, 198);
  arc(642, 62, 100, 0, 0); g.fillStyle = '#c4d2de'; g.font = '700 24px Arial'; g.fillText('F', 700, 190); g.fillText('E', 584, 190); g.font = `700 19px ${FONT}`; g.fillText('燃料', 642, 118); g.fillStyle = '#fff'; g.font = '700 24px Arial'; g.fillText((car.odo / 1000).toFixed(1) + 'km', 642, 146);
  const tri = (x, s, on) => { g.fillStyle = on ? '#23e07a' : '#12301f'; g.beginPath(); g.moveTo(x + s * 26, 34); g.lineTo(x, 12); g.lineTo(x, 25); g.lineTo(x - s * 22, 25); g.lineTo(x - s * 22, 43); g.lineTo(x, 43); g.lineTo(x, 56); g.closePath(); g.fill(); }; tri(258, -1, bl && car.blink < 0); tri(510, 1, bl && car.blink > 0);
  if (car.light) { g.fillStyle = '#23e07a'; g.font = '800 22px Arial'; g.fillText('≡D', 322, 34); } if (car.gear === 'P') { g.fillStyle = '#ff4433'; g.beginPath(); g.arc(446, 34, 16, 0, 7); g.fill(); g.fillStyle = '#04060a'; g.font = '800 22px Arial'; g.fillText('P', 446, 36); } cock.meterT.needsUpdate = true;
}
const blinkOn = () => (clock * 1.45 % 1) < .5;
// ---------- 音
let AC, eng, noi, mg; const nodes = {};
function audio() {
  if (AC) { AC.resume(); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } mg = AC.createGain(); mg.gain.value = opt.snd === 'あり' ? .8 : 0; mg.connect(AC.destination);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const eg = AC.createGain(); eg.gain.value = 0; f.connect(eg).connect(mg); eng = [1, .5, 2.01, 1.503].map((r, i) => { const o = AC.createOscillator(), q = AC.createGain(); o.type = i === 1 ? 'triangle' : 'sawtooth'; q.gain.value = [.3, .5, .1, .12][i]; o.connect(q).connect(f); o.start(); return [o, r]; }); nodes.f = f; nodes.eg = eg;
  const b = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .96 + (Math.random() * 2 - 1) * .3; d[i] = l; } noi = AC.createBufferSource(); noi.buffer = b; noi.loop = true; const nf = AC.createBiquadFilter(), ng = AC.createGain(); nf.type = 'lowpass'; ng.gain.value = 0; noi.connect(nf).connect(ng).connect(mg); noi.start(); nodes.nf = nf; nodes.ng = ng; nodes.buf = b;
}
function sound() { if (!AC) return; const t = AC.currentTime, hz = Math.max(20, car.rpm / 60 * 2), sp = Math.abs(car.v); for (const [o, r] of eng) o.frequency.setTargetAtTime(hz * r, t, .04); nodes.f.frequency.setTargetAtTime(170 + car.rpm * .16 + car.thr * 700, t, .06); nodes.eg.gain.setTargetAtTime(car.on ? .045 + car.thr * .13 : 0, t, .06); nodes.nf.frequency.setTargetAtTime(220 + sp * 46, t, .1); nodes.ng.gain.setTargetAtTime(clamp(sp / 26, 0, .8) + (car.bump > .006 ? .35 : 0) + Math.max(0, Math.abs(car.lat) - 5.5) * .25, t, .1); }
function click(f = 900, v = .05) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + .03); o.connect(g).connect(mg); o.start(); o.stop(t + .04); }
function thud(i) { if (!AC) return; const s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(), t = AC.currentTime; s.buffer = nodes.buf; f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(clamp(i * .4, .3, 2.4), t); g.gain.exponentialRampToValueAtTime(1e-3, t + .35); s.connect(f).connect(g).connect(mg); s.start(); s.stop(t + .4); }
let hornN; function horn(on) { if (!AC) return; if (on && !hornN) { hornN = AC.createGain(); hornN.gain.value = .16; hornN.connect(mg); hornN.o = [415, 520].map(f => { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hornN); o.start(); return o; }); } else if (!on && hornN) { hornN.o.forEach(o => o.stop()); hornN = null; } }
// ---------- UI
let running = false, paused = true, msgT; function toast(t, c = '') { const m = $('msg'); m.textContent = t; m.className = 'v ' + c; clearTimeout(msgT); msgT = setTimeout(() => m.className = c, 2600); }
const seg = (id, L, get, set) => { const el = $(id); el.innerHTML = L.map(v => `<button>${v}</button>`).join(''); const up = () => [...el.children].forEach((b, i) => { b.className = L[i] === get() ? 'on' : ''; b.setAttribute('aria-pressed', L[i] === get()); });[...el.children].forEach((b, i) => b.onclick = () => { set(L[i]); refresh.forEach(f => f()); }); refresh.push(up); up(); }, refresh = [];
for (const p of ['s', 'm']) { seg(p + 'Time', Object.keys(TIMES), () => opt.time, v => { if (W) setTime(v); else { opt.time = v; store.set('time', v); } }); seg(p + 'Ctl', ['傾ける', 'タッチ'], () => opt.ctl, v => { opt.ctl = v; store.set('ctl', v); if (v === '傾ける') askTilt(); }); seg(p + 'Q', ['自動', '高', '中', '低'], () => opt.q, v => { opt.q = v; store.set('q', v); quality(); }); }
seg('mSnd', ['あり', 'なし'], () => opt.snd, v => { opt.snd = v; store.set('snd', v); if (mg) mg.gain.value = v === 'あり' ? .8 : 0; });
$('sens').value = opt.sens; $('sens').oninput = e => { opt.sens = +e.target.value; store.set('sens', opt.sens); };
'PRNDB'.split('').forEach(c => { const b = document.createElement('button'); b.textContent = c; b.setAttribute('aria-label', 'シフト' + c); b.addEventListener('pointerdown', () => setGear(c)); $('gear').append(b); });
function drawGear() { [...$('gear').children].forEach(b => b.className = b.textContent === car.gear ? 'on' + (car.gear === 'R' ? ' r' : '') : ''); cock?.drawGate(car.gear); }
function drawSig() { $('bL').className = 'ib' + (car.blink < 0 ? ' on' : ''); $('bR').className = 'ib' + (car.blink > 0 ? ' on' : ''); }
const blink = s => { car.blink = car.blink === s ? 0 : s; car.arm = 0; drawSig(); click(700); }; $('bL').addEventListener('pointerdown', () => blink(-1)); $('bR').addEventListener('pointerdown', () => blink(1));
function toggleLight(v) { car.light = v ?? !car.light; $('bLight').classList.toggle('on', car.light); for (const s of heads) s.intensity = car.light ? lerp(60, 150, preset?.night ?? 1) : 0; } $('bLight').addEventListener('pointerdown', () => { toggleLight(); click(500); });
$('bHorn').addEventListener('pointerdown', () => horn(true)); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) $('bHorn').addEventListener(e, () => horn(false));
const local = e => rotated ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
function pedal(id, key) { const el = $(id), bar = el.firstElementChild; let pid = null; const mv = e => { const r = el.getBoundingClientRect(), t = rotated ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height; input[key] = clamp(.22 + t * .95, .15, 1); bar.style.height = input[key] * 100 + '%'; }; const up = e => { if (e.pointerId !== pid) return; pid = null; input[key] = 0; bar.style.height = 0; }; el.addEventListener('pointerdown', e => { pid = e.pointerId; try { el.setPointerCapture(pid); } catch { } mv(e); }); el.addEventListener('pointermove', e => e.pointerId === pid && mv(e)); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up); }
pedal('gas', 'gas'); pedal('brk', 'brk');
{ const el = $('stw'); let pid = null, a0 = 0, w0 = 0; const ang = e => { const [x, y] = local(e); return Math.atan2(x - w * .43, -(y - h * .92)) * 180 / Math.PI; }; el.addEventListener('pointerdown', e => { pid = e.pointerId; a0 = ang(e); w0 = input.drag = car.wheel; input.dragging = true; try { el.setPointerCapture(pid); } catch { } }); el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const a = ang(e); let d = a - a0; if (d > 180) d -= 360; if (d < -180) d += 360; a0 = a; input.drag = clamp(input.drag + d * 2.1, -STEER_MAX, STEER_MAX); }); const up = e => { if (e.pointerId === pid) { pid = null; input.dragging = false; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
const keys = {}; const kb = () => { input.kGas = keys.ArrowUp || keys.KeyW ? .75 : 0; input.kBrk = keys.ArrowDown || keys.KeyS ? .7 : 0; input.kSt = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0); };
addEventListener('keydown', e => { if (!running || e.repeat) return; keys[e.code] = 1; kb(); const g = { Digit1: 'P', Digit2: 'R', Digit3: 'N', Digit4: 'D', Digit5: 'B' }[e.code]; if (g) setGear(g); if (e.code === 'KeyQ') blink(-1); if (e.code === 'KeyE') blink(1); if (e.code === 'KeyL') toggleLight(); if (e.code === 'KeyH') horn(true); if (e.code === 'Escape') menu(true); if (/Arrow|Space/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => { delete keys[e.code]; kb(); if (e.code === 'KeyH') horn(false); }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; kb(); });
// 傾き: 重力の向きから、画面に対するハンドル角を求める（縦置きロックでも動く）
let tiltOn = false, tiltAt = 0; function onTilt(e) { if (e.beta === null || e.gamma === null) return; tiltAt = performance.now(); const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, dx = Math.cos(b) * Math.sin(g), dy = -Math.sin(b), so = rotated ? 90 : (screen.orientation?.angle ?? window.orientation ?? 0), a = so * Math.PI / 180, r = dx * Math.cos(a) - dy * Math.sin(a), u = dx * Math.sin(a) + dy * Math.cos(a), m = Math.hypot(r, u); const t = Math.atan2(r, Math.max(-u, .001) + (u > 0 ? 0 : 0)) * clamp(m / .3, 0, 1); input.tilt = input.tilt === null ? t : lerp(input.tilt, t, .35); }
async function askTilt() { if (tiltOn) return; try { if (window.claude?.use && !store.get('motionAsked', 0)) { store.set('motionAsked', 1); const p = await Promise.race([window.claude.use('permissions'), new Promise(r => setTimeout(() => r(null), 1500))]); if (p?.request) await p.request(['motion']); } } catch { } try { const E = window.DeviceOrientationEvent; if (E?.requestPermission) { const r = await E.requestPermission(); if (r !== 'granted') throw 0; } addEventListener('deviceorientation', onTilt); tiltOn = true; } catch { } setTimeout(() => { if (input.tilt === null && opt.ctl === '傾ける' && running) toast(touch ? 'ここでは傾きを使えません。画面中央を左右になぞって操作' : '←→キーで操作できます'); }, 2200); }
$('mCal').onclick = () => { if (input.tilt !== null) { input.zero = input.tilt; toast('今の角度を中央にしました', 'ok'); } menu(false); }; $('mReset').onclick = () => { place(); menu(false); };
function menu(v) { if (!running) return; paused = v; $('menu').classList.toggle('hide', !v); if (!v) last = 0; } $('bMenu').onclick = () => menu(true); $('mClose').onclick = () => menu(false); $('mDst').onclick = () => { $('menu').classList.add('hide'); cover(); };
function dests() { const L = ['自由に走る', ...D.dest.map(d => d[0])]; $('dst').innerHTML = L.map(t => '<button></button>').join('');[...$('dst').children].forEach((b, i) => { b.textContent = L[i]; b.className = i === opt.dst ? 'on' : ''; b.onclick = () => { opt.dst = i;[...$('dst').children].forEach((q, j) => q.className = j === i ? 'on' : ''); }; }); }
function cover() { running = false; paused = true; $('cover').classList.remove('hide'); $('hud').classList.add('hide'); $('go').textContent = '出発する'; dests(); }
function setDst() { goal = opt.dst ? D.dest[opt.dst - 1][1] : null; $('mDst').textContent = opt.dst ? D.dest[opt.dst - 1][0] : '自由に走る'; Object.assign(score, { pts: 100, log: [], t0: clock, d0: car.odo, last: {} }); plan(); if (route && route.L < 60) { goal = null; route = null; toast('すでに目的地の近くです'); } else if (goal !== null) say(`${$('mDst').textContent}まで案内します`); }
$('go').onclick = async () => { audio(); $('cover').classList.add('hide'); $('hud').classList.remove('hide'); running = true; paused = false; last = 0; car.on = true; setDst(); if (touch) { try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch { } } try { navigator.wakeLock?.request('screen').catch(() => { }); } catch { } if (opt.ctl === '傾ける') await askTilt(); if (car.gear === 'P') setTimeout(() => toast('ブレーキを踏んで、シフトをDへ'), 900); };
function arrive() { const t = clock - score.t0, km = (car.odo - score.d0) / 1000, cnt = {}; score.log.forEach(l => cnt[l] = (cnt[l] || 0) + 1); goal = null; route = null; paused = true; say('目的地に到着しました'); $('rs').innerHTML = [['運転スコア', score.pts + '点'], ['所要時間', `${t / 60 | 0}分${String(Math.round(t % 60)).padStart(2, '0')}秒`], ['走行距離', km.toFixed(1) + 'km']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('rl').innerHTML = Object.entries(cnt).map(([k, v]) => `<li>${k}${v > 1 ? ` ×${v}` : ''}</li>`).join('') || '<li>違反と接触はありませんでした</li>'; $('res').classList.remove('hide'); }
$('rFree').onclick = () => { opt.dst = 0; $('res').classList.add('hide'); setDst(); menu(false); }; $('rMenu').onclick = () => { $('res').classList.add('hide'); cover(); }; $('rNext').onclick = () => { opt.dst = opt.dst % D.dest.length + 1; $('res').classList.add('hide'); setDst(); menu(false); };
function place(x, z, hd) { if (x === undefined) { const n = G.nearest(car.x, car.z, e => e.c !== 'svc'); let s = 60; let q = n; for (let r = 40; !q && r < 900; r += 40) for (let a = 0; a < 12 && !q; a++) q = G.nearest(car.x + Math.cos(a / 2) * r, car.z + Math.sin(a / 2) * r, e => e.c !== 'svc'); if (!q) return; const d = fx() * q.dx + fz() * q.dz >= 0 ? 1 : -1, dx = q.dx * d, dz = q.dz * d, o = WID[q.e.c] / 4; x = q.x + dz * o; z = q.z - dx * o; hd = Math.atan2(-dx, -dz); } Object.assign(car, { x: x + Math.sin(hd) * 1.4, z: z + Math.cos(hd) * 1.4, h: hd, v: 0, wheel: 0, yr: 0, lat: 0, lon: 0 }); if (tr) for (const q of tr.cars) if (q.path && Math.hypot(q.x - car.x, q.z - car.z) < 16) { q.path = null; q.x = 1e4; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { AC?.suspend(); if (running && !paused) menu(true); } else AC?.resume(); });
for (const e of ['gesturestart', 'contextmenu']) document.addEventListener(e, x => x.preventDefault()); addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));

// ---------- メインループ
let last = 0, acc = 0, frame = 0, dirty = true, fpsA = 16, uiT = 0; const E = new T.Euler(0, 0, 0, 'YXZ'), q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = new T.Vector3(), eye = new T.Vector3(), qBody = new T.Quaternion(), qView = new T.Quaternion().setFromEuler(new T.Euler(VIEW.pitch, VIEW.yaw, 0, 'YXZ')); let caster;
function pose() { E.set(car.pitch + car.tilt, car.h, -car.roll + car.bank, 'YXZ'); qBody.setFromEuler(E); eye.copy(EYE); eye.z -= 1.4; eye.applyQuaternion(qBody); const b = car.bump, t = clock * 9; eye.x += car.x; eye.z += car.z; eye.y += car.y + (Math.sin(t * 1.7) + Math.sin(t * 2.9 + car.x)) * b * .5 + (car.on ? Math.sin(clock * car.rpm * .05) * .0003 : 0); }
function render() {
  frame++; renderer.info.reset(); pose(); cam.position.copy(eye); cam.quaternion.copy(qBody).multiply(qView); cabCam.position.copy(EYE); cabCam.quaternion.copy(qView);
  const f = 26, R = sun.shadow.camera.right, tx = car.x + fx() * f, tz = car.z + fz() * f, st = R * 2 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(tx / st) * st, 0, Math.round(tz / st) * st); sun.position.copy(sun.target.position).addScaledVector(dirS, 150);
  caster.position.set(car.x + fx() * 1.4, 0, car.z + fz() * 1.4); caster.rotation.y = car.h;
  for (const s of heads) { v1.set(s.userData.x, .72, -3.65).applyQuaternion(qBody); s.position.set(car.x + v1.x, v1.y + car.y, car.z + v1.z); v1.set(s.userData.x * 1.3, -.55, -20).applyQuaternion(qBody); s.target.position.set(car.x + v1.x, .2, car.z + v1.z); s.target.updateMatrixWorld(); }
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  cock.light(dirS, car.h, sun.color, preset.I, skyT.env, preset.env * .8, preset.amb, preset.night);
  // メインの景色
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, cam);
  // ミラーは1フレームに1枚ずつ更新（影はメインの結果を流用）
  const n = dirty ? 3 : 1; dirty = false; for (let i = 0; i < n; i++) { const m = cock.mirrors[(frame + i) % 3], c = m.cam; v1.set(m.pos[0], m.pos[1], m.pos[2] - 1.4).applyQuaternion(qBody); c.position.set(car.x + v1.x, car.y + v1.y, car.z + v1.z); E.set(m.pitch, Math.PI + m.yaw, 0, 'YXZ'); q2.setFromEuler(E); c.quaternion.copy(qBody).multiply(q2); renderer.setRenderTarget(m.rt); renderer.clear(); renderer.render(scene, c); } renderer.setRenderTarget(null);
  // 運転席
  cock.wheel.rotation.z = -car.wheel * Math.PI / 180; const li = 'PRNDB'.indexOf(car.gear); cock.lever.position.y += ((2 - li) * .024 - cock.lever.position.y) * .3; if (cock.column.userData.stalk) cock.column.userData.stalk.rotation.x = car.blink * .12;
  renderer.shadowMap.needsUpdate = true; renderer.clearDepth(); renderer.render(cock.cab, cabCam);
}
function tick(now) {
  requestAnimationFrame(tick); if (Q.has('hold')) return; if (document.hidden) return; if (!last) { last = now; return; } const raw = now - last; last = now; const dt = Math.min(.05, raw / 1000);
  // 自動画質: 重いときだけ解像度を下げる
  if (opt.q === '自動' && frame > 60) { fpsA += (raw - fpsA) * .04; if (frame % 50 === 0) { if (fpsA > 27 && scale > .5) { scale = Math.max(.5, scale * .88); ratio(); } else if (fpsA < 18.5 && scale < 1) { scale = Math.min(1, scale * 1.06); ratio(); } } }
  advance(dt); render();
}
let blinkP = false;
function advance(dt) {
  if (!paused || !running) { clock += dt; W.update(clock, dt, car.x, car.z, qual); if (running) { acc += dt; while (acc > 1 / 120) { step(1 / 120); acc -= 1 / 120; } rules(dt); } tr.update(dt, clock, { x: car.x + fx() * 1.4, z: car.z + fz() * 1.4, h: car.h, v: car.v, fx: fx(), fz: fz() }, clock < 1); }
  uiT -= dt; if (uiT < 0) { uiT = .09; drawMeter(); if (running && !paused) { navInfo = navigate(); chip(); } if (frame % 2 || frame < 5) drawNav(); } const b = car.blink && blinkOn(); if (b !== blinkP) { blinkP = b; if (car.blink) click(b ? 1150 : 850, .035); } sound();
}
// ---------- 起動
async function boot() {
  size(); const bar = $('bar').firstElementChild, prog = (p, t) => { bar.style.width = p * 100 + '%'; $('go').textContent = '街を準備しています　' + Math.round(p * 100) + '%'; };
  try { await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]); } catch { }
  D = await (await fetch('map.json')).json(); dests(); prog(.03); await new Promise(r => setTimeout(r)); const X = makeTextures(), M = makeMaterials(X); W = await buildWorld(D, X, M, prog); scene.add(W.scene); G = new Graph(D); bake = makeSky(renderer); cock = buildCockpit(); tr = new Traffic(G, W, scene, 18); map = drawMap();
  { const g = new T.BoxGeometry(1.62, 1.0, 4.2); g.translate(0, .72, 0); caster = new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.castShadow = true; const g2 = new T.BoxGeometry(1.45, .55, 2.9), c2 = new T.Mesh(g2, caster.material); c2.position.set(0, 1.42, .4); c2.castShadow = true; caster.add(c2); scene.add(caster); }
  quality(); { const s = D.start, q = G.nearest(s[0] - 14, s[1] + 34, e => e.c === 'sec'); car.x = q.x; car.z = q.z; car.h = Math.atan2(.55, -.83); place(); } drawGear(); drawSig(); setTime(TIMES[opt.time] ? opt.time : '昼'); prog(1); $('go').disabled = false; $('go').textContent = '出発する'; $('bar').classList.add('hide');
  window.__sim = { car, place, advance, render, W, G, tr, input, setTime, setGear, opt, renderer, scene, cam, cock, VIEW, size, D, get route() { return route; }, get clock() { return clock; }, set run(v) { running = v; paused = !v; car.on = v; } }; requestAnimationFrame(tick);
}
boot().catch(e => { console.error(e); $('go').textContent = '読み込めませんでした。再読み込みしてください'; });
