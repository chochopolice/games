// 空: 時間帯ごとのグラデーション・太陽・雲をキューブマップに焼き込み、環境光にも使う
import { T } from './lib.js';
const C = h => new T.Color(h);
export const TIMES = {
  朝: { el: 17, az: 70, zen: C(0x4f86c6), hor: C(0xf0d9bd), sun: C(0xffd9a6), I: 3.3, sky: 1.0, cloud: C(0xfff1e2), dark: C(0x9aa3b8), cover: .50, env: .95, fog: C(0xdcd5c8), fd: .00135, exp: .84, night: 0, amb: C(0xbcb9b2) },
  昼: { el: 50, az: 165, zen: C(0x2c6cc0), hor: C(0xc3dcee), sun: C(0xfff4e2), I: 4.0, sky: 1.0, cloud: C(0xffffff), dark: C(0xa9b6c6), cover: .53, env: .95, fog: C(0xc2d3e0), fd: .001, exp: .82, night: 0, amb: C(0xc6ccd0) },
  夕: { el: 8.5, az: 258, zen: C(0x3b5d96), hor: C(0xffb46a), sun: C(0xff9a4a), I: 3.6, sky: .95, cloud: C(0xffc48c), dark: C(0x6f6486), cover: .56, env: .8, fog: C(0xd8a884), fd: .0014, exp: .9, night: .35, amb: C(0xa88a74) },
  夜: { el: 38, az: 140, zen: C(0x050a18), hor: C(0x1c2740), sun: C(0x9db8e8), I: .35, sky: .8, cloud: C(0x2a3448), dark: C(0x0a0e18), cover: .5, env: 1.1, fog: C(0x0e1420), fd: .0022, exp: 1.3, night: 1, amb: C(0x20242c) }
};
export function sunDir(p) { const e = p.el * Math.PI / 180, a = p.az * Math.PI / 180; return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
export function makeSky(renderer) {
  const u = { zen: { value: C(0) }, hor: { value: C(0) }, sun: { value: C(0) }, cl: { value: C(0) }, dk: { value: C(0) }, dir: { value: new T.Vector3() }, cover: { value: .5 }, k: { value: 1 }, night: { value: 0 } };
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 zen,hor,sun,cl,dk,dir;uniform float cover,k,night;
   float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
   float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
   void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,dir),0.);
    vec3 c=mix(hor,zen,pow(smoothstep(0.,.75,y),.55));c+=sun*(pow(s,6.)*.22+pow(s,40.)*.35)*(1.-night*.8);
    if(v.y>.015){vec2 p=v.xz/(v.y+.12)*1.15;float q=fb(p*1.1+vec2(3.1,1.7)),q2=fb(p*1.1+vec2(3.1,1.7)+dir.xz*.13);float a=smoothstep(cover,cover+.24,q);float l=clamp((q-q2)*3.2+.62,0.,1.);vec3 cc=mix(dk,cl*1.12,l)+sun*pow(s,12.)*.35*(1.-night);c=mix(c,cc,a*smoothstep(.015,.2,v.y)*.93);
     float w=smoothstep(.5,.8,fb(p*vec2(.5,2.2)+9.));c=mix(c,cl,w*.22*(1.-a)*(1.-night));
     if(night>.9){vec2 g=floor(v.xz/(v.y+.3)*230.);float st=step(.9988,h(g))*(1.-a);c+=vec3(st*.8);}}
    c+=sun*smoothstep(.99965,.9998,s)*(night>.9?3.:18.);
    if(v.y<0.)c=mix(hor*.75,vec3(.16,.17,.12)*(1.-night*.85)*k,smoothstep(0.,-.12,v.y));
    gl_FragColor=vec4(c*k,1.);}` });
  const sc = new T.Scene(); sc.add(new T.Mesh(new T.SphereGeometry(10, 48, 32), m)); const rt = new T.WebGLCubeRenderTarget(matchMedia('(pointer:coarse)').matches ? 768 : 1024, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cc = new T.CubeCamera(.1, 50, rt), pm = new T.PMREMGenerator(renderer); let env = null;
  return p => { u.zen.value.copy(p.zen); u.hor.value.copy(p.hor); u.sun.value.copy(p.sun); u.cl.value.copy(p.cloud); u.dk.value.copy(p.dark); u.dir.value.copy(sunDir(p)); u.cover.value = p.cover; u.k.value = p.sky; u.night.value = p.night; const tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; cc.update(renderer, sc); if (env) env.dispose(); env = pm.fromCubemap(rt.texture); renderer.toneMapping = tm; return { bg: rt.texture, env: env.texture }; };
}
