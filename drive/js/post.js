// 仕上げ: HDRで描いた景色と車内を重ね、接地の陰・流れるブレ・光のにじみ・色調整をかけて画面へ出す
import { T, clamp } from './lib.js';
const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const DEP = `uniform sampler2D tD;uniform vec4 pr;uniform vec2 px;
 float vz(vec2 p){float d=texture2D(tD,p).r*2.-1.;return pr.w/(d+pr.z);} // 視線方向の距離(m)
 vec3 vp(vec2 p,float z){return vec3((p*2.-1.)/pr.xy*z,-z);}`;
export class Post {
  constructor(r) {
    this.r = r; this.ok = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'); this.w = this.h = 0; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new T.Mesh(g); this.q.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.q); this.ao = true; this.taps = 10; this.samples = 4; this.pv = new T.Matrix4(); this.iv = new T.Matrix4(); this.first = true; this.reset = true;
    const M = (u, f, o = {}) => new T.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: 'varying vec2 u;' + f, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.mAO = M({ tD: null, pr: new T.Vector4(), px: new T.Vector2(), fr: 0 }, DEP + `uniform float fr;
     float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
     vec2 sn(vec2 p){return (floor(p/px-.01)+.5)*px;}
     void main(){vec2 U=sn(u);float z=vz(U);if(z>140.){gl_FragColor=vec4(1.);return;}vec3 P=vp(U,z);
      vec2 e=px*1.;float zl=vz(U-vec2(e.x,0.)),zr=vz(U+vec2(e.x,0.)),zd=vz(U-vec2(0.,e.y)),zu=vz(U+vec2(0.,e.y));
      vec3 dx=abs(zl-z)<abs(zr-z)?P-vp(U-vec2(e.x,0.),zl):vp(U+vec2(e.x,0.),zr)-P,dy=abs(zd-z)<abs(zu-z)?P-vp(U-vec2(0.,e.y),zd):vp(U+vec2(0.,e.y),zu)-P;vec3 n=normalize(cross(dx,dy));
      float R=mix(.55,1.6,smoothstep(4.,40.,z)),s=0.,w=0.,a0=ign(gl_FragCoord.xy)*6.2832;
      for(int i=0;i<12;i++){float k=(float(i)+.5)/12.,a=a0+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sqrt(k)*R*pr.xy*.5/z;o=clamp(o,vec2(-.12),vec2(.12));vec2 q=sn(U+o);float zz=vz(q);vec3 d=vp(q,zz)-P;float l=length(d);s+=max(0.,dot(d,n)/(l+1e-3)-.09)*smoothstep(R*2.2,R*.4,l);w+=1.;}
      float a=clamp(1.-s/w*2.1,0.,1.);gl_FragColor=vec4(mix(a,1.,smoothstep(70.,140.,z)),clamp(z/140.,0.,1.),0.,1.);}`);
    this.mMix = M({ tW: null, tC: null, tD: null, tA: null, pr: new T.Vector4(), px: new T.Vector2(), apx: new T.Vector2(), rp: new T.Matrix4(), ao: 1, mb: 1, sd: new T.Vector3(), sc: new T.Color(), si: 0, uM: new T.Matrix3() }, DEP + `uniform sampler2D tW,tC,tA;uniform vec2 apx;uniform mat4 rp;uniform float ao,mb,si;uniform vec3 sd,sc;uniform mat3 uM;
     float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
     float occ(vec2 p,float z){float s=0.,w=0.;float zz=clamp(z/140.,0.,1.);for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 t=texture2D(tA,p+(vec2(i,j)-1.5)*apx).rg;float k=exp(-abs(t.g-zz)*140./(.25+z*.04));s+=t.r*k;w+=k;}return w>.01?s/w:1.;}
     void main(){
      vec4 cab=texture2D(tC,u);vec3 c=vec3(0.);
      if(cab.a<.995){float z=vz(u);vec4 c0=texture2D(tW,u);c=c0.rgb;
       // 前のコマとの画面上のずれに沿って流す(動いている車はほとんど流さない)
       if(mb>0.){vec4 q=rp*vec4(vp(u,min(z,900.)),1.);vec2 v=(u-(q.xy/q.w*.5+.5))*mb*clamp(c0.a,0.,1.);float l=length(v/px);if(l>.7){v*=min(1.,46./l);float j=ign(gl_FragCoord.xy)-.5,w=1.;for(int i=0;i<TAPS;i++){vec2 p=u+v*((float(i)+.5+j)/float(TAPS)-.5);vec4 t=texture2D(tW,p);float k=step(.5,t.a+step(c0.a,.5));c+=min(t.rgb,vec3(30.))*k;w+=k;}c/=w;}}
       if(ao>0.){float a=occ(u,z);c*=mix(1.,a,ao*(1.-smoothstep(1.,3.5,max(c.r,max(c.g,c.b)))));}
       // 太陽の方向の空気の輝き
       vec3 dir=normalize(uM*vp(u,1.));float s=max(dot(dir,sd),0.);float f=1.-exp(-min(z,1200.)*.0011);c+=sc*si*f*(pow(s,5.)*.16+pow(s,28.)*.3);}
      gl_FragColor=vec4(c*(1.-cab.a)+cab.rgb,1.);}`); this.mMix.defines = { TAPS: 10 };
    this.mDn = M({ t: null, px: new T.Vector2(), th: 0 }, `uniform sampler2D t;uniform vec2 px;uniform float th;
     vec3 S(vec2 o){return min(texture2D(t,u+o*px).rgb,vec3(40.));}
     void main(){vec3 a=S(vec2(-1.,-1.)),b=S(vec2(1.,-1.)),c=S(vec2(-1.,1.)),d=S(vec2(1.,1.)),e=S(vec2(0.)),f=S(vec2(-2.,0.)),g=S(vec2(2.,0.)),h=S(vec2(0.,-2.)),i=S(vec2(0.,2.));vec3 r;
      if(th>0.){vec4 w=1./(1.+vec4(dot(a,vec3(.3,.6,.1)),dot(b,vec3(.3,.6,.1)),dot(c,vec3(.3,.6,.1)),dot(d,vec3(.3,.6,.1))));r=(a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w);float l=max(r.r,max(r.g,r.b));r*=smoothstep(th*.55,th*1.7,l);}
      else r=(a+b+c+d)*.155+e*.16+(f+g+h+i)*.055;gl_FragColor=vec4(r,1.);}`);
    this.mUp = M({ t: null, px: new T.Vector2(), k: 1 }, `uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 s=texture2D(t,u).rgb*4.;s+=(texture2D(t,u+px*vec2(1.,0.)).rgb+texture2D(t,u-px*vec2(1.,0.)).rgb+texture2D(t,u+px*vec2(0.,1.)).rgb+texture2D(t,u-px*vec2(0.,1.)).rgb)*2.;s+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+px*vec2(1.,-1.)).rgb+texture2D(t,u-px*vec2(1.,-1.)).rgb;gl_FragColor=vec4(s/16.*k,1.);}`, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
    this.mOut = M({ t: null, tB: null, ex: 1, bl: .06, px: new T.Vector2(), tm: 0, nt: 0, asp: 1, tint: new T.Color(1, 1, 1) }, `uniform sampler2D t,tB;uniform float ex,bl,tm,nt,asp;uniform vec2 px;uniform vec3 tint;
     vec3 fit(vec3 v){return (v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);}
     vec3 aces(vec3 c){c*=ex/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=fit(c);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
     float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
     vec3 T(vec2 p){return texture2D(t,p).rgb;}
     float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
     void main(){vec3 m=T(u);
      // 明るい縁のギザギザを取る
      vec3 a=T(u+px*vec2(-.5,-.5)),b=T(u+px*vec2(.5,-.5)),c=T(u+px*vec2(-.5,.5)),d=T(u+px*vec2(.5,.5));float la=L(a/(1.+a)),lb=L(b/(1.+b)),lc=L(c/(1.+c)),ld=L(d/(1.+d)),lm=L(m/(1.+m)),mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld)));
      if(mx-mn>max(.04,mx*.16)){vec2 g=vec2(-((la+lb)-(lc+ld)),(la+lc)-(lb+ld));float q=1./(min(abs(g.x),abs(g.y))+max((la+lb+lc+ld)*.03,.008));g=clamp(g*q,-6.,6.)*px;vec3 A=.5*(T(u-g/6.)+T(u+g/6.)),B=A*.5+.25*(T(u-g*.5)+T(u+g*.5));float lB=L(B/(1.+B));m=lB<mn||lB>mx?A:B;}
      else m+=clamp((m*4.-a-b-c-d)*.22,-.12*m,.12*m); // 細部の輪郭をほんの少し立てる
      vec3 bb=texture2D(tB,u).rgb;m+=bb*bl;
      vec2 p=(u-.5)*vec2(asp,1.)/max(asp,1.)*2.;m*=mix(1.,.72,smoothstep(.45,1.35,dot(p,p)));m*=tint;
      vec3 o=aces(m);float l=L(o);o=mix(vec3(l),o,1.09);o=mix(o,o*o*(3.-2.*o),.17);o=mix(o,o*vec3(.97,1.,1.05),(1.-smoothstep(0.,.4,l))*.6);
      o=mix(12.92*o,1.055*pow(max(o,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,o));
      o+=(h(gl_FragCoord.xy+tm)-.5)*mix(.012,.03,nt)*(1.-l*.6);gl_FragColor=vec4(o,1.);}`);
  }
  size(w, h) {
    if (this.w === w && this.h === h && this.sm === this.samples) return; this.free(); this.w = w; this.h = h; this.sm = this.samples; this.first = true; const H = T.HalfFloatType, rt = (a, b, o) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: H, depthBuffer: false, generateMipmaps: false, ...o });
    this.A = rt(w, h, { depthBuffer: true, samples: this.samples }); this.A.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.B = rt(w, h, { depthBuffer: true, samples: this.samples }); this.C = rt(w, h); this.O = rt(w / 2, h / 2, { type: T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.bl = []; for (let i = 1; i <= 6; i++) this.bl.push(rt(w >> i, h >> i));
  }
  free() { if (!this.A) return; this.A.depthTexture.dispose(); for (const r of [this.A, this.B, this.C, this.O, ...this.bl]) r.dispose(); this.A = null; this.w = 0; }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  // 景色→A 車内→B を描いたあとに呼ぶ
  finish(cam, o) {
    const r = this.r, sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; const w = this.w, h = this.h, P = cam.projectionMatrix.elements, set = m => { const u = m.uniforms; u.tD.value = this.A.depthTexture; u.pr.value.set(P[0], P[5], P[10], P[14]); u.px.value.set(1 / w, 1 / h); };
    if (this.ao) { set(this.mAO); this.pass(this.mAO, this.O); }
    const x = this.mMix, u = x.uniforms; set(x); if (x.defines.TAPS !== this.taps) { x.defines.TAPS = this.taps; x.needsUpdate = true; } u.tW.value = this.A.texture; u.tC.value = this.B.texture; u.tA.value = this.O.texture; u.apx.value.set(2 / w, 2 / h); u.ao.value = this.ao ? .92 : 0;
    this.iv.copy(cam.matrixWorld); u.rp.value.multiplyMatrices(this.pv, this.iv); u.mb.value = this.first || this.reset ? 0 : clamp(.021 / Math.max(o.dt, .004), .3, 1.6) * (o.blur ?? 1); u.uM.value.setFromMatrix4(cam.matrixWorld); u.sd.value.copy(o.dir); u.sc.value.copy(o.sun); u.si.value = o.si; this.pass(x, this.C); this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.first = this.reset = false;
    // 光のにじみ
    let s = this.C, sw = w, shh = h; this.bl.forEach((b, i) => { const q = this.mDn.uniforms; q.t.value = s.texture; q.px.value.set(1 / sw, 1 / shh); q.th.value = i ? 0 : o.th; this.pass(this.mDn, b); s = b; sw = b.width; shh = b.height; });
    const ac = r.autoClear; r.autoClear = false; for (let i = this.bl.length - 1; i > 0; i--) { const q = this.mUp.uniforms; q.t.value = this.bl[i].texture; q.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); q.k.value = .95; this.pass(this.mUp, this.bl[i - 1]); } r.autoClear = ac;
    const z = this.mOut.uniforms; z.t.value = this.C.texture; z.tB.value = this.bl[0].texture; z.ex.value = o.exp; z.bl.value = o.bloom; z.px.value.set(1 / w, 1 / h); z.tm.value = o.t % 61; z.nt.value = o.night; z.asp.value = w / h; this.pass(this.mOut, null); r.shadowMap.needsUpdate = sh;
  }
}
